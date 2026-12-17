import { NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { resolveUnitPrice } from '@/lib/pricing';
import { calculateSmartShippingOptions, calculateVolumetricGram } from '@/lib/shipping';
import { dispatchWhatsAppNotification, formatOrderWhatsAppMessage } from '@/lib/whatsapp';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const db = getDb();
  const userId = await getSessionUserId();
  const { searchParams } = new URL(req.url);
  const scope = searchParams.get('scope') || 'buyer';

  let orderRows: any[] = [];
  if (scope === 'seller') {
    const store =
      db.prepare(`SELECT id FROM stores WHERE owner_id = ?`).get(userId) ||
      db.prepare(`SELECT id FROM stores WHERE id = 1`).get();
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
      .all(store.id);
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
    orderRows = db
      .prepare(
        `SELECT o.*, s.name as store_name, s.phone_wa as store_phone_wa, s.kabupaten as store_kabupaten,
                s.badge as store_badge, u.name as buyer_name
         FROM orders o
         JOIN stores s ON s.id = o.store_id
         JOIN users u ON u.id = o.buyer_id
         WHERE o.buyer_id = ?
         ORDER BY o.id DESC`
      )
      .all(userId);
  }

  const orders = orderRows.map((o) => {
    const items = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(o.id);
    const timelines = db
      .prepare(`SELECT * FROM order_timelines WHERE order_id = ? ORDER BY id ASC`)
      .all(o.id);
    return { ...o, items, timelines };
  });

  return NextResponse.json({ orders });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  const body = await req.json();

  const courierSelections: Record<string, string> = body.courier_selections || {};
  const voucherCode = (body.voucher_code || '').trim().toUpperCase();
  const useCoins = Boolean(body.use_coins);
  const paymentMethod = body.payment_method || 'NusaPay';
  const paymentChannelDetail = body.payment_channel_detail || paymentMethod;

  try {
    const pendingWaPayloads: any[] = [];

    const createdOrders = withTransaction((db) => {
      const buyer = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
      if (!buyer) throw new Error('User tidak ditemukan.');

      const shippingAddress =
        (body.shipping_address || '').trim() ||
        `${buyer.address} (${buyer.kabupaten}, ${buyer.province})`;

      const cartRows = db
        .prepare(
          `SELECT c.id as cart_id, c.variant, c.qty,
                  p.*,
                  s.id as store_id, s.name as store_name, s.kabupaten as store_kabupaten,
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
      const storeGroups = new Map<number, any[]>();
      for (const r of cartRows) {
        if (r.stock < r.qty) {
          throw new Error(`Stok "${r.title}" tidak cukup (tersisa ${r.stock}).`);
        }
        if (!storeGroups.has(r.store_id)) storeGroups.set(r.store_id, []);
        storeGroups.get(r.store_id)!.push(r);
      }

      // Calculate totals per store
      let combinedSubtotal = 0;
      let combinedShipping = 0;
      const preparedStores: any[] = [];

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

      // Apply Voucher if valid
      let totalDiscount = 0;
      let appliedVoucherId: number | null = null;
      if (voucherCode) {
        const voucher = db
          .prepare(`SELECT * FROM vouchers WHERE upper(code) = ?`)
          .get(voucherCode);
        if (voucher && combinedSubtotal >= voucher.min_purchase) {
          if (voucher.discount_type === 'SHIPPING') {
            totalDiscount = Math.min(combinedShipping, voucher.max_discount);
          } else if (voucher.discount_type === 'PERCENT') {
            totalDiscount = Math.min(
              voucher.max_discount,
              Math.round((combinedSubtotal * voucher.discount_value) / 100)
            );
          } else {
            totalDiscount = Math.min(combinedSubtotal, voucher.discount_value);
          }
          appliedVoucherId = voucher.id;
        }
      }

      // Apply Koin Nusa (up to 25% of remaining payable)
      const afterDiscount = Math.max(0, combinedSubtotal + combinedShipping - totalDiscount);
      const maxCoinsUsable = Math.min(buyer.nusa_coins, Math.floor(afterDiscount * 0.25));
      const totalCoinsUsed = useCoins ? maxCoinsUsable : 0;
      const finalPayable = Math.max(0, afterDiscount - totalCoinsUsed);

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

      if (appliedVoucherId) {
        db.prepare(
          `UPDATE user_vouchers SET is_used = 1 WHERE user_id = ? AND voucher_id = ?`
        ).run(userId, appliedVoucherId);
      }

      const results: any[] = [];
      const storeCount = preparedStores.length;

      preparedStores.forEach((ps, idx) => {
        // Distribute discount & coins proportionally
        const shareRatio = combinedSubtotal > 0 ? ps.storeSubtotal / combinedSubtotal : 1 / storeCount;
        const storeDiscount =
          idx === storeCount - 1
            ? totalDiscount - results.reduce((a, r) => a + r.discountAmount, 0)
            : Math.round(totalDiscount * shareRatio);
        const storeCoins =
          idx === storeCount - 1
            ? totalCoinsUsed - results.reduce((a, r) => a + r.coinsUsed, 0)
            : Math.round(totalCoinsUsed * shareRatio);

        const storeGrandTotal = Math.max(
          0,
          ps.storeSubtotal + ps.chosenOpt.cost - storeDiscount - storeCoins
        );

        const orderCode = `NR-2026-${Math.floor(1000 + Math.random() * 9000)}-${idx + 1}`;
        const isAgentCash = paymentMethod === 'TUNAI_AGEN';
        const isCod = paymentMethod === 'COD';
        const cashAgentCode = isAgentCash
          ? `NR-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(10 + Math.random() * 89)}`
          : null;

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
          db.prepare(
            `UPDATE products
             SET stock = stock - ?,
                 sold_count = sold_count + ?,
                 preorder_quota = CASE WHEN is_preorder = 1 AND preorder_quota >= ? THEN preorder_quota - ? ELSE preorder_quota END
             WHERE id = ?`
          ).run(item.qty, item.qty, item.qty, item.qty, item.id);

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
          : `Pembayaran aman di Rekening Bersama NusaRaya. Notifikasi WhatsApp telah dikirim ke penjual.`;

        db.prepare(
          `INSERT INTO order_timelines (order_id, status_label, description) VALUES (?, ?, ?)`
        ).run(newOrderId, timelineTitle, timelineDesc);

        const itemsSummary = ps.resolvedItems
          .map((i: any) => `${i.qty}x ${i.title} (${i.variant})`)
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

        results.push({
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
        });
      });

      return results;
    });

    // Dispatch Multi-Channel WhatsApp notifications
    const db = getDb();
    const waDispatches = [];
    for (const wp of pendingWaPayloads) {
      const sent = await dispatchWhatsAppNotification(db, wp);
      waDispatches.push({ orderCode: wp.orderCode, storeName: wp.recipientName, ...sent });
    }

    return NextResponse.json({
      ok: true,
      orders: createdOrders,
      whatsappNotifications: waDispatches,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Checkout gagal' }, { status: 400 });
  }
}
