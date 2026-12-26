# NusaRaya Feature Matrix (Phase 0 Discovery Baseline)

Baseline repository snapshot captured before overhaul changes.

- **Branch:** `overhaul/finishing-nusaraya` (branched from `main` @ `4bfabcc8845cb87b5904da332bd42dc985c5ed68`)
- **Baseline commit on branch:** `9f9c653efcdbe19adc20101e2d1604175d9b3cbe` (captures pre-existing workspace edits cleanly without touching `main`)
- **Runtime & Stack:** Next.js `15.5.0` (App Router), React `19.0.0`, TypeScript `5.7.3`, Tailwind CSS `3.4.17`, SQLite (`node:sqlite` on Node `v26.12.1`, npm `11.20.0`), `lucide-react` `0.475.0`, Docker `29.10.2` available locally (no Dockerfile yet).
- **Roles:** `buyer`, `seller`, `mitra`, `admin`.
- **Environment Variables Discovered:** `NUSARAYA_DEMO`, `NUSARAYA_AUTH_SECRET`, `NUSARAYA_DATA_DIR`, `WHATSAPP_API_URL`, `WHATSAPP_API_TOKEN`, `NODE_ENV`.
- **Baseline Checks (all exit code `0`):**
  - `npm run typecheck`: PASS (`0`)
  - `npm run lint`: PASS (`0`)
  - `npm run build`: PASS (`0`, 28/28 routes)
  - `npm test` (`scripts/smoke-test.mjs`): PASS (`0`, 10/10 demo checks + non-demo session/auth/COD checks)

Status Legend:
- `WORKS`: Functions end-to-end as expected in baseline.
- `BROKEN`: Has confirmed P0/P1 functional, security, crash, or accessibility defect.
- `MISSING`: Expected production feature or state is absent.
- `UNVERIFIED`: Not yet exercised in a live browser (verified in Phase 4).

---

## 1. Pages & Interactive Flows

