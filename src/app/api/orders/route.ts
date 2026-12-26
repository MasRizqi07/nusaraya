import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { demoMode } from '@/lib/auth';
import { allocateRupiah, calculateDiscount } from '@/lib/checkout';
import { getDb, withTransaction } from '@/lib/db';
import { resolveUnitPrice } from '@/lib/pricing';
import { calculateSmartShippingOptions, calculateVolumetricGram } from '@/lib/shipping';
import {
  AppError,
  asEnum,
  asOptionalBool,
  asOptionalInt,
  asOptionalString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';
import { dispatchWhatsAppNotification, formatOrderWhatsAppMessage } from '@/lib/whatsapp';

export const runtime = 'nodejs';

const PAYMENT_METHODS = ['NusaPay', 'TUNAI_AGEN', 'QRIS', 'VA_BANK', 'COD'] as const;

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

  if (scope === 'seller' && (actor.role !== 'seller' || !actor.storeId)) {
    return failure('Akses ditolak.', 403);
  }
  if (scope === 'admin' && actor.role !== 'admin') {
    return failure('Akses ditolak.', 403);
  }
  if (!['buyer', 'seller', 'admin'].includes(scope)) {
    return failure('Lingkup pesanan tidak valid.');
  }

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
         ORDER BY o.id DESC LIMIT 100`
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

  const ids = JSON.stringify(orderRows.map((order) => order.id));
  function byOrder(table: 'order_items' | 'order_timelines') {
    const grouped = new Map<number, Record<string, unknown>[]>();
    const rows = db
      .prepare(
        `SELECT * FROM ${table} WHERE order_id IN (SELECT value FROM json_each(?)) ORDER BY order_id, id`
      )
      .all(ids);
    for (const row of rows) {
      const group = grouped.get(row.order_id) ?? [];
      group.push(row);
      grouped.set(row.order_id, group);
    }
    return grouped;
  }

  const items = byOrder('order_items');
  const timelines = byOrder('order_timelines');
  const orders = orderRows.map((order) => ({
    ...order,
    items: items.get(order.id) ?? [],
    timelines: timelines.get(order.id) ?? [],
  }));

  return privateJson({ orders, nextCursor });
}

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const paymentMethod = asEnum(
      body.payment_method,
      PAYMENT_METHODS,
      'Metode pembayaran',
      'NusaPay'
    );
    const useCoins = asOptionalBool(body.use_coins, 'Pilihan koin', false);
    const voucherCode = asOptionalString(body.voucher_code, 'Kode voucher', {
      max: 64,
    }).toUpperCase();
    const paymentChannelDetail = asOptionalString(
      body.payment_channel_detail,
      'Kanal pembayaran',
      { max: 160, fallback: paymentMethod }
    );
    const shippingAddressInput = asOptionalString(
      body.shipping_address,
      'Alamat pengiriman',
      { max: 500 }
    );
    const expectedTotal =
      body.expected_total !== undefined
        ? asOptionalInt(body.expected_total, 'Perkiraan total', 0, {
            min: 0,
            max: 1_000_000_000,
          })
        : undefined;

    const courierSelections: Record<string, string> = {};
    if (body.courier_selections !== undefined && body.courier_selections !== null) {
      if (!isPlainObject(body.courier_selections)) {
        throw new AppError('Pilihan layanan pengiriman tidak valid.', 400);
      }
      for (const [k, v] of Object.entries(body.courier_selections)) {
        if (!/^\d+$/.test(k) || typeof v !== 'string' || v.length > 120) {
          throw new AppError('Pilihan layanan pengiriman tidak valid.', 400);
        }
        courierSelections[k] = v;
      }
    }

    const pendingWaPayloads: Parameters<typeof dispatchWhatsAppNotification>[1][] = [];

    const createdOrders = withTransaction((db) => {
      const buyer = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
      if (!buyer) throw new AppError('Akun pembeli tidak ditemukan.', 404);

      const shippingAddress =
        shippingAddressInput || `${buyer.address} (${buyer.kabupaten}, ${buyer.province})`;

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
        throw new AppError('Tidak ada produk terpilih di keranjang.', 400);
      }

      const storeGroups = new Map<number, OrderLine[]>();
      for (const r of cartRows) {
        if (!demoMode && (r.store_owner_id === null || r.store_owner_id <= 4)) {
          throw new AppError('Toko contoh hanya menerima pesanan dalam mode demo.', 400);
        }
        if (r.store_owner_id === userId) {
          throw new AppError('Anda tidak dapat membeli produk dari toko sendiri.', 400);
        }
        if (paymentMethod === 'COD' && !r.is_cod_supported) {
          throw new AppError('Salah satu produk tidak mendukung COD.', 400);
        }
        if (!Number.isSafeInteger(r.qty) || r.qty < 1) {
          throw new AppError('Jumlah produk tidak valid.', 400);
        }
        if (r.stock < r.qty) {
          throw new AppError(`Stok "${r.title}" tidak cukup (tersisa ${r.stock}).`, 409);
        }
        if (!storeGroups.has(r.store_id)) storeGroups.set(r.store_id, []);
        storeGroups.get(r.store_id)!.push(r);
      }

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

        if (!chosenOpt || (chosenOptId && chosenOpt.id !== chosenOptId)) {
          throw new AppError('Pilih ulang layanan pengiriman yang tersedia.', 400);
        }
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

      const voucher = voucherCode
        ? db
            .prepare(
              `SELECT v.*, uv.is_used FROM vouchers v JOIN user_vouchers uv ON uv.voucher_id = v.id
               WHERE uv.user_id = ? AND v.code = ?`
            )
            .get(userId, voucherCode)
        : undefined;
      const totalDiscount = calculateDiscount(voucher, combinedSubtotal, combinedShipping);
      if (voucherCode && !totalDiscount) {
        throw new AppError(
          'Voucher belum diklaim, telah dipakai, habis, atau minimum belanja belum tercapai.',
          400
        );
      }

      const afterDiscount = Math.max(0, combinedSubtotal + combinedShipping - totalDiscount);
      const maxCoinsUsable = Math.min(buyer.nusa_coins, Math.floor(afterDiscount * 0.25));
      const totalCoinsUsed = useCoins ? maxCoinsUsable : 0;
      const finalPayable = Math.max(0, afterDiscount - totalCoinsUsed);

      if (expectedTotal !== undefined && expectedTotal !== finalPayable) {
        throw new AppError('Total berubah. Muat ulang keranjang dan periksa tagihan.', 400);
      }
      if (paymentMethod === 'NusaPay' && buyer.nusapay_balance < finalPayable) {
        throw new AppError(
          `Saldo NusaPay tidak cukup (Saldo: Rp ${buyer.nusapay_balance.toLocaleString('id-ID')}, Tagihan: Rp ${finalPayable.toLocaleString('id-ID')}).`,
          400
        );
      }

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
          `PAY-${randomBytes(4).toString('hex').toUpperCase()}`
        );
      }

      if (totalCoinsUsed > 0) {
        db.prepare(`UPDATE users SET nusa_coins = nusa_coins - ? WHERE id = ?`).run(
          totalCoinsUsed,
          userId
        );
      }

      if (voucher) {
        db.prepare(
          'UPDATE user_vouchers SET is_used = 1 WHERE user_id = ? AND voucher_id = ?'
        ).run(userId, voucher.id);
        db.prepare('UPDATE vouchers SET quota = quota - 1 WHERE id = ?').run(voucher.id);
      }

      const discounts = allocateRupiah(
        totalDiscount,
        preparedStores.map((store) =>
          voucher?.discount_type === 'SHIPPING' ? store.chosenOpt.cost : store.storeSubtotal
        )
      );
      const balances = preparedStores.map(
        (store, i) => store.storeSubtotal + store.chosenOpt.cost - discounts[i]
      );
      const coins = allocateRupiah(totalCoinsUsed, balances);

      const results = preparedStores.map((ps, idx) => {
        const storeDiscount = discounts[idx];
        const storeCoins = coins[idx];
        const storeGrandTotal = balances[idx] - storeCoins;
        const orderCode = 'NR-' + randomUUID().toUpperCase();
        const isAgentCash = paymentMethod === 'TUNAI_AGEN';
        const isCod = paymentMethod === 'COD';
        // Outside demoMode, QRIS and VA_BANK require external settlement before fulfillment.
        const requiresExternalSettlement =
          !demoMode && (paymentMethod === 'QRIS' || paymentMethod === 'VA_BANK');

        let cashAgentCode: string | null = null;
        if (isAgentCash) {
          do {
            cashAgentCode = String(randomInt(10000000, 100000000));
          } while (
            db.prepare('SELECT 1 FROM orders WHERE cash_agent_code = ?').get(cashAgentCode)
          );
        }

        const paymentStatus = isAgentCash
          ? 'WAITING_AGENT_CASH'
          : requiresExternalSettlement
          ? 'WAITING_PAYMENT'
          : isCod
          ? 'COD_BAYAR_DI_TEMPAT'
          : 'PAID';
        const orderStatus =
          isAgentCash || requiresExternalSettlement ? 'MENUNGGU_BAYAR' : 'DIPROSES';
        const trackingNumber =
          isAgentCash || requiresExternalSettlement
            ? null
            : `RESI-${ps.chosenOpt.category.slice(0, 4).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;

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

          const stock = db
            .prepare(
              `UPDATE products
               SET stock = stock - ?,
                   sold_count = sold_count + ?,
                   preorder_quota = CASE WHEN is_preorder = 1 AND preorder_quota >= ? THEN preorder_quota - ? ELSE preorder_quota END
               WHERE id = ? AND stock >= ? AND (is_preorder = 0 OR preorder_quota >= ?)`
            )
            .run(item.qty, item.qty, item.qty, item.qty, item.id, item.qty, item.qty);
          if (!stock.changes) {
            throw new AppError('Stok atau kuota pre-order tidak cukup.', 409);
          }

          db.prepare(`DELETE FROM cart_items WHERE id = ?`).run(item.cart_id);
        }

        const timelineTitle = isAgentCash
          ? `Menunggu Setor Tunai di Agen / BUMDes (Kode: ${cashAgentCode})`
          : requiresExternalSettlement
          ? `Menunggu Verifikasi Pembayaran (${paymentChannelDetail})`
          : `Pesanan Dibuat (${paymentChannelDetail})`;
        const timelineDesc = isAgentCash
          ? `Tunjukkan kode ${cashAgentCode} dan uang tunai Rp ${storeGrandTotal.toLocaleString('id-ID')} di Loket Mitra Warung / BUMDes terdekat.`
          : requiresExternalSettlement
          ? `Selesaikan pembayaran melalui ${paymentChannelDetail}. Pesanan diproses setelah konfirmasi pembayaran terverifikasi.`
          : ps.chosenOpt.driverName
          ? `Kurir lokal ditugaskan: ${ps.chosenOpt.driverName}. Penjual sedang menyiapkan barang.`
          : ps.chosenOpt.hubName
          ? `Pesanan akan dikonsolidasikan melalui ${ps.chosenOpt.hubName}.`
          : `Pesanan diteruskan ke penjual untuk pengemasan.`;

        db.prepare(
          `INSERT INTO order_timelines (order_id, status_label, description) VALUES (?, ?, ?)`
        ).run(newOrderId, timelineTitle, timelineDesc);

        const itemsSummary = ps.resolvedItems
          .map((i) => `${i.qty}x ${i.title} (${i.variant})`)
          .join(', ');

        pendingWaPayloads.push({
          storeId: ps.storeId,
          orderCode,
          recipientPhone: ps.storePhoneWa,
          recipientName: ps.storeName,
          eventType: isAgentCash
            ? 'ORDER_WAITING_CASH_AGENT'
            : requiresExternalSettlement
            ? 'ORDER_WAITING_PAYMENT'
            : 'NEW_PAID_ORDER',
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
          orderStatus,
          cashAgentCode,
          courierName: ps.chosenOpt.name,
        };
      });

      return results;
    });

    const db = getDb();
    const waDispatches = [];
    const sent = await Promise.allSettled(
      pendingWaPayloads.map((payload) => dispatchWhatsAppNotification(db, payload))
    );
    for (const [i, result] of sent.entries()) {
      const wp = pendingWaPayloads[i];
      if (result.status === 'fulfilled') {
        waDispatches.push({
          orderCode: wp.orderCode,
          storeName: wp.recipientName,
          ...result.value,
        });
      } else {
        console.error('whatsapp_outbox_failed', { orderCode: wp.orderCode });
      }
    }

    return privateJson({
      ok: true,
      orders: createdOrders,
      whatsappNotifications: waDispatches,
    });
  } catch (error) {
    return handleRouteError(error, 'Checkout gagal diproses.', 'checkout_failed');
  }
}
