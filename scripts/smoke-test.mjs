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
await new Promise(resolve => listener.close(resolve));
const BASE = `http://127.0.0.1:${PORT}`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForServer(maxAttempts = 40) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(`${BASE}/api/products`);
      if (res.ok) return true;
    } catch (error) {
      if (error.cause?.code !== 'ECONNREFUSED') throw error;
    }
    await sleep(500);
  }
  throw new Error('Server did not become ready in time');
}

async function runTests(demo) {
  console.log('🚀 Starting NusaRaya Production Server for End-to-End 5-Pillar Verification...');
  const nextCli = './node_modules/next/dist/bin/next';
  const dataDir = await mkdtemp(join(tmpdir(), 'nusaraya-smoke-'));
  const server = spawn(process.execPath, [nextCli, 'start', '-H', '127.0.0.1', '-p', String(PORT)], {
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
  });

  try {
    await waitForServer();
    console.log('✅ Server online at', BASE);

    let session = '';
    const request = (path, options = {}) => fetch(BASE + path, {
      ...options,
      headers: { ...options.headers, Cookie: session },
    });
    const send = (path, body, method = 'POST') => request(path, {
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
      assert.equal((await send('/api/auth', { action: 'switch_demo', role: 'buyer' })).status, 403);
      const profile = { name: 'Toko Uji', email: 'uji@example.invalid', password: randomBytes(16).toString('hex') };
      const registered = await send('/api/auth', { action: 'register', role: 'seller', ...profile });
      assert.equal(registered.status, 200);
      const cookie = registered.headers.get('set-cookie');
      assert.match(cookie, /HttpOnly/i);
      assert.match(cookie, /Secure/i);
      assert.match(cookie, /SameSite=Lax/i);
      session = cookie.split(';')[0];
      const seller = await (await request('/api/pos')).json();
      assert.equal(seller.products.length, 0);
      assert.equal((await send('/api/products', { title: 'Kopi Uji', price: 15000, stock: 2 })).status, 200);
      assert.equal((await send('/api/auth', { action: 'logout' })).status, 200);
      session = '';
      assert.equal((await send('/api/auth', { action: 'login', ...profile })).status, 200);
      console.log('✅ Non-demo account registration, shop, login and cookie checks passed.');
      return;
    }

    // 1. Catalog, Geo-Cultural Filters & PWA Assets
    const prodRes = await request(`/api/products`);
    const prodData = await prodRes.json();
    assert.ok(prodData.products.length >= 18, 'Should seed >= 18 authentic Nusantara products');
    assert.ok(prodData.stores.length >= 8, 'Should seed >= 8 regional stores');

    const swRes = await fetch(`${BASE}/sw.js`);
    assert.equal(swRes.status, 200, 'PWA Offline Service Worker sw.js must be served');
    console.log('✅ [1/10] Seeded catalog & service worker response verified');

    // 2. Pillar 1A: AI Copywriting & Multi-Tier Wholesale Generator
    const aiRes = await request(`/api/ai-umkm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        keywords: 'tenun ikat pewarna alam mengkudu',
        origin: 'Kab. Sumba Timur, NTT',
        cultural_tag: 'Kriya_Tenun',
        base_price: 250000,
        is_preorder: true,
      }),
    });
    const aiData = await aiRes.json();
    assert.ok(aiData.ok && aiData.generated.wholesale_tiers.length === 3, 'AI should generate 3 wholesale tiers');
    console.log('✅ [2/10] Pillar 1A — AI Copywriting & Multi-Tier Pricing Advisor verified');

    await useRole('buyer');
    assert.equal((await request('/api/admin')).status, 403);
    assert.equal((await request('/api/orders?scope=seller')).status, 403);
    assert.equal((await request('/api/pos')).status, 403);
    assert.equal((await request('/api/cart', { method: 'POST', body: '{' })).status, 400);
    assert.equal((await send('/api/cart', { product_id: 1, qty: 1.5 })).status, 400);
    await useRole('seller');
    // 3. Pillar 1B: Physical Store POS Real-Time Stock Sync
    const beforeP1 = await (await request(`/api/products/1`)).json();
    const initialStock = beforeP1.product.stock;

    const posRes = await request(`/api/pos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'checkout_pos',
        items: [{ product_id: 1, qty: 2 }],
        customer_name: 'Pembeli Fisik Uji Smoke',
        payment_method: 'TUNAI',
        cash_received: 150000,
      }),
    });
    const posJson = await posRes.json();
    assert.ok(posJson.ok && posJson.receipt.receiptCode.startsWith('POS-'), 'POS receipt created');

    const afterP1 = await (await request(`/api/products/1`)).json();
    assert.equal(afterP1.product.stock, initialStock - 2, 'Online Marketplace stock must drop immediately after POS sale');
    console.log('✅ [3/10] Pillar 1B — Physical POS Checkout -> Real-Time Marketplace Stock Sync verified');

    await useRole('buyer');
    // 4. Pillar 2: Hyper-Local Ojek Desa, Hub BUMDes Consolidation (-40%) & Volumetric Cargo Recommender
    const berasMerapi = prodData.products.find((p) => p.sku === 'SLM-BRS-10KG');
    const kursiRotan = prodData.products.find((p) => p.sku === 'KLM-RTN-SET');

    const localShip = await (
      await request(`/api/shipping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: berasMerapi.id,
          qty: 1,
          buyerKabupaten: 'Kab. Sleman',
          buyerProvince: 'DI Yogyakarta',
          buyerIsland: 'Jawa',
        }),
      })
    ).json();
    assert.ok(
      localShip.analysis.options.some((o) => o.category === 'Ojek_Desa'),
      'Same kabupaten must unlock Ojek Desa 1-3 Hour delivery'
    );

    const cargoShip = await (
      await request(`/api/shipping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: kursiRotan.id, // Rotan Borneo large volumetric dimensions (65x60x55 cm)
          qty: 1,
        }),
      })
    ).json();
    assert.equal(cargoShip.analysis.isCargoRecommended, true, 'Large craft must auto-recommend Cargo');
    assert.ok(
      cargoShip.analysis.options.some((o) => o.category === 'Hub_Konsolidasi'),
      'Must offer Hub BUMDes consolidation shipping'
    );
    console.log('✅ [4/10] Pillar 2 — Ojek Desa, Hub BUMDes (-40%), & Auto-Volumetric Cargo verified');

    // 5. Pillar 3A: PPOB 20-Digit PLN Token & Daily Check-in Coins
    const ppobRes = await (
      await request(`/api/ppob`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_type: 'TOKEN_PLN',
          customer_number: '54120099881',
          product_label: 'Token PLN 50.000',
          amount: 51500,
        }),
      })
    ).json();
    assert.match(ppobRes.receipt.tokenOrRef, /^\d{4}-\d{4}-\d{4}-\d{4}-\d{4}$/, 'Must generate 20-digit PLN token');
    console.log('✅ [5/10] Pillar 3A — PPOB 20-Digit PLN Token verified.');

    // 6. Pillar 3B & Pillar 5: Multi-Tier Cart -> "Bayar Tunai di Agen / BUMDes" -> Mitra Cash-In -> WhatsApp Alert
    await request(`/api/cart`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'add', product_id: 1, qty: 6, variant: 'Biji Sangrai (Whole Bean)' }),
    });

    const cartCheck = await (await request(`/api/cart`)).json();
    assert.ok(!Object.hasOwn(cartCheck.buyer, 'password_hash'));
    assert.equal((await send('/api/cart', { product_id: 1, qty: initialStock - 6, variant: 'Giling Halus (Tubruk)' })).status, 409);
    assert.equal((await send('/api/orders', { expected_total: 1 })).status, 400);
    const addedItem = cartCheck.storeGroups[0].items[0];
    assert.equal(addedItem.is_wholesale, true, 'Buying 6 pcs of Kopi Gayo must activate Wholesale Tier price');

    const orderRes = await (
      await request(`/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_method: 'TUNAI_AGEN',
          payment_channel_detail: 'Setor Tunai di Agen Mitra Warung / BUMDes',
          voucher_code: 'ONGKIRNUSA',
          use_coins: true,
        }),
      })
    ).json();
    assert.ok(orderRes.ok && orderRes.orders[0].cashAgentCode, 'Must issue 8-digit Cash-In Agent Code');
    const cashCode = orderRes.orders[0].cashAgentCode;
    const createdOrderId = orderRes.orders[0].orderId;

    assert.match(cashCode, /^\d{8}$/);
    await useRole('mitra');
    // Settle Cash-In at Mitra Warung!
    const cashInRes = await (
      await request(`/api/cash-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cash_agent_code: cashCode }),
      })
    ).json();
    assert.ok(cashInRes.ok && cashInRes.settled.agentCommission === 2500, 'Mitra Cash-In settlement must succeed with commission');

    assert.equal((await send('/api/cash-in', { cash_agent_code: cashCode })).status, 400);
    await useRole('seller');
    const waLogs = await (await request(`/api/notifications/whatsapp`)).json();
    assert.ok(
      waLogs.logs.some((l) => l.event_type === 'CASH_IN_SETTLED'),
      'WhatsApp Business Outbox must record CASH_IN_SETTLED notification'
    );
    console.log('✅ [6/10] Pillar 3B & 5 — Wholesale Checkout -> Kode Tunai Agen -> Mitra Cash-In -> WA Seller Alert verified');

    // 7. Pillar 3C: NusaModal UMKM Credit Scoring & Working Capital Disbursement
    const finGet = await (await request(`/api/financing`)).json();
    assert.ok(finGet.scoring.score >= 500 && finGet.scoring.score <= 850, 'Credit score must be in 300-850 range');
    const finPost = await (
      await request(`/api/financing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: 1500000,
          tenor_months: 3,
          scheme_name: 'Talangan Panen 0% Smoke Test',
        }),
      })
    ).json();
    assert.ok(finPost.ok && finPost.loan.amount === 1500000, 'UMKM capital disbursement must succeed');
    console.log('✅ [7/10] Pillar 3C — NusaModal Credit Scoring (Score:', finGet.scoring.score + ') & Capital Disbursement verified');

    await useRole('buyer');
    // 8. Pillar 4A: NusaJastip Traveler Escrow Booking
    const jastipRes = await (
      await request(`/api/jastip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_jastip',
          trip_id: 1,
          item_description: 'Gudeg Kendil Basah Hangat',
          weight_kg: 1,
          estimated_item_budget: 65000,
        }),
      })
    ).json();
    assert.ok(jastipRes.ok && jastipRes.booking.totalEscrow > 65000, 'NusaJastip Escrow booking must succeed');
    console.log('✅ [8/10] Pillar 4A — NusaJastip Traveler Wet-Culinary Escrow Booking verified');

    await useRole('admin');
    // 9. Pillar 4B: Dinas UMKM Official "Asli Daerah" Certification
    const certRes = await (
      await request(`/api/admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'certify_store',
          store_id: 3,
          badge: 'Asli_Daerah',
          cert_number: 'DINAS-DIY-2026-VERIFIED',
          cert_authority: 'Dinas Koperasi & UKM DI Yogyakarta',
        }),
      })
    ).json();
    assert.ok(certRes.ok, 'Admin Dinas certification must succeed');
    console.log('✅ [9/10] Pillar 4B — Dinas Koperasi/UMKM "Asli Daerah" Certification verified');

    await useRole('buyer');
    // 10. Order Completion & Escrow Payout to Seller
    const completeRes = await (
      await request(`/api/orders/${createdOrderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'advance_status', target_status: 'SELESAI' }),
      })
    ).json();
    assert.equal(completeRes.nextStatus, 'SELESAI', 'Order must advance to SELESAI and release Escrow');
    const balance = async () => (await (await request('/api/auth')).json()).user;
    const before = await balance();
    const repeat = await send('/api/orders/' + createdOrderId, { action: 'advance_status', target_status: 'SELESAI' }, 'PATCH');
    assert.equal(repeat.status, 400);
    assert.equal((await balance()).nusa_coins, before.nusa_coins);
    for (const product_id of [1, 6]) assert.equal((await send('/api/cart', { product_id, qty: 1 })).status, 200);
    assert.equal((await send('/api/orders', { voucher_code: 'ONGKIRNUSA' })).status, 400);
    const placed = await Promise.all([1, 2].map(() => send('/api/orders', { use_coins: true })));
    assert.deepEqual(placed.map(r => r.status).sort(), [200, 400]);
    const receipt = await placed.find(r => r.ok).json();
    assert.equal(receipt.orders.length, 2);
    assert.equal(receipt.orders.reduce((sum, row) => sum + row.grandTotal, 0), before.nusapay_balance - (await balance()).nusapay_balance);
    console.log('✅ [10/10] Order Tracking Lifecycle & Escrow Release to Regional UMKM verified!');

    console.log('\n🎉 ALL 10 END-TO-END FULL-STACK CHECKS PASSED 100%!');
  } finally {
    if (server.exitCode === null && !server.signalCode) {
      const closed = once(server, 'close');
      server.kill();
      await closed;
    }
    await rm(dataDir, { recursive: true, force: true, maxRetries: 3 });
  }
}

runTests(true).then(() => runTests(false)).catch((err) => {
  console.error('❌ Smoke test failed:', err);
  process.exit(1);
});
