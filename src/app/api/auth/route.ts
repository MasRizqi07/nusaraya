import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import {
  clearSessionCookie,
  getSessionUserId,
  hashPassword,
  setSessionCookie,
  verifyPassword,
} from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  const db = getDb();
  const userId = await getSessionUserId();
  const user = db
    .prepare(
      `SELECT id, name, email, role, phone_wa, kabupaten, province, island, address, nusapay_balance, nusa_coins, last_checkin_date
       FROM users WHERE id = ?`
    )
    .get(userId);

  const cartCountRow = db
    .prepare(`SELECT COALESCE(SUM(qty), 0) as cnt FROM cart_items WHERE user_id = ?`)
    .get(userId);

  const wishlistRows = db
    .prepare(`SELECT product_id FROM wishlist_items WHERE user_id = ?`)
    .all(userId);

  const claimedVouchers = db
    .prepare(
      `SELECT v.*, uv.is_used
       FROM user_vouchers uv
       JOIN vouchers v ON v.id = uv.voucher_id
       WHERE uv.user_id = ?`
    )
    .all(userId);

  const store = db.prepare(`SELECT * FROM stores WHERE owner_id = ?`).get(userId) || null;

  return NextResponse.json({
    user,
    cartCount: Number(cartCountRow?.cnt || 0),
    wishlistIds: wishlistRows.map((r: any) => r.product_id),
    claimedVouchers,
    store,
  });
}

export async function POST(req: Request) {
  const db = getDb();
  const body = await req.json();
  const action = body.action;

  if (action === 'switch_demo') {
    const roleMap: Record<string, number> = {
      buyer: 1,
      seller: 2,
      mitra: 3,
      admin: 4,
    };
    const targetId = roleMap[body.role] || 1;
    await setSessionCookie(targetId);
    const user = db
      .prepare(
        `SELECT id, name, email, role, phone_wa, kabupaten, province, island, address, nusapay_balance, nusa_coins FROM users WHERE id = ?`
      )
      .get(targetId);
    return NextResponse.json({ ok: true, user });
  }

  if (action === 'login') {
    const user = db.prepare(`SELECT * FROM users WHERE lower(email) = lower(?)`).get(body.email || '');
    if (!user || !verifyPassword(body.password || '', user.password_hash)) {
      return NextResponse.json({ error: 'Email atau password tidak sesuai.' }, { status: 401 });
    }
    await setSessionCookie(user.id);
    return NextResponse.json({ ok: true, user: { id: user.id, name: user.name, role: user.role } });
  }

  if (action === 'register') {
    const { name, email, password, role = 'buyer', kabupaten = 'Kab. Sleman', province = 'DI Yogyakarta', island = 'Jawa', phone_wa = '081200001111', storeName } = body;
    if (!name || !email || !password) {
      return NextResponse.json({ error: 'Nama, email, dan password wajib diisi.' }, { status: 400 });
    }
    const existing = db.prepare(`SELECT id FROM users WHERE lower(email) = lower(?)`).get(email);
    if (existing) {
      return NextResponse.json({ error: 'Email sudah terdaftar.' }, { status: 400 });
    }
    const res = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, phone_wa, kabupaten, province, island, address, nusapay_balance, nusa_coins)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1000000, 5000)`
      )
      .run(name, email, hashPassword(password), role, phone_wa, kabupaten, province, island, `${kabupaten}, ${province}`);
    const newUserId = Number(res.lastInsertRowid);

    if (role === 'seller') {
      const sName = storeName || `UMKM ${name} ${kabupaten}`;
      const slug = sName.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + newUserId;
      db.prepare(
        `INSERT INTO stores (owner_id, name, slug, badge, island, province, kabupaten, hub_name, phone_wa, description)
         VALUES (?, ?, ?, 'UMKM', ?, ?, ?, ?, ?, ?)`
      ).run(
        newUserId,
        sName,
        slug,
        island,
        province,
        kabupaten,
        `Hub BUMDes ${kabupaten}`,
        phone_wa,
        `Toko UMKM asli daerah ${kabupaten}, ${province}.`
      );
    }

    await setSessionCookie(newUserId);
    return NextResponse.json({ ok: true, userId: newUserId });
  }

  if (action === 'update_location') {
    const userId = await getSessionUserId();
    const { kabupaten, province, island, address } = body;
    db.prepare(
      `UPDATE users SET kabupaten = ?, province = ?, island = ?, address = COALESCE(?, address) WHERE id = ?`
    ).run(kabupaten, province, island, address || `${kabupaten}, ${province}`, userId);
    return NextResponse.json({ ok: true });
  }

  if (action === 'logout') {
    await clearSessionCookie();
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Action tidak dikenali' }, { status: 400 });
}
