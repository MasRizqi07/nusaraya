import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { demoMode } from '@/lib/auth';
import { withTransaction } from '@/lib/db';
import { nextOrderStep, type OrderStep } from '@/lib/order-flow';
import {
  AppError,
  asInt,
  asOptionalString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

const STATUS_DESCRIPTIONS: Record<
  Exclude<OrderStep, 'DIPROSES'>,
  { title: string; desc: string }
> = {
  DIKEMAS_UMKM: {
    title: 'Dikemas oleh Pelaku UMKM / Petani',
    desc: 'Produk telah melewati pemeriksaan mutu dan siap diserahkan ke logistik.',
  },
  DIJEMPUT_KURIR: {
    title: 'Dijemput Kurir Lokal / Masuk Hub BUMDes Kecamatan',
    desc: 'Paket telah diterima kurir penjemput atau terkonsolidasi di titik kumpul Hub Kecamatan.',
  },
  DALAM_PENGIRIMAN: {
    title: 'Dalam Perjalanan Menuju Kota Pembeli',
    desc: 'Paket sedang menuju alamat tujuan sesuai estimasi layanan pengiriman.',
  },
  TIBA_DI_TUJUAN: {
    title: 'Paket Tiba di Alamat Tujuan',
    desc: 'Kurir telah menyerahkan paket di lokasi penerima. Periksa pesanan lalu konfirmasi penerimaan.',
  },
  SELESAI: {
    title: 'Pesanan Selesai',
    desc: 'Penerimaan telah dikonfirmasi pembeli. Pencatatan dana toko dan bonus Koin Nusa diperbarui.',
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
  if (!Number.isSafeInteger(orderId) || orderId < 1) {
    return failure('Nomor pesanan tidak valid.');
  }
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const result = withTransaction((db) => {
      const order = db
        .prepare(
          'SELECT o.*, s.owner_id FROM orders o JOIN stores s ON s.id = o.store_id WHERE o.id = ?'
        )
        .get(orderId);
      if (!order) throw new AppError('Pesanan tidak ditemukan.', 404);

      const isBuyer = order.buyer_id === userId;
      const seller = actor.role === 'seller' && actor.storeId === order.store_id;
      const simulate = demoMode && actor.role === 'admin' && order.owner_id === null;
      if (!isBuyer && !seller && !simulate) {
        throw new AppError('Anda tidak memiliki akses ke pesanan ini.', 403);
      }

      if (body.action === 'advance_status') {
        if (order.payment_status === 'WAITING_AGENT_CASH') {
          throw new AppError(
            'Pesanan ini menunggu setoran tunai di Loket Mitra Warung / BUMDes terlebih dahulu.',
            400
          );
        }
        if (order.payment_status === 'WAITING_PAYMENT') {
          throw new AppError(
            'Pesanan ini masih menunggu verifikasi pembayaran sebelum dapat diproses.',
            400
          );
        }

        const nextStatus = nextOrderStep(order.order_status);
        const canAdvance =
          nextStatus === 'SELESAI'
            ? isBuyer && !seller
            : (seller || simulate) && !isBuyer;
        if (!nextStatus || body.target_status !== nextStatus || !canAdvance) {
          throw new AppError(
            'Periksa status terakhir pesanan dan hak akses akun.',
            400
          );
        }
        if (
          order.payment_status !== 'PAID' &&
          !(order.payment_method === 'COD' && order.payment_status === 'COD_BAYAR_DI_TEMPAT')
        ) {
          throw new AppError('Status pembayaran pesanan belum memenuhi syarat.', 400);
        }

        const tracking =
          order.tracking_number ||
          `RESI-NUSA-${randomBytes(3).toString('hex').toUpperCase()}`;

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
          const isCod = order.payment_method === 'COD';
          db.prepare(
            `UPDATE stores
             SET total_sales_amount = total_sales_amount + ?,
                 credit_score = MIN(850, credit_score + 4)
             WHERE id = ?`
          ).run(order.subtotal_amount, order.store_id);

          db.prepare(
            `INSERT INTO cashflow_ledger (store_id, entry_type, category, amount, note)
             VALUES (?, 'IN', ?, ?, ?)`
          ).run(
            order.store_id,
            isCod ? 'Penjualan COD (Tunai Kurir)' : 'Pencairan Escrow Marketplace',
            order.subtotal_amount,
            isCod
              ? `Pesanan COD ${order.order_code} selesai (pembayaran tunai via kurir)`
              : `Dana escrow pesanan ${order.order_code} diteruskan ke dompet toko`
          );

          // Only escrow-backed digital/cash-in orders credit the seller's NusaPay wallet.
          if (!isCod && order.owner_id) {
            db.prepare(
              `UPDATE users SET nusapay_balance = nusapay_balance + ? WHERE id = ?`
            ).run(order.subtotal_amount, order.owner_id);
            db.prepare(
              `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
               VALUES (?, 'CREDIT', ?, ?, ?)`
            ).run(
              order.owner_id,
              order.subtotal_amount,
              `Pencairan Escrow Pesanan ${order.order_code}`,
              order.order_code
            );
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
        if (!isBuyer || seller || order.order_status !== 'SELESAI' || order.is_reviewed) {
          throw new AppError('Pesanan tidak dapat diulas.', 400);
        }
        const rating = asInt(body.rating, 'Penilaian', { min: 1, max: 5 });
        const comment = asOptionalString(body.comment, 'Komentar ulasan', { max: 1000 });
        const buyer = db
          .prepare('SELECT name, kabupaten FROM users WHERE id = ?')
          .get(userId);
        const items = db
          .prepare('SELECT DISTINCT product_id FROM order_items WHERE order_id = ?')
          .all(orderId);
        if (!items.length) throw new AppError('Tidak ada produk untuk diulas.', 400);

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

      throw new AppError('Aksi pesanan tidak dikenali.', 400);
    });

    return privateJson(result);
  } catch (err) {
    return handleRouteError(
      err,
      'Pesanan gagal diperbarui. Periksa status pesanan.',
      'order_update_failed'
    );
  }
}
