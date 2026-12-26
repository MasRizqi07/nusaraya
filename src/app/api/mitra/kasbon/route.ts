import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { getDb } from '@/lib/db';
import {
  asInt,
  asOptionalString,
  asRequiredString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

export async function GET() {
  const actor = await authorize('mitra');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM warung_kasbon WHERE mitra_user_id = ? ORDER BY id DESC LIMIT 100')
    .all(actor.userId) as Array<{ status: string; amount: number }>;

  const totalUnpaid = rows
    .filter((r) => r.status === 'BELUM_LUNAS')
    .reduce((acc, r) => acc + r.amount, 0);
  const totalPaid = rows
    .filter((r) => r.status === 'LUNAS')
    .reduce((acc, r) => acc + r.amount, 0);

  return privateJson({ kasbonList: rows, totalUnpaid, totalPaid });
}

export async function POST(req: Request) {
  const actor = await authorize('mitra');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    if (body.action === 'mark_paid') {
      const kasbonId = asInt(body.id, 'ID kasbon', { min: 1 });
      const res = db
        .prepare(`UPDATE warung_kasbon SET status = 'LUNAS' WHERE id = ? AND mitra_user_id = ?`)
        .run(kasbonId, userId);
      if (!res.changes) return failure('Catatan kasbon tidak ditemukan.', 404);
      return privateJson({ ok: true });
    }

    const customerName = asRequiredString(body.customer_name, 'Nama pelanggan', {
      min: 2,
      max: 120,
    });
    const amount = asInt(body.amount, 'Nominal kasbon', { min: 500, max: 50000000 });
    const customerPhone = asOptionalString(body.customer_phone, 'Nomor telepon', {
      max: 30,
      fallback: '081200009999',
    });
    const itemsNote = asOptionalString(body.items_note, 'Catatan belanja', {
      max: 300,
      fallback: 'Belanja sembako warung',
    });
    const dueDate = asOptionalString(body.due_date, 'Jatuh tempo', {
      max: 60,
      fallback: 'Akhir Bulan Ini',
    });

    db.prepare(
      `INSERT INTO warung_kasbon (mitra_user_id, customer_name, customer_phone, items_note, amount, due_date, status)
       VALUES (?, ?, ?, ?, ?, ?, 'BELUM_LUNAS')`
    ).run(userId, customerName, customerPhone, itemsNote, amount, dueDate);

    return privateJson({ ok: true });
  } catch (err) {
    return handleRouteError(err, 'Gagal memperbarui buku kasbon.', 'kasbon_post_failed');
  }
}
