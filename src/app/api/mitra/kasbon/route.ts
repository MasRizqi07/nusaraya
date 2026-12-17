import { authorize, failure, validBody } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET() {
  const actor = await authorize('mitra');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const rows = db.prepare('SELECT * FROM warung_kasbon WHERE mitra_user_id = ? ORDER BY id DESC').all(userId);

  const totalUnpaid = rows
    .filter((r: any) => r.status === 'BELUM_LUNAS')
    .reduce((acc: number, r: any) => acc + r.amount, 0);
  const totalPaid = rows
    .filter((r: any) => r.status === 'LUNAS')
    .reduce((acc: number, r: any) => acc + r.amount, 0);

  return NextResponse.json({ kasbonList: rows, totalUnpaid, totalPaid });
}

export async function POST(req: Request) {
  const actor = await authorize('mitra');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  if (body.action === 'mark_paid') {
    db.prepare(`UPDATE warung_kasbon SET status = 'LUNAS' WHERE id = ? AND mitra_user_id = ?`).run(Number(body.id), userId);
    return NextResponse.json({ ok: true });
  }

  const customerName = (body.customer_name || '').trim();
  const amount = Number(body.amount || 0);
  if (!customerName || !Number.isSafeInteger(amount) || amount <= 0) {
    return NextResponse.json({ error: 'Nama pelanggan dan nominal kasbon wajib diisi.' }, { status: 400 });
  }

  db.prepare(
    `INSERT INTO warung_kasbon (mitra_user_id, customer_name, customer_phone, items_note, amount, due_date, status)
     VALUES (?, ?, ?, ?, ?, ?, 'BELUM_LUNAS')`
  ).run(
    userId,
    customerName,
    body.customer_phone || '081200009999',
    body.items_note || 'Belanja sembako warung',
    amount,
    body.due_date || 'Akhir Bulan Ini'
  );

  return NextResponse.json({ ok: true });
}