| Route | Key Forms, Modals & Controls | Status | Baseline Evidence & Notes |
|---|---|---|---|
| `/` ([page.tsx](../src/app/page.tsx)) | Hero carousel, 8 shortcuts, Flash Sale countdown row, Catalog filters (`Kategori`, `Filter produk`, `Urutkan`, `Reset`), PPOB quick widget, Voucher claim, Region explorer (islands/provinces/kabupaten/cultural tags), Store directory + chat | `BROKEN` | Contrast failures (`bg-emerald-600`, `text-slate-500` in dark mode), hero `object-fit: fill` distortion, bare unstyled empty states, em dashes & decorative emoji spam, sub-44px mobile controls, unsourced "38 Provinsi" copy. |
| `/product/[id]` ([page.tsx](../src/app/product/[id]/page.tsx)) | Wholesale tier buttons, Variant selector, Qty stepper, Add to Cart, Buy Now, Chat UMKM, Wishlist button, 3 Tabs (`story`, `reviews`, `qna`), Q&A form, Shipping preview | `BROKEN` | Zero-stock UI keeps qty at `1` with active-looking disabled buttons; Q&A submit fails silently on 401/network error with no busy guard; Buy Now/Add-to-Cart lack double-submit guard; missing `aria-label` on icon/stepper buttons; missing ARIA tabs; 360px tab overflow; `related` items omit `productPhoto()`. |
| `/checkout` ([page.tsx](../src/app/checkout/page.tsx)) | Address input, Cart item select/qty/delete, Per-store courier selector, 5 Payment methods (`NusaPay`, `TUNAI_AGEN`, `QRIS`, `VA_BANK`, `COD`), Voucher code + chips, Koin Nusa toggle, Pay CTA, Success receipt | `BROKEN` | `QRIS`/`VA_BANK` auto-marked `PAID` without payment verification (P0); crash if `shippingAnalysis.options` empty; stale `COD` disables CTA silently; fake static-div QRIS block + fabricated NMID; dev `/mitra` hint leaks in non-demo mode; raw unstyled error state; sub-44px controls. |
| `/orders` ([page.tsx](../src/app/orders/page.tsx)) | Refresh, Shipping timeline `<details>`, Confirm receipt, Review modal `<dialog>` (1-5 stars + comment), Cursor pagination (`Lebih baru` / `Lebih lama`) | `WORKS` | Cleanest baseline page; minor dark-mode badge contrast (`bg-amber-50`) and backend COD payout/ledger bug (P0-3). |
| `/seller` ([page.tsx](../src/app/seller/page.tsx)) | 4 Tabs: Studio Produk (upload/enhancer/AI copy/publish), POS & Buku Kas, Pesanan & WhatsApp, NusaModal Loan | `BROKEN` | Financial double-submit on `handleApplyLoan` (no `disabled`/lock); `handleGenerateAiCopy` stuck forever on error; `<input type="file" className="hidden">` unreachable via keyboard; unlabeled inputs; missing empty states; Tab 4 blank if `finData` null; missing double-submit guards on publish/cashflow/WA test. |
| `/mitra` ([page.tsx](../src/app/mitra/page.tsx)) | Cash-In code lookup & settlement, Agent PPOB form, Wholesale B2B quick cart, Warung Kasbon add & mark paid | `BROKEN` | Zero loading/error/empty states on load; ALL financial mutations (`handleConfirmCashIn`, `handleAgentPpob`, `handleAddKasbon`, `markKasbonPaid`) lack double-submit guards & `try/catch`; kasbon errors fail silently; unlabeled inputs; backend exposes all buyers' secret 8-digit codes. |
| `/jastip` ([page.tsx](../src/app/jastip/page.tsx)) | Origin filter + city chips, Book Jastip modal (NusaPay escrow), Create Traveler Route modal | `BROKEN` | Escrow funds trapped forever (no release/cancel/refund route); zero loading/empty/error states; `handleBookJastip` & `handleCreateTrip` lack double-submit guards & `try/catch`; modals lack `role="dialog"` / Escape; hardcoded "KTP & Tiket Terverifikasi" on all trips. |
| `/admin` ([page.tsx](../src/app/admin/page.tsx)) | Demo shipment simulator, Certify Store form, Create National Voucher form, Island GMV & Store table | `BROKEN` | Zero loading/error/empty states; `handleCertifyStore` & `handleCreateVoucher` lack double-submit guards & `try/catch`; repeated certify clicks inflate `credit_score + 25` infinitely; unlabeled inputs; `Asli_Daerah` raw enum displayed. |

---

## 2. Shared UI Components

| Component | Key Elements | Status | Baseline Evidence & Notes |
|---|---|---|---|
| `NavbarSuperApp` ([NavbarSuperApp.tsx](../src/components/NavbarSuperApp.tsx)) | Location select, Demo mode trigger, Links, Lite Mode, Dark Mode, Search form, NusaPay top-up `<dialog>`, Auth `<dialog>` | `BROKEN` | Offline banner button is a no-op when genuinely offline; `handleRoleSwitch` lacks `try/catch` & busy guard; Auth form has 5 unlabeled inputs; sub-44px icon links; `/mitra` and `/admin` missing from nav outside demo; dark mode FOUC. |
| `AccountGate` ([AccountGate.tsx](../src/components/AccountGate.tsx)) | Role access guard & demo role switch CTA | `BROKEN` | Switch button lacks `try/catch` and busy lock. |
| `FloatingWidgets` ([FloatingWidgets.tsx](../src/components/FloatingWidgets.tsx)) | Compare pill, Chat FAB, Live Store Chat drawer, Product Compare modal | `BROKEN` | Overlaps page bottom-right CTAs; modals lack `role="dialog"` / Escape close / `aria-label` on close & send buttons; no chat loading state; unlabeled chat input. |
| `PpobQuickWidget` ([PpobQuickWidget.tsx](../src/components/PpobQuickWidget.tsx)) | 5 PPOB tabs, Customer number, Nominal cards, Pay submit, Receipt modal | `BROKEN` | Backend trusts client `amount` (P0); Receipt modal lacks `role="dialog"`, Escape close, `aria-label` on close/copy; tabs lack ARIA roles; copy contradiction ("Struk Resmi" vs simulation notice). |
| `ProductCardNusa` ([ProductCardNusa.tsx](../src/components/ProductCardNusa.tsx)) | Product links, Discount badge, Wishlist, Compare, Add to Cart | `BROKEN` | Discount badge `bg-[#e64627]` fails 4.5:1 contrast; Wishlist & Compare buttons below 44px tap target; hardcoded light-only surfaces in dark mode. |
| `MarketHighlights` ([MarketHighlights.tsx](../src/components/MarketHighlights.tsx)) | Hero carousel + controls, 8 shortcuts, Flash sale countdown | `BROKEN` | Hero image `object-fit: fill`; countdown `bg-[#dc4026]` fails 4.5:1 contrast; slide dots & arrows below 44px tap target. |
| `FooterNusantara` ([FooterNusantara.tsx](../src/components/FooterNusantara.tsx)) | Ecosystem links, Logistics summary, Legal/copyright | `BROKEN` | Skipped heading level (`<h4>` without `<h2>`/`<h3>`); duplicate `/seller` links; em dash in copyright; unsourced "-40%" claim & internal "5 Pilar" jargon. |

