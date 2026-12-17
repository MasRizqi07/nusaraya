import { authorize, failure, validBody } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');
  const pid = Number(body.product_id);

  if (!db.prepare('SELECT id FROM products WHERE id = ?').get(pid)) return failure('Produk tidak ditemukan.', 404);
  const existing = db
    .prepare(`SELECT id FROM wishlist_items WHERE user_id = ? AND product_id = ?`)
    .get(userId, pid);

  if (existing) {
    db.prepare(`DELETE FROM wishlist_items WHERE id = ?`).run(existing.id);
    return NextResponse.json({ ok: true, wished: false });
  } else {
    db.prepare(`INSERT INTO wishlist_items (user_id, product_id) VALUES (?, ?)`).run(userId, pid);
    return NextResponse.json({ ok: true, wished: true });
  }
}
