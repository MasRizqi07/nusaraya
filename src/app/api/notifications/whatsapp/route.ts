import { authorize, failure, validBody } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { dispatchWhatsAppNotification } from '@/lib/whatsapp';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const requested = new URL(req.url).searchParams.get('store_id');
  if (requested && Number(requested) !== actor.storeId) return failure('Akses ditolak.', 403);
  const logs = db.prepare('SELECT * FROM whatsapp_logs WHERE store_id = ? ORDER BY id DESC LIMIT 25').all(actor.storeId);
  return NextResponse.json({ logs });
}

export async function POST(req: Request) {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  const store = db.prepare('SELECT name, phone_wa FROM stores WHERE id = ?').get(actor.storeId);
  const res = await dispatchWhatsAppNotification(db, {
    storeId: actor.storeId,
    orderCode: body.order_code || 'TEST-WA-UMKM',
    recipientPhone: store.phone_wa,
    recipientName: store.name,
    eventType: body.event_type || 'MANUAL_WA_ALERT',
    message:
      body.message ||
      '*[NUSARAYA WHATSAPP GATEWAY]* Pengujian koneksi notifikasi pesanan WhatsApp Business ke HP pedagang UMKM berhasil!',
  });

  return NextResponse.json({ ok: true, ...res });
}
