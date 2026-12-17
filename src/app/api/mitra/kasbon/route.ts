import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  const db = getDb();
  const userId = await getSessionUserId();
  const targetUserId = userId === 3 ? 3 : userId;
  let rows = db
    .prepare(`SELECT * FROM warung_kasbon WHERE mitra_user_id = ? ORDER BY id DESC`)
    .all(targetUserId);
  if (!rows.length && targetUserId !== 3) {
    rows = db.prepare(`SELECT * FROM warung_kasbon WHERE mitra_user_id = 3 ORDER BY id DESC`).all();
  }

  const totalUnpaid = rows
    .filter((r: any) => r.status === 'BELUM_LUNAS')
    .reduce((acc: number, r: any) => acc + r.amount, 0);
  const totalPaid = rows
    .filter((r: any) => r.status === 'LUNAS')
    .reduce((acc: number, r: any) => acc + r.amount, 0);

  return NextResponse.json({ kasbonList: rows, totalUnpaid, totalPaid });
}

export async function POST(req: Request) {
  const db = getDb();
  const userId = await getSessionUserId();
  const body = await req.json();

  if (body.action === 'mark_paid') {
    db.prepare(`UPDATE warung_kasbon SET status = 'LUNAS' WHERE id = ?`).run(Number(body.id));
    return NextResponse.json({ ok: true });
  }

  const customerName = (body.customer_name || '').trim();
  const amount = Number(body.amount || 0);
  if (!customerName || amount <= 0) {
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
