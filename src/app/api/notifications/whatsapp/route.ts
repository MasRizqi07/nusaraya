import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { getDb } from '@/lib/db';
import {
  asOptionalString,
  checkRateLimit,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';
import { dispatchWhatsAppNotification } from '@/lib/whatsapp';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const requested = new URL(req.url).searchParams.get('store_id');
  if (requested && Number(requested) !== actor.storeId) {
    return failure('Akses ditolak.', 403);
  }
  const logs = db
    .prepare('SELECT * FROM whatsapp_logs WHERE store_id = ? ORDER BY id DESC LIMIT 25')
    .all(actor.storeId);
  return privateJson({ logs });
}

export async function POST(req: Request) {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  if (!checkRateLimit(`wa:seller:${actor.storeId}`, 15, 60_000)) {
    return failure('Terlalu banyak pengiriman notifikasi WhatsApp. Tunggu satu menit.', 429);
  }

  const db = getDb();
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const store = db
      .prepare('SELECT name, phone_wa FROM stores WHERE id = ?')
      .get(actor.storeId);
    if (!store) return failure('Toko tidak ditemukan.', 404);

    const orderCode = asOptionalString(body.order_code, 'Kode pesanan', {
      max: 80,
      fallback: 'TEST-WA-UMKM',
    });
    const eventType = asOptionalString(body.event_type, 'Jenis notifikasi', {
      max: 60,
      fallback: 'MANUAL_WA_ALERT',
    });
    const message = asOptionalString(body.message, 'Isi pesan WhatsApp', {
      max: 1500,
      fallback:
        '*[NUSARAYA WHATSAPP GATEWAY]* Pengujian koneksi notifikasi pesanan WhatsApp Business ke HP pedagang UMKM berhasil.',
    });

    const res = await dispatchWhatsAppNotification(db, {
      storeId: actor.storeId,
      orderCode,
      recipientPhone: store.phone_wa,
      recipientName: store.name,
      eventType,
      message,
    });

    return privateJson({ ok: true, ...res });
  } catch (err) {
    return handleRouteError(err, 'Gagal mengirim notifikasi WhatsApp.', 'wa_post_failed');
  }
}
