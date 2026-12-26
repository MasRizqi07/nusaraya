# NusaRaya Full-Stack Overhaul Implementation Plan (Phase 1)

Comprehensive plan grounded in Phase 0 discovery and full audit of 20 API routes, 12 lib modules, 8 pages, 7 components, PWA assets, and CI configuration.

Execution order: **Phase 2 (P0)** -> **Phase 3 (P1 & P2 Full-Stack + UI Overhaul)** -> **Phase 4 (Real Browser E2E QA & Playwright)** -> **Phase 5 (DevOps, Docker, CI, Security Audit)** -> **Phase 6 (Real Screenshots, README, Fresh-Clone Verification)**.

---

## P0: Critical Security, Financial Integrity & Crash Fixes (Phase 2)

Every P0 item follows TDD/repro discipline: reproduce -> root cause -> failing regression test -> fix -> re-run tests.

### P0-01. Gate Simulated Wallet Top-Up Strictly to Demo Mode
- **Problem:** Any logged-in user can call `POST /api/wallet` with `{ action: "topup", amount: 10000000 }` and mint unlimited balance even when `NUSARAYA_DEMO=0`.
- **Evidence:** `src/app/api/wallet/route.ts:28-49` unconditionally executes `UPDATE users SET nusapay_balance = nusapay_balance + ?`.
- **Impact:** Complete compromise of wallet/escrow balances in production/non-demo mode.
- **Solution:** Reject `action === 'topup'` with `403` when `!demoMode` (returning an explicit message that instant self-topup is only enabled in local demo simulation). Enforce strict integer validation and upper/lower bounds in demo mode.
- **Acceptance Criteria:** In `NUSARAYA_DEMO=0`, `POST /api/wallet` `topup` returns `403` and leaves `nusapay_balance` unchanged. In demo mode, valid top-up succeeds and writes a `wallet_transactions` row.
- **Risk:** Low. Existing smoke test does not rely on non-demo self-topup.

### P0-02. Prevent Free Goods & Payout Minting on Unverified `QRIS` and `VA_BANK` Orders
- **Problem:** `POST /api/orders` marks `QRIS` and `VA_BANK` orders `payment_status = 'PAID'` and `order_status = 'DIPROSES'` immediately without payment settlement; completing the order then pays the seller's wallet and awards buyer coins.
- **Evidence:** `src/app/api/orders/route.ts:277-291, 318-323` and `src/app/api/orders/[id]/route.ts:105-115`.
- **Impact:** Unlimited free orders, stock depletion, and seller wallet minting in non-demo mode.
- **Solution:** Outside `demoMode`, set `QRIS` and `VA_BANK` orders to `payment_status = 'WAITING_PAYMENT'` and `order_status = 'MENUNGGU_BAYAR'` (and block seller shipment transitions until `payment_status === 'PAID'`). Allow instant simulated `PAID` settlement ONLY when `demoMode === true` (and clearly label it in the UI as simulasi demo).
- **Acceptance Criteria:** Non-demo `QRIS`/`VA_BANK` checkout creates `WAITING_PAYMENT` / `MENUNGGU_BAYAR` order and rejects `advance_status` with `400` until paid. Demo mode preserves instant simulation with explicit demo notice.
- **Risk:** Medium. Verify checkout UI handles `WAITING_PAYMENT` clearly and `smoke-test.mjs` stays green.

