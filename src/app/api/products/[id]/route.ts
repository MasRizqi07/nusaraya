import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { productPhoto } from '@/lib/catalog';
import { getDb } from '@/lib/db';
import { parseWholesaleTiers } from '@/lib/pricing';
import {
  asOptionalBool,
  asOptionalInt,
  asOptionalString,
  asRequiredString,
  asSafeImageUrl,
  handleRouteError,
  isPlainObject,
  privateJson,
  safeParseVariants,
} from '@/lib/validation';

export const runtime = 'nodejs';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const db = getDb();
  const { id } = await context.params;
  const numId = Number(id);
  if (!Number.isSafeInteger(numId) || numId < 1) {
    return failure('ID produk tidak valid.', 400);
  }

  const product = db
    .prepare(
      `SELECT p.*,
              s.name as store_name, s.slug as store_slug, s.badge as store_badge,
              s.cert_number, s.cert_authority, s.island, s.province, s.kabupaten,
              s.hub_name, s.avatar_emoji as store_emoji,
              s.rating as store_rating, s.description as store_description
       FROM products p
       JOIN stores s ON s.id = p.store_id
       WHERE p.id = ?`
    )
    .get(numId);

  if (!product) {
    return NextResponse.json({ error: 'Produk tidak ditemukan.' }, { status: 404 });
  }

  const reviews = db
    .prepare(`SELECT * FROM reviews WHERE product_id = ? ORDER BY id DESC LIMIT 50`)
    .all(numId);

  const discussions = db
    .prepare(`SELECT * FROM discussions WHERE product_id = ? ORDER BY id DESC LIMIT 50`)
    .all(numId);

  const relatedRows = db
    .prepare(
      `SELECT p.*, s.name as store_name, s.kabupaten, s.province, s.badge as store_badge
       FROM products p
       JOIN stores s ON s.id = p.store_id
       WHERE p.id != ? AND (p.cultural_tag = ? OR s.island = ?)
       ORDER BY p.sold_count DESC LIMIT 4`
    )
    .all(numId, product.cultural_tag, product.island);

  const related = relatedRows.map((row: Record<string, unknown>) => ({
    ...row,
    image_url: productPhoto(String(row.sku || ''), (row.image_url as string | null) ?? null),
  }));

  return NextResponse.json({
    product: {
      ...product,
      image_url: productPhoto(product.sku, product.image_url),
      wholesale_tiers: parseWholesaleTiers(product.wholesale_tiers_json),
      variants: safeParseVariants(product.variants_json),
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
  const numId = Number(id);
  if (!Number.isSafeInteger(numId) || numId < 1) {
    return failure('ID produk tidak valid.', 400);
  }
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const existing = db
      .prepare('SELECT id, stock, is_preorder, preorder_quota FROM products WHERE id = ? AND store_id = ?')
      .get(numId, actor.storeId);
    if (!existing) return failure('Produk tidak ditemukan.', 404);

    const price =
      body.price !== undefined
        ? asOptionalInt(body.price, 'Harga', existing.price, { min: 100, max: 10_000_000_000 })
        : null;
    const stock =
      body.stock !== undefined
        ? asOptionalInt(body.stock, 'Stok', existing.stock, { min: 0, max: 100000 })
        : null;
    const isFlashSale =
      body.is_flash_sale !== undefined
        ? asOptionalBool(body.is_flash_sale, 'Flash sale', false)
          ? 1
          : 0
        : null;
    const isPreorder =
      body.is_preorder !== undefined
        ? asOptionalBool(body.is_preorder, 'Mode pre-order', false)
          ? 1
          : 0
        : null;
    const harvestDate =
      body.harvest_date !== undefined
        ? asOptionalString(body.harvest_date, 'Tanggal panen', { max: 80 }) || null
        : null;
    const imageUrl =
      body.image_url !== undefined ? asSafeImageUrl(body.image_url) : undefined;

    let preorderQuota: number | null =
      body.preorder_quota !== undefined
        ? asOptionalInt(body.preorder_quota, 'Kuota pre-order', existing.preorder_quota, {
            min: 0,
            max: 100000,
          })
        : null;
    // Prevent toggling is_preorder on with zero quota, which would make the product unbuyable.
    if (isPreorder === 1 && preorderQuota === null && existing.preorder_quota <= 0) {
      preorderQuota = Math.max(1, stock ?? existing.stock);
    }

    db.prepare(
      `UPDATE products
       SET price = COALESCE(?, price),
           stock = COALESCE(?, stock),
           is_flash_sale = COALESCE(?, is_flash_sale),
           is_preorder = COALESCE(?, is_preorder),
           preorder_quota = COALESCE(?, preorder_quota),
           harvest_date = COALESCE(?, harvest_date),
           image_url = CASE WHEN ? = 1 THEN ? ELSE image_url END
       WHERE id = ? AND store_id = ?`
    ).run(
      price,
      stock,
      isFlashSale,
      isPreorder,
      preorderQuota,
      harvestDate,
      imageUrl !== undefined ? 1 : 0,
      imageUrl ?? null,
      numId,
      actor.storeId
    );

    return privateJson({ ok: true });
  } catch (err) {
    return handleRouteError(err, 'Gagal memperbarui produk.', 'product_patch_failed');
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const { id } = await context.params;
  const numId = Number(id);
  if (!Number.isSafeInteger(numId) || numId < 1) {
    return failure('ID produk tidak valid.', 400);
  }
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const product = db.prepare('SELECT id FROM products WHERE id = ?').get(numId);
    if (!product) return failure('Produk tidak ditemukan.', 404);

    if (body.action === 'ask') {
      const question = asRequiredString(body.question, 'Pertanyaan', { min: 2, max: 1000 });
      const autoAnswer = asOptionalBool(body.autoAnswer, 'Balasan otomatis', true);
      const user = db.prepare(`SELECT name, role FROM users WHERE id = ?`).get(actor.userId);
      const storeRow = db
        .prepare(`SELECT s.name FROM products p JOIN stores s ON s.id = p.store_id WHERE p.id = ?`)
        .get(numId);

      db.prepare(
        `INSERT INTO discussions (product_id, user_name, user_role, question, answer, answered_by)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        numId,
        user?.name || 'Pembeli Nusantara',
        user?.role || 'buyer',
        question,
        autoAnswer
          ? 'Balasan otomatis simulasi: terima kasih atas pertanyaannya. Stok dan opsi pengiriman melalui Hub BUMDes atau Kurir Lokal mengikuti deskripsi produk.'
          : null,
        autoAnswer ? `${storeRow?.name || 'Penjual UMKM'} (Simulasi)` : null
      );
      return privateJson({ ok: true });
    }

    if (body.action === 'review') {
      return failure('Beri ulasan dari pesanan yang sudah selesai di Riwayat Pesanan.', 403);
    }

    return failure('Aksi produk tidak dikenali.', 400);
  } catch (err) {
    return handleRouteError(err, 'Gagal mengirim pertanyaan produk.', 'product_post_failed');
  }
}
