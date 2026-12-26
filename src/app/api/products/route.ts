import { authorize, failure, validBody } from '@/lib/access';
import { productPhoto } from '@/lib/catalog';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { parseWholesaleTiers } from '@/lib/pricing';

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
  const params: any[] = [];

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
  if (storeId) {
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
              s.hub_name, s.phone_wa as store_phone_wa, s.avatar_emoji as store_emoji, s.rating as store_rating
       FROM products p
       JOIN stores s ON s.id = p.store_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}`
    )
    .all(...params);

  const products = rows
    .map((row: any) => {
      const tiers = parseWholesaleTiers(row.wholesale_tiers_json);
      return {
        ...row,
        image_url: productPhoto(row.sku, row.image_url),
        wholesale_tiers: tiers,
        lowest_wholesale_price: tiers.length > 0 ? tiers[tiers.length - 1].price : null,
      };
    })
    .filter((p: any) => (!wholesale ? true : p.wholesale_tiers.length > 0));

  const stores = db.prepare(`SELECT id, name, slug, badge, island, province, kabupaten, cert_number, cert_authority, hub_name, description, avatar_emoji, rating, is_verified FROM stores ORDER BY rating DESC`).all();

  return NextResponse.json({ products, stores });
}

export async function POST(req: Request) {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  const store = db.prepare(`SELECT * FROM stores WHERE owner_id = ?`).get(userId);

  const title = (body.title || '').trim();
  const price = Number(body.price || 0);
  if (!title || !Number.isSafeInteger(price) || price <= 0 || price > 1e10 ||
    ![body.stock ?? 40, body.preorder_quota ?? 0].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 100000)) {
    return NextResponse.json({ error: 'Judul dan harga produk wajib valid.' }, { status: 400 });
  }

  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') +
    '-' +
    Date.now().toString().slice(-5);

  const sku = body.sku || `NR-${store.id}-${Date.now().toString().slice(-4)}`;
  const tiersJson =
    typeof body.wholesale_tiers_json === 'string'
      ? body.wholesale_tiers_json
      : JSON.stringify(body.wholesale_tiers || []);
  const variantsJson =
    typeof body.variants_json === 'string'
      ? body.variants_json
      : JSON.stringify(body.variants || ['Standar']);

  try {
    const variants: unknown = JSON.parse(variantsJson);
    const tiers: unknown = JSON.parse(tiersJson);
    if (!Array.isArray(variants) || !variants.length || !variants.every(v => typeof v === 'string' && v.trim()) ||
        !Array.isArray(tiers) || tiers.length !== parseWholesaleTiers(tiersJson).length) {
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
      body.category || 'Produk UMKM Daerah',
      body.cultural_tag || 'Rempah_Bumi',
      price,
      Number(body.original_price || Math.round(price * 1.2)),
      tiersJson,
      Number(body.stock ?? 40),
      Number(body.weight_gram || 500),
      Number(body.length_cm || 20),
      Number(body.width_cm || 15),
      Number(body.height_cm || 10),
      body.is_flash_sale ? 1 : 0,
      body.is_preorder ? 1 : 0,
      Number(body.preorder_days || 0),
      body.harvest_date || null,
      Number(body.preorder_quota || 0),
      body.is_cod_supported === false ? 0 : 1,
      body.is_free_shipping === false ? 0 : 1,
      body.authenticity_claim || `Produk Asli UMKM ${store.kabupaten}, ${store.province}`,
      variantsJson,
      body.image_url || null,
      body.image_gradient || 'from-emerald-700 via-teal-800 to-slate-900',
      body.image_emoji || '🛍️',
      body.description || title,
      body.story_origin || `Diproduksi langsung oleh pelaku UMKM ${store.name} di ${store.kabupaten}.`
    );

  return NextResponse.json({ ok: true, productId: Number(res.lastInsertRowid) });
}
