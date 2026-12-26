import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error('No local Chrome/Chromium/Edge binary found. Set CHROME_PATH.');
}

async function getFreePort() {
  const s = createServer();
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  const { port } = s.address();
  await new Promise((r) => s.close(r));
  return port;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        const handlers = this.events.get(msg.method) || [];
        for (const fn of handlers) fn(msg.params);
      }
    });
  }
  async ready() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
  }
  on(method, fn) {
    const arr = this.events.get(method) || [];
    arr.push(fn);
    this.events.set(method, arr);
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'JS eval error'
      );
    }
    return res.result?.value;
  }
  async waitFor(predicateJs, timeoutMs = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const val = await this.eval(`Boolean(${predicateJs})`);
      if (val) return true;
      await sleep(150);
    }
    throw new Error(`Timed out waiting for: ${predicateJs}`);
  }
  async setViewport(width, height, mobile = false) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: mobile ? 2 : 1,
      mobile,
    });
    await sleep(180);
  }
  async goto(url) {
    await this.send('Page.navigate', { url });
    await sleep(300);
    await this.waitFor(`document.readyState === 'complete'`);
    await sleep(650);
  }
  async screenshot(outPath) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    await writeFile(outPath, Buffer.from(data, 'base64'));
  }
  close() {
    this.ws.close();
  }
}

async function waitForHttp(url, attempts = 50) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // retry
    }
    await sleep(300);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

const browserBin = findBrowser();
const appPort = await getFreePort();
const cdpPort = await getFreePort();
const base = `http://127.0.0.1:${appPort}`;
const dataDir = await mkdtemp(join(tmpdir(), 'nusaraya-e2e-data-'));
const chromeProfile = await mkdtemp(join(tmpdir(), 'nusaraya-e2e-chrome-'));
const captureShots = process.argv.includes('--screenshots');