---

## 3. API Endpoints (20 Route Files, 33 Handlers)

| Method & Endpoint | Role / Auth | Status | Key Issues |
|---|---|---|---|
| `GET /api/health` | Public | `MISSING` | No healthcheck endpoint for container/runtime readiness. |
| `GET /api/auth` | Session (optional) | `BROKEN` | Missing `Cache-Control: private, no-store`; exposes full store financial row. |
| `POST /api/auth` | Public / Session | `BROKEN` | P0-4: grants Rp 1.000.000 + 5.000 coins on non-demo register; `scryptSync` blocking + email timing oracle; `address: true` boolean 500 crash. |
| `GET /api/products` | Public | `BROKEN` | Unbounded query; returns full 4 MB `image_url` per row; leaks `store_phone_wa`. |
| `POST /api/products` | `seller` | `BROKEN` | P0-8 boolean/NaN 500 crashes; P0-9 unvalidated 4 MB `image_url` (XSS/DoS); `slug` UNIQUE collision 500. |
| `GET /api/products/[id]` | Public | `BROKEN` | `related` omits `productPhoto()`; unbounded reviews/discussions; unguarded `JSON.parse`. |
| `PATCH /api/products/[id]` | `seller` (owner) | `BROKEN` | Enabling `is_preorder` leaves `preorder_quota=0` (unbuyable); P0-8 boolean crash; P0-9 unvalidated `image_url`. |
| `POST /api/products/[id]` | Authenticated | `WORKS` | Auto-reply clearly marked as simulation in Phase 3. |
| `GET /api/cart` | Authenticated | `WORKS` | Missing `Cache-Control: private, no-store`. |
| `POST /api/cart` | Authenticated | `BROKEN` | P0-8 `cart_id: true` boolean confusion/crash; unguarded `JSON.parse`. |
| `POST /api/shipping` | Public | `BROKEN` | Non-numeric weight/dimensions produce `NaN` -> `null` shipping costs. |
| `GET /api/orders` | Authenticated + scope | `WORKS` | Seller scope unbounded; add limit cap + `no-store`. |
| `POST /api/orders` | Authenticated | `BROKEN` | P0-2: `QRIS`/`VA_BANK` auto-marked `PAID` without payment verification (free goods + seller payout minting). |
| `PATCH /api/orders/[id]` | Buyer / Seller / Demo-Admin | `BROKEN` | P0-3: COD credits seller wallet unconditionally without courier settlement & skips `wallet_transactions` row; returns 400 instead of 403/404. |
| `GET /api/wallet` | Authenticated | `WORKS` | Missing `Cache-Control: private, no-store`. |
| `POST /api/wallet` | Authenticated | `BROKEN` | P0-1: `topup` mints up to Rp 10M/request in non-demo mode with zero verification. |
| `POST /api/wishlist` | Authenticated | `BROKEN` | Non-transactional toggle race causes 500 `UNIQUE` crash. |
| `GET /api/vouchers` | Public / Session | `WORKS` | Missing `Cache-Control: private, no-store`; unbounded. |
| `POST /api/vouchers` | `admin` (create) / Auth (claim) | `BROKEN` | `PERCENT` allows `> 100`; P0-8 boolean crash on `badge_text`. |
| `GET /api/ppob` | Authenticated | `WORKS` | Missing `Cache-Control: private, no-store`. |
| `POST /api/ppob` | Authenticated | `BROKEN` | P0-6: client controls `amount` & `product_label` with no server catalog; mitra 50% discount & coin farming; leaks `err.message`. |
| `GET /api/cash-in` | `mitra` | `BROKEN` | Exposes all buyers' secret 8-digit codes & PII globally without limit; `upper()` defeats `cash_reference` index. |
| `POST /api/cash-in` | `mitra` | `BROKEN` | Leaks raw `err.message`; `grand_total < 2500` edge case. |
| `GET /api/mitra/kasbon` | `mitra` | `WORKS` | Unbounded; missing `no-store`. |
| `POST /api/mitra/kasbon` | `mitra` | `BROKEN` | `mark_paid` silent success on foreign/missing ID; no amount cap; P0-8 boolean crash. |
| `GET /api/pos` | `seller` | `WORKS` | Missing `no-store`. |
| `POST /api/pos` | `seller` | `BROKEN` | `receipt_code` UNIQUE collision; P0-8 boolean crash; raw `err.message` leak; allows self-inflating credit score. |
| `GET /api/financing` | `seller` | `WORKS` | Unbounded; missing `no-store`. |
| `POST /api/financing` | `seller` | `BROKEN` | P0-5: client controls 0% interest via `scheme_name.includes('0%')`; instant unverified wallet disbursement in non-demo mode; raw `err.message` leak. |
| `GET /api/jastip` | Public / Session | `BROKEN` | Unbounded; leaks buyer #1 requests in demo without clear scoping; missing `no-store`. |
| `POST /api/jastip` | Authenticated | `BROKEN` | P0-7: debits escrow with NO release/cancel/refund action (trapped funds); integer overflow; self-booking; ignores `status !== 'OPEN'`; P0-8 boolean crash. |
| `GET /api/chat` | Authenticated | `BROKEN` | `SELECT * FROM stores` leaks internal store credit/sales financials; unbounded messages; no store existence check. |
| `POST /api/chat` | Authenticated | `BROKEN` | Non-numeric `store_id` 500 crash; non-existent store inserts `"undefined"` reply. |
| `POST /api/ai-umkm` | Public (should be `seller`) | `BROKEN` | Unauthenticated; non-numeric `base_price` returns `NaN`/`null` tiers. |
| `GET /api/notifications/whatsapp` | `seller` | `WORKS` | Missing `no-store`. |
| `POST /api/notifications/whatsapp` | `seller` | `BROKEN` | P0-8 boolean crash on `order_code`/`event_type`; no rate limit on outbound webhook. |
| `GET /api/admin` | `admin` | `WORKS` | Unbounded queries; missing `no-store`. |
| `POST /api/admin` | `admin` | `BROKEN` | Non-idempotent `credit_score + 25` on repeat clicks; no badge allowlist; returns `ok: true` for missing store; P0-8 boolean crash. |

---

## 4. DevOps & Infrastructure Baseline

| Area | Status | Notes |
|---|---|---|
| `.env.example` | `MISSING` | No env template documenting all 5 runtime variables. |
| `Dockerfile` & `docker-compose.yml` | `MISSING` | No container build or local compose setup yet. |
| `.github/workflows/verify.yml` | `WORKS` | Runs `npm ci`, `typecheck`, `lint`, `build`, `test` on Node 26.12.1. Needs security audit + secret hygiene checks. |
| `public/sw.js` & `public/manifest.json` | `BROKEN` | `sw.js` only prunes hardcoded `v1` cache & `cache.addAll` aborts on single failure; `manifest.json` missing 192/512 PNG icons. |
| `docs/screenshots/` | `MISSING` | No live desktop/mobile screenshots captured yet. |
