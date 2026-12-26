import { demoMode } from '@/lib/auth';
import { nextOrderStep, type OrderStep } from '@/lib/order-flow';
import { authorize, failure, validBody } from '@/lib/access';
import { NextResponse } from 'next/server';
import { withTransaction } from '@/lib/db';

export const runtime = 'nodejs';

class OrderError extends Error {}

const STATUS_DESCRIPTIONS: Record<Exclude<OrderStep, 'DIPROSES'>, { title: string; desc: string }> = {
  DIKEMAS_UMKM: {
    title: 'Dikemas oleh Pelaku UMKM / Petani',
    desc: 'Produk telah melewati cek mutu keaslian daerah dan siap diserahkan ke logistik.',
  },
  DIJEMPUT_KURIR: {
    title: 'Dijemput Kurir Lokal / Masuk Hub BUMDes Kecamatan',
    desc: 'Paket telah diterima kurir penjemput atau terkonsolidasi di titik kumpul Hub Kecamatan.',
  },
  DALAM_PENGIRIMAN: {
    title: 'Dalam Perjalanan Menuju Kota Pembeli',
    desc: 'Paket sedang bergerak menuju alamat tujuan sesuai estimasi layanan pengiriman.',
  },
  TIBA_DI_TUJUAN: {
    title: 'Paket Tiba di Alamat Tujuan',
    desc: 'Kurir telah menyerahkan paket di lokasi penerima. Silakan periksa pesanan & konfirmasi selesai.',
  },
  SELESAI: {
    title: 'Pesanan Selesai & Dana Escrow Cair ke UMKM',
    desc: 'Transaksi tuntas! Dana diteruskan 100% ke dompet UMKM Daerah dan pembeli memperoleh bonus Koin Nusa.',
  },
};

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const { id } = await context.params;
  const orderId = Number(id);
  if (!Number.isSafeInteger(orderId) || orderId < 1) return failure('Nomor pesanan tidak valid.');
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  try {
    const result = withTransaction((db) => {
      const order = db.prepare(
        'SELECT o.*, s.owner_id FROM orders o JOIN stores s ON s.id = o.store_id WHERE o.id = ?'
      ).get(orderId);
      if (!order) throw new OrderError('Pesanan tidak ditemukan');

      const isBuyer = order.buyer_id === userId;
      const seller = actor.role === 'seller' && actor.storeId === order.store_id;
      const simulate = demoMode && actor.role === 'admin' && order.owner_id === null;
      if (!isBuyer && !seller && !simulate) throw new OrderError('Pesanan tidak ditemukan.');
      if (body.action === 'advance_status') {
        if (order.payment_status === 'WAITING_AGENT_CASH') {
          throw new OrderError('Pesanan ini menunggu setoran tunai di Loket Mitra Warung / BUMDes terlebih dahulu.');
        }

        const nextStatus = nextOrderStep(order.order_status);
        const canAdvance = nextStatus === 'SELESAI'
          ? isBuyer && !seller
          : (seller || simulate) && !isBuyer;
        if (!nextStatus || body.target_status !== nextStatus || !canAdvance) {
          throw new OrderError('Periksa status terakhir pesanan dan hak akses akun.');
        }
        if (order.payment_status !== 'PAID' &&
            !(order.payment_method === 'COD' && order.payment_status === 'COD_BAYAR_DI_TEMPAT')) {
          throw new OrderError('Periksa pembayaran pesanan.');
        }

        const tracking =
          order.tracking_number || `RESI-NUSA-${Date.now().toString().slice(-6)}`;

        db.prepare(
          `UPDATE orders
           SET order_status = ?,
               tracking_number = ?,
               payment_status = CASE WHEN ? = 'SELESAI' THEN 'PAID' ELSE payment_status END
           WHERE id = ?`
        ).run(nextStatus, tracking, nextStatus, orderId);

        const meta = STATUS_DESCRIPTIONS[nextStatus];
        db.prepare(
          `INSERT INTO order_timelines (order_id, status_label, description) VALUES (?, ?, ?)`
        ).run(orderId, meta.title, meta.desc);

        if (nextStatus === 'SELESAI') {
          db.prepare(
            `UPDATE stores
             SET total_sales_amount = total_sales_amount + ?,
                 credit_score = MIN(850, credit_score + 4)
             WHERE id = ?`
          ).run(order.subtotal_amount, order.store_id);

          db.prepare(
            `INSERT INTO cashflow_ledger (store_id, entry_type, category, amount, note)
             VALUES (?, 'IN', 'Pencairan Escrow Marketplace', ?, ?)`
          ).run(order.store_id, order.subtotal_amount, `Dana pesanan ${order.order_code} cair 100%`);

          if (order.owner_id) {
            db.prepare(
              `UPDATE users SET nusapay_balance = nusapay_balance + ? WHERE id = ?`
            ).run(order.subtotal_amount, order.owner_id);
          }

          const coinReward = Math.max(250, Math.round(order.grand_total * 0.01));
          db.prepare(`UPDATE users SET nusa_coins = nusa_coins + ? WHERE id = ?`).run(
            coinReward,
            order.buyer_id
          );
        }

        return { ok: true, nextStatus };
      }

      if (body.action === 'submit_review') {
        if (!isBuyer || seller || order.order_status !== 'SELESAI' || order.is_reviewed) throw new OrderError('Pesanan tidak dapat diulas.');
        if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) throw new OrderError('Rating tidak valid.');
        const rating = body.rating;
        const comment = (body.comment ?? '').trim();
        if (comment.length > 1000) throw new OrderError('Komentar maksimal 1.000 karakter.');
        const buyer = db.prepare('SELECT name, kabupaten FROM users WHERE id = ?').get(userId);
        const items = db.prepare('SELECT DISTINCT product_id FROM order_items WHERE order_id = ?').all(orderId);
        if (!items.length) throw new OrderError('Tidak ada produk untuk diulas.');

        const insertReview = db.prepare(
          `INSERT INTO reviews (product_id, user_name, user_city, rating, comment)
           VALUES (?, ?, ?, ?, ?)`
        );
        const updateRating = db.prepare(
          `UPDATE products SET rating = (rating * review_count + ?) / (review_count + 1),
           review_count = review_count + 1 WHERE id = ?`
        );
        for (const item of items) {
          insertReview.run(item.product_id, buyer.name, buyer.kabupaten, rating, comment);
          updateRating.run(rating, item.product_id);
        }

        db.prepare(`UPDATE orders SET is_reviewed = 1 WHERE id = ?`).run(orderId);
        return { ok: true };
      }

      throw new OrderError('Action tidak dikenali');
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof OrderError) return failure(err.message);
    console.error('order_update_failed', { orderId });
    return failure('Pesanan gagal diperbarui. Periksa status pesanan.', 500);
  }
}
