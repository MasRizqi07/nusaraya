import { demoMode } from '@/lib/auth';
import { authorize, failure, validBody } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET() {
  const actor = await authorize('admin');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();

  const stores = db.prepare(`SELECT * FROM stores ORDER BY id ASC`).all();
  const vouchers = db.prepare(`SELECT * FROM vouchers ORDER BY id DESC`).all();

  const islandStats = db
    .prepare(
      `SELECT s.island,
              COUNT(DISTINCT s.id) as store_count,
              COUNT(p.id) as product_count,
              COALESCE(SUM(p.sold_count * p.price), 0) as estimated_gmv
       FROM stores s
       LEFT JOIN products p ON p.store_id = s.id
       GROUP BY s.island`
    )
    .all();

  const totals = {
    totalUsers: db.prepare(`SELECT COUNT(*) as c FROM users`).get().c,
    totalStores: stores.length,
    totalProducts: db.prepare(`SELECT COUNT(*) as c FROM products`).get().c,
    totalOrders: db.prepare(`SELECT COUNT(*) as c FROM orders`).get().c,
    totalPosReceipts: db.prepare(`SELECT COUNT(*) as c FROM pos_transactions`).get().c,
    totalJastipTrips: db.prepare(`SELECT COUNT(*) as c FROM jastip_trips`).get().c,
  };

  const demoShipments = demoMode ? db.prepare(
    `SELECT o.id, o.order_code, o.order_status, s.name AS store_name
     FROM orders o JOIN stores s ON s.id = o.store_id
     WHERE s.owner_id IS NULL AND o.buyer_id <> ?
       AND o.order_status IN ('DIPROSES', 'DIKEMAS_UMKM', 'DIJEMPUT_KURIR', 'DALAM_PENGIRIMAN')
     ORDER BY o.id LIMIT 20`
  ).all(actor.userId) : [];
  return NextResponse.json({ stores, vouchers, islandStats, totals, demoShipments });
}

export async function POST(req: Request) {
  const actor = await authorize('admin');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  if (body.action === 'certify_store') {
    db.prepare(
      `UPDATE stores
       SET badge = ?,
           cert_number = ?,
           cert_authority = ?,
           is_verified = 1,
           credit_score = MIN(850, credit_score + 25)
       WHERE id = ?`
    ).run(
      body.badge || 'Asli_Daerah',
      body.cert_number || `CERT-DINAS-${Date.now().toString().slice(-5)}`,
      body.cert_authority || 'Dinas Koperasi & UKM Daerah Setempat',
      Number(body.store_id)
    );
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Action admin tidak valid' }, { status: 400 });
}
