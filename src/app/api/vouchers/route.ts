import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  const db = getDb();
  const userId = await getSessionUserId();
  const vouchers = db.prepare(`SELECT * FROM vouchers ORDER BY id ASC`).all();
  const claimed = db
    .prepare(`SELECT voucher_id, is_used FROM user_vouchers WHERE user_id = ?`)
    .all(userId);
  const claimedMap = new Map<number, number>();
  for (const c of claimed) claimedMap.set(c.voucher_id, c.is_used);

  return NextResponse.json({
    vouchers: vouchers.map((v: any) => ({
      ...v,
      is_claimed: claimedMap.has(v.id),
      is_used: claimedMap.get(v.id) === 1,
    })),
  });
}

export async function POST(req: Request) {
  const db = getDb();
  const userId = await getSessionUserId();
  const body = await req.json();

  if (body.action === 'create') {
    const code = (body.code || '').trim().toUpperCase();
    if (!code || !body.title) {
      return NextResponse.json({ error: 'Kode dan judul voucher wajib diisi' }, { status: 400 });
    }
    db.prepare(
      `INSERT INTO vouchers (code, title, discount_type, discount_value, max_discount, min_purchase, quota, badge_text)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      code,
      body.title,
      body.discount_type || 'FIXED',
      Number(body.discount_value || 20000),
      Number(body.max_discount || 20000),
      Number(body.min_purchase || 50000),
      Number(body.quota || 100),
      body.badge_text || 'PROMO BARU'
    );
    return NextResponse.json({ ok: true });
  }

  const voucherId = Number(body.voucher_id);
  db.prepare(
    `INSERT OR IGNORE INTO user_vouchers (user_id, voucher_id, is_used) VALUES (?, ?, 0)`
  ).run(userId, voucherId);

  return NextResponse.json({ ok: true });
}
