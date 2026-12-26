import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { productPhoto } from '@/lib/catalog';
import type { CartGroup } from '@/lib/checkout';
import { getDb, withTransaction } from '@/lib/db';
import { resolveUnitPrice } from '@/lib/pricing';
import { calculateSmartShippingOptions, calculateVolumetricGram } from '@/lib/shipping';
import {
  asInt,
  asOptionalInt,
  asOptionalString,
  handleRouteError,
  isPlainObject,
  privateJson,
  safeParseVariants,
} from '@/lib/validation';

export const runtime = 'nodejs';

export async function GET() {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const buyer = db
    .prepare(`SELECT id, name, phone_wa, address, kabupaten, province, island FROM users WHERE id = ?`)
    .get(userId);

  const rows = db
    .prepare(
      `SELECT c.id as cart_id, c.variant, c.qty, c.selected,
              p.*,
              s.id as store_id, s.name as store_name, s.badge as store_badge,
              s.kabupaten as store_kabupaten, s.province as store_province,
              s.island as store_island, s.hub_name as store_hub_name
       FROM cart_items c
       JOIN products p ON p.id = c.product_id
       JOIN stores s ON s.id = p.store_id
       WHERE c.user_id = ?
       ORDER BY s.id ASC, c.id DESC`
    )
    .all(userId);

  const groupsMap = new Map<
    number,
    Omit<CartGroup, 'shippingAnalysis' | 'subtotal' | 'wholesaleSavings'>
  >();

  for (const r of rows) {
    const pricing = resolveUnitPrice(r.price, r.wholesale_tiers_json, r.qty);
    const volumetricGramPerUnit = calculateVolumetricGram(
      r.length_cm,
      r.width_cm,
      r.height_cm
    );
    const item = {
      cart_id: r.cart_id,
      product_id: r.id,
      title: r.title,
      variant: r.variant,
      qty: r.qty,
      selected: Boolean(r.selected),
      stock: r.stock,
      base_price: r.price,
      unit_price: pricing.unitPrice,
      applied_tier: pricing.appliedTier,
      is_wholesale: pricing.isWholesale,
      savings_total: pricing.savingsPerUnit * r.qty,
      line_total: pricing.unitPrice * r.qty,
      weight_gram: r.weight_gram,
      volumetric_gram: volumetricGramPerUnit,
      is_preorder: Boolean(r.is_preorder),
      harvest_date: r.harvest_date,
      is_cod_supported: Boolean(r.is_cod_supported),
      image_emoji: r.image_emoji,
      image_gradient: r.image_gradient,
      image_url: productPhoto(r.sku, r.image_url),
    };

    if (!groupsMap.has(r.store_id)) {
      groupsMap.set(r.store_id, {
        store_id: r.store_id,
        store_name: r.store_name,
        store_badge: r.store_badge,
        store_kabupaten: r.store_kabupaten,
        store_province: r.store_province,
        store_island: r.store_island,
        store_hub_name: r.store_hub_name,
        items: [],
      });
    }
    groupsMap.get(r.store_id)!.items.push(item);
  }

  const storeGroups: CartGroup[] = Array.from(groupsMap.values()).map((g) => {
    const activeItems = g.items.filter((i) => i.selected);
    const totalActualWeightGram = activeItems.reduce(
      (acc, i) => acc + i.weight_gram * i.qty,
      0
    );
    const totalVolumetricWeightGram = activeItems.reduce(
      (acc, i) => acc + i.volumetric_gram * i.qty,
      0
    );
    const shippingAnalysis = calculateSmartShippingOptions({
      buyerKabupaten: buyer?.kabupaten || 'Kab. Sleman',
      buyerProvince: buyer?.province || 'DI Yogyakarta',
      buyerIsland: buyer?.island || 'Jawa',
      storeKabupaten: g.store_kabupaten,
      storeProvince: g.store_province,
      storeIsland: g.store_island,
      storeHubName: g.store_hub_name,
      totalActualWeightGram: totalActualWeightGram || 500,
      totalVolumetricWeightGram,
    });
    return {
      ...g,
      subtotal: activeItems.reduce((acc, i) => acc + i.line_total, 0),
      wholesaleSavings: activeItems.reduce((acc, i) => acc + i.savings_total, 0),
      shippingAnalysis,
    };
  });

  return privateJson({ storeGroups, buyer });
}

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const action = asOptionalString(body.action, 'Aksi keranjang', {
      max: 30,
      fallback: 'add',
    });

    if (action === 'add' || action === 'update_qty') {
      const qty =
        action === 'add'
          ? asOptionalInt(body.qty, 'Jumlah produk', 1, { min: 1, max: 10000 })
          : asInt(body.qty, 'Jumlah produk', { min: 0, max: 10000 });
      const cartId =
        action === 'update_qty' ? asInt(body.cart_id, 'ID keranjang', { min: 1 }) : null;
      const productId =
        action === 'add' ? asInt(body.product_id, 'ID produk', { min: 1 }) : null;
      const variantInput = asOptionalString(body.variant, 'Varian produk', { max: 80 });

      return withTransaction((tx) => {
        const current =
          cartId !== null
            ? tx
                .prepare('SELECT product_id, qty FROM cart_items WHERE user_id = ? AND id = ?')
                .get(userId, cartId)
            : null;
        if (action === 'update_qty' && !current) {
          return failure('Barang tidak ditemukan di keranjang.', 404);
        }
        if (qty === 0 && cartId !== null) {
          tx.prepare('DELETE FROM cart_items WHERE user_id = ? AND id = ?').run(userId, cartId);
          return privateJson({ ok: true });
        }
        const id = current?.product_id ?? productId!;
        const product = tx
          .prepare('SELECT stock, is_preorder, preorder_quota, variants_json FROM products WHERE id = ?')
          .get(id);
        if (!product) return failure('Produk tidak ditemukan.', 404);
        const available = product.is_preorder
          ? Math.min(product.stock, product.preorder_quota)
          : product.stock;
        const { count } = tx
          .prepare(
            'SELECT COALESCE(SUM(qty), 0) AS count FROM cart_items WHERE user_id = ? AND product_id = ?'
          )
          .get(userId, id);
        if (count - (current?.qty ?? 0) + qty > available) {
          return failure('Jumlah melebihi stok atau kuota produk.', 409);
        }
        if (current && cartId !== null) {
          tx.prepare('UPDATE cart_items SET qty = ? WHERE id = ? AND user_id = ?').run(
            qty,
            cartId,
            userId
          );
        } else {
          const variants = safeParseVariants(product.variants_json);
          const variant = !variantInput || variantInput === 'Standar' ? variants[0] : variantInput;
          if (!variant || !variants.includes(variant)) {
            return failure('Varian tidak tersedia.');
          }
          tx.prepare(
            `INSERT INTO cart_items (user_id, product_id, variant, qty) VALUES (?, ?, ?, ?)
             ON CONFLICT(user_id, product_id, variant) DO UPDATE SET qty = qty + excluded.qty, selected = 1`
          ).run(userId, id, variant, qty);
        }
        return privateJson({ ok: true });
      });
    }

    if (action === 'toggle_select') {
      const cartId = asInt(body.cart_id, 'ID keranjang', { min: 1 });
      db.prepare(
        `UPDATE cart_items SET selected = CASE WHEN selected = 1 THEN 0 ELSE 1 END WHERE id = ? AND user_id = ?`
      ).run(cartId, userId);
      return privateJson({ ok: true });
    }

    if (action === 'remove') {
      const cartId = asInt(body.cart_id, 'ID keranjang', { min: 1 });
      db.prepare(`DELETE FROM cart_items WHERE id = ? AND user_id = ?`).run(cartId, userId);
      return privateJson({ ok: true });
    }

    return failure('Aksi keranjang tidak dikenali.', 400);
  } catch (err) {
    return handleRouteError(err, 'Gagal memperbarui keranjang.', 'cart_post_failed');
  }
}
