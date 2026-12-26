import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { demoMode } from '@/lib/auth';
import { getDb, withTransaction } from '@/lib/db';
import {
  AppError,
  asRequiredString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';
import { dispatchWhatsAppNotification } from '@/lib/whatsapp';

export const runtime = 'nodejs';

function maskCashCode(code: string | null): string {
  if (!code || code.length < 4) return '********';
  return `${code.slice(0, 2)}****${code.slice(-2)}`;
}

export async function GET(req: Request) {
  const actor = await authorize('mitra');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const code = (searchParams.get('code') || '').trim().toUpperCase();

  if (code) {
    if (!/^[A-Z0-9]{6,16}$/.test(code)) {
      return failure('Format kode setor tunai tidak valid.', 400);
    }
    const order = db
      .prepare(
        `SELECT o.id, o.order_code, o.grand_total, o.payment_status, o.cash_agent_code, o.created_at,
                u.name as buyer_name, u.kabupaten as buyer_kabupaten,
                s.name as store_name
         FROM orders o
         JOIN users u ON u.id = o.buyer_id
         JOIN stores s ON s.id = o.store_id
         WHERE o.cash_agent_code = ?`
      )
      .get(code);
    return privateJson({ order: order || null });
  }

  const rows = db
    .prepare(
      `SELECT o.id, o.order_code, o.grand_total, o.payment_status, o.cash_agent_code, o.created_at,
              u.name as buyer_name, u.kabupaten as buyer_kabupaten,
              s.name as store_name
       FROM orders o
       JOIN users u ON u.id = o.buyer_id
       JOIN stores s ON s.id = o.store_id
       WHERE o.payment_status = 'WAITING_AGENT_CASH'
       ORDER BY o.id DESC LIMIT 50`
    )
    .all() as Array<Record<string, unknown>>;

  const pendingOrders = rows.map((row) => ({
    ...row,
    // Outside demoMode, mask secret 8-digit cash codes in bulk list so agents must enter the customer's code.
    cash_agent_code: demoMode
      ? row.cash_agent_code
      : maskCashCode(String(row.cash_agent_code || '')),
    code_masked: !demoMode,
  }));

  return privateJson({ pendingOrders, demoMode });
}

export async function POST(req: Request) {
  const actor = await authorize('mitra');
  if (actor instanceof NextResponse) return actor;
  const mitraUserId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const cashCode = asRequiredString(body.cash_agent_code, 'Kode setor tunai', {
      min: 6,
      max: 16,
    }).toUpperCase();

    const settled = withTransaction((db) => {
      const order = db
        .prepare(
          `SELECT o.*, u.name as buyer_name, s.name as store_name, s.phone_wa as store_phone_wa
           FROM orders o
           JOIN users u ON u.id = o.buyer_id
           JOIN stores s ON s.id = o.store_id
           WHERE o.cash_agent_code = ?`
        )
        .get(cashCode);

      if (!order) {
        throw new AppError(`Kode setor tunai "${cashCode}" tidak ditemukan.`, 404);
      }
      if (order.payment_status !== 'WAITING_AGENT_CASH') {
        throw new AppError(`Kode "${cashCode}" sudah dilunasi sebelumnya.`, 400);
      }

      const mitra = db.prepare(`SELECT * FROM users WHERE id = ?`).get(mitraUserId);
      const agentCommission = Math.min(2500, Math.floor(order.grand_total * 0.25));
      const netDepositDeduction = Math.max(0, order.grand_total - agentCommission);

      if (!mitra || mitra.nusapay_balance < netDepositDeduction) {
        throw new AppError(
          'Saldo deposit Loket Mitra / BUMDes tidak cukup untuk meneruskan setoran tunai.',
          400
        );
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
        `Loket Cash-In Pesanan ${order.order_code} (Komisi Agen +Rp ${agentCommission.toLocaleString('id-ID')})`,
        cashCode
      );

      const trackingNumber = `RESI-AGEN-${randomBytes(3).toString('hex').toUpperCase()}`;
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
        `Uang tunai sebesar Rp ${order.grand_total.toLocaleString('id-ID')} diterima oleh ${mitra.name}. Pesanan berstatus lunas dan diteruskan ke UMKM.`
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
      message: `*[NUSARAYA - SETOR TUNAI AGEN LUNAS]*\nPesanan *${settled.orderCode}* dari *${settled.buyerName}* sebesar *Rp ${settled.amountCollected.toLocaleString('id-ID')}* telah dibayar tunai melalui Loket Mitra Warung / BUMDes (Kode: ${settled.cashCode}). Silakan kemas pesanan.`,
    }).catch(() => console.error('cash_in_outbox_failed', { orderId: settled.orderId }));

    return privateJson({ ok: true, settled });
  } catch (err) {
    return handleRouteError(
      err,
      'Gagal mengonfirmasi setoran tunai.',
      'cash_in_post_failed'
    );
  }
}
