# NusaRaya

Marketplace UMKM regional Indonesia, logistik lokal, pembayaran inklusif (NusaPay, Cash-In agen, PPOB), kasir sinkron stok, dan jastip antarkota yang dibangun dengan Next.js App Router, React 19, TypeScript, Tailwind CSS, dan SQLite (`node:sqlite`).

> **Ruang Lingkup Saat Ini:** NusaRaya adalah **prototipe lokal full-stack siap jalan dengan transaksi simulasi**. Katalog bawaan berisi 19 produk contoh dari 8 toko UMKM lintas 6 gugus kepulauan (Sumatera, Jawa, Kalimantan, Sulawesi, Bali-Nusra, Maluku-Papua) dengan ilustrasi katalog lokal. Alur pembayaran (NusaPay, QRIS, VA, PPOB, pembiayaan), ongkos kirim, sertifikasi, dan balasan otomatis menggunakan logika simulasi di server dan belum terhubung ke payment gateway atau ekspedisi produksi.

---

## Tangkapan Layar Aplikasi

Diambil langsung dari build produksi lokal menggunakan data demo (tanpa data pribadi nyata).

| Beranda Desktop (1440px, Terang) | Beranda Desktop (1440px, Gelap) |
|---|---|
| ![Beranda Desktop Terang](docs/screenshots/home-desktop-1440.png) | ![Beranda Desktop Gelap](docs/screenshots/home-dark-1440.png) |

| Beranda Mobile (360px) | NusaJastip Mobile (360px) |
|---|---|
| ![Beranda Mobile 360px](docs/screenshots/home-mobile-360.png) | ![NusaJastip Mobile 360px](docs/screenshots/jastip-mobile-360.png) |

| Detail Produk (1440px) | Checkout & Kode Setor 8 Digit (1440px) |
|---|---|
| ![Detail Produk Desktop](docs/screenshots/product-desktop-1440.png) | ![Checkout Desktop](docs/screenshots/checkout-desktop-1440.png) |

| Dasbor Penjual UMKM (1440px) | Loket Mitra Warung & BUMDes (1440px) |
|---|---|
| ![Dasbor Penjual Desktop](docs/screenshots/seller-desktop-1440.png) | ![Loket Mitra Desktop](docs/screenshots/mitra-desktop-1440.png) |

---

## Fitur Utama

1. **Belanja & Eksplorasi Produk Daerah (`/`, `/product/[id]`, `/checkout`, `/orders`)**
   - Filter katalog bertingkat menurut gugus kepulauan, provinsi, kabupaten/kota, kategori budaya, pencarian, dan pengurutan.
   - Harga eceran dan grosir bertingkat (B2B/B2C), pemilih varian, mode Pre-Order, Wishlist atomik, perbandingan produk, dan obrolan toko.
   - Kalkulator ongkir berdasarkan berat aktual dan volumetrik (kurir lokal, konsolidasi Hub BUMDes, dan kargo berat).
   - 5 metode pembayaran simulasi: NusaPay, Bayar Tunai di Agen/BUMDes (kode setor 8 digit), QRIS, Virtual Account, dan COD.
   - Pelacakan tahap pesanan, konfirmasi penerimaan dengan pencairan escrow satu kali, dan ulasan per produk unik.
2. **Dasbor Penjual UMKM (`/seller`)**
   - **Studio Produk:** Unggah foto dengan pengolah gambar WebP lokal, generator teks katalog & saran tier grosir (`/api/ai-umkm`), dan publikasi katalog.
   - **POS & Buku Kas:** Transaksi kasir fisik yang langsung memotong stok produk marketplace secara atomik dan mencatat buku kas laba-rugi.
   - **Pesanan & Outbox WhatsApp:** Pembaruan status kirim per tahap dan log notifikasi WhatsApp Business (webhook opsional atau tautan `wa.me`).
   - **NusaModal:** Pengajuan pembiayaan dengan katalog skema tenor/bunga server-authoritative dan skor kredit toko.
3. **Loket Mitra Warung & BUMDes (`/mitra`)**
   - Validasi dan pelunasan kode setor tunai 8 digit dari checkout pembeli (dengan komisi agen simulasi).
   - Loket transaksi PPOB menggunakan katalog nominal server-authoritative.
   - Kulakan grosir B2B cepat dan buku kasbon warung (catat piutang dan tandai lunas).
4. **NusaJastip Pelancong (`/jastip`)**
   - Daftar rute pelancong antarkota dengan pemesanan memakai escrow NusaPay, anti-self-booking, pelepasan dana setelah barang diterima, dan pembatalan dengan refund penuh.
5. **Kurasi & Admin Dinas (`/admin`)**
   - Sertifikasi toko idempoten dengan allowlist lencana (`Asli_Daerah`, `NusaMall`, `UMKM_Binaan`), penerbitan voucher nasional, ringkasan GMV kepulauan, dan simulator pengiriman (khusus mode demo).
