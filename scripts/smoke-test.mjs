import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';

const listener = createServer();
listener.listen(0, '127.0.0.1');
await once(listener, 'listening');
const PORT = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const BASE = `http://127.0.0.1:${PORT}`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForServer(maxAttempts = 40) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return true;
    } catch (error) {
      if (error.cause?.code !== 'ECONNREFUSED') throw error;
    }
    await sleep(500);
  }
  throw new Error('Server did not become ready in time');
}

async function runTests(demo) {
  console.log(
    `Starting NusaRaya server verification (demoMode=${demo ? '1' : '0'})...`
  );
  const nextCli = './node_modules/next/dist/bin/next';
  const dataDir = await mkdtemp(join(tmpdir(), 'nusaraya-smoke-'));
  const server = spawn(
    process.execPath,
    [nextCli, 'start', '-H', '127.0.0.1', '-p', String(PORT)],
    {
      cwd: process.cwd(),
      stdio: 'inherit',
      env: {
        ...process.env,
        NUSARAYA_DATA_DIR: dataDir,
        NUSARAYA_DEMO: demo ? '1' : '0',
        NUSARAYA_AUTH_SECRET: randomBytes(32).toString('hex'),
        WHATSAPP_API_URL: '',
        WHATSAPP_API_TOKEN: '',
      },
    }
  );

  try {
    await waitForServer();
    console.log('Server online at', BASE);

    // Healthcheck verification
    const healthRes = await fetch(`${BASE}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.database, 'ok');
    assert.equal(health.demoMode, demo);

    let session = '';
    const request = (path, options = {}) =>
      fetch(BASE + path, {
        ...options,
        headers: { ...options.headers, Cookie: session },
      });
    const send = (path, body, method = 'POST') =>
      request(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    async function useRole(role) {
      const response = await send('/api/auth', { action: 'switch_demo', role });
      assert.equal(response.status, 200);
      session = response.headers.get('set-cookie').split(';')[0];
      assert.equal((await (await request('/api/auth')).json()).user.role, role);
    }

    if (!demo) {
      const initial = await (await request('/api/auth')).json();
      assert.equal(initial.demoMode, false);
      assert.equal(initial.user, null);
      assert.equal((await request('/api/cart')).status, 401);
      assert.equal(
        (await send('/api/auth', { action: 'switch_demo', role: 'buyer' })).status,
        403
      );

      const profile = {
        name: 'Toko Uji',
        email: 'uji@example.invalid',
        password: randomBytes(16).toString('hex'),
      };
      const registered = await send('/api/auth', {
        action: 'register',
        role: 'seller',
        ...profile,
      });
      assert.equal(registered.status, 200);
      const cookie = registered.headers.get('set-cookie');
      assert.match(cookie, /HttpOnly/i);
      assert.match(cookie, /Secure/i);
      assert.match(cookie, /SameSite=Lax/i);
      session = cookie.split(';')[0];

      // P0-4: Non-demo registration starts with 0 balance & 0 coins
      const sellerAuth = await (await request('/api/auth')).json();
      assert.equal(sellerAuth.user.nusapay_balance, 0, 'Non-demo register must start with 0 balance');
      assert.equal(sellerAuth.user.nusa_coins, 0, 'Non-demo register must start with 0 coins');

      // P0-1: Non-demo self top-up is forbidden
      assert.equal(
        (await send('/api/wallet', { action: 'topup', amount: 1000000 })).status,
        403,
        'Non-demo wallet self top-up must return 403'
      );

      // P0-8 & P0-9: Boolean/NaN fuzzing & unsafe image_url must return 400 (never 500)
      assert.equal(
        (await send('/api/auth', {
          action: 'update_location',
          kabupaten: 'A',
          province: 'B',
          island: 'C',
          address: true,
        })).status,
        400,
        'Boolean address must return 400'
      );
      assert.equal(
        (await send('/api/products', {
          title: 'Produk XSS',
          price: 20000,
          image_url: 'javascript:alert(1)',
        })).status,
        400,
        'javascript: image_url must return 400'
      );
      assert.equal(
        (await send('/api/products', {
          title: 'Produk SVG',
          price: 20000,
          image_url: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        })).status,
        400,
        'SVG data URI must return 400'
      );
      assert.equal(
        (await send('/api/products', {
          title: 'Produk Bad Weight',
          price: 20000,
          weight_gram: 'abc',
          category: true,
        })).status,
        400,
        'Invalid field types must return 400'
      );

      // P0-5: Non-demo financing cannot spoof 0% interest and does not auto-credit wallet
      assert.equal(
        (await send('/api/financing', {
          amount: 1000000,
          tenor_months: 6,
          scheme_id: 'talangan_0',
        })).status,
        403,
        'Low-score store cannot claim Tier A+ 0% loan'
      );
      const nonDemoLoanRes = await send('/api/financing', {
        amount: 1000000,
        tenor_months: 6,
        scheme_id: 'modal_panen',
      });
      assert.equal(nonDemoLoanRes.status, 200);
      const nonDemoLoan = await nonDemoLoanRes.json();
      assert.equal(nonDemoLoan.loan.status, 'MENUNGGU_VERIFIKASI');
      assert.equal(
        (await (await request('/api/auth')).json()).user.nusapay_balance,
        0,
        'Non-demo loan must not auto-credit wallet before verification'
      );

      const seller = await (await request('/api/pos')).json();
      assert.equal(seller.products.length, 0);
      const product = await send('/api/products', { title: 'Kopi Uji', price: 15000, stock: 5 });
      assert.equal(product.status, 200);
      const { productId } = await product.json();
      const getProduct = async () => (await (await request('/api/products/' + productId)).json()).product;
      assert.equal((await getProduct()).review_count, 0);

      // P1: Enabling is_preorder via PATCH ensures preorder_quota >= 1
      assert.equal(
        (await send('/api/products/' + productId, { is_preorder: true }, 'PATCH')).status,
        200
      );
      assert.ok((await getProduct()).preorder_quota >= 1);
      assert.equal(
        (await send('/api/products/' + productId, { is_preorder: false }, 'PATCH')).status,
        200
      );

      assert.equal((await send('/api/cart', { product_id: productId, qty: 1 })).status, 200);
      assert.equal((await send('/api/orders', { payment_method: 'QRIS' })).status, 400, 'No self-purchase');
      assert.equal((await send('/api/auth', { action: 'logout' })).status, 200);
      assert.equal((await request('/api/pos')).status, 401, 'Logout revokes the server session');
      session = '';
      const login = await send('/api/auth', { action: 'login', ...profile });
      assert.equal(login.status, 200);
      session = login.headers.get('set-cookie').split(';')[0];
      assert.equal((await request('/api/pos')).status, 200);
      const sellerSession = session;

      session = '';
      const buyer = await send('/api/auth', {
        action: 'register',
        name: 'Pembeli Uji',
        email: 'buyer@example.invalid',
        password: randomBytes(16).toString('hex'),
      });
      assert.equal(buyer.status, 200);
      const buyerSession = buyer.headers.get('set-cookie').split(';')[0];
      session = buyerSession;

      // P0-2: Non-demo QRIS creates WAITING_PAYMENT order and blocks premature fulfillment
      assert.equal((await send('/api/cart', { product_id: productId, qty: 1 })).status, 200);
      const qrisPurchase = await send('/api/orders', { payment_method: 'QRIS' });
      assert.equal(qrisPurchase.status, 200);
      const qrisOrder = (await qrisPurchase.json()).orders[0];
      assert.equal(qrisOrder.paymentStatus, 'WAITING_PAYMENT');
      assert.equal(qrisOrder.orderStatus, 'MENUNGGU_BAYAR');
      session = sellerSession;
      assert.equal(
        (await send('/api/orders/' + qrisOrder.orderId, {
          action: 'advance_status',
          target_status: 'DIKEMAS_UMKM',
        }, 'PATCH')).status,
        400,
        'Seller cannot ship unpaid QRIS order in non-demo mode'
      );

      // P0-3: COD completion does NOT mint seller NusaPay wallet balance
      session = buyerSession;
      assert.equal((await send('/api/cart', { product_id: productId, qty: 1 })).status, 200);
      const purchase = await send('/api/orders', { payment_method: 'COD' });
      assert.equal(purchase.status, 200);
      const path = '/api/orders/' + (await purchase.json()).orders[0].orderId;
      session = sellerSession;
      for (const target_status of ['DIKEMAS_UMKM', 'DIJEMPUT_KURIR', 'DALAM_PENGIRIMAN', 'TIBA_DI_TUJUAN']) {
        assert.equal((await send(path, { action: 'advance_status', target_status }, 'PATCH')).status, 200);
      }
      session = buyerSession;
      assert.equal((await send(path, { action: 'advance_status', target_status: 'SELESAI' }, 'PATCH')).status, 200);
      session = sellerSession;
      assert.equal(
        (await (await request('/api/auth')).json()).user.nusapay_balance,
        0,
        'COD completion must not mint digital NusaPay balance for seller'
      );
      const posAfterCod = await (await request('/api/pos')).json();
      assert.ok(
        posAfterCod.ledger.some((l) => l.category.includes('COD')),
        'COD completion must record store cashflow entry'
      );

      session = buyerSession;
      assert.equal((await send(path, { action: 'submit_review', rating: 3 }, 'PATCH')).status, 200);
      assert.equal((await getProduct()).rating, 3);
      assert.equal((await getProduct()).review_count, 1);
      assert.equal((await send('/api/cart', { product_id: 1, qty: 1 })).status, 200);
      assert.equal((await send('/api/orders', { payment_method: 'QRIS' })).status, 400, 'Demo store disabled');
      assert.equal(
        (await send('/api/orders/1', { action: 'advance_status', target_status: 'TIBA_DI_TUJUAN' }, 'PATCH')).status,
        403,
        'Unrelated user receives 403 on foreign order'
      );
      console.log('Non-demo security, COD ledger, QRIS unpaid guard, fuzzing, and session checks passed.');
      return;
    }

    // 1. Catalog, Geo-Cultural Filters & PWA Assets
    const prodRes = await request(`/api/products`);
    const prodData = await prodRes.json();
    assert.ok(prodData.products.length >= 18, 'Should seed >= 18 authentic Nusantara products');
    assert.ok(prodData.stores.length >= 8, 'Should seed >= 8 regional stores');

    const swRes = await fetch(`${BASE}/sw.js`);
    assert.equal(swRes.status, 200, 'PWA Offline Service Worker sw.js must be served');
    const iconRes = await fetch(`${BASE}/icon-192.png`);
    assert.equal(iconRes.status, 200, 'PWA 192x192 PNG icon must be served');

    // Related products include resolved product photos
    const p1Detail = await (await request(`/api/products/1`)).json();
    assert.ok(p1Detail.related.every((r) => Boolean(r.image_url)), 'Related products must have image_url');
    console.log('[1/10] Seeded catalog, related photos & PWA assets verified');

    // 2. Pillar 1A: Copywriting & Multi-Tier Wholesale Generator (seller-only)
    await useRole('buyer');
    assert.equal(
      (await send('/api/ai-umkm', { keywords: 'kopi' })).status,
      403,
      'ai-umkm must require seller role'
    );
    await useRole('seller');
    assert.equal(
      (await send('/api/ai-umkm', { keywords: 'kopi', base_price: 'abc' })).status,
      400,
      'Non-numeric base_price must return 400'
    );
    const aiRes = await send(`/api/ai-umkm`, {
      keywords: 'tenun ikat pewarna alam mengkudu',
      origin: 'Kab. Sumba Timur, NTT',
      cultural_tag: 'Kriya_Tenun',
      base_price: 250000,
      is_preorder: true,
    });
    const aiData = await aiRes.json();
    assert.ok(aiData.ok && aiData.generated.wholesale_tiers.length === 3, 'Should generate 3 wholesale tiers');
    console.log('[2/10] Pillar 1A Copywriting & Multi-Tier Pricing Advisor verified');

    await useRole('buyer');
    assert.equal((await request('/api/admin')).status, 403);
    assert.equal((await request('/api/orders?scope=seller')).status, 403);
    assert.equal((await request('/api/pos')).status, 403);
    assert.equal((await request('/api/cart', { method: 'POST', body: '{' })).status, 400);
    assert.equal((await send('/api/cart', { product_id: 1, qty: 1.5 })).status, 400);
    assert.equal((await send('/api/cart', { action: 'update_qty', cart_id: true, qty: 1 })).status, 400);

    // Chat store financial leak check & invalid store_id guard
    const chatGet = await (await request('/api/chat?store_id=1')).json();
    assert.equal(chatGet.store.credit_score, undefined, 'Chat must not expose store financials');
    assert.equal((await send('/api/chat', { store_id: 'abc', message: 'halo' })).status, 400);
    assert.equal((await send('/api/chat', { store_id: 999999, message: 'halo' })).status, 404);

    // Concurrent wishlist toggle race must never 500
    const wishStatuses = await Promise.all([
      send('/api/wishlist', { product_id: 1 }),
      send('/api/wishlist', { product_id: 1 }),
    ]);
    assert.ok(wishStatuses.every((r) => r.status === 200));

    await useRole('seller');
    // 3. Pillar 1B: Physical Store POS Real-Time Stock Sync
    const beforeP1 = await (await request(`/api/products/1`)).json();
    const initialStock = beforeP1.product.stock;

    const posRes = await send(`/api/pos`, {
      action: 'checkout_pos',
      items: [{ product_id: 1, qty: 2 }],
      customer_name: 'Pembeli Fisik Uji Smoke',
      payment_method: 'TUNAI',
      cash_received: 150000,
    });
    const posJson = await posRes.json();
    assert.ok(posJson.ok && posJson.receipt.receiptCode.startsWith('POS-'), 'POS receipt created');

    const afterP1 = await (await request(`/api/products/1`)).json();
    assert.equal(afterP1.product.stock, initialStock - 2, 'Online stock must drop after POS sale');
    console.log('[3/10] Pillar 1B Physical POS Checkout -> Real-Time Stock Sync verified');

    await useRole('buyer');
    // 4. Pillar 2: Hyper-Local Ojek Desa, Hub BUMDes & Volumetric Cargo
    assert.equal(
      (await send('/api/shipping', { weight_gram: 'abc', qty: 1 })).status,
      400,
      'Non-numeric shipping weight must return 400'
    );
    const berasMerapi = prodData.products.find((p) => p.sku === 'SLM-BRS-10KG');
    const kursiRotan = prodData.products.find((p) => p.sku === 'KLM-RTN-SET');

    const localShip = await (
      await send(`/api/shipping`, {
        product_id: berasMerapi.id,
        qty: 1,
        buyerKabupaten: 'Kab. Sleman',
        buyerProvince: 'DI Yogyakarta',
        buyerIsland: 'Jawa',
      })
    ).json();
    assert.ok(
      localShip.analysis.options.some((o) => o.category === 'Ojek_Desa'),
      'Same kabupaten must unlock Ojek Desa delivery'
    );

    const cargoShip = await (
      await send(`/api/shipping`, {
        product_id: kursiRotan.id,
        qty: 1,
      })
    ).json();
    assert.equal(cargoShip.analysis.isCargoRecommended, true, 'Large craft must recommend Cargo');
    assert.ok(
      cargoShip.analysis.options.some((o) => o.category === 'Hub_Konsolidasi'),
      'Must offer Hub BUMDes consolidation shipping'
    );
    console.log('[4/10] Pillar 2 Ojek Desa, Hub BUMDes & Volumetric Cargo verified');

    // 5. Pillar 3A: PPOB Server Catalog Enforcement
    assert.equal(
      (await send('/api/ppob', {
        service_type: 'TOKEN_PLN',
        customer_number: '54120099881',
        product_label: 'Tampered Token',
        amount: 5000,
      })).status,
      400,
      'PPOB must reject arbitrary client amount outside catalog'
    );
    const ppobRes = await (
      await send(`/api/ppob`, {
        sku: 'pln-50',
        customer_number: '54120099881',
      })
    ).json();
    assert.match(ppobRes.receipt.tokenOrRef, /^\d{4}-\d{4}-\d{4}-\d{4}-\d{4}$/, 'Must generate 20-digit PLN token');
    assert.equal(ppobRes.receipt.amount, 51500);
    console.log('[5/10] Pillar 3A PPOB Server Catalog & 20-Digit PLN Token verified');

    // 6. Pillar 3B & 5: Multi-Tier Cart -> Kode Tunai Agen -> Mitra Cash-In -> WA Alert
    await send(`/api/cart`, { action: 'add', product_id: 1, qty: 6, variant: 'Biji Sangrai (Whole Bean)' });

    const cartCheck = await (await request(`/api/cart`)).json();
    assert.ok(!Object.hasOwn(cartCheck.buyer, 'password_hash'));
    assert.equal((await send('/api/cart', { product_id: 1, qty: initialStock - 6, variant: 'Giling Halus (Tubruk)' })).status, 409);
    assert.equal((await send('/api/orders', { expected_total: 1 })).status, 400);
    assert.equal(cartCheck.storeGroups[0].items[0].is_wholesale, true, 'Wholesale tier activated');

    assert.equal((await send('/api/cart', { product_id: 1, qty: 1, variant: 'Giling Halus (Tubruk)' })).status, 200);
    const orderRes = await (
      await send(`/api/orders`, {
        payment_method: 'TUNAI_AGEN',
        payment_channel_detail: 'Setor Tunai di Agen Mitra Warung / BUMDes',
        voucher_code: 'ONGKIRNUSA',
        use_coins: true,
      })
    ).json();
    assert.ok(orderRes.ok && orderRes.orders[0].cashAgentCode, 'Must issue 8-digit Cash-In Code');
    const cashCode = orderRes.orders[0].cashAgentCode;
    const createdOrderId = orderRes.orders[0].orderId;

    const patch = (data, id = createdOrderId) => send('/api/orders/' + id, data, 'PATCH');
    const advance = (target_status, id) => patch({ action: 'advance_status', target_status }, id);
    const review = (rating, comment) => patch({ action: 'submit_review', rating, comment });
    await useRole('seller');
    assert.equal((await advance('DIKEMAS_UMKM')).status, 400, 'Wait for cash settlement');
    assert.match(cashCode, /^\d{8}$/);

    await useRole('mitra');
    const cashInRes = await (await send(`/api/cash-in`, { cash_agent_code: cashCode })).json();
    assert.ok(cashInRes.ok && cashInRes.settled.agentCommission === 2500, 'Mitra Cash-In settlement succeeded');
    assert.equal((await send('/api/cash-in', { cash_agent_code: cashCode })).status, 400);
    assert.equal((await send('/api/mitra/kasbon', { action: 'mark_paid', id: 999999 })).status, 404);

    await useRole('seller');
    const waLogs = await (await request(`/api/notifications/whatsapp`)).json();
    assert.ok(
      waLogs.logs.some((l) => l.event_type === 'CASH_IN_SETTLED'),
      'WhatsApp Outbox recorded CASH_IN_SETTLED'
    );
    console.log('[6/10] Pillar 3B & 5 Wholesale -> Kode Tunai Agen -> Mitra Cash-In -> WA verified');

    // 7. Pillar 3C: NusaModal UMKM Credit Scoring & Server Scheme Catalog
    const finGet = await (await request(`/api/financing`)).json();
    assert.ok(finGet.scoring.score >= 500 && finGet.scoring.score <= 850);
    const finPost = await (
      await send(`/api/financing`, {
        amount: 1500000,
        tenor_months: 3,
        scheme_id: 'talangan_0',
      })
    ).json();
    assert.ok(finPost.ok && finPost.loan.amount === 1500000, 'UMKM capital disbursement succeeded');
    console.log('[7/10] Pillar 3C NusaModal Credit Scoring (Score:', finGet.scoring.score + ') verified');

    // 8. Pillar 4A: NusaJastip Escrow Booking, Completion & Cancellation
    await useRole('buyer');
    // Self-booking guard: create trip as buyer, then try to book own trip
    const ownTripRes = await (
      await send('/api/jastip', {
        action: 'create_trip',
        origin_city: 'Kota Yogyakarta',
        origin_province: 'DI Yogyakarta',
        destination_city: 'Jakarta Selatan',
        departure_date: 'Besok 09:00 WIB',
        capacity_kg: 5,
        fee_per_kg: 25000,
        specialty_items: 'Bakpia Pathok Hangat',
      })
    ).json();
    assert.ok(ownTripRes.ok && ownTripRes.tripId);
    assert.equal(
      (await send('/api/jastip', {
        action: 'request_jastip',
        trip_id: ownTripRes.tripId,
        item_description: 'Self book test',
        weight_kg: 1,
        estimated_item_budget: 50000,
      })).status,
      400,
      'Self-booking Jastip trip must be rejected'
    );

    const balBeforeJastip = (await (await request('/api/auth')).json()).user.nusapay_balance;
    const jastipBook1 = await (
      await send(`/api/jastip`, {
        action: 'request_jastip',
        trip_id: 1,
        item_description: 'Gudeg Kendil Basah Hangat',
        weight_kg: 1,
        estimated_item_budget: 65000,
      })
    ).json();
    assert.ok(jastipBook1.ok && jastipBook1.booking.totalEscrow > 65000);
    // Cancel & refund test
    const cancelRes = await (
      await send('/api/jastip', { action: 'cancel_request', request_id: jastipBook1.booking.id })
    ).json();
    assert.ok(cancelRes.ok && cancelRes.refunded.amountRefunded === jastipBook1.booking.totalEscrow);
    assert.equal(
      (await (await request('/api/auth')).json()).user.nusapay_balance,
      balBeforeJastip,
      'Cancel must refund full escrow balance'
    );
    // Book & release escrow to traveler
    const jastipBook2 = await (
      await send(`/api/jastip`, {
        action: 'request_jastip',
        trip_id: 1,
        item_description: 'Bakpia Kukus Tugu',
        weight_kg: 1,
        estimated_item_budget: 55000,
      })
    ).json();
    const completeRes = await (
      await send('/api/jastip', { action: 'complete_request', request_id: jastipBook2.booking.id })
    ).json();
    assert.ok(completeRes.ok && completeRes.settled.amountReleased === jastipBook2.booking.totalEscrow);
    assert.equal(
      (await send('/api/jastip', { action: 'complete_request', request_id: jastipBook2.booking.id })).status,
      400,
      'Double escrow release must be rejected'
    );
    console.log('[8/10] Pillar 4A NusaJastip Escrow Book, Release, Cancel & Self-Book Guard verified');

    // 9. Pillar 4B: Admin Certification Idempotency & Validation
    await useRole('admin');
    assert.equal(
      (await send('/api/admin', { action: 'certify_store', store_id: 9999, badge: 'Asli_Daerah' })).status,
      404
    );
    assert.equal(
      (await send('/api/admin', { action: 'certify_store', store_id: 3, badge: 'INVALID_BADGE' })).status,
      400
    );
    assert.equal(
      (await send('/api/vouchers', {
        action: 'create',
        code: 'BADPCT',
        title: 'Bad Percent',
        discount_type: 'PERCENT',
        discount_value: 150,
      })).status,
      400,
      'PERCENT voucher > 100 must return 400'
    );
    const certRes = await (
      await send(`/api/admin`, {
        action: 'certify_store',
        store_id: 3,
        badge: 'Asli_Daerah',
        cert_number: 'DINAS-DIY-2026-VERIFIED',
        cert_authority: 'Dinas Koperasi & UKM DI Yogyakarta',
      })
    ).json();
    assert.ok(certRes.ok);
    const adminAfter1 = await (await request('/api/admin')).json();
    const score1 = adminAfter1.stores.find((s) => s.id === 3).credit_score;
    await send(`/api/admin`, {
      action: 'certify_store',
      store_id: 3,
      badge: 'Asli_Daerah',
      cert_number: 'DINAS-DIY-2026-VERIFIED',
      cert_authority: 'Dinas Koperasi & UKM DI Yogyakarta',
    });
    const adminAfter2 = await (await request('/api/admin')).json();
    assert.equal(
      adminAfter2.stores.find((s) => s.id === 3).credit_score,
      score1,
      'Repeated certification must not inflate credit score'
    );
    console.log('[9/10] Pillar 4B Admin Certification Idempotency & Voucher Validation verified');

    assert.equal((await advance('DIKEMAS_UMKM')).status, 403, 'Admin cannot ship a managed order');
    await useRole('buyer');
    const balance = async () => (await (await request('/api/auth')).json()).user;
    const history = async (query = '') => (await request('/api/orders' + query)).json();
    const order = (await history()).orders.find((o) => o.id === createdOrderId);
    assert.equal(order.items.length, 2);
    assert.equal((await advance('SELESAI')).status, 400);
    assert.equal((await advance('DIKEMAS_UMKM')).status, 400);
    assert.equal((await review(5)).status, 400);
    assert.equal((await send('/api/products/1', { action: 'review', rating: 5 })).status, 403);
    const coins = (await balance()).nusa_coins;

    await useRole('seller');
    const sellerBalance = (await balance()).nusapay_balance;
    assert.equal((await advance('TIBA_DI_TUJUAN')).status, 400);
    const packing = await Promise.all([advance('DIKEMAS_UMKM'), advance('DIKEMAS_UMKM')]);
    assert.deepEqual(packing.map((r) => r.status).sort(), [200, 400]);
    for (const status of ['DIJEMPUT_KURIR', 'DALAM_PENGIRIMAN', 'TIBA_DI_TUJUAN']) {
      assert.equal((await (await advance(status)).json()).nextStatus, status);
    }
    assert.equal((await advance('SELESAI')).status, 400);
    assert.equal((await balance()).nusapay_balance, sellerBalance);

    await useRole('buyer');
    const completed = await Promise.all([advance('SELESAI'), advance('SELESAI')]);
    assert.deepEqual(completed.map((r) => r.status).sort(), [200, 400]);
    const before = await balance();
    assert.equal(before.nusa_coins, coins + Math.max(250, Math.round(order.grand_total * 0.01)));

    await useRole('seller');
    assert.equal((await balance()).nusapay_balance, sellerBalance + order.subtotal_amount);
    const sellerWallet = await (await request('/api/wallet')).json();
    assert.ok(
      sellerWallet.transactions.some((tx) => tx.reference_code === order.order_code && tx.tx_type === 'CREDIT'),
      'Escrow payout must create wallet_transactions ledger row'
    );
    assert.equal((await review(4)).status, 400);

    await useRole('buyer');
    const detail = async () => (await request('/api/products/1')).json();
    const original = await detail();
    assert.equal((await review(0)).status, 400);
    assert.equal((await review(4, 'x'.repeat(1001))).status, 400);
    const reviews = await Promise.all([review(4, '   '), review(4)]);
    assert.deepEqual(reviews.map((r) => r.status).sort(), [200, 400]);
    const updated = await detail();
    assert.equal(updated.reviews.length, original.reviews.length + 1);
    assert.equal(updated.reviews[0].comment, '');
    assert.equal(updated.product.review_count, original.product.review_count + 1);
    assert.equal(
      updated.product.rating,
      (original.product.rating * original.product.review_count + 4) / updated.product.review_count
    );

    for (const product_id of [1, 6]) assert.equal((await send('/api/cart', { product_id, qty: 1 })).status, 200);
    assert.equal((await send('/api/orders', { voucher_code: 'ONGKIRNUSA' })).status, 400);
    const placed = await Promise.all([1, 2].map(() => send('/api/orders', { use_coins: true })));
    assert.deepEqual(placed.map((r) => r.status).sort(), [200, 400]);
    const receipt = await placed.find((r) => r.ok).json();
    assert.equal(receipt.orders.length, 2);
    assert.equal(
      receipt.orders.reduce((sum, row) => sum + row.grandTotal, 0),
      before.nusapay_balance - (await balance()).nusapay_balance
    );
    const unmanaged = (await history()).orders.find(
      (o) => o.store_id === 3 && o.order_status === 'DIPROSES'
    );
    assert.ok(unmanaged);
    await useRole('admin');
    const admin = await (await request('/api/admin')).json();
    assert.ok(admin.demoShipments.some((o) => o.id === unmanaged.id));
    assert.equal((await advance('DIKEMAS_UMKM', unmanaged.id)).status, 200);
    await useRole('buyer');
    for (let index = 0; index < 6; index++) {
      assert.equal((await send('/api/cart', { product_id: 1, qty: 1 })).status, 200);
      assert.equal((await send('/api/orders', { payment_method: 'QRIS' })).status, 200);
    }
    assert.equal((await request('/api/orders?before=-1')).status, 400);
    const first = await history();
    assert.equal(first.orders.length, 10);
    assert.equal(first.nextCursor, first.orders.at(-1).id);
    const last = await history('?before=' + first.nextCursor);
    assert.equal(last.nextCursor, null);
    assert.deepEqual(last.orders.map((row) => row.id), [1]);
    assert.equal(last.orders[0].items[0].order_id, 1);
    assert.ok(last.orders[0].timelines.every((event) => event.order_id === 1));
    console.log('[10/10] Order Tracking Lifecycle, Escrow Ledger & Pagination verified');
    console.log('ALL DEMO + NON-DEMO REGRESSION CHECKS PASSED 100%!');
  } finally {
    if (server.exitCode === null && !server.signalCode) {
      const closed = once(server, 'close');
      server.kill();
      await closed;
    }
    await rm(dataDir, { recursive: true, force: true, maxRetries: 3 });
  }
}

runTests(true)
  .then(() => runTests(false))
  .catch((err) => {
    console.error('Smoke test failed:', err);
    process.exit(1);
  });
