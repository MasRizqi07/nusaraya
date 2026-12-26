import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { demoMode } from '@/lib/auth';
import { getDb } from '@/lib/db';
import {
  asEnum,
  asInt,
  asOptionalString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

const ALLOWED_BADGES = ['UMKM', 'Koperasi', 'Asli_Daerah', 'BUMDes'] as const;

export async function GET() {
  const actor = await authorize('admin');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();

  const stores = db.prepare(`SELECT * FROM stores ORDER BY id ASC LIMIT 100`).all();
  const vouchers = db.prepare(`SELECT * FROM vouchers ORDER BY id DESC LIMIT 100`).all();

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
    totalStores: db.prepare(`SELECT COUNT(*) as c FROM stores`).get().c,
    totalProducts: db.prepare(`SELECT COUNT(*) as c FROM products`).get().c,
    totalOrders: db.prepare(`SELECT COUNT(*) as c FROM orders`).get().c,
    totalPosReceipts: db.prepare(`SELECT COUNT(*) as c FROM pos_transactions`).get().c,
    totalJastipTrips: db.prepare(`SELECT COUNT(*) as c FROM jastip_trips`).get().c,
  };

  const demoShipments = demoMode
    ? db
        .prepare(
          `SELECT o.id, o.order_code, o.order_status, s.name AS store_name
           FROM orders o JOIN stores s ON s.id = o.store_id
           WHERE s.owner_id IS NULL AND o.buyer_id <> ?
             AND o.order_status IN ('DIPROSES', 'DIKEMAS_UMKM', 'DIJEMPUT_KURIR', 'DALAM_PENGIRIMAN')
           ORDER BY o.id LIMIT 20`
        )
        .all(actor.userId)
    : [];

  return privateJson({ stores, vouchers, islandStats, totals, demoShipments, demoMode });
}

export async function POST(req: Request) {
  const actor = await authorize('admin');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    if (body.action === 'certify_store') {
      const storeId = asInt(body.store_id, 'ID toko', { min: 1 });
      const badge = asEnum(body.badge, ALLOWED_BADGES, 'Status lencana toko', 'Asli_Daerah');
      const certNumber = asOptionalString(body.cert_number, 'Nomor sertifikat', {
        max: 80,
        fallback: `CERT-DINAS-${randomBytes(3).toString('hex').toUpperCase()}`,
      });
      const certAuthority = asOptionalString(body.cert_authority, 'Instansi penerbit', {
        max: 160,
        fallback: 'Dinas Koperasi & UKM Daerah Setempat',
      });

      const store = db
        .prepare(`SELECT id, cert_number FROM stores WHERE id = ?`)
        .get(storeId);
      if (!store) return failure('Toko tidak ditemukan.', 404);

      // Award +25 credit score only on first certification so repeat submissions are idempotent.
      const isFirstCertification = !store.cert_number || !String(store.cert_number).trim();
      db.prepare(
        `UPDATE stores
         SET badge = ?,
             cert_number = ?,
             cert_authority = ?,
             is_verified = 1,
             credit_score = CASE WHEN ? = 1 THEN MIN(850, credit_score + 25) ELSE credit_score END
         WHERE id = ?`
      ).run(badge, certNumber, certAuthority, isFirstCertification ? 1 : 0, storeId);

      return privateJson({ ok: true, firstCertification: isFirstCertification });
    }

    return failure('Aksi admin tidak dikenali.', 400);
  } catch (err) {
    return handleRouteError(err, 'Permintaan admin gagal diproses.', 'admin_post_failed');
  }
}