### P0-03. Fix `COD` Seller Wallet Crediting & Missing Escrow Payout Ledger Entry
- **Problem:** Completing a `COD` order unconditionally credits `order.subtotal_amount` into seller's `nusapay_balance` even though cash is collected physically, and escrow payouts never record a `wallet_transactions` row.
- **Evidence:** `src/app/api/orders/[id]/route.ts:80-83, 105-115`.
- **Impact:** Unbacked wallet balance inflation on COD and broken accounting reconciliation in `GET /api/wallet`.
- **Solution:** On `SELESAI`: (a) for non-COD paid orders (`NusaPay`, settled `TUNAI_AGEN`, demo-paid `QRIS`/`VA_BANK`), credit seller `nusapay_balance` AND insert a `CREDIT` row into `wallet_transactions` (reference = `order_code`); (b) for `COD`, mark `payment_status = 'PAID'` and record a `cashflow_ledger` (`PEMASUKAN`, `Penjualan COD`) entry for the store without minting digital `nusapay_balance`.
- **Acceptance Criteria:** Completing an escrow order credits seller balance once and creates a matching `wallet_transactions` row. Completing a `COD` order leaves seller `nusapay_balance` unchanged and records store cashflow.
- **Risk:** Medium. Update existing COD test expectations in `smoke-test.mjs` if needed to verify exact ledger behavior.

### P0-04. Zero Free Balance & Coins on Non-Demo Registration
- **Problem:** `POST /api/auth` (`register`) hardcodes `nusapay_balance = 1000000` and `nusa_coins = 5000` regardless of `demoMode`.
- **Evidence:** `src/app/api/auth/route.ts:107-111`.
- **Impact:** Sybil money minting in non-demo mode.
- **Solution:** Initialize `nusapay_balance = demoMode ? 1000000 : 0` and `nusa_coins = demoMode ? 5000 : 0`.
- **Acceptance Criteria:** Non-demo registered user starts with `nusapay_balance === 0` and `nusa_coins === 0`; demo registration keeps starter simulation funds.
- **Risk:** Low. Verified against existing non-demo smoke test (which uses COD).

### P0-05. Server-Authoritative UMKM Financing Schemes & Demo Gate
- **Problem:** `POST /api/financing` computes `0%` interest from free-text `body.scheme_name.includes('0%')` and instantly credits up to Rp 45.000.000 into seller wallet.
- **Evidence:** `src/app/api/financing/route.ts:74-112`.
- **Impact:** Any seller can self-grant a 0% 60-month loan into `nusapay_balance`.
- **Solution:** Define an explicit server-side scheme catalog (`scheme_id` allowlist: `talangan_0`, `kur_daerah`, `modal_panen`) with server-enforced min credit score, max tenor, and fixed monthly rate; ignore client interest strings. Outside `demoMode`, record applications as `MENUNGGU_VERIFIKASI` without instant balance credit (only `demoMode` performs instant simulated disbursement).
- **Acceptance Criteria:** Requesting `0%` via arbitrary `scheme_name` without qualifying tier is rejected or uses server rate; non-demo loan application does not auto-credit wallet.
- **Risk:** Medium. Update `seller/page.tsx` loan selector and `smoke-test.mjs` to use server scheme IDs.

### P0-06. Server-Authoritative PPOB Product Catalog & Anti-Farming Guard
- **Problem:** `POST /api/ppob` trusts arbitrary `body.amount` and `body.product_label`, giving mitra flat Rp 2.500 commission on Rp 5.000 (50% discount) plus +150 coins per call.
- **Evidence:** `src/app/api/ppob/route.ts:33-65`.
- **Impact:** Arbitrary billing spoofing and mitra balance/coin farming.
- **Solution:** Extract shared server/client PPOB catalog (`src/lib/ppob-catalog.ts`) keyed by `sku` (`pln_20`, `pln_50`, `pln_100`, `pln_200`, `pulsa_25`, `pulsa_50`, `pulsa_100`, `pdam_std`, `bpjs_k3`, `pbb_std`, etc.) with server-authoritative `service_type`, `label`, `price`, and proportional `mitraCommission` (`<= 5%` capped at Rp 2.500, never exceeding 10% of price). Validate `customer_number` format (digits, length 8-20). Support lookup by `sku` (and safe backward-compatible exact match on `service_type` + exact catalog `amount` for existing callers). Gate simulated PPOB execution cleanly and cap coin rewards safely.
- **Acceptance Criteria:** Arbitrary/tampered `amount` (e.g. Rp 5.000 for PLN 100k) returns `400`; valid catalog SKU debits exact server price and proportional commission.
- **Risk:** Medium. Keep `PpobQuickWidget.tsx`, `mitra/page.tsx`, and `smoke-test.mjs` synced with shared catalog.