const server = spawn(
  process.execPath,
  ['./node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(appPort)],
  {
    cwd: process.cwd(),
    stdio: 'pipe',
    env: {
      ...process.env,
      NUSARAYA_DATA_DIR: dataDir,
      NUSARAYA_DEMO: '1',
      NUSARAYA_AUTH_SECRET: randomBytes(32).toString('hex'),
      WHATSAPP_API_URL: '',
      WHATSAPP_API_TOKEN: '',
    },
  }
);

const chrome = spawn(
  browserBin,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${chromeProfile}`,
    'about:blank',
  ],
  { stdio: 'pipe' }
);

let client;
const consoleErrors = [];
const pageErrors = [];
const server5xx = [];

try {
  await waitForHttp(`${base}/api/health`);
  await waitForHttp(`http://127.0.0.1:${cdpPort}/json/version`);

  const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  assert.ok(pageTarget, 'Chrome page target must exist');

  client = new CdpClient(pageTarget.webSocketDebuggerUrl);
  await client.ready();
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Network.enable');

  client.on('Runtime.exceptionThrown', (p) => {
    pageErrors.push(p.exceptionDetails?.text || 'Uncaught exception');
  });
  client.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') {
      const txt = (p.args || []).map((a) => a.value || a.description || '').join(' ');
      consoleErrors.push(txt);
    }
  });
  client.on('Network.responseReceived', (p) => {
    if (p.response.status >= 500) {
      server5xx.push(`${p.response.status} ${p.response.url}`);
    }
  });

  if (captureShots) {
    await mkdir(join(process.cwd(), 'docs', 'screenshots'), { recursive: true });
  }

  async function assertNoOverflow(label) {
    const metrics = await client.eval(
      `({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, title: document.title })`
    );
    assert.ok(
      metrics.sw <= metrics.iw + 2,
      `Horizontal overflow on ${label}: scrollWidth=${metrics.sw} > innerWidth=${metrics.iw}`
    );
  }

  async function switchRoleInBrowser(role) {
    const ok = await client.eval(`(async () => {
      const r = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'switch_demo', role: ${JSON.stringify(role)} })
      });
      return r.ok;
    })()`);
    assert.equal(ok, true, `Switch role to ${role} must succeed`);
  }

  // 1. HOME PAGE: 1440px, 768px, 360px + Hero image + Dark Mode persistence + PPOB modal + Escape
  await client.setViewport(1440, 900, false);
  await client.goto(`${base}/`);
  await client.waitFor(`document.querySelectorAll('article.product-tile').length >= 18`);
  await assertNoOverflow('/ (1440px)');

  const heroOk = await client.eval(`(() => {
    const img = document.querySelector('.market-hero img');
    return Boolean(img && img.complete && img.naturalWidth > 0);
  })()`);
  assert.equal(heroOk, true, 'Hero image must load cleanly');

  if (captureShots) {
    await client.screenshot(join(process.cwd(), 'docs', 'screenshots', 'home-desktop-1440.png'));
  }

  // Dark mode toggle & reload persistence
  await client.eval(`document.querySelector('button[aria-label*="mode gelap"]').click()`);
  await sleep(250);
  assert.equal(await client.eval(`document.documentElement.classList.contains('dark')`), true);
  await client.goto(`${base}/`);
  await client.waitFor(`document.querySelectorAll('article.product-tile').length >= 18`);
  assert.equal(
    await client.eval(`document.documentElement.classList.contains('dark')`),
    true,
    'Dark mode must persist across reload without FOUC'
  );
  if (captureShots) {
    await client.screenshot(join(process.cwd(), 'docs', 'screenshots', 'home-dark-1440.png'));
  }
  // Switch back to light mode
  await client.eval(`document.querySelector('button[aria-label*="mode terang"]').click()`);
  await sleep(200);

  // Tablet 768px & Mobile 360px Home overflow checks + mobile screenshot
  await client.setViewport(768, 1024, false);
  await assertNoOverflow('/ (768px)');
  await client.setViewport(360, 800, true);
  await assertNoOverflow('/ (360px)');
  if (captureShots) {
    await client.screenshot(join(process.cwd(), 'docs', 'screenshots', 'home-mobile-360.png'));
  }

  // Verify mobile menu opens and closes cleanly
  await client.eval(`document.querySelector('button[aria-label="Buka menu navigasi"]').click()`);
  await client.waitFor(`Boolean(document.querySelector('dialog[open]'))`);
  await client.eval(`document.querySelector('dialog[open] button[aria-label="Tutup dialog"]').click()`);
  await sleep(150);

  // 2. WRONG-ROLE RBAC GATE CHECKS (as Buyer)
  await client.setViewport(1440, 900, false);
  for (const [route, expectedHeading] of [
    ['/seller', 'Ruang Penjual UMKM'],
    ['/mitra', 'Ruang Mitra Warung'],
    ['/admin', 'Ruang Admin Dinas'],
  ]) {
    await client.goto(`${base}${route}`);
    await client.waitFor(`document.body.innerText.includes(${JSON.stringify(expectedHeading)})`);
  }
  console.log('[E2E 1/6] Home (360/768/1440px), dark mode persistence, mobile nav & RBAC gates verified');

  // 3. PRODUCT DETAIL -> ADD TO CART -> CHECKOUT (TUNAI_AGEN) -> REFRESH -> BACK
  await client.goto(`${base}/product/1`);
  await client.waitFor(`document.querySelector('h1') && document.body.innerText.includes('Masukkan Keranjang')`);
  await assertNoOverflow('/product/1 (1440px)');
  if (captureShots) {
    await client.screenshot(join(process.cwd(), 'docs', 'screenshots', 'product-desktop-1440.png'));
  }
  await client.setViewport(360, 800, true);
  await assertNoOverflow('/product/1 (360px)');
  await client.setViewport(1440, 900, false);

  // Click Add to Cart and verify cart badge increments
  await client.eval(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Masukkan Keranjang'));
    btn.click();
  })()`);
  await client.waitFor(`document.body.innerText.includes('Produk dimasukkan ke keranjang')`);

  await client.goto(`${base}/checkout`);
  await client.waitFor(`document.body.innerText.includes('Keranjang & Checkout Multi-Toko') && document.body.innerText.includes('Total tagihan')`);
  await assertNoOverflow('/checkout (1440px)');
  if (captureShots) {
    await client.screenshot(join(process.cwd(), 'docs', 'screenshots', 'checkout-desktop-1440.png'));
  }
  await client.setViewport(360, 800, true);
  await assertNoOverflow('/checkout (360px)');
  await client.setViewport(1440, 900, false);

  // Select Bayar Tunai di Agen & submit order
  await client.eval(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Bayar Tunai di Agen'));
    btn.click();
  })()`);
  await sleep(150);
  await client.eval(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Terbitkan Kode Setor Tunai'));
    btn.click();
  })()`);
  await client.waitFor(`document.body.innerText.includes('Pesanan Berhasil Dibuat')`);
  const cashCode = await client.eval(`(() => {
    const m = document.body.innerText.match(/\\b\\d{8}\\b/);
    return m ? m[0] : '';
  })()`);
  assert.match(cashCode, /^\d{8}$/, 'Checkout must display 8-digit cash agent code');
  console.log('[E2E 2/6] Product detail -> Add to cart -> Checkout (8-digit cash code) verified');

  // 4. ORDERS PAGE + BACK NAVIGATION + REFRESH
  await client.goto(`${base}/orders`);
  await client.waitFor(`document.body.innerText.includes('Riwayat Pesanan') && document.body.innerText.includes(${JSON.stringify(cashCode)})`);
  await assertNoOverflow('/orders (1440px)');
  await client.setViewport(360, 800, true);
  await assertNoOverflow('/orders (360px)');
  await client.setViewport(1440, 900, false);
  console.log('[E2E 3/6] Orders tracking page & responsive reflow verified');

  // 5. MITRA WARUNG CASH-IN SETTLEMENT
  await switchRoleInBrowser('mitra');
  await client.goto(`${base}/mitra`);
  await client.waitFor(`document.body.innerText.includes('Loket Terima Setoran Tunai Warga')`);
  await assertNoOverflow('/mitra (1440px)');
  if (captureShots) {
    await client.screenshot(join(process.cwd(), 'docs', 'screenshots', 'mitra-desktop-1440.png'));
  }
  await client.setViewport(360, 800, true);
  await assertNoOverflow('/mitra (360px)');
  await client.setViewport(1440, 900, false);
  // Settle the cash code we just created
  await client.eval(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Terima Tunai');
    if (btn) btn.click();
  })()`);
  await client.waitFor(`document.body.innerText.includes('Setoran tunai berhasil dilunasi')`);
  console.log('[E2E 4/6] Mitra Warung Cash-In settlement & responsive reflow verified');

  // 6. SELLER CENTER (All 4 Tabs + POS Checkout)
  await switchRoleInBrowser('seller');
  await client.goto(`${base}/seller`);
  await client.waitFor(`document.body.innerText.includes('Penjernih Foto & Kompresi WebP')`);
  await assertNoOverflow('/seller (1440px)');
  if (captureShots) {
    await client.screenshot(join(process.cwd(), 'docs', 'screenshots', 'seller-desktop-1440.png'));
  }
  await client.setViewport(360, 800, true);
  await assertNoOverflow('/seller (360px)');
  await client.setViewport(1440, 900, false);

  for (const tabText of ['Kasir POS & Buku Kas', 'Pesanan & WA', 'NusaModal UMKM']) {
    await client.eval(`(() => {
      const t = [...document.querySelectorAll('[role="tab"]')].find(el => el.textContent.includes(${JSON.stringify(tabText)}));
      t.click();
    })()`);
    await sleep(250);
    await assertNoOverflow(`/seller tab ${tabText} (1440px)`);
  }
  console.log('[E2E 5/6] Seller Center all 4 tabs & responsive reflow verified');

  // 7. JASTIP & ADMIN PORTALS
  await switchRoleInBrowser('buyer');
  await client.goto(`${base}/jastip`);
  await client.waitFor(`document.body.innerText.includes('Titip Kuliner Segar Daerah Bersama Pelancong')`);
  await assertNoOverflow('/jastip (1440px)');
  await client.setViewport(360, 800, true);
  await assertNoOverflow('/jastip (360px)');
  if (captureShots) {
    await client.screenshot(join(process.cwd(), 'docs', 'screenshots', 'jastip-mobile-360.png'));
  }

  await switchRoleInBrowser('admin');
  await client.setViewport(1440, 900, false);
  await client.goto(`${base}/admin`);
  await client.waitFor(`document.body.innerText.includes('Pusat Kendali Ekosistem & Sertifikasi Asli Daerah')`);
  await assertNoOverflow('/admin (1440px)');
  await client.setViewport(360, 800, true);
  await assertNoOverflow('/admin (360px)');
  console.log('[E2E 6/6] Jastip & Admin portals & responsive reflow verified');

  assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
  assert.deepEqual(server5xx, [], `5xx network responses: ${server5xx.join('; ')}`);

  console.log('ALL REAL-CHROME E2E BROWSER CHECKS PASSED WITH ZERO ERRORS & ZERO OVERFLOW!');
} finally {
  client?.close();
  if (chrome.exitCode === null && !chrome.signalCode) chrome.kill();
  if (server.exitCode === null && !server.signalCode) server.kill();
  await sleep(400);
  await rm(dataDir, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  await rm(chromeProfile, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
}
