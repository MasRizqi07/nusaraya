# NusaRaya Feature Matrix (Post-Overhaul Verified State)

Inventaris lengkap seluruh halaman, komponen antarmuka, endpoint API, dan infrastruktur NusaRaya setelah proses finishing & overhaul pada branch `overhaul/finishing-nusaraya`.

- **Branch:** `overhaul/finishing-nusaraya` (bercabang dari `main` @ `4bfabcc8845cb87b5904da332bd42dc985c5ed68`)
- **Runtime & Stack:** Next.js `15.5.0` (App Router), React `19.0.0`, TypeScript `5.7.3`, Tailwind CSS `3.4.17`, SQLite (`node:sqlite` pada Node `26.12.1`, npm `11.20.0`), `lucide-react` `0.475.0`, Docker `29.10.2`.
- **Roles:** `buyer`, `seller`, `mitra`, `admin`.
- **Environment Variables:** `NUSARAYA_DEMO`, `NUSARAYA_AUTH_SECRET`, `NUSARAYA_DATA_DIR`, `WHATSAPP_API_URL`, `WHATSAPP_API_TOKEN`, `NODE_ENV`.
- **Verifikasi Terakhir:**
  - `npm run typecheck`: PASS (`exit 0`)
  - `npm run lint`: PASS (`exit 0`)
  - `npm run build`: PASS (`exit 0`, 29/29 routes)
  - `npm test` (`scripts/smoke-test.mjs`, mode demo dan non-demo): PASS (`exit 0`)
  - `npm run test:e2e` (`scripts/e2e-browser.mjs`, Chrome headless nyata di 360/768/1440px): PASS (`exit 0`, 0 console error, 0 page error, 0 5xx, 0 horizontal overflow)
  - `docker build` + container runtime `/api/health` (`200 OK`) & `/` (`200 OK`): PASS (`exit 0`)

Legenda Status:
- `WORKS`: Terbukti berjalan end-to-end dengan pengujian otomatis dan/atau verifikasi browser nyata.
- `BROKEN`: Memiliki cacat fungsional, keamanan, crash, atau aksesibilitas terbuka.
- `MISSING`: Fitur atau infrastruktur belum tersedia.
- `UNVERIFIED`: Belum diuji di runtime nyata.

---

## 1. Halaman & Alur Interaktif (8 Halaman)

| Route | Form, Modal & Kontrol Utama | Status | Bukti Verifikasi |
|---|---|---|---|
| `/` ([page.tsx](../src/app/page.tsx)) | Hero carousel, 8 pintasan ekosistem, baris Flash Sale, filter katalog (`Kategori`, `Filter produk`, `Urutkan`, `Reset`), widget PPOB cepat, klaim voucher, eksplorasi wilayah (6 gugus pulau, provinsi, kabupaten, kategori budaya), direktori toko & chat | `WORKS` | Teruji di 360/768/1440px terang & gelap (`e2e-browser.mjs`), kontras WCAG AA, `object-fit: cover`, 0 overflow horizontal, empty/error state lengkap. |
| `/product/[id]` ([page.tsx](../src/app/product/[id]/page.tsx)) | Tier grosir, pemilih varian, pengatur jumlah (`+/-`), Tambah Keranjang, Beli Sekarang, Chat UMKM, Wishlist, 3 tab ARIA (`story`, `reviews`, `qna`), form tanya-jawab, simulasi ongkir | `WORKS` | Teruji E2E tambah keranjang + penguncian tombol ganda (`busy`), guard stok `0`, `productPhoto()` pada produk terkait, label aksesibel pada semua kontrol. |
| `/checkout` ([page.tsx](../src/app/checkout/page.tsx)) | Alamat kirim, pilih/ubah jumlah/hapus item keranjang, kurir per toko, 5 metode bayar (`NusaPay`, `TUNAI_AGEN`, `QRIS`, `VA_BANK`, `COD`), kode voucher + chip, toggle Koin Nusa, tombol bayar, struk kode setor 8 digit | `WORKS` | Teruji E2E pembuatan kode setor 8 digit (`TUNAI_AGEN`) + smoke test non-demo `QRIS`/`VA_BANK` status `WAITING_PAYMENT`, tanpa QRIS palsu/NMID rekaan. |
| `/orders` ([page.tsx](../src/app/orders/page.tsx)) | Refresh, linimasa pengiriman `<details>`, konfirmasi terima paket, modal ulasan `<dialog>` (1-5 bintang + komentar), paginasi kursor (`Lebih baru` / `Lebih lama`) | `WORKS` | Teruji E2E & smoke test (konfirmasi terima, pencairan escrow satu kali dengan entri `wallet_transactions`, COD tidak mencetak saldo ganda, ulasan). |
| `/seller` ([page.tsx](../src/app/seller/page.tsx)) | 4 tab ARIA: Studio Produk (unggah/enhancer WebP/copywriter/terbit), POS & Buku Kas sinkron stok, Pesanan & outbox WhatsApp, NusaModal (katalog skema server-authoritative) | `WORKS` | Teruji E2E seluruh 4 tab + RBAC gate untuk non-seller + penguncian double-submit di publish, POS, cashflow, WA test, dan pengajuan pembiayaan. |
| `/mitra` ([page.tsx](../src/app/mitra/page.tsx)) | Pencarian & pelunasan kode setor tunai 8 digit, loket PPOB agen, kulakan grosir B2B, buku kasbon warung (tambah & tandai lunas) | `WORKS` | Teruji E2E pelunasan kode setor 8 digit dari checkout pembeli + RBAC gate + loading/empty/error state + masking kode setor di luar mode demo. |
| `/jastip` ([page.tsx](../src/app/jastip/page.tsx)) | Filter kota asal + chip kota, modal titip jastip (escrow NusaPay), tombol selesaikan/batalkan escrow, modal buat rute pelancong | `WORKS` | Teruji E2E & smoke test (booking, anti-self-booking, pelepasan dana ke pelancong & pembatalan refund penuh), tanpa klaim verifikasi KTP palsu. |
| `/admin` ([page.tsx](../src/app/admin/page.tsx)) | Simulator pengiriman demo, form sertifikasi toko (idempoten + allowlist lencana), form voucher nasional, tabel GMV kepulauan & toko | `WORKS` | Teruji E2E & smoke test (RBAC gate, sertifikasi idempoten tidak menggelembungkan `credit_score`, validasi kupon). |

