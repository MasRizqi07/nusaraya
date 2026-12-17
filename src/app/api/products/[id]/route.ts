import { authorize, failure, validBody } from '@/lib/access';
import { productPhoto } from '@/lib/catalog';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { parseWholesaleTiers } from '@/lib/pricing';

export const runtime = 'nodejs';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const db = getDb();
  const { id } = await context.params;
  const numId = Number(id);

  const product = db
    .prepare(
      `SELECT p.*,
              s.name as store_name, s.slug as store_slug, s.badge as store_badge,
              s.cert_number, s.cert_authority, s.island, s.province, s.kabupaten,
              s.hub_name, s.phone_wa as store_phone_wa, s.avatar_emoji as store_emoji,
              s.rating as store_rating, s.description as store_description
       FROM products p
       JOIN stores s ON s.id = p.store_id
       WHERE p.id = ?`
    )
    .get(numId);

  if (!product) {
    return NextResponse.json({ error: 'Produk tidak ditemukan' }, { status: 404 });
  }

  const reviews = db
    .prepare(`SELECT * FROM reviews WHERE product_id = ? ORDER BY id DESC`)
    .all(numId);

  const discussions = db
    .prepare(`SELECT * FROM discussions WHERE product_id = ? ORDER BY id DESC`)
    .all(numId);

  const related = db
    .prepare(
      `SELECT p.*, s.name as store_name, s.kabupaten, s.province, s.badge as store_badge
       FROM products p
       JOIN stores s ON s.id = p.store_id
       WHERE p.id != ? AND (p.cultural_tag = ? OR s.island = ?)
       ORDER BY p.sold_count DESC LIMIT 4`
    )
    .all(numId, product.cultural_tag, product.island);

  return NextResponse.json({
    product: {
      ...product,
      image_url: productPhoto(product.sku, product.image_url),
      wholesale_tiers: parseWholesaleTiers(product.wholesale_tiers_json),
      variants: JSON.parse(product.variants_json || '["Standar"]'),
    },
    reviews,
    discussions,
    related,
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  if (!db.prepare('SELECT id FROM products WHERE id = ? AND store_id = ?').get(Number(id), actor.storeId)) {
    return failure('Produk tidak ditemukan.', 404);
  }
  if ((body.price !== undefined && (!Number.isSafeInteger(body.price) || body.price < 1 || body.price > 1e10)) ||
      (body.stock !== undefined && (!Number.isSafeInteger(body.stock) || body.stock < 0 || body.stock > 100000))) {
    return failure('Harga atau stok tidak valid.');
  }
  db.prepare(
    `UPDATE products
     SET price = COALESCE(?, price),
         stock = COALESCE(?, stock),
         is_flash_sale = COALESCE(?, is_flash_sale),
         is_preorder = COALESCE(?, is_preorder),
         harvest_date = COALESCE(?, harvest_date),
         image_url = COALESCE(?, image_url)
     WHERE id = ?`
  ).run(
    body.price !== undefined ? Number(body.price) : null,
    body.stock !== undefined ? Number(body.stock) : null,
    body.is_flash_sale !== undefined ? (body.is_flash_sale ? 1 : 0) : null,
    body.is_preorder !== undefined ? (body.is_preorder ? 1 : 0) : null,
    body.harvest_date !== undefined ? body.harvest_date : null,
    body.image_url !== undefined ? body.image_url : null,
    Number(id)
  );

  return NextResponse.json({ ok: true });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const { id } = await context.params;
  const userId = actor.userId;
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  if (!db.prepare('SELECT id FROM products WHERE id = ?').get(Number(id))) return failure('Produk tidak ditemukan.', 404);
  if (body.action === 'ask') {
    if (!body.question?.trim()) {
      return NextResponse.json({ error: 'Pertanyaan kosong' }, { status: 400 });
    }
    const storeRow = db
      .prepare(`SELECT s.name FROM products p JOIN stores s ON s.id = p.store_id WHERE p.id = ?`)
      .get(Number(id));
    // Auto-helpful initial merchant acknowledgement if seller hasn't replied manually
    db.prepare(
      `INSERT INTO discussions (product_id, user_name, user_role, question, answer, answered_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      Number(id),
      user?.name || 'Pembeli Nusantara',
      user?.role || 'buyer',
      body.question.trim(),
      body.autoAnswer === false
        ? null
        : 'Terima kasih atas pertanyaannya Kak! Stok & pengiriman via Hub BUMDes / Kurir Lokal siap kami layani sesuai deskripsi produk.',
      body.autoAnswer === false ? null : storeRow?.name || 'Penjual UMKM'
    );
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'review') {
    const rating = Math.min(5, Math.max(1, Number(body.rating || 5)));
    db.prepare(
      `INSERT INTO reviews (product_id, user_name, user_city, rating, comment)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      Number(id),
      user?.name || 'Pembeli',
      user?.kabupaten || 'Indonesia',
      rating,
      body.comment || 'Produk daerah sangat berkualitas dan otentik!'
    );
    db.prepare(`UPDATE products SET review_count = review_count + 1 WHERE id = ?`).run(Number(id));
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Action tidak valid' }, { status: 400 });
}
