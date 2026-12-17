import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const db = getDb();
  const userId = await getSessionUserId();
  const { product_id } = await req.json();
  const pid = Number(product_id);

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
