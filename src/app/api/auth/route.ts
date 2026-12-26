import { hashPassword, verifyPassword } from '@/lib/password';
import { failure } from '@/lib/access';
import { getDb, withTransaction } from '@/lib/db';
import {
  clearSessionCookie,
  demoMode,
  getSessionUserId,
  setSessionCookie,
} from '@/lib/auth';
import {
  asEnum,
  asOptionalString,
  asRequiredString,
  checkRateLimit,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

const DEMO_ROLES = ['buyer', 'seller', 'mitra', 'admin'] as const;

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

  const store =
    db
      .prepare(
        `SELECT id, owner_id, name, slug, badge, cert_number, cert_authority, island, province, kabupaten, hub_name, phone_wa, description, rating, is_verified
         FROM stores WHERE owner_id = ?`
      )
      .get(userId) || null;

  return privateJson({
    demoMode,
    user: user ?? null,
    cartCount: Number(cartCountRow?.cnt || 0),
    wishlistIds: wishlistRows.map((r: { product_id: number }) => r.product_id),
    claimedVouchers,
    store,
  });
}

export async function POST(req: Request) {
  const db = getDb();
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  const action = body.action;
  const clientIp =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';

  try {
    if (action === 'switch_demo') {
      if (!demoMode) return failure('Mode demo tidak aktif.', 403);
      const role = asEnum(body.role, DEMO_ROLES, 'Peran demo');
      const roleMap: Record<(typeof DEMO_ROLES)[number], number> = {
        buyer: 1,
        seller: 2,
        mitra: 3,
        admin: 4,
      };
      const targetId = roleMap[role];
      await setSessionCookie(targetId);
      const user = db
        .prepare(
          `SELECT id, name, email, role, phone_wa, kabupaten, province, island, address, nusapay_balance, nusa_coins FROM users WHERE id = ?`
        )
        .get(targetId);
      return privateJson({ ok: true, user });
    }

    if (action === 'login') {
      if (!checkRateLimit(`auth:login:${clientIp}`, 30, 60_000)) {
        return failure('Terlalu banyak percobaan masuk. Coba lagi sebentar.', 429);
      }
      const email = asRequiredString(body.email, 'Email', { min: 5, max: 254 }).toLowerCase();
      const password = asRequiredString(body.password, 'Kata sandi', { min: 1, max: 256 });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return failure('Periksa format email dan kata sandi.');
      }

      const user = db
        .prepare(`SELECT id, name, role, password_hash FROM users WHERE lower(email) = ?`)
        .get(email);
      const passwordOk = await verifyPassword(password, user?.password_hash ?? null);
      if (!user || (!demoMode && user.id <= 4) || !passwordOk) {
        return failure('Email atau kata sandi tidak sesuai.', 401);
      }
      await setSessionCookie(user.id);
      return privateJson({
        ok: true,
        user: { id: user.id, name: user.name, role: user.role },
      });
    }

    if (action === 'register') {
      if (!checkRateLimit(`auth:register:${clientIp}`, 20, 60_000)) {
        return failure('Terlalu banyak permintaan pendaftaran. Coba lagi sebentar.', 429);
      }
      const email = asRequiredString(body.email, 'Email', { min: 5, max: 254 }).toLowerCase();
      const password = asRequiredString(body.password, 'Kata sandi', { min: 8, max: 256 });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return failure('Periksa format email Anda.');
      }
      const name = asRequiredString(body.name, 'Nama lengkap', { min: 2, max: 120 });
      const role = asOptionalString(body.role, 'Peran', { max: 20, fallback: 'buyer' });
      if (!['buyer', 'seller'].includes(role) && !(demoMode && role === 'mitra')) {
        return failure('Peran akun tidak tersedia untuk pendaftaran mandiri.', 403);
      }
      const kabupaten = asOptionalString(body.kabupaten, 'Kabupaten/Kota', {
        max: 120,
        fallback: 'Kab. Sleman',
      });
      const province = asOptionalString(body.province, 'Provinsi', {
        max: 120,
        fallback: 'DI Yogyakarta',
      });
      const island = asOptionalString(body.island, 'Kepulauan', {
        max: 60,
        fallback: 'Jawa',
      });
      const phoneWa = asOptionalString(body.phone_wa, 'Nomor WhatsApp', {
        max: 30,
        fallback: '081200001111',
      });
      const storeName = asOptionalString(body.storeName, 'Nama toko', { max: 140 });

      const passwordHash = await hashPassword(password);
      const initialBalance = demoMode ? 1000000 : 0;
      const initialCoins = demoMode ? 5000 : 0;

      const newUserId = withTransaction((tx) => {
        const existing = tx
          .prepare(`SELECT id FROM users WHERE lower(email) = ?`)
          .get(email);
        if (existing) return null;

        const res = tx
          .prepare(
            `INSERT INTO users (name, email, password_hash, role, phone_wa, kabupaten, province, island, address, nusapay_balance, nusa_coins)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            name,
            email,
            passwordHash,
            role,
            phoneWa,
            kabupaten,
            province,
            island,
            `${kabupaten}, ${province}`,
            initialBalance,
            initialCoins
          );
        const createdId = Number(res.lastInsertRowid);

        if (role === 'seller') {
          const sName = storeName || `UMKM ${name} ${kabupaten}`;
          const slugBase =
            sName
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/(^-|-$)/g, '') || 'toko';
          const slug = `${slugBase}-${createdId}`;
          tx.prepare(
            `INSERT INTO stores (owner_id, name, slug, badge, island, province, kabupaten, hub_name, phone_wa, description)
             VALUES (?, ?, ?, 'UMKM', ?, ?, ?, ?, ?, ?)`
          ).run(
            createdId,
            sName,
            slug,
            island,
            province,
            kabupaten,
            `Hub BUMDes ${kabupaten}`,
            phoneWa,
            `Toko UMKM asli daerah ${kabupaten}, ${province}.`
          );
        }
        return createdId;
      });
      if (!newUserId) return failure('Email sudah terdaftar.', 409);

      await setSessionCookie(newUserId);
      return privateJson({ ok: true, userId: newUserId });
    }

    if (action === 'update_location') {
      const userId = await getSessionUserId();
      if (!userId) return failure('Masuk terlebih dahulu untuk mengubah lokasi.', 401);
      const kabupaten = asRequiredString(body.kabupaten, 'Kabupaten/Kota', { max: 120 });
      const province = asRequiredString(body.province, 'Provinsi', { max: 120 });
      const island = asRequiredString(body.island, 'Kepulauan', { max: 60 });
      const address = asOptionalString(body.address, 'Alamat', {
        max: 400,
        fallback: `${kabupaten}, ${province}`,
      });
      db.prepare(
        `UPDATE users SET kabupaten = ?, province = ?, island = ?, address = ? WHERE id = ?`
      ).run(kabupaten, province, island, address, userId);
      return privateJson({ ok: true });
    }

    if (action === 'logout') {
      await clearSessionCookie();
      return privateJson({ ok: true });
    }

    return failure('Aksi autentikasi tidak dikenali.', 400);
  } catch (error) {
    return handleRouteError(error, 'Permintaan autentikasi gagal diproses.', 'auth_post_failed');
  }
}