### P0-07. Complete Jastip Escrow Lifecycle (Release/Cancel), Bounds & Anti-Self-Booking
- **Problem:** `POST /api/jastip` debits buyer escrow with no way to release funds to the traveler or cancel/refund; allows self-booking, unbounded integer overflow, and booking non-`OPEN` trips.
- **Evidence:** `src/app/api/jastip/route.ts:51-151`.
- **Impact:** Permanently trapped user escrow funds and arithmetic overflow.
- **Solution:**
  1. Enforce strict bounds (`capacity_kg`: 1-100, `fee_per_kg`: 5.000-500.000, `weight_kg`: 1-50, `estimated_item_budget`: 10.000-20.000.000).
  2. Reject self-booking (`trip.traveler_user_id === userId`) with `400` and reject non-`OPEN` trips; automatically mark trip `FULL` when `remaining_kg === 0`.
  3. Add `action: 'complete_request'` (requester confirms receipt -> releases `total_escrow` atomically to traveler's `nusapay_balance` + `wallet_transactions` row + sets `SELESAI`) and `action: 'cancel_request'` (requester or traveler cancels while `ESCROW_AKTIF` -> refunds `total_escrow` atomically to requester + restores `remaining_kg` and `status = 'OPEN'`). Expose buttons in `/jastip`.
- **Acceptance Criteria:** Self-booking rejected; overflow rejected; booking -> complete credits traveler once; booking -> cancel refunds requester and restores kg capacity; double-release/double-cancel returns `400`.
- **Risk:** Medium. Requires atomic SQLite transaction with `WHERE status = 'ESCROW_AKTIF'` guard.

### P0-08. Eliminate `validBody` Boolean/NaN Type-Confusion 500 Crashes Across All Routes
- **Problem:** `validBody()` permits JS booleans on non-allowlisted string keys and passes `NaN` numeric strings to `node:sqlite`, triggering unhandled 500 crashes across 11 endpoints.
- **Evidence:** `src/lib/access.ts:27-89` and 11 route files (`admin`, `auth`, `cart`, `chat`, `jastip`, `mitra/kasbon`, `notifications/whatsapp`, `pos`, `products`, `products/[id]`, `vouchers`).
- **Impact:** Any malformed JSON payload with boolean/NaN values crashes endpoints with HTTP 500.
- **Solution:** Build strict typed parsing helpers in `src/lib/validation.ts` (`asString`, `asOptionalString`, `asInt`, `asBool`, `asEnum`, `asSafeImageUrl`) and apply them consistently at the boundary of every `POST`/`PATCH` route so invalid types always return HTTP `400` with a clean Indonesian error message (zero unhandled SQLite binding errors).
- **Acceptance Criteria:** Fuzz/negative regression tests sending booleans and `"abc"` strings to all write endpoints return `400` (never `500`).
- **Risk:** Low. Zero new external dependencies required; clean pure TypeScript validation.

### P0-09. Validate & Restrict `image_url` Against Stored XSS and 4 MB DB Bloat
- **Problem:** `image_url` accepts arbitrary 4 MB strings including `javascript:` or `data:image/svg+xml,...`, and `GET /api/products` dumps all `image_url` blobs unpaginated.
- **Evidence:** `src/lib/access.ts:85`, `src/app/api/products/route.ts:179`, `src/app/api/products/[id]/route.ts:95`.
- **Impact:** Stored XSS vector and DB/bandwidth DoS.
- **Solution:** Allow only: (a) local relative catalog paths `/catalog/[A-Za-z0-9._-]+.(webp|png|jpg|jpeg)`, (b) `data:image/(webp|png|jpeg);base64,...` capped at `512_000` chars (~380 KB), or `null`/empty. Reject `javascript:`, `svg+xml`, `http:`, or oversized payloads with `400`.
- **Acceptance Criteria:** Submitting `javascript:alert(1)` or `data:image/svg+xml;base64,...` to `POST /api/products` or `PATCH /api/products/[id]` returns `400`. Valid WebP enhanced image from Seller Studio succeeds.
- **Risk:** Low. Verify Seller Studio canvas WebP output stays comfortably under 512 KB (at 640x640 quality 0.82 it is ~20-60 KB).

### P0-10. Frontend Financial Double-Submit Guards, Error Handling & Crash Fixes
- **Problem:** Financial forms (`handleApplyLoan`, `handleConfirmCashIn`, `handleAgentPpob`, `handleBookJastip`, `handleCertifyStore`) and write forms (`handlePublishProduct`, `handleRecordCashflow`, `handleTestWaGateway`, `handleAddKasbon`, `markKasbonPaid`, `handleCreateTrip`, `handleCreateVoucher`, `handleAskQuestion`, `addToCart`/`handleBuyNow` on detail page) lack pending locks and `try/catch`; `handleGenerateAiCopy` stays stuck on error; Checkout crashes if shipping options empty; stale COD selection disables Checkout silently; offline banner button is dead when genuinely offline; zero-stock detail page shows active-looking disabled buttons; file upload input uses `className="hidden"` blocking keyboard users; `switchDemoRole` ignores failures and pushes routes blindly.
- **Evidence:** Detailed `file:line` citations in Phase 0 Frontend Audit (`seller/page.tsx:218-385,475,1058`, `mitra/page.tsx:60-124,165,253`, `jastip/page.tsx:55-90,297`, `admin/page.tsx:38-94,230`, `checkout/page.tsx:57-61,107,519,657`, `product/[id]/page.tsx:41,97-120,322-357`, `NavbarSuperApp.tsx:68-75,261-269`, `AccountGate.tsx:33`, `AppContext.tsx:184-210`).
- **Impact:** Duplicate financial debits/loans, stuck UI, unhandled promise rejections, broken checkout/product edge cases, keyboard exclusion.
- **Solution:** Wrap every mutation in `try/catch/finally` with per-action pending state and disabled buttons; guard `shippingAnalysis.options` defensively; auto-switch away from `COD` with toast/notice when `codUnavailable` becomes true; render genuine offline state as a non-button status banner (`role="status"`) while keeping button only for simulated offline; render clear "Stok Habis" state at `available === 0`; replace `className="hidden"` file input with `sr-only` + `focus-within` ring; return boolean from `switchDemoRole` and guard navigation on success.
- **Acceptance Criteria:** Double-clicking any financial/write CTA fires only 1 network request; network/4xx failures surface visible Indonesian error messages and release loading state; keyboard Tab reaches photo upload; zero-stock product shows disabled "Stok Habis" button.
- **Risk:** Low.

---

## P1: Backend Hardening, UI States, WCAG 2.1 AA, Mobile Reflow & Anti-Slop (Phase 3)

### P1-01. Backend Correctness, Privacy, Performance & Healthcheck
- **Unique IDs:** Use `crypto.randomBytes(4).toString('hex')` for `products.slug` and `pos_transactions.receipt_code` to prevent `UNIQUE` 500 collisions.
- **Wishlist atomicity:** Wrap `POST /api/wishlist` in `withTransaction` (`DELETE` if exists else `INSERT OR IGNORE`).
- **Cash-In Privacy & Index:** Stop `GET /api/cash-in` from exposing full unmasked secret `cash_agent_code` + buyer phone globally in list view (mask code in summary list like `NR-****89` until exact `?code=` lookup; store/query normalized uppercase codes so `cash_reference` index is used; cap list with `LIMIT 50`).
- **Async `scrypt` & Constant-Time Login:** Convert `src/lib/password.ts` to async `crypto.scrypt` (`promisify`) + dummy verification on unknown email to eliminate event-loop blocking and email timing oracle; add in-memory sliding-window rate limiter on `/api/auth` (login/register) and `/api/notifications/whatsapp`.
- **Production Auth Secret Guard:** In `src/lib/auth.ts`, fail fast or log explicit warning/enforce `NUSARAYA_AUTH_SECRET` (>= 32 bytes) when `NODE_ENV === 'production' && !demoMode` (allow explicit env check without breaking `next build` static analysis).
- **Private Cache Headers:** Add `Cache-Control: private, no-store` via shared helper on all authenticated/session-dependent GET responses.
- **Database Indexes:** Add safe `CREATE INDEX IF NOT EXISTS` in `src/lib/db.ts` for `stores(owner_id)`, `pos_transactions(store_id)`, `cashflow_ledger(store_id)`, `umkm_loans(store_id)`, `jastip_requests(requester_user_id)`, `jastip_requests(trip_id)`, `reviews(product_id)`, `discussions(product_id)`, `chat_messages(user_id, store_id)`, `wallet_transactions(user_id)`, `ppob_transactions(user_id)`, `warung_kasbon(mitra_user_id)`, `whatsapp_logs(store_id)`, `orders(payment_status)`.
- **Bounded Queries:** Apply explicit `LIMIT` caps across `/api/products`, `/api/products/[id]` (reviews/discussions), `/api/orders` (seller scope), `/api/admin`, `/api/cash-in`, `/api/chat`, `/api/financing`, `/api/jastip`, `/api/mitra/kasbon`, `/api/vouchers`.
- **Route Bugfixes:**
  - `GET /api/products/[id]`: apply `productPhoto(r.sku, r.image_url)` to `related` products and guard `JSON.parse(variants_json)`.
  - `PATCH /api/products/[id]`: allow updating `preorder_quota` and auto-ensure `preorder_quota >= 1` when `is_preorder` is enabled.
  - `POST /api/ai-umkm`: require `authorize('seller')`, parse `base_price` safely (`NaN` -> 400).
  - `POST /api/shipping`: parse weight/dimensions safely (`NaN` -> 400).
  - `POST /api/vouchers`: enforce `PERCENT <= 100`.
  - `POST /api/admin`: allowlist `badge` (`UMKM`, `Koperasi`, `Asli_Daerah`, `BUMDes`), return `404` for missing store, make `credit_score + 25` idempotent (only on first certification when `cert_number` was previously null/empty).
  - `POST /api/mitra/kasbon`: check `changes === 0` -> return `404`; cap `amount <= 50_000_000`.
  - `GET`/`POST /api/chat`: select only public store fields (`id, name, kabupaten, province, badge, rating, hub_name`), verify store exists (`404` if missing).
  - Sanitize all caught errors: never return raw `err.message` from unexpected exceptions; use domain `AppError` for safe user-facing messages. Return `404`/`403` accurately in `PATCH /api/orders/[id]`.
- **Healthcheck Endpoint:** Create `GET /api/health` verifying SQLite `SELECT 1` connectivity and returning `{ status: 'ok', database: 'ok', demoMode, timestamp }` with `Cache-Control: no-store`.
- **Service Worker & PWA Manifest:** Update `public/sw.js` to prune all old caches dynamically on `activate` and cache shell assets resiliently with `Promise.allSettled`; add generated `192x192` and `512x512` PNG icons to `public/` and `public/manifest.json`.

### P1-02. Complete Loading, Empty & Error States Across All 8 Pages (R-27)
- Add structured loading skeletons, informative empty states (explaining why + next CTA), and inline error states with Retry buttons on `/admin`, `/mitra`, `/jastip`, `/seller` (all 4 tabs), `/product/[id]` (shipping + Q&A), `/checkout`, `/`, and `FloatingWidgets` (chat drawer).

### P1-03. Full WCAG 2.1 AA Accessibility & Keyboard Support (R-25, R-32, R-39)
- Replace all 5 custom `fixed inset-0` modals/drawers (`jastip` x2, `FloatingWidgets` x2, `PpobQuickWidget` x1) with a shared accessible `<ModalDialog>` component (native `<dialog>`, `aria-labelledby`, Escape key support blocked while `busy`, backdrop click close, focus restoration).
- Add explicit `<label htmlFor>` + `id` to every form input/select/textarea across all pages and modals.
- Add `aria-label` (and `aria-pressed` where toggle) to every icon-only and `-`/`+`/close/copy/send/wishlist button.
- Add proper `role="tablist"`, `role="tab"`, `aria-selected`, `role="tabpanel"` to tab groups (`/product/[id]`, `PpobQuickWidget`, `NavbarSuperApp` auth tabs, `/seller`).
- Fix heading hierarchy (no skipped levels: `h1 -> h2 -> h3`, fix `FooterNusantara` `<h4>` -> `<h2>`).
- Add pointer cursor base layer (`cursor: pointer` on enabled controls, `cursor: not-allowed` on `:disabled` / `[aria-disabled="true"]`) in `globals.css`.
- Upgrade every failing contrast color pair (`bg-emerald-600`, `bg-cyan-600`, `bg-orange-600`, `bg-[#e64627]`, `bg-[#dc4026]`, `text-slate-400`, `text-slate-500` in dark mode, `text-emerald-600`, `text-amber-600`) to the verified `DESIGN.md` tokens (`>= 4.5:1` in both light and dark modes).
- Fix dark mode FOUC via pre-hydration `<script>` in `src/app/layout.tsx`, and align all surfaces/borders/badges for complete dark-mode parity (R-34).
- Use `role="alert"` for error toasts and `role="status"` for info/success toasts.

### P1-04. Mobile Responsiveness (360 / 768 / 1440 px) & Tap Targets (R-03)
- Enforce `>= 44x44px` minimum touch targets (with spacing) on navbar icons/toggles, wishlist/compare buttons, qty steppers, delete buttons, carousel controls, filter chips, and modal close buttons.
- Add accessible mobile navigation menu/drawer in `NavbarSuperApp` so `/jastip`, `/seller`, `/mitra`, `/admin`, `/orders`, `/checkout` are reachable on 360px phones without relying on Demo Mode.
- Fix `360px` overflow/cramping on `/product/[id]` tabs & Q&A bar, `/mitra` cash-in form, `/seller` metric strip, and `/checkout` sticky summary (`lg:sticky lg:top-28`).
- Reserve bottom padding on `<main>` / reposition floating widgets so the chat/compare FAB never covers primary page CTAs.
- Fix hero image `object-fit: cover` (`object-position`) in `globals.css` and add explicit `width`/`height`/`aspect-ratio` + `fetchPriority="high"` on `/product/[id]` hero `<img>` (R-40).

### P1-05. Anti-Slop Visual & Copywriting Cleanup (R-02, R-04, R-15, R-16, R-17, R-36, R-38)
- Remove all 12+ em dashes (`U+2014`) from UI, metadata, and docs.
- Remove decorative emojis from UI headings, buttons, tabs, badges, and `<option>` elements; replace with intentional `lucide-react` icons (`aria-hidden="true"`).
- Replace identical dark-gradient portal hero templates (`/seller`, `/mitra`, `/jastip`, `/admin`) with cohesive Editorial Nusantara workspace headers using `DESIGN.md` tokens.
- Replace fake static-div QRIS grid & fabricated NMID with an honest simulation preview box clearly stating "Simulasi QRIS Lokal".
- Remove `"KTP & Tiket Terverifikasi"` unverified claim on `/jastip`, `"5 Pilar"` / `"PILAR 4"` internal jargon, `"38 Provinsi"` overclaim (state actual catalog coverage: 6 kepulauan & 20 provinsi contoh), `"-40%"` unsourced footer claim, and dev `/mitra` test hint on non-demo checkout receipts.
- Normalize raw DB enums (`Asli_Daerah` -> `Asli Daerah`, `ESCROW_AKTIF` -> `Escrow Aktif`, `WAITING_PAYMENT` -> `Menunggu Pembayaran`, `WAITING_AGENT_CASH` -> `Menunggu Setor Agen`, `PAID` -> `Lunas`, etc.) via `format.ts` label mappers.
- Standardize consistent natural Indonesian copy (fix mixed English-Indonesian jargon, unify pronoun usage to `Anda` or natural neutral imperative, fix `formatCompact` bug in `src/lib/format.ts:14`).

---

## P2: Architecture Polish, Automated QA, DevOps & Documentation (Phases 3-6)

### P2-01. Editorial Nusantara Design System & Typography Upgrade
- Load `Fraunces`, `Plus Jakarta Sans`, and `IBM Plex Mono` via `next/font/google` in `src/app/layout.tsx` and wire semantic CSS variables from `DESIGN.md` into `src/app/globals.css` and `tailwind.config.ts`.
- Refine code hygiene (remove unjustified `any` in core libs/routes, clean AI-slop comments per `antislop-code`, harden `withTransaction` rollback safety).

### P2-02. Phase 4 Real-Browser E2E QA & Automated Critical Flow Suite
- Expand `scripts/smoke-test.mjs` to cover all P0/P1 regressions (non-demo wallet topup 403, non-demo QRIS/VA unpaid guard, COD ledger, non-demo 0 balance register, financing scheme allowlist, PPOB server catalog, Jastip escrow release + cancel + self-booking, boolean/NaN fuzzing, image_url XSS rejection, wishlist race, cash-in masking, `/api/health`, kasbon, chat, vouchers).
- Run real browser E2E verification across desktop (`1440px`), tablet (`768px`), and mobile (`360px`) in both light and dark modes: happy paths, invalid inputs, unauthenticated access, wrong-role RBAC (`AccountGate`), double-submit, page refresh, browser Back button, zero console/network errors.
- Add automated Playwright E2E script (`scripts/e2e-browser.mjs` or Playwright test) verifying critical flows in headless Chromium.

### P2-03. Phase 5 DevOps & Production Readiness
- Add multi-stage production `Dockerfile` (Node 26 alpine/slim with `node:sqlite`, non-root user, `HEALTHCHECK` calling `GET /api/health`).
- Add `docker-compose.yml` with persistent SQLite volume (`nusaraya_data:/app/data`), healthcheck, and env configuration.
- Add complete `.env.example` without any real secrets.
- Verify `docker build` and running container healthcheck + live HTTP response.
- Run `npm audit` and repository secret scan.
- Update `.github/workflows/verify.yml` to run `npm ci`, `typecheck`, `lint`, `build`, `test`, and security audit check.

### P2-04. Phase 6 Documentation, Live Screenshots & Fresh-Clone Verification
- Capture real desktop (`1440px`) and mobile (`390px`/`360px`) screenshots from the running app (demo data only, zero PII) into `docs/screenshots/`.
- Rewrite `README.md` with accurate overview, screenshots, features, stack, Mermaid architecture diagram, setup, env table, testing, Docker deployment, demo accounts, and honest prototype limitations (zero em dashes).
- Update `docs/FEATURE_MATRIX.md` to reflect verified final status (`WORKS` across all flows) and clean stale Markdown links.
- Verify `README.md` setup commands in a fresh temporary git clone (`npm ci`, `typecheck`, `lint`, `build`, `test`).

---

## Usulan (Di Luar Scope INPUT, Tidak Dikerjakan Sekarang)

1. **Payment Gateway Produksi (Midtrans / Xendit):** Integrasi webhook bertanda tangan kriptografi untuk QRIS, VA Bank, dan top-up saldo nyata.
2. **Migrasi Database ke PostgreSQL + Prisma/Drizzle:** Untuk deployment multi-instance/horizontal scaling di luar single-node SQLite.
3. **Object Storage (Cloudflare R2 / S3) untuk Media Produk:** Memindahkan unggahan gambar produk dari kolom SQLite `image_url` ke storage terpisah dengan CDN.
4. **Real-Time Chat WebSocket / SSE + Inbox Penjual:** Menggantikan balasan otomatis simulasi dengan percakapan dua arah nyata antara pembeli dan penjual.
5. **Integrasi Kurir & Tracking API Nyata (Biteship / RajaOngkir) + AI Vision/LLM Backend:** Menggantikan kalkulator ongkir simulasi dan template copywriting lokal dengan layanan eksternal terukur.