6. **Aksesibilitas, Mobile & Ketahanan Jaringan**
   - Tema terang dan gelap bebas FOUC dengan kontras warna terverifikasi WCAG 2.1 AA (`DESIGN.md`), navigasi keyboard + `<dialog>` native, serta target sentuh >= 44px.
   - Mode Hemat Data (`Lite Mode`) dan PWA Service Worker (`public/sw.js`) untuk cache katalog offline.

---

## Stack Teknologi

- **Framework:** Next.js `15.5.0` (App Router) + React `19.0.0`
- **Bahasa & Validasi:** TypeScript `5.7.3` (strict mode) + parser validasi sisi server (`src/lib/validation.ts`)
- **Styling & Tipografi:** Tailwind CSS `3.4.17`, token semantik `DESIGN.md`, `Fraunces` + `Plus Jakarta Sans` + `IBM Plex Mono` (`next/font/google`), `lucide-react` `0.475.0`
- **Database:** SQLite bawaan Node.js (`node:sqlite`, tanpa dependency native eksternal) pada `data/nusaraya.db`
- **Autentikasi & Sesi:** Password hash `crypto.scrypt` asinkron + digest sesi HMAC-SHA256 tersimpan di tabel `sessions` (cookie `HttpOnly`, `SameSite=Lax`)
- **Pengujian:** Smoke/integration suite (`scripts/smoke-test.mjs`) + E2E browser Chrome CDP (`scripts/e2e-browser.mjs`)
- **Kontainer & CI:** Multi-stage `Dockerfile` (`node:26-bookworm-slim`), `docker-compose.yml`, GitHub Actions (`.github/workflows/verify.yml`)

---

## Arsitektur Sistem

```mermaid
flowchart LR
  Browser["Browser Desktop / Mobile (PWA + SW)"] --> NextApp["Next.js 15 App Router UI (8 Pages)"]
  NextApp --> ApiRoutes["API Route Handlers (21 Routes / 34 Handlers)"]
  ApiRoutes --> AuthMod["Auth & Session Digest (scrypt + HMAC)"]
  ApiRoutes --> Validation["Validation, Rate Limit & Server Catalogs"]
  ApiRoutes --> SqliteDb[("SQLite node:sqlite (nusaraya.db)")]
  ApiRoutes --> WaWebhook["WhatsApp Webhook Opsional / Local Outbox"]
  Health["GET /api/health"] --> SqliteDb
```

---

## Setup Lokal

### Prasyarat

- **Node.js 26+** yang mendukung modul bawaan `node:sqlite` tanpa flag (diverifikasi di Node `26.12.1` dan npm `11.20.0`).
- **Google Chrome / Chromium** opsional bila ingin menjalankan E2E browser lokal (`npm run test:e2e`).

### Menjalankan Secara Lokal

```bash
git clone <url-repositori>
cd nusaraya
npm ci
cp .env.example .env.local
```

Mode pengembangan (mengaktifkan mode demo secara default):

```bash
npm run dev
```

Buka `http://localhost:3000`.

Build produksi dan jalankan server:

```bash
npm run build
npm run start
```

Catatan: `npm run start` menonaktifkan mode demo secara default (`NUSARAYA_DEMO=0`). Untuk pratinjau lokal berbekal akun demo di build produksi, jalankan dengan `NUSARAYA_DEMO=1` dan `NUSARAYA_AUTH_SECRET` acak minimal 32 byte.

---

## Variabel Lingkungan (`.env.example`)