---

## 2. Komponen Antarmuka Bersama (8 Komponen)

| Komponen | Elemen Utama | Status | Bukti Verifikasi |
|---|---|---|---|
| `NavbarSuperApp` ([NavbarSuperApp.tsx](../src/components/NavbarSuperApp.tsx)) | Pemilih lokasi, switch peran demo, navigasi penuh termasuk `/mitra` & `/admin`, Lite Mode, Dark Mode (bebas FOUC), pencarian, modal Top-Up NusaPay, modal Auth, laci navigasi mobile | `WORKS` | Teruji E2E di 360px & 1440px (single-row mobile bar tanpa wrap, persistensi dark mode setelah reload, label eksplisit pada semua input). |
| `ModalDialog` ([ModalDialog.tsx](../src/components/ModalDialog.tsx)) | Wrapper `<dialog>` native aksesibel, penutupan `Escape` (terkunci saat `busy`), klik backdrop, pemulihan fokus, tombol tutup 44x44px | `WORKS` | Dipakai konsisten di modal Auth, Top-Up, Review, Jastip, PPOB, Compare, dan Chat. |
| `AccountGate` ([AccountGate.tsx](../src/components/AccountGate.tsx)) | Gerbang akses berbasis peran + tombol pindah akun demo dengan guard `busy` dan `try/catch` | `WORKS` | Teruji E2E memblokir `buyer` pada `/seller`, `/mitra`, dan `/admin` dengan UI pemulihan yang jelas. |
| `FloatingWidgets` ([FloatingWidgets.tsx](../src/components/FloatingWidgets.tsx)) | Pil pembanding produk, tombol chat toko, laci chat langsung, modal perbandingan produk | `WORKS` | Ruang aman bawah (`pb-24`) di layout mencegah tumpang tindih CTA, input berlabel, dan dukungan `Escape`. |
| `PpobQuickWidget` ([PpobQuickWidget.tsx](../src/components/PpobQuickWidget.tsx)) | 5 tab ARIA PPOB, nomor pelanggan, nominal sesuai katalog server, pembayaran terkunci double-submit, modal struk simulasi | `WORKS` | Teruji smoke test katalog server-authoritative (menolak nominal manipulatif dari klien) dan E2E render. |
| `ProductCardNusa` ([ProductCardNusa.tsx](../src/components/ProductCardNusa.tsx)) | Tautan produk, lencana diskon AA (`#C2410C`), Wishlist, Bandingkan, Tambah Keranjang | `WORKS` | Target sentuh >= 44px, kontras AA mode terang/gelap, tanpa emoji dekoratif. |
| `MarketHighlights` ([MarketHighlights.tsx](../src/components/MarketHighlights.tsx)) | Hero carousel (`object-cover`), 8 pintasan, hitung mundur Flash Sale | `WORKS` | Rasio foto proporsional, kontrol slide >= 44px, kontras lencana AA. |
| `FooterNusantara` ([FooterNusantara.tsx](../src/components/FooterNusantara.tsx)) | Tautan ekosistem, ringkasan logistik, hak cipta & status prototipe | `WORKS` | Hierarki heading berurutan (`<h2>`/`<h3>`), tanpa duplikasi tautan, tanpa klaim persentase tak berdasar, tanpa em dash. |

