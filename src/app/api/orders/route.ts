import { demoMode } from '@/lib/auth';
import { authorize, failure, validBody } from '@/lib/access';
import { randomInt, randomUUID } from 'node:crypto';
import { allocateRupiah, calculateDiscount } from '@/lib/checkout';
import { NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { resolveUnitPrice } from '@/lib/pricing';
import { calculateSmartShippingOptions, calculateVolumetricGram } from '@/lib/shipping';
import { dispatchWhatsAppNotification, formatOrderWhatsAppMessage } from '@/lib/whatsapp';

export const runtime = 'nodejs';

interface OrderLine {
  id: number;
  cart_id: number;
  store_id: number;
  store_name: string;
  store_owner_id: number | null;
  store_kabupaten: string;
  store_province: string;
  store_island: string;
  store_hub_name: string;
  store_phone_wa: string;
  price: number;
  qty: number;
  stock: number;
  variant: string;
  title: string;
  image_emoji: string;
  weight_gram: number;
  length_cm: number;
  width_cm: number;
  height_cm: number;
  wholesale_tiers_json: string;
  is_cod_supported: number;
  is_preorder: number;
}

export async function GET(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const { searchParams } = new URL(req.url);
  const scope = searchParams.get('scope') || 'buyer';

  if (scope === 'seller' && (actor.role !== 'seller' || !actor.storeId)) return failure('Akses ditolak.', 403);
  if (scope === 'admin' && actor.role !== 'admin') return failure('Akses ditolak.', 403);
  if (!['buyer', 'seller', 'admin'].includes(scope)) return failure('Lingkup tidak valid.');
  const pageSize = 10;
  let nextCursor: number | null = null;
  let orderRows: (Record<string, unknown> & { id: number })[] = [];
  if (scope === 'seller') {
    orderRows = db
      .prepare(
        `SELECT o.*, s.name as store_name, s.phone_wa as store_phone_wa, s.kabupaten as store_kabupaten,
                u.name as buyer_name, u.phone_wa as buyer_phone
         FROM orders o
         JOIN stores s ON s.id = o.store_id
         JOIN users u ON u.id = o.buyer_id
         WHERE o.store_id = ?
         ORDER BY o.id DESC`
      )
      .all(actor.storeId);
  } else if (scope === 'admin') {
    orderRows = db
      .prepare(
        `SELECT o.*, s.name as store_name, s.phone_wa as store_phone_wa, s.kabupaten as store_kabupaten,
                u.name as buyer_name
         FROM orders o
         JOIN stores s ON s.id = o.store_id
         JOIN users u ON u.id = o.buyer_id
         ORDER BY o.id DESC LIMIT 40`
      )
      .all();
  } else {
    const cursor = searchParams.get('before');
    if (cursor !== null && (!/^[1-9]\d*$/.test(cursor) || !Number.isSafeInteger(Number(cursor)))) {
      return failure('Batas halaman tidak valid.');
    }
    orderRows = db
      .prepare(
        `SELECT o.*, s.name as store_name, s.phone_wa as store_phone_wa, s.kabupaten as store_kabupaten,
                s.badge as store_badge, u.name as buyer_name
         FROM orders o
         JOIN stores s ON s.id = o.store_id
         JOIN users u ON u.id = o.buyer_id
         WHERE o.buyer_id = ? AND o.id < ?
         ORDER BY o.id DESC LIMIT ?`
      )
      .all(userId, cursor === null ? Number.MAX_SAFE_INTEGER : Number(cursor), pageSize + 1);
    if (orderRows.length > pageSize) {
      orderRows.pop();
      nextCursor = orderRows[pageSize - 1].id;
    }
  }

  const ids = JSON.stringify(orderRows.map(order => order.id));
  function byOrder(table: 'order_items' | 'order_timelines') {
    const grouped = new Map<number, Record<string, unknown>[]>();
    const rows = db.prepare(`SELECT * FROM ${table} WHERE order_id IN (SELECT value FROM json_each(?)) ORDER BY order_id, id`).all(ids);
    for (const row of rows) {
      const group = grouped.get(row.order_id) ?? [];
      group.push(row);
      grouped.set(row.order_id, group);
    }
    return grouped;
  }
  const items = byOrder('order_items');
  const timelines = byOrder('order_timelines');
  const orders = orderRows.map(order => ({
    ...order, items: items.get(order.id) ?? [], timelines: timelines.get(order.id) ?? [],
  }));

  return NextResponse.json({ orders, nextCursor }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  if (body.payment_method !== undefined && !['NusaPay', 'TUNAI_AGEN', 'QRIS', 'VA_BANK', 'COD'].includes(body.payment_method)) return failure('Metode pembayaran tidak valid.');
  if (body.use_coins !== undefined && typeof body.use_coins !== 'boolean') return failure('Pilihan koin tidak valid.');
  const courierSelections: Record<string, string> = body.courier_selections || {};
  const voucherCode = (body.voucher_code || '').trim().toUpperCase();
  const useCoins = Boolean(body.use_coins);
  const paymentMethod = body.payment_method || 'NusaPay';
  const paymentChannelDetail = body.payment_channel_detail || paymentMethod;

  try {
    const pendingWaPayloads: Parameters<typeof dispatchWhatsAppNotification>[1][] = [];

    const createdOrders = withTransaction((db) => {
      const buyer = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
      if (!buyer) throw new Error('User tidak ditemukan.');

      const shippingAddress =
        (body.shipping_address || '').trim() ||
        `${buyer.address} (${buyer.kabupaten}, ${buyer.province})`;

      const cartRows: OrderLine[] = db
        .prepare(
          `SELECT c.id as cart_id, c.variant, c.qty,
                  p.*,
                  s.id as store_id, s.owner_id as store_owner_id, s.name as store_name, s.kabupaten as store_kabupaten,
                  s.province as store_province, s.island as store_island,
                  s.hub_name as store_hub_name, s.phone_wa as store_phone_wa
           FROM cart_items c
           JOIN products p ON p.id = c.product_id
           JOIN stores s ON s.id = p.store_id
           WHERE c.user_id = ? AND c.selected = 1`
        )
        .all(userId);

      if (!cartRows.length) {
        throw new Error('Tidak ada produk terpilih di keranjang.');
      }

      // Group cart items by store
      const storeGroups = new Map<number, OrderLine[]>();
      for (const r of cartRows) {
        if (!demoMode && (r.store_owner_id === null || r.store_owner_id <= 4)) throw new Error('Toko contoh hanya menerima pesanan dalam mode demo.');
        if (r.store_owner_id === userId) throw new Error('Kamu tidak dapat membeli produk dari toko sendiri.');
        if (paymentMethod === 'COD' && !r.is_cod_supported) throw new Error('Produk ini tidak mendukung COD.');
        if (!Number.isSafeInteger(r.qty) || r.qty < 1) throw new Error('Jumlah produk tidak valid.');
        if (r.stock < r.qty) {
          throw new Error(`Stok "${r.title}" tidak cukup (tersisa ${r.stock}).`);
        }
        if (!storeGroups.has(r.store_id)) storeGroups.set(r.store_id, []);
        storeGroups.get(r.store_id)!.push(r);
      }

      // Calculate totals per store
      let combinedSubtotal = 0;
      let combinedShipping = 0;
      const preparedStores = [];

      for (const [storeId, items] of storeGroups.entries()) {
        const first = items[0];
        let storeSubtotal = 0;
        let actualGram = 0;
        let volumetricGram = 0;

        const resolvedItems = items.map((it) => {
          const pricing = resolveUnitPrice(it.price, it.wholesale_tiers_json, it.qty);
          storeSubtotal += pricing.unitPrice * it.qty;
          actualGram += it.weight_gram * it.qty;
          volumetricGram +=
            calculateVolumetricGram(it.length_cm, it.width_cm, it.height_cm) * it.qty;
          return { ...it, pricing };
        });

        const analysis = calculateSmartShippingOptions({
          buyerKabupaten: buyer.kabupaten,
          buyerProvince: buyer.province,
          buyerIsland: buyer.island,
          storeKabupaten: first.store_kabupaten,
          storeProvince: first.store_province,
          storeIsland: first.store_island,
          storeHubName: first.store_hub_name,
          totalActualWeightGram: actualGram,
          totalVolumetricWeightGram: volumetricGram,
        });

        const chosenOptId = courierSelections[String(storeId)];
        const chosenOpt =
          analysis.options.find((o) => o.id === chosenOptId) ||
          analysis.options.find((o) => o.isRecommended) ||
          analysis.options[0];

        if (chosenOptId && chosenOpt.id !== chosenOptId) throw new Error('Pilih ulang layanan pengiriman.');
        combinedSubtotal += storeSubtotal;
        combinedShipping += chosenOpt.cost;

        preparedStores.push({
          storeId,
          storeName: first.store_name,
          storePhoneWa: first.store_phone_wa,
          storeSubtotal,
          chosenOpt,
          isCargoRecommended: analysis.isCargoRecommended ? 1 : 0,
          resolvedItems,
        });
      }

      const voucher = voucherCode ? db.prepare(
        `SELECT v.*, uv.is_used FROM vouchers v JOIN user_vouchers uv ON uv.voucher_id = v.id
         WHERE uv.user_id = ? AND v.code = ?`
      ).get(userId, voucherCode) : undefined;
      const totalDiscount = calculateDiscount(voucher, combinedSubtotal, combinedShipping);
      if (voucherCode && !totalDiscount) throw new Error('Voucher belum diklaim, telah dipakai, habis, atau minimum belanja belum tercapai.');

      // Apply Koin Nusa (up to 25% of remaining payable)
      const afterDiscount = Math.max(0, combinedSubtotal + combinedShipping - totalDiscount);
      const maxCoinsUsable = Math.min(buyer.nusa_coins, Math.floor(afterDiscount * 0.25));
      const totalCoinsUsed = useCoins ? maxCoinsUsable : 0;
      const finalPayable = Math.max(0, afterDiscount - totalCoinsUsed);

      if (body.expected_total !== undefined && body.expected_total !== finalPayable) {
        throw new Error('Total berubah. Muat ulang keranjang dan periksa tagihan.');
      }
      if (paymentMethod === 'NusaPay' && buyer.nusapay_balance < finalPayable) {
        throw new Error(
          `Saldo NusaPay tidak cukup (Saldo: Rp ${buyer.nusapay_balance.toLocaleString('id-ID')}, Tagihan: Rp ${finalPayable.toLocaleString('id-ID')}). Silakan Top-Up atau pilih metode Bayar Tunai di Agen / QRIS / VA.`
        );
      }

      // Deduct NusaPay & Coins
      if (paymentMethod === 'NusaPay' && finalPayable > 0) {
        db.prepare(`UPDATE users SET nusapay_balance = nusapay_balance - ? WHERE id = ?`).run(
          finalPayable,
          userId
        );
        db.prepare(
          `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
           VALUES (?, 'DEBIT', ?, ?, ?)`
        ).run(
          userId,
          finalPayable,
          `Pembayaran Belanja (${preparedStores.length} Toko UMKM)`,
          `PAY-${Date.now().toString().slice(-6)}`
        );
      }

      if (totalCoinsUsed > 0) {
        db.prepare(`UPDATE users SET nusa_coins = nusa_coins - ? WHERE id = ?`).run(
          totalCoinsUsed,
          userId
        );
      }

      if (voucher) {
        db.prepare('UPDATE user_vouchers SET is_used = 1 WHERE user_id = ? AND voucher_id = ?').run(userId, voucher.id);
        db.prepare('UPDATE vouchers SET quota = quota - 1 WHERE id = ?').run(voucher.id);
      }

      const discounts = allocateRupiah(totalDiscount, preparedStores.map(store =>
        voucher?.discount_type === 'SHIPPING' ? store.chosenOpt.cost : store.storeSubtotal
      ));
      const balances = preparedStores.map((store, i) => store.storeSubtotal + store.chosenOpt.cost - discounts[i]);
      const coins = allocateRupiah(totalCoinsUsed, balances);
      const results = preparedStores.map((ps, idx) => {
        const storeDiscount = discounts[idx];
        const storeCoins = coins[idx];
        const storeGrandTotal = balances[idx] - storeCoins;
        const orderCode = 'NR-' + randomUUID().toUpperCase();
        const isAgentCash = paymentMethod === 'TUNAI_AGEN';
        const isCod = paymentMethod === 'COD';
        let cashAgentCode: string | null = null;
        if (isAgentCash) {
          do {
            cashAgentCode = String(randomInt(10000000, 100000000));
          } while (db.prepare('SELECT 1 FROM orders WHERE cash_agent_code = ?').get(cashAgentCode));
        }

        const paymentStatus = isAgentCash
          ? 'WAITING_AGENT_CASH'
          : isCod
          ? 'COD_BAYAR_DI_TEMPAT'
          : 'PAID';
        const orderStatus = isAgentCash ? 'MENUNGGU_BAYAR' : 'DIPROSES';
        const trackingNumber = isAgentCash
          ? null
          : `RESI-${ps.chosenOpt.category.slice(0, 4).toUpperCase()}-${Date.now().toString().slice(-6)}`;

        const orderRes = db
          .prepare(
            `INSERT INTO orders (
              order_code, buyer_id, store_id, subtotal_amount, shipping_cost,
              discount_amount, coins_used, grand_total,
              courier_category, courier_name, local_driver_name, hub_drop_point, is_cargo_recommended,
              payment_method, payment_channel_detail, payment_status, cash_agent_code,
              order_status, tracking_number, shipping_address
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            orderCode,
            userId,
            ps.storeId,
            ps.storeSubtotal,
            ps.chosenOpt.cost,
            storeDiscount,
            storeCoins,
            storeGrandTotal,
            ps.chosenOpt.category,
            ps.chosenOpt.name,
            ps.chosenOpt.driverName || null,
            ps.chosenOpt.hubName || null,
            ps.isCargoRecommended,
            paymentMethod,
            paymentChannelDetail,
            paymentStatus,
            cashAgentCode,
            orderStatus,
            trackingNumber,
            shippingAddress
          );

        const newOrderId = Number(orderRes.lastInsertRowid);

        for (const item of ps.resolvedItems) {
          db.prepare(
            `INSERT INTO order_items (order_id, product_id, product_title, product_emoji, variant, qty, unit_price, applied_tier, is_preorder)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            newOrderId,
            item.id,
            item.title,
            item.image_emoji,
            item.variant,
            item.qty,
            item.pricing.unitPrice,
            item.pricing.appliedTier,
            item.is_preorder ? 1 : 0
          );

          // Deduct stock & preorder quota
          const stock = db.prepare(
            `UPDATE products
             SET stock = stock - ?,
                 sold_count = sold_count + ?,
                 preorder_quota = CASE WHEN is_preorder = 1 AND preorder_quota >= ? THEN preorder_quota - ? ELSE preorder_quota END
             WHERE id = ? AND stock >= ? AND (is_preorder = 0 OR preorder_quota >= ?)`
          ).run(item.qty, item.qty, item.qty, item.qty, item.id, item.qty, item.qty);
          if (!stock.changes) throw new Error('Stok atau kuota pre-order tidak cukup.');

          // Clear item from cart
          db.prepare(`DELETE FROM cart_items WHERE id = ?`).run(item.cart_id);
        }

        const timelineTitle = isAgentCash
          ? `Menunggu Setor Tunai di Agen / BUMDes (Kode: ${cashAgentCode})`
          : `Pesanan Dibuat & Terverifikasi (${paymentChannelDetail})`;
        const timelineDesc = isAgentCash
          ? `Tunjukkan kode ${cashAgentCode} dan uang tunai Rp ${storeGrandTotal.toLocaleString('id-ID')} di Loket Mitra Warung / BUMDes terdekat.`
          : ps.chosenOpt.driverName
          ? `Kurir Lokal Desa ditugaskan: ${ps.chosenOpt.driverName}. Penjual sedang menyiapkan barang.`
          : ps.chosenOpt.hubName
          ? `Pesanan akan dikonsolidasikan melalui ${ps.chosenOpt.hubName} (Hemat Ongkir 40%).`
          : `Pembayaran aman di Rekening Bersama NusaRaya. Pesanan diteruskan ke penjual.`;

        db.prepare(
          `INSERT INTO order_timelines (order_id, status_label, description) VALUES (?, ?, ?)`
        ).run(newOrderId, timelineTitle, timelineDesc);

        const itemsSummary = ps.resolvedItems
          .map(i => `${i.qty}x ${i.title} (${i.variant})`)
          .join(', ');

        pendingWaPayloads.push({
          storeId: ps.storeId,
          orderCode,
          recipientPhone: ps.storePhoneWa,
          recipientName: ps.storeName,
          eventType: isAgentCash ? 'ORDER_WAITING_CASH_AGENT' : 'NEW_PAID_ORDER',
          message: formatOrderWhatsAppMessage({
            orderCode,
            storeName: ps.storeName,
            buyerName: buyer.name,
            buyerAddress: shippingAddress,
            itemsSummary,
            courierName: ps.chosenOpt.name,
            paymentMethod: paymentChannelDetail,
            paymentStatus,
            grandTotal: storeGrandTotal,
          }),
        });

        return {
          orderId: newOrderId,
          orderCode,
          storeName: ps.storeName,
          grandTotal: storeGrandTotal,
          discountAmount: storeDiscount,
          coinsUsed: storeCoins,
          paymentMethod,
          paymentStatus,
          cashAgentCode,
          courierName: ps.chosenOpt.name,
        };
      });

      return results;
    });

    // Dispatch Multi-Channel WhatsApp notifications
    const db = getDb();
    const waDispatches = [];
    const sent = await Promise.allSettled(pendingWaPayloads.map(payload => dispatchWhatsAppNotification(db, payload)));
    for (const [i, result] of sent.entries()) {
      const wp = pendingWaPayloads[i];
      if (result.status === 'fulfilled') waDispatches.push({ orderCode: wp.orderCode, storeName: wp.recipientName, ...result.value });
      else console.error('whatsapp_outbox_failed', { orderCode: wp.orderCode });
    }

    return NextResponse.json({
      ok: true,
      orders: createdOrders,
      whatsappNotifications: waDispatches,
    });
  } catch (error) {
    if (error instanceof Error && !('code' in error)) return failure(error.message);
    console.error('checkout_failed', { userId });
    return failure('Checkout gagal diproses.', 500);
  }
}
