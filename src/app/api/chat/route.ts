import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { getDb } from '@/lib/db';
import {
  asInt,
  asRequiredString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const { searchParams } = new URL(req.url);
  const rawStoreId = searchParams.get('store_id') || '1';
  if (!/^[1-9]\d*$/.test(rawStoreId)) {
    return failure('ID toko tidak valid.', 400);
  }
  const storeId = Number(rawStoreId);

  const store = db
    .prepare(
      `SELECT id, name, slug, badge, cert_number, cert_authority, island, province, kabupaten, hub_name, rating, is_verified
       FROM stores WHERE id = ?`
    )
    .get(storeId);
  if (!store) return failure('Toko tidak ditemukan.', 404);

  const messages = db
    .prepare(
      `SELECT * FROM chat_messages WHERE user_id = ? AND store_id = ? ORDER BY id DESC LIMIT 100`
    )
    .all(userId, storeId)
    .reverse();

  return privateJson({ store, messages });
}

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const storeId = asInt(body.store_id ?? 1, 'ID toko', { min: 1 });
    const msg = asRequiredString(body.message, 'Pesan', { min: 1, max: 1000 });

    const store = db
      .prepare(
        `SELECT id, name, kabupaten, hub_name, cert_authority, cert_number FROM stores WHERE id = ?`
      )
      .get(storeId);
    if (!store) return failure('Toko tidak ditemukan.', 404);

    const user = db.prepare(`SELECT name FROM users WHERE id = ?`).get(userId);
    const firstName = user?.name ? String(user.name).split(' ')[0] : '';

    db.prepare(
      `INSERT INTO chat_messages (user_id, store_id, sender_role, sender_name, message)
       VALUES (?, ?, 'buyer', ?, ?)`
    ).run(userId, storeId, user?.name || 'Pembeli', msg);

    const lower = msg.toLowerCase();
    let reply = `[Balasan Otomatis Simulasi] Halo${firstName ? ` ${firstName}` : ''}. Terima kasih telah menghubungi ${store.name} (${store.kabupaten}). Pengiriman tersedia melalui ${store.hub_name} atau kurir lokal.`;
    if (lower.includes('grosir') || lower.includes('banyak') || lower.includes('warung')) {
      reply = `[Balasan Otomatis Simulasi] Untuk pembelian grosir warung, keranjang NusaRaya otomatis menerapkan harga grosir bertingkat saat jumlah barang mencapai batas minimal.`;
    } else if (lower.includes('ongkir') || lower.includes('kargo') || lower.includes('kurir')) {
      reply = `[Balasan Otomatis Simulasi] Anda dapat memilih konsolidasi ${store.hub_name}, Ojek Desa untuk satu kabupaten, atau Kargo untuk berat di atas 5 kg saat checkout.`;
    } else if (lower.includes('asli') || lower.includes('sertifikat')) {
      reply = `[Balasan Otomatis Simulasi] Toko ini tercatat pada ${store.cert_authority || 'program UMKM Daerah'} (${store.cert_number || 'status verifikasi demo'}).`;
    }

    db.prepare(
      `INSERT INTO chat_messages (user_id, store_id, sender_role, sender_name, message)
       VALUES (?, ?, 'seller', ?, ?)`
    ).run(userId, storeId, `${store.name} (Simulasi)`, reply);

    return privateJson({ ok: true });
  } catch (err) {
    return handleRouteError(err, 'Gagal mengirim pesan chat.', 'chat_post_failed');
  }
}
