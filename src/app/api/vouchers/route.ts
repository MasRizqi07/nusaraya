import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { getSessionUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import {
  asEnum,
  asInt,
  asOptionalInt,
  asOptionalString,
  asRequiredString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

export async function GET() {
  const db = getDb();
  const userId = await getSessionUserId();
  const vouchers = db.prepare(`SELECT * FROM vouchers ORDER BY id ASC LIMIT 60`).all();
  const claimed = userId
    ? db
        .prepare(`SELECT voucher_id, is_used FROM user_vouchers WHERE user_id = ?`)
        .all(userId)
    : [];
  const claimedMap = new Map<number, number>();
  for (const c of claimed) claimedMap.set(c.voucher_id, c.is_used);

  return privateJson({
    vouchers: vouchers.map((v: { id: number } & Record<string, unknown>) => ({
      ...v,
      is_claimed: claimedMap.has(v.id),
      is_used: claimedMap.get(v.id) === 1,
    })),
  });
}

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    if (body.action === 'create') {
      if (actor.role !== 'admin') return failure('Akses ditolak.', 403);
      const code = asRequiredString(body.code, 'Kode voucher', { min: 3, max: 32 }).toUpperCase();
      const title = asRequiredString(body.title, 'Judul voucher', { min: 3, max: 140 });
      const discountType = asEnum(
        body.discount_type,
        ['FIXED', 'PERCENT', 'SHIPPING'] as const,
        'Tipe diskon',
        'FIXED'
      );
      const discountValue = asOptionalInt(body.discount_value, 'Nilai diskon', 20000, {
        min: 1,
        max: discountType === 'PERCENT' ? 100 : 10000000,
      });
      const maxDiscount = asOptionalInt(body.max_discount, 'Diskon maksimal', 20000, {
        min: 1,
        max: 10000000,
      });
      const minPurchase = asOptionalInt(body.min_purchase, 'Minimum belanja', 50000, {
        min: 0,
        max: 100000000,
      });
      const quota = asOptionalInt(body.quota, 'Kuota voucher', 100, { min: 1, max: 1000000 });
      const badgeText = asOptionalString(body.badge_text, 'Label voucher', {
        max: 40,
        fallback: 'PROMO BARU',
      });

      const inserted = db
        .prepare(
          `INSERT INTO vouchers (code, title, discount_type, discount_value, max_discount, min_purchase, quota, badge_text)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(code) DO NOTHING`
        )
        .run(
          code,
          title,
          discountType,
          discountValue,
          maxDiscount,
          minPurchase,
          quota,
          badgeText
        );
      if (!inserted.changes) return failure('Kode voucher sudah ada.', 409);
      return privateJson({ ok: true });
    }

    const voucherId = asInt(body.voucher_id, 'ID voucher', { min: 1 });
    if (!db.prepare('SELECT id FROM vouchers WHERE id = ? AND quota > 0').get(voucherId)) {
      return failure('Voucher tidak tersedia atau kuota habis.', 409);
    }
    db.prepare(
      `INSERT OR IGNORE INTO user_vouchers (user_id, voucher_id, is_used) VALUES (?, ?, 0)`
    ).run(userId, voucherId);

    return privateJson({ ok: true });
  } catch (err) {
    return handleRouteError(err, 'Permintaan voucher gagal diproses.', 'vouchers_post_failed');
  }
}