---

## 3. Endpoint API (21 File Route, 34 Handler)

| Method & Endpoint | Otorisasi | Status | Catatan & Pengamanan |
|---|---|---|---|
| `GET /api/health` | Publik | `WORKS` | Memeriksa konektivitas SQLite (`SELECT 1`), mengembalikan `status`, `database`, `demoMode`, `timestamp` (`200` / `503`). |
| `GET /api/auth` | Sesi (opsional) | `WORKS` | Header `Cache-Control: private, no-store`; proyeksi kolom toko aman tanpa data finansial sensitif berlebih. |
| `POST /api/auth` | Publik / Sesi | `WORKS` | Async `scrypt` + dummy hash constant-time; registrasi non-demo mulai dari saldo `0` & koin `0`; validasi tipe ketat; rate limit. |
| `GET /api/products` | Publik | `WORKS` | Query berbatas (`LIMIT`), proyeksi kolom terukur, tidak membocorkan `store_phone_wa` publik. |
| `POST /api/products` | `seller` | `WORKS` | Validasi tipe ketat, allowlist `image_url` (`/catalog/*` atau raster `data:image/(webp|png|jpeg)` <= 512 KB), slug unik aman. |
| `GET /api/products/[id]` | Publik | `WORKS` | `related` menggunakan `productPhoto()`, ulasan/diskusi berbatas, parsing JSON aman (`safeParseVariants`). |
| `PATCH /api/products/[id]` | `seller` (pemilik) | `WORKS` | Menjaga `preorder_quota >= 1` saat `is_preorder` aktif, validasi tipe & `image_url` ketat. |
| `POST /api/products/[id]` | Terautentikasi | `WORKS` | Tanya-jawab produk tervalidasi + balasan otomatis ditandai jelas sebagai simulasi. |
| `GET /api/cart` | Terautentikasi | `WORKS` | `Cache-Control: private, no-store`. |
| `POST /api/cart` | Terautentikasi | `WORKS` | Validasi ketat `cart_id`/`product_id`/`qty`, parsing varian aman. |
| `POST /api/shipping` | Publik | `WORKS` | Validasi numerik ketat untuk berat/dimensi, mencegah `NaN`/`null`. |
| `GET /api/orders` | Terautentikasi + cakupan | `WORKS` | Paginasi kursor pembeli + batas aman cakupan penjual + `no-store`. |
| `POST /api/orders` | Terautentikasi | `WORKS` | Non-demo `QRIS`/`VA_BANK` mulai dari `WAITING_PAYMENT`/`MENUNGGU_BAYAR`; transaksi atomik & kuota stok/voucher tervalidasi. |
| `PATCH /api/orders/[id]` | Buyer / Seller / Demo-Admin | `WORKS` | COD mencatat `cashflow_ledger` tanpa mencetak saldo `nusapay_balance` ganda; escrow mencatat `wallet_transactions`; status error HTTP akurat (`403`/`404`). |
| `GET /api/wallet` | Terautentikasi | `WORKS` | `Cache-Control: private, no-store`. |
| `POST /api/wallet` | Terautentikasi | `WORKS` | `topup` dibatasi khusus `demoMode=true` (`403` di luar mode demo); transaksi atomik. |
| `POST /api/wishlist` | Terautentikasi | `WORKS` | Toggle transaksional atomik mencegah race condition `UNIQUE` 500. |
| `GET /api/vouchers` | Publik / Sesi | `WORKS` | Berbatas + `no-store`. |
| `POST /api/vouchers` | `admin` / Terautentikasi | `WORKS` | Validasi ketat (`PERCENT` maksimal `100`, batas nominal & tipe string). |
| `GET /api/ppob` | Terautentikasi | `WORKS` | `Cache-Control: private, no-store`, riwayat berbatas. |
| `POST /api/ppob` | Terautentikasi | `WORKS` | Harga & produk sepenuhnya server-authoritative (`PPOB_CATALOG`); mencegah manipulasi nominal & coin farming. |
| `GET /api/cash-in` | `mitra` | `WORKS` | Di luar mode demo kode setor 8 digit disamarkan (`maskCashCode`); pencarian langsung memakai indeks `cash_reference`. |
| `POST /api/cash-in` | `mitra` | `WORKS` | Transaksi atomik pelunasan kode setor, menangani tepi nominal kecil, pesan error tersanitasi. |
| `GET /api/mitra/kasbon` | `mitra` | `WORKS` | Berbatas + `no-store`. |
| `POST /api/mitra/kasbon` | `mitra` | `WORKS` | Cek kepemilikan & keberadaan ID pada `mark_paid` (`404` jika bukan milik mitra), batas nominal & validasi ketat. |
| `GET /api/pos` | `seller` | `WORKS` | `Cache-Control: private, no-store`. |
| `POST /api/pos` | `seller` | `WORKS` | Potong stok sinkron atomik, kode struk anti-tabrakan, pesan error tersanitasi. |
| `GET /api/financing` | `seller` | `WORKS` | Berbatas + `no-store`. |
| `POST /api/financing` | `seller` | `WORKS` | Skema bunga/tenor sepenuhnya server-authoritative (`FINANCING_SCHEMES`); non-demo berstatus `MENUNGGU_VERIFIKASI` tanpa pencairan instan. |
| `GET /api/jastip` | Publik / Sesi | `WORKS` | Berbatas + cakupan permintaan pengguna terautentikasi + `no-store`. |
| `POST /api/jastip` | Terautentikasi | `WORKS` | Mendukung `create_trip`, `book_request`, `complete_request` (cairkan escrow), `cancel_request` (refund penuh); anti-self-booking & cek status `OPEN`. |
| `GET /api/chat` | Terautentikasi | `WORKS` | Proyeksi kolom toko aman, pesan berbatas, validasi keberadaan toko (`404`). |
| `POST /api/chat` | Terautentikasi | `WORKS` | Validasi `store_id` integer & cek keberadaan toko sebelum menyisipkan pesan. |
| `POST /api/ai-umkm` | `seller` | `WORKS` | Terproteksi role `seller`, validasi numerik `base_price` mencegah `NaN`/`null`. |
| `GET /api/notifications/whatsapp` | `seller` | `WORKS` | `Cache-Control: private, no-store`, outbox berbatas. |
| `POST /api/notifications/whatsapp` | `seller` | `WORKS` | Validasi ketat `order_code`/`event_type` + rate limit webhook keluar. |
| `GET /api/admin` | `admin` | `WORKS` | Query berbatas + `no-store`. |
| `POST /api/admin` | `admin` | `WORKS` | Sertifikasi idempoten (tidak menambah `credit_score` berulang), allowlist lencana, cek keberadaan toko (`404`). |

---

## 4. DevOps, PWA & Dokumentasi

| Area | Status | Bukti |
|---|---|---|
| `.env.example` | `WORKS` | Memuat 5 variabel runtime lengkap tanpa secret. |
| `Dockerfile` & `.dockerignore` | `WORKS` | Multi-stage `node:26-bookworm-slim`, non-root user `node`, `HEALTHCHECK` ke `/api/health`; `docker build` & runtime probe `200 OK` lulus. |
| `docker-compose.yml` | `WORKS` | Volume persisten `nusaraya_data:/app/data`, healthcheck, validasi `docker compose config -q` lulus. |
| `.github/workflows/verify.yml` | `WORKS` | Menjalankan `npm ci`, `typecheck`, `lint`, `build`, `test`, dan `npm audit --audit-level=critical`. |
| `public/sw.js` & `public/manifest.json` | `WORKS` | Cache `nusaraya-offline-v3` dengan pruning dinamis & `Promise.allSettled`; ikon PWA `icon-192.png` dan `icon-512.png` tersedia. |
| `docs/screenshots/` & `README.md` | `WORKS` | 8 tangkapan layar aplikasi hidup (desktop terang/gelap & mobile 360px) terpasang di `README.md`, terverifikasi lewat fresh clone. |
