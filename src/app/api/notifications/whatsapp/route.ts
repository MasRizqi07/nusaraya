import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { dispatchWhatsAppNotification } from '@/lib/whatsapp';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const storeId = searchParams.get('store_id');

  const logs = storeId
    ? db
        .prepare(`SELECT * FROM whatsapp_logs WHERE store_id = ? ORDER BY id DESC LIMIT 25`)
        .all(Number(storeId))
    : db.prepare(`SELECT * FROM whatsapp_logs ORDER BY id DESC LIMIT 25`).all();

  return NextResponse.json({ logs });
}

export async function POST(req: Request) {
  const db = getDb();
  const body = await req.json();

  const res = await dispatchWhatsAppNotification(db, {
    storeId: body.store_id ? Number(body.store_id) : 1,
    orderCode: body.order_code || 'TEST-WA-UMKM',
    recipientPhone: body.recipient_phone || '081360004512',
    recipientName: body.recipient_name || 'Koperasi UMKM Daerah',
    eventType: body.event_type || 'MANUAL_WA_ALERT',
    message:
      body.message ||
      '*[NUSARAYA WHATSAPP GATEWAY]* Pengujian koneksi notifikasi pesanan WhatsApp Business ke HP pedagang UMKM berhasil!',
  });

  return NextResponse.json({ ok: true, ...res });
}
