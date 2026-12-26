import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { productPhoto } from '@/lib/catalog';
import { getDb } from '@/lib/db';
import { parseWholesaleTiers } from '@/lib/pricing';
import {
  asInt,
  asOptionalBool,
  asOptionalInt,
  asOptionalString,
  asRequiredString,
  asSafeImageUrl,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const db = getDb();
  const { searchParams } = new URL(req.url);

  const q = (searchParams.get('q') || '').trim().toLowerCase();
  const island = searchParams.get('island') || '';
  const province = searchParams.get('province') || '';
  const kabupaten = searchParams.get('kabupaten') || '';
  const culturalTag = searchParams.get('cultural_tag') || '';
  const badge = searchParams.get('badge') || '';
  const storeId = searchParams.get('store_id') || '';
  const flashSale = searchParams.get('flash_sale') === '1';
  const preorder = searchParams.get('preorder') === '1';
  const wholesale = searchParams.get('wholesale') === '1';
  const cod = searchParams.get('cod') === '1';
  const certified = searchParams.get('certified') === '1';
  const sort = searchParams.get('sort') || 'popular';

  const where: string[] = ['1=1'];
  const params: Array<string | number> = [];

  if (q) {
    where.push(
      `(lower(p.title) LIKE ? OR lower(p.description) LIKE ? OR lower(s.province) LIKE ? OR lower(s.kabupaten) LIKE ? OR lower(s.name) LIKE ?)`
    );
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  if (island) {
    where.push('s.island = ?');
    params.push(island);
  }
  if (province) {
    where.push('s.province = ?');
    params.push(province);
  }
  if (kabupaten) {
    where.push('s.kabupaten = ?');
    params.push(kabupaten);
  }
  if (culturalTag) {
    where.push('p.cultural_tag = ?');
    params.push(culturalTag);
  }
  if (badge) {
    where.push('s.badge = ?');
    params.push(badge);
  }
  if (storeId && /^\d+$/.test(storeId)) {
    where.push('p.store_id = ?');
    params.push(Number(storeId));
  }
  if (flashSale) where.push('p.is_flash_sale = 1');
  if (preorder) where.push('p.is_preorder = 1');
  if (cod) where.push('p.is_cod_supported = 1');
  if (certified) where.push(`(s.cert_number IS NOT NULL AND s.cert_number != '')`);

  let orderBy = 'p.sold_count DESC, p.rating DESC';
  if (sort === 'price_asc') orderBy = 'p.price ASC';
  else if (sort === 'price_desc') orderBy = 'p.price DESC';
  else if (sort === 'rating') orderBy = 'p.rating DESC, p.sold_count DESC';
  else if (sort === 'newest') orderBy = 'p.id DESC';

  const rows = db
    .prepare(
      `SELECT p.*,
              s.name as store_name, s.slug as store_slug, s.badge as store_badge,
              s.cert_number, s.cert_authority, s.island, s.province, s.kabupaten,
              s.hub_name, s.avatar_emoji as store_emoji, s.rating as store_rating
       FROM products p
       JOIN stores s ON s.id = p.store_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}
       LIMIT 120`
    )
    .all(...params);

  const products = rows
    .map((row: Record<string, unknown>) => {
      const tiers = parseWholesaleTiers(String(row.wholesale_tiers_json || '[]'));
      return {
        ...row,
        image_url: productPhoto(String(row.sku || ''), (row.image_url as string | null) ?? null),
        wholesale_tiers: tiers,
        lowest_wholesale_price: tiers.length > 0 ? tiers[tiers.length - 1].price : null,
      };
    })
    .filter((p: { wholesale_tiers: unknown[] }) =>
      !wholesale ? true : p.wholesale_tiers.length > 0
    );

  const stores = db
    .prepare(
      `SELECT id, name, slug, badge, island, province, kabupaten, cert_number, cert_authority, hub_name, description, avatar_emoji, rating, is_verified
       FROM stores ORDER BY rating DESC LIMIT 60`
    )
    .all();

  return NextResponse.json({ products, stores });
}

export async function POST(req: Request) {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const store = db
      .prepare(`SELECT * FROM stores WHERE owner_id = ?`)
      .get(actor.userId);
    if (!store) return failure('Toko tidak ditemukan.', 404);

    const title = asRequiredString(body.title, 'Judul produk', { min: 2, max: 180 });
    const price = asInt(body.price, 'Harga produk', { min: 100, max: 10_000_000_000 });
    const stock = asOptionalInt(body.stock, 'Stok produk', 40, { min: 0, max: 100000 });
    const isPreorder = asOptionalBool(body.is_preorder, 'Mode pre-order', false);
    const preorderQuota = asOptionalInt(
      body.preorder_quota,
      'Kuota pre-order',
      isPreorder ? Math.max(1, stock) : 0,
      { min: 0, max: 100000 }
    );
    const originalPrice = asOptionalInt(
      body.original_price,
      'Harga coret',
      Math.round(price * 1.2),
      { min: 100, max: 10_000_000_000 }
    );
    const weightGram = asOptionalInt(body.weight_gram, 'Berat (gram)', 500, {
      min: 10,
      max: 500000,
    });
    const lengthCm = asOptionalInt(body.length_cm, 'Panjang (cm)', 20, { min: 1, max: 500 });
    const widthCm = asOptionalInt(body.width_cm, 'Lebar (cm)', 15, { min: 1, max: 500 });
    const heightCm = asOptionalInt(body.height_cm, 'Tinggi (cm)', 10, { min: 1, max: 500 });
    const preorderDays = asOptionalInt(body.preorder_days, 'Durasi pre-order (hari)', 0, {
      min: 0,
      max: 180,
    });
    const isFlashSale = asOptionalBool(body.is_flash_sale, 'Flash sale', false);
    const isCodSupported = asOptionalBool(body.is_cod_supported, 'Dukungan COD', true);
    const isFreeShipping = asOptionalBool(body.is_free_shipping, 'Subsidi ongkir', true);

    const category = asOptionalString(body.category, 'Kategori', {
      max: 80,
      fallback: 'Produk UMKM Daerah',
    });
    const culturalTag = asOptionalString(body.cultural_tag, 'Tag budaya', {
      max: 60,
      fallback: 'Rempah_Bumi',
    });
    const sku = asOptionalString(body.sku, 'SKU', {
      max: 48,
      fallback: `NR-${store.id}-${randomBytes(3).toString('hex').toUpperCase()}`,
    });
    const harvestDate = asOptionalString(body.harvest_date, 'Tanggal panen', { max: 80 }) || null;
    const authenticityClaim = asOptionalString(body.authenticity_claim, 'Klaim keaslian', {
      max: 240,
      fallback: `Produk Asli UMKM ${store.kabupaten}, ${store.province}`,
    });
    const imageUrl = asSafeImageUrl(body.image_url);
    const imageGradient = asOptionalString(body.image_gradient, 'Gradien fallback', {
      max: 120,
      fallback: 'from-emerald-800 to-teal-900',
    });
    const imageEmoji = asOptionalString(body.image_emoji, 'Ikon teks', {
      max: 16,
      fallback: '',
    });
    const description = asOptionalString(body.description, 'Deskripsi produk', {
      max: 4000,
      fallback: title,
    });
    const storyOrigin = asOptionalString(body.story_origin, 'Kisah asal produk', {
      max: 2000,
      fallback: `Diproduksi langsung oleh pelaku UMKM ${store.name} di ${store.kabupaten}.`,
    });

    const slugBase =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 64) || 'produk';
    const slug = `${slugBase}-${randomBytes(4).toString('hex')}`;

    const tiersJson =
      typeof body.wholesale_tiers_json === 'string'
        ? body.wholesale_tiers_json
        : JSON.stringify(Array.isArray(body.wholesale_tiers) ? body.wholesale_tiers : []);
    const variantsJson =
      typeof body.variants_json === 'string'
        ? body.variants_json
        : JSON.stringify(Array.isArray(body.variants) ? body.variants : ['Standar']);

    try {
      const variants: unknown = JSON.parse(variantsJson);
      const tiers: unknown = JSON.parse(tiersJson);
      if (
        !Array.isArray(variants) ||
        !variants.length ||
        variants.length > 20 ||
        !variants.every((v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 80) ||
        !Array.isArray(tiers) ||
        tiers.length !== parseWholesaleTiers(tiersJson).length
      ) {
        return failure('Varian atau harga grosir tidak valid.');
      }
    } catch {
      return failure('Format varian atau harga grosir tidak valid.');
    }

    const res = db
      .prepare(
        `INSERT INTO products (
          store_id, sku, title, slug, category, cultural_tag, price, original_price,
          wholesale_tiers_json, stock, weight_gram, length_cm, width_cm, height_cm,
          is_flash_sale, is_preorder, preorder_days, harvest_date, preorder_quota,
          is_cod_supported, is_free_shipping, authenticity_claim, variants_json,
          image_url, image_gradient, image_emoji, description, story_origin, rating, review_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`
      )
      .run(
        store.id,
        sku,
        title,
        slug,
        category,
        culturalTag,
        price,
        originalPrice,
        tiersJson,
        stock,
        weightGram,
        lengthCm,
        widthCm,
        heightCm,
        isFlashSale ? 1 : 0,
        isPreorder ? 1 : 0,
        preorderDays,
        harvestDate,
        preorderQuota,
        isCodSupported ? 1 : 0,
        isFreeShipping ? 1 : 0,
        authenticityClaim,
        variantsJson,
        imageUrl,
        imageGradient,
        imageEmoji,
        description,
        storyOrigin
      );

    return privateJson({ ok: true, productId: Number(res.lastInsertRowid) });
  } catch (err) {
    return handleRouteError(err, 'Gagal menyimpan produk baru.', 'product_create_failed');
  }
}
