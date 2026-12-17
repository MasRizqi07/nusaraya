import { failure, validBody } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { calculateSmartShippingOptions, calculateVolumetricGram } from '@/lib/shipping';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const db = getDb();
  const userId = await getSessionUserId();
  const buyer = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  const qty = body.qty ?? 1;
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > 100000) return failure('Jumlah tidak valid.');
  let storeKabupaten = body.storeKabupaten || 'Kab. Aceh Tengah';
  let storeProvince = body.storeProvince || 'Aceh';
  let storeIsland = body.storeIsland || 'Sumatera';
  let storeHubName = body.storeHubName || 'Hub BUMDes Kecamatan';
  let actualWeight = Number(body.weight_gram || 500) * qty;
  let volumetricWeight =
    calculateVolumetricGram(
      Number(body.length_cm || 20),
      Number(body.width_cm || 15),
      Number(body.height_cm || 10)
    ) * qty;

  if (body.product_id) {
    const row = db
      .prepare(
        `SELECT p.*, s.kabupaten, s.province, s.island, s.hub_name
         FROM products p JOIN stores s ON s.id = p.store_id WHERE p.id = ?`
      )
      .get(Number(body.product_id));
    if (!row) return failure('Produk tidak ditemukan.', 404);
    storeKabupaten = row.kabupaten;
    storeProvince = row.province;
    storeIsland = row.island;
    storeHubName = row.hub_name;
    actualWeight = row.weight_gram * qty;
    volumetricWeight =
      calculateVolumetricGram(row.length_cm, row.width_cm, row.height_cm) * qty;
  }

  const analysis = calculateSmartShippingOptions({
    buyerKabupaten: body.buyerKabupaten || buyer?.kabupaten || 'Kab. Sleman',
    buyerProvince: body.buyerProvince || buyer?.province || 'DI Yogyakarta',
    buyerIsland: body.buyerIsland || buyer?.island || 'Jawa',
    storeKabupaten,
    storeProvince,
    storeIsland,
    storeHubName,
    totalActualWeightGram: actualWeight,
    totalVolumetricWeightGram: volumetricWeight,
  });

  return NextResponse.json({ ok: true, analysis });
}
