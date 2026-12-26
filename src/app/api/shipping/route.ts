import { NextResponse } from 'next/server';
import { failure } from '@/lib/access';
import { getSessionUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { calculateSmartShippingOptions, calculateVolumetricGram } from '@/lib/shipping';
import {
  asInt,
  asOptionalInt,
  asOptionalString,
  handleRouteError,
  isPlainObject,
} from '@/lib/validation';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const db = getDb();
  const userId = await getSessionUserId();
  const buyer = userId
    ? db.prepare(`SELECT kabupaten, province, island FROM users WHERE id = ?`).get(userId)
    : null;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const qty = asOptionalInt(body.qty, 'Jumlah barang', 1, { min: 1, max: 100000 });
    let storeKabupaten = asOptionalString(body.storeKabupaten, 'Kabupaten toko', {
      max: 120,
      fallback: 'Kab. Aceh Tengah',
    });
    let storeProvince = asOptionalString(body.storeProvince, 'Provinsi toko', {
      max: 120,
      fallback: 'Aceh',
    });
    let storeIsland = asOptionalString(body.storeIsland, 'Kepulauan toko', {
      max: 60,
      fallback: 'Sumatera',
    });
    let storeHubName = asOptionalString(body.storeHubName, 'Hub BUMDes', {
      max: 140,
      fallback: 'Hub BUMDes Kecamatan',
    });

    let actualWeight =
      asOptionalInt(body.weight_gram, 'Berat (gram)', 500, { min: 10, max: 500000 }) * qty;
    let volumetricWeight =
      calculateVolumetricGram(
        asOptionalInt(body.length_cm, 'Panjang (cm)', 20, { min: 1, max: 500 }),
        asOptionalInt(body.width_cm, 'Lebar (cm)', 15, { min: 1, max: 500 }),
        asOptionalInt(body.height_cm, 'Tinggi (cm)', 10, { min: 1, max: 500 })
      ) * qty;

    if (body.product_id !== undefined && body.product_id !== null) {
      const productId = asInt(body.product_id, 'ID produk', { min: 1 });
      const row = db
        .prepare(
          `SELECT p.weight_gram, p.length_cm, p.width_cm, p.height_cm, s.kabupaten, s.province, s.island, s.hub_name
           FROM products p JOIN stores s ON s.id = p.store_id WHERE p.id = ?`
        )
        .get(productId);
      if (!row) return failure('Produk tidak ditemukan.', 404);
      storeKabupaten = row.kabupaten;
      storeProvince = row.province;
      storeIsland = row.island;
      storeHubName = row.hub_name;
      actualWeight = row.weight_gram * qty;
      volumetricWeight =
        calculateVolumetricGram(row.length_cm, row.width_cm, row.height_cm) * qty;
    }

    const buyerKabupaten = asOptionalString(body.buyerKabupaten, 'Kabupaten tujuan', {
      max: 120,
      fallback: buyer?.kabupaten || 'Kab. Sleman',
    });
    const buyerProvince = asOptionalString(body.buyerProvince, 'Provinsi tujuan', {
      max: 120,
      fallback: buyer?.province || 'DI Yogyakarta',
    });
    const buyerIsland = asOptionalString(body.buyerIsland, 'Kepulauan tujuan', {
      max: 60,
      fallback: buyer?.island || 'Jawa',
    });

    const analysis = calculateSmartShippingOptions({
      buyerKabupaten,
      buyerProvince,
      buyerIsland,
      storeKabupaten,
      storeProvince,
      storeIsland,
      storeHubName,
      totalActualWeightGram: actualWeight,
      totalVolumetricWeightGram: volumetricWeight,
    });

    return NextResponse.json({ ok: true, analysis });
  } catch (err) {
    return handleRouteError(err, 'Gagal menghitung tarif pengiriman.', 'shipping_post_failed');
  }
}
