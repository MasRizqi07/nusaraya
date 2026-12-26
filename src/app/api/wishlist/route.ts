import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { withTransaction } from '@/lib/db';
import {
  AppError,
  asInt,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const pid = asInt(body.product_id, 'ID produk', { min: 1 });

    const wished = withTransaction((db) => {
      if (!db.prepare('SELECT id FROM products WHERE id = ?').get(pid)) {
        throw new AppError('Produk tidak ditemukan.', 404);
      }
      const deleted = db
        .prepare(`DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?`)
        .run(userId, pid);
      if (deleted.changes > 0) return false;
      db.prepare(
        `INSERT OR IGNORE INTO wishlist_items (user_id, product_id) VALUES (?, ?)`
      ).run(userId, pid);
      return true;
    });

    return privateJson({ ok: true, wished });
  } catch (err) {
    return handleRouteError(err, 'Gagal memperbarui daftar favorit.', 'wishlist_post_failed');
  }
}
