import { authorize, failure, validBody } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const { searchParams } = new URL(req.url);
  const storeId = Number(searchParams.get('store_id') || 1);

  const store = db.prepare(`SELECT * FROM stores WHERE id = ?`).get(storeId);
  const messages = db
    .prepare(
      `SELECT * FROM chat_messages WHERE user_id = ? AND store_id = ? ORDER BY id ASC`
    )
    .all(userId, storeId);

  return NextResponse.json({ store, messages });
}

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  const storeId = Number(body.store_id || 1);
  const msg = (body.message || '').trim();
  if (!msg) return NextResponse.json({ error: 'Pesan kosong' }, { status: 400 });

  const store = db.prepare(`SELECT * FROM stores WHERE id = ?`).get(storeId);

  db.prepare(
    `INSERT INTO chat_messages (user_id, store_id, sender_role, sender_name, message)
     VALUES (?, ?, 'buyer', ?, ?)`
  ).run(userId, storeId, user?.name || 'Pembeli', msg);

  // Smart contextual regional seller reply
  const lower = msg.toLowerCase();
  let reply = `Halo Kak ${user?.name?.split(' ')[0] || ''}! Terima kasih telah menghubungi ${store?.name} (${store?.kabupaten}). Produk kami 100% asli daerah & siap dikirim via ${store?.hub_name} atau Kurir Lokal.`;
  if (lower.includes('grosir') || lower.includes('banyak') || lower.includes('warung')) {
    reply = `Siap Kak! Untuk pembelian partai/warung, sistem keranjang NusaRaya otomatis menurunkan harga ke Tier Grosir begitu jumlah barang mencapai batas minimal grosir ya.`;
  } else if (lower.includes('ongkir') || lower.includes('kargo') || lower.includes('kurir')) {
    reply = `Untuk ongkir paling hemat, Kakak bisa pilih opsi "Titik Kumpul Kolektif (${store?.hub_name})" hemat 40%, atau Ojek Desa jika masih satu kabupaten, maupun Kargo JTR jika >= 5 kg!`;
  } else if (lower.includes('asli') || lower.includes('sertifikat')) {
    reply = `Dijamin 100% Asli Daerah Kak! Toko kami terdaftar resmi di ${store?.cert_authority || 'Dinas Koperasi & UMKM Daerah'} (No: ${store?.cert_number || 'Terverifikasi'}).`;
  }

  db.prepare(
    `INSERT INTO chat_messages (user_id, store_id, sender_role, sender_name, message)
     VALUES (?, ?, 'seller', ?, ?)`
  ).run(userId, storeId, store?.name || 'Penjual UMKM', reply);

  return NextResponse.json({ ok: true });
}
