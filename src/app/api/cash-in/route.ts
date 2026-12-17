import { authorize, failure, validBody } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { dispatchWhatsAppNotification } from '@/lib/whatsapp';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const actor = await authorize('mitra');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const code = (searchParams.get('code') || '').trim().toUpperCase();

  if (code) {
    const order = db
      .prepare(
        `SELECT o.*, u.name as buyer_name, u.phone_wa as buyer_phone,
                s.name as store_name, s.phone_wa as store_phone_wa
         FROM orders o
         JOIN users u ON u.id = o.buyer_id
         JOIN stores s ON s.id = o.store_id
         WHERE upper(o.cash_agent_code) = ?`
      )
      .get(code);
    return NextResponse.json({ order: order || null });
  }

  const pendingOrders = db
    .prepare(
      `SELECT o.*, u.name as buyer_name, u.kabupaten as buyer_kabupaten,
              s.name as store_name, s.phone_wa as store_phone_wa
       FROM orders o
       JOIN users u ON u.id = o.buyer_id
       JOIN stores s ON s.id = o.store_id
       WHERE o.payment_status = 'WAITING_AGENT_CASH'
       ORDER BY o.id DESC`
    )
    .all();

  return NextResponse.json({ pendingOrders });
}

export async function POST(req: Request) {
  const actor = await authorize('mitra');
  if (actor instanceof NextResponse) return actor;
  const mitraUserId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');
  const cashCode = (body.cash_agent_code || '').trim().toUpperCase();

  if (!cashCode) {
    return NextResponse.json({ error: 'Masukkan Kode Setor Tunai 8-digit.' }, { status: 400 });
  }

  try {
    const settled = withTransaction((db) => {
      const order = db
        .prepare(
          `SELECT o.*, u.name as buyer_name, s.name as store_name, s.phone_wa as store_phone_wa
           FROM orders o
           JOIN users u ON u.id = o.buyer_id
           JOIN stores s ON s.id = o.store_id
           WHERE upper(o.cash_agent_code) = ?`
        )
        .get(cashCode);

      if (!order) {
        throw new Error(`Kode Setor Tunai "${cashCode}" tidak ditemukan.`);
      }
      if (order.payment_status !== 'WAITING_AGENT_CASH') {
        throw new Error(`Kode "${cashCode}" sudah dilunasi sebelumnya.`);
      }

      const mitra = db.prepare(`SELECT * FROM users WHERE id = ?`).get(mitraUserId);
      const agentCommission = 2500;
      const netDepositDeduction = Math.max(0, order.grand_total - agentCommission);

      if (!mitra || mitra.nusapay_balance < netDepositDeduction) {
        throw new Error('Saldo Deposit Loket Mitra/BUMDes tidak cukup untuk meneruskan setoran tunai.');
      }

      db.prepare(`UPDATE users SET nusapay_balance = nusapay_balance - ? WHERE id = ?`).run(
        netDepositDeduction,
        mitraUserId
      );

      db.prepare(
        `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
         VALUES (?, 'DEBIT', ?, ?, ?)`
      ).run(
        mitraUserId,
        netDepositDeduction,
        `Loket Cash-In Pesanan ${order.order_code} (Komisi Agen +Rp 2.500)`,
        cashCode
      );

      const trackingNumber = `RESI-AGEN-${Date.now().toString().slice(-6)}`;
      db.prepare(
        `UPDATE orders
         SET payment_status = 'PAID',
             order_status = 'DIPROSES',
             paid_via_mitra_id = ?,
             tracking_number = ?
         WHERE id = ?`
      ).run(mitraUserId, trackingNumber, order.id);

      db.prepare(
        `INSERT INTO order_timelines (order_id, status_label, description)
         VALUES (?, ?, ?)`
      ).run(
        order.id,
        'Setoran Tunai Diterima di Loket Agen / BUMDes',
        `Uang tunai sebesar Rp ${order.grand_total.toLocaleString('id-ID')} diterima oleh ${mitra.name}. Pesanan resmi LUNAS & diteruskan ke UMKM!`
      );

      return {
        orderId: order.id,
        orderCode: order.order_code,
        cashCode,
        buyerName: order.buyer_name,
        storeId: order.store_id,
        storeName: order.store_name,
        storePhoneWa: order.store_phone_wa,
        amountCollected: order.grand_total,
        agentCommission,
      };
    });

    const db = getDb();
    await dispatchWhatsAppNotification(db, {
      storeId: settled.storeId,
      orderCode: settled.orderCode,
      recipientPhone: settled.storePhoneWa,
      recipientName: settled.storeName,
      eventType: 'CASH_IN_SETTLED',
      message: `*[NUSARAYA - SETOR TUNai AGEN LUNAS]* ✅\nPesanan *${settled.orderCode}* dari *${settled.buyerName}* sebesar *Rp ${settled.amountCollected.toLocaleString('id-ID')}* telah dibayar TUNAI melalui Loket Mitra Warung/BUMDes (Kode: ${settled.cashCode}). Silakan segera kemas pesanan!`,
    }).catch(() => console.error('cash_in_outbox_failed', { orderId: settled.orderId }));

    return NextResponse.json({ ok: true, settled });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Gagal konfirmasi setoran tunai' }, { status: 400 });
  }
}
