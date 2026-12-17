import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { resolveUnitPrice } from '@/lib/pricing';
import { calculateSmartShippingOptions, calculateVolumetricGram } from '@/lib/shipping';

export const runtime = 'nodejs';

export async function GET() {
  const db = getDb();
  const userId = await getSessionUserId();
  const buyer = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);

  const rows = db
    .prepare(
      `SELECT c.id as cart_id, c.variant, c.qty, c.selected,
              p.*,
              s.id as store_id, s.name as store_name, s.badge as store_badge,
              s.kabupaten as store_kabupaten, s.province as store_province,
              s.island as store_island, s.hub_name as store_hub_name, s.phone_wa as store_phone_wa
       FROM cart_items c
       JOIN products p ON p.id = c.product_id
       JOIN stores s ON s.id = p.store_id
       WHERE c.user_id = ?
       ORDER BY s.id ASC, c.id DESC`
    )
    .all(userId);

  const groupsMap = new Map<number, any>();

  for (const r of rows) {
    const pricing = resolveUnitPrice(r.price, r.wholesale_tiers_json, r.qty);
    const volumetricGramPerUnit = calculateVolumetricGram(r.length_cm, r.width_cm, r.height_cm);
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
      image_url: r.image_url,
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
    groupsMap.get(r.store_id).items.push(item);
  }

  const storeGroups = Array.from(groupsMap.values()).map((g) => {
    const activeItems = g.items.filter((i: any) => i.selected);
    const totalActualWeightGram = activeItems.reduce(
      (acc: number, i: any) => acc + i.weight_gram * i.qty,
      0
    );
    const totalVolumetricWeightGram = activeItems.reduce(
      (acc: number, i: any) => acc + i.volumetric_gram * i.qty,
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
      subtotal: activeItems.reduce((acc: number, i: any) => acc + i.line_total, 0),
      wholesaleSavings: activeItems.reduce((acc: number, i: any) => acc + i.savings_total, 0),
      shippingAnalysis,
    };
  });

  return NextResponse.json({ storeGroups, buyer });
}

export async function POST(req: Request) {
  const db = getDb();
  const userId = await getSessionUserId();
  const body = await req.json();
  const action = body.action || 'add';

  if (action === 'add') {
    const productId = Number(body.product_id);
    const variant = body.variant || 'Standar';
    const addQty = Math.max(1, Number(body.qty || 1));

    const existing = db
      .prepare(`SELECT id, qty FROM cart_items WHERE user_id = ? AND product_id = ? AND variant = ?`)
      .get(userId, productId, variant);

    if (existing) {
      db.prepare(`UPDATE cart_items SET qty = qty + ?, selected = 1 WHERE id = ?`).run(addQty, existing.id);
    } else {
      db.prepare(
        `INSERT INTO cart_items (user_id, product_id, variant, qty, selected) VALUES (?, ?, ?, ?, 1)`
      ).run(userId, productId, variant, addQty);
    }
    return NextResponse.json({ ok: true });
  }

  if (action === 'update_qty') {
    const cartId = Number(body.cart_id);
    const qty = Number(body.qty);
    if (qty <= 0) {
      db.prepare(`DELETE FROM cart_items WHERE id = ? AND user_id = ?`).run(cartId, userId);
    } else {
      db.prepare(`UPDATE cart_items SET qty = ? WHERE id = ? AND user_id = ?`).run(qty, cartId, userId);
    }
    return NextResponse.json({ ok: true });
  }

  if (action === 'toggle_select') {
    db.prepare(`UPDATE cart_items SET selected = CASE WHEN selected = 1 THEN 0 ELSE 1 END WHERE id = ? AND user_id = ?`).run(
      Number(body.cart_id),
      userId
    );
    return NextResponse.json({ ok: true });
  }

  if (action === 'remove') {
    db.prepare(`DELETE FROM cart_items WHERE id = ? AND user_id = ?`).run(Number(body.cart_id), userId);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Invalid cart action' }, { status: 400 });
}