| Variabel | Wajib | Default | Fungsi |
|---|---|---|---|
| `NUSARAYA_DEMO` | Tidak | `1` di `dev`, `0` di `start` | Mengaktifkan akun demo, pindah peran cepat, dan top-up/simulasi demo lokal. Matikan (`0`) di luar pratinjau lokal. |
| `NUSARAYA_AUTH_SECRET` | Disarankan (wajib non-dev stabil) | Kunci acak sementara per proses | Kunci acak minimal 32 byte untuk digest token sesi di SQLite. Buat via `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `NUSARAYA_DATA_DIR` | Tidak | `./data` | Direktori penyimpanan file database `nusaraya.db`. |
| `WHATSAPP_API_URL` | Tidak | Kosong | Endpoint webhook WhatsApp Business keluar (timeout 5 detik). Bila kosong, notifikasi tetap tersimpan di outbox lokal. |
| `WHATSAPP_API_TOKEN` | Tidak | Kosong | Bearer token untuk `WHATSAPP_API_URL`. Jangan pernah disimpan ke git. |

---

## Pengujian & Verifikasi

```bash
npm run typecheck
npm run lint
npm run build
npm test
```

- `npm test` (`scripts/smoke-test.mjs`) menjalankan dua instance server produksi dengan database sementara terpisah (`demoMode=1` dan `demoMode=0`) untuk memverifikasi checkout bersamaan, stok varian, kuota voucher, harga grosir, pencairan escrow satu kali, COD non-demo, guard top-up non-demo, skema pembiayaan & PPOB server-authoritative, siklus escrow Jastip, anti-boolean crash, paginasi, dan pencabutan sesi.
- Untuk uji browser nyata lintas 360px/768px/1440px (membutuhkan Chrome/Chromium terpasang):

```bash
npm run test:e2e
```

Pipeline CI di [`.github/workflows/verify.yml`](.github/workflows/verify.yml) menjalankan `npm ci`, `typecheck`, `lint`, `build`, `test`, dan `npm audit --audit-level=critical`.

---

## Deploy Lokal dengan Docker

Build dan jalankan dengan Docker Compose:

```bash
docker compose up --build -d
```

Periksa kesiapan layanan:

```bash
curl http://127.0.0.1:3000/api/health
```

Respons sehat mengembalikan HTTP `200` dengan `{"status":"ok","database":"ok",...}`. Database SQLite tersimpan di volume Docker `nusaraya_data` (`/app/data`). Untuk menonaktifkan mode demo di container, set `NUSARAYA_DEMO=0` dan `NUSARAYA_AUTH_SECRET` acak (>= 32 byte) lewat file `.env`.

---

## Akun Demo Lokal (`NUSARAYA_DEMO=1`)

Akun demo memakai password hash acak per inisialisasi database (tidak ada password statis yang lemah) dan hanya dapat diakses lewat pemilih peran di bilah navigasi saat `NUSARAYA_DEMO=1`:

| Peran | Nama Contoh | Identitas Demo | Cakupan Pengujian |
|---|---|---|---|
| `buyer` | Budi Santoso (Pembeli) | `budi@nusaraya.id` | Belanja katalog, keranjang, checkout, kode setor 8 digit, ulasan, Jastip |
| `seller` | Pak Hendri (Koperasi Kopi Gayo) | `seller@nusaraya.id` | Studio Produk, POS sinkron stok, pemrosesan pesanan, WA outbox, NusaModal |
| `mitra` | Ibu Sari (Warung & Loket BUMDes Berkah) | `mitra@nusaraya.id` | Pelunasan kode setor tunai 8 digit, PPOB agen, kulakan B2B, buku kasbon |
| `admin` | Admin Kurasi & Dinas Mitra NusaRaya | `admin@nusaraya.id` | Sertifikasi toko, penerbitan voucher nasional, simulator kirim demo |

Saat `NUSARAYA_DEMO=0`, pengguna dapat mendaftar mandiri sebagai `buyer` atau `seller` melalui modal akun (saldo awal `Rp 0`, koin `0`).

---

## Keterbatasan & Catatan Keamanan

1. **Simulasi Transaksi:** Pembayaran QRIS, Virtual Account, saldo NusaPay, PPOB, pembiayaan NusaModal, ongkir, dan sertifikasi adalah simulasi lokal. Pada mode non-demo (`NUSARAYA_DEMO=0`), `POST /api/wallet` (`topup`) mengembalikan `403`, pesanan `QRIS`/`VA_BANK` bertahan di `WAITING_PAYMENT`, dan pengajuan NusaModal berstatus `MENUNGGU_VERIFIKASI` karena belum terhubung ke payment gateway atau lembaga pembiayaan nyata.
2. **Advisory Dependensi Upstream (`next@15.5.x`):** `npm audit` melaporkan 1 kerentanan `moderate` dan 1 `high` pada `postcss <=8.5.22` yang dibundel secara internal di `node_modules/next/node_modules/postcss`. Perbaikan resmi dari npm memerlukan upgrade major breaking ke `next@16.5.3` yang dipisahkan dari scope finishing saat ini. Tidak ada kerentanan tingkat `critical`.
3. **Skala Database:** SQLite lokal (`data/nusaraya.db`) cocok untuk prototipe, demo, dan deployment single-node; untuk produksi multi-instance diperlukan migrasi ke database terkelola (misalnya PostgreSQL) dan object storage eksternal untuk unggahan foto produk.
4. **Offline PWA:** Service Worker meng-cache shell dan respons katalog terakhir agar tetap dapat dibaca saat koneksi terputus; transaksi penulisan (checkout, stok, pembayaran) tetap membutuhkan koneksi ke server.

---

## Dokumentasi Terkait

- [DESIGN.md](DESIGN.md): Sistem desain Editorial Nusantara Market, token warna terverifikasi WCAG 2.1 AA, dan aturan tipografi.
- [docs/FEATURE_MATRIX.md](docs/FEATURE_MATRIX.md): Matriks status terverifikasi untuk seluruh 8 halaman, 8 komponen, 21 file API, dan infrastruktur DevOps.
- [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md): Rencana overhaul P0/P1/P2 lengkap beserta daftar usulan di luar ruang lingkup.
