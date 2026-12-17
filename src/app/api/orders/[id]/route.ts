import { NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';

export const runtime = 'nodejs';

const STATUS_FLOW = [
  'DIPROSES',
  'DIKEMAS_UMKM',
  'DIJEMPUT_KURIR',
  'DALAM_PENGIRIMAN',
  'TIBA_DI_TUJUAN',
  'SELESAI',
];

const STATUS_DESCRIPTIONS: Record<string, { title: string; desc: string }> = {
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
  const { id } = await context.params;
  const orderId = Number(id);
  const userId = await getSessionUserId();
  const body = await req.json();

  try {
    const result = withTransaction((db) => {
      const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId);
      if (!order) throw new Error('Pesanan tidak ditemukan');

      if (body.action === 'advance_status') {
        if (order.payment_status === 'WAITING_AGENT_CASH') {
          throw new Error('Pesanan ini menunggu setoran tunai di Loket Mitra Warung / BUMDes terlebih dahulu.');
        }

        const currentIdx = STATUS_FLOW.indexOf(order.order_status);
        const nextStatus =
          body.target_status ||
          STATUS_FLOW[Math.min(STATUS_FLOW.length - 1, Math.max(0, currentIdx) + 1)];

        const tracking =
          order.tracking_number || `RESI-NUSA-${Date.now().toString().slice(-6)}`;

        db.prepare(
          `UPDATE orders
           SET order_status = ?,
               tracking_number = ?,
               payment_status = CASE WHEN ? = 'SELESAI' THEN 'PAID' ELSE payment_status END
           WHERE id = ?`
        ).run(nextStatus, tracking, nextStatus, orderId);

        const meta = STATUS_DESCRIPTIONS[nextStatus] || {
          title: `Status Diperbarui: ${nextStatus}`,
          desc: 'Status pengiriman diperbarui oleh sistem logistik NusaRaya.',
        };

        db.prepare(
          `INSERT INTO order_timelines (order_id, status_label, description) VALUES (?, ?, ?)`
        ).run(orderId, meta.title, meta.desc);

        // If completed, release Escrow to Seller & give Buyer cashback coins!
        if (nextStatus === 'SELESAI' && order.order_status !== 'SELESAI') {
          const store = db.prepare(`SELECT * FROM stores WHERE id = ?`).get(order.store_id);
          if (store) {
            db.prepare(
              `UPDATE stores
               SET total_sales_amount = total_sales_amount + ?,
                   credit_score = MIN(850, credit_score + 4)
               WHERE id = ?`
            ).run(order.subtotal_amount, store.id);

            db.prepare(
              `INSERT INTO cashflow_ledger (store_id, entry_type, category, amount, note)
               VALUES (?, 'IN', 'Pencairan Escrow Marketplace', ?, ?)`
            ).run(store.id, order.subtotal_amount, `Dana pesanan ${order.order_code} cair 100%`);

            if (store.owner_id) {
              db.prepare(
                `UPDATE users SET nusapay_balance = nusapay_balance + ? WHERE id = ?`
              ).run(order.subtotal_amount, store.owner_id);
            }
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
        const rating = Math.min(5, Math.max(1, Number(body.rating || 5)));
        const comment = (body.comment || 'Produk UMKM daerah sangat mantap & sesuai!').trim();
        const buyer = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
        const items = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(orderId);

        for (const it of items) {
          db.prepare(
            `INSERT INTO reviews (product_id, user_name, user_city, rating, comment)
             VALUES (?, ?, ?, ?, ?)`
          ).run(
            it.product_id,
            buyer?.name || 'Pembeli',
            buyer?.kabupaten || 'Indonesia',
            rating,
            comment
          );
          db.prepare(`UPDATE products SET review_count = review_count + 1 WHERE id = ?`).run(
            it.product_id
          );
        }

        db.prepare(`UPDATE orders SET is_reviewed = 1 WHERE id = ?`).run(orderId);
        return { ok: true };
      }

      throw new Error('Action tidak dikenali');
    });

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Gagal update pesanan' }, { status: 400 });
  }
}
