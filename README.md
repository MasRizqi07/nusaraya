# NusaRaya — Super-App E-Commerce, Logistik Hiper-Lokal & Pemberdayaan Ekonomi Daerah Indonesia

Marketplace UMKM berbasis Next.js App Router, React, TypeScript, Tailwind CSS dan SQLite. Tahap saat ini adalah **prototipe lokal dengan simulasi transaksi**. Katalog awal memuat 19 produk dari 8 toko. Foto ilustratif buatan AI dipakai untuk data contoh. Dua produk kopi berbagi ilustrasi.

## Menjalankan aplikasi

Gunakan Node.js yang menyediakan `node:sqlite` tanpa flag. Pengujian lokal memakai Node.js 26.12.1. Dari root proyek, jalankan `npm ci` bila dependensi belum tersedia, kemudian `npm run dev`. Buka [localhost](http://localhost:3000).

- Pengembangan mengaktifkan mode demo dan memilih pembeli contoh secara otomatis. Gunakan menu akun untuk berpindah ke penjual, mitra, atau admin. Set `NUSARAYA_DEMO=0` untuk menonaktifkannya.
- `npm start` setelah build menonaktifkan demo secara default. Pendaftaran mandiri tersedia bagi pembeli dan penjual. Gunakan `NUSARAYA_DEMO=1` hanya pada pratinjau lokal yang terisolasi. Jangan gunakan data pribadi atau kredensial layanan nyata dalam demo.
- Database memakai `data/nusaraya.db`. `NUSARAYA_DATA_DIR` memilih direktori terpisah. Inisialisasi menambahkan tabel `sessions` dan indeks tanpa menghapus data. Data awal hanya diisi jika tabel pengguna kosong.
- `NUSARAYA_AUTH_SECRET` menerima kunci acak minimal 32 byte. Tanpa kunci yang memenuhi syarat, sesi hanya berlaku selama proses berjalan. Cookie sesi non-demo pada build produksi memerlukan HTTPS atau localhost.
- Webhook WhatsApp hanya digunakan jika `WHATSAPP_API_URL` dan `WHATSAPP_API_TOKEN` tersedia. Tanpa konfigurasi, periksa outbox lokal. Waktu tunggu webhook adalah lima detik.
- Pembayaran, QRIS, VA, saldo, PPOB, pembiayaan, logistik, sertifikasi, dan pembuatan teks masih menggunakan logika simulasi, termasuk saat akun demo dinonaktifkan. Aplikasi belum siap untuk uang atau data pelanggan nyata.

## Alur pesanan dan sesi

- Untuk mencoba alur demo, masuk sebagai penjual dan buka tab pesanan di `/seller`. Tandai paket `NR-2026-8801` tiba. Beralih ke pembeli, buka `/orders`, konfirmasi penerimaan dan beri ulasan. Untuk toko contoh tanpa akun penjual, gunakan panel simulasi di `/admin` selama mode demo aktif.
- Di luar mode demo, buat akun penjual beserta produk sendiri dan pesan dari akun pembeli terpisah. Toko contoh tidak dapat memproses transaksi di mode ini. Pembayaran tetap simulasi.
- Setiap perubahan pengiriman memerlukan `target_status` yang tepat satu tahap setelah status saat ini. Penjual hanya memproses pesanan tokonya. Pembeli hanya dapat menyelesaikan pesanan setelah paket tiba. Untuk setoran agen, konfirmasi pembayaran oleh mitra harus dilakukan lebih dahulu.
- Ulasan dikirim dari pesanan selesai. Satu penilaian berlaku untuk setiap produk unik dalam pesanan. Komentar opsional maksimal 1.000 karakter. Produk baru dimulai tanpa ulasan. Nilai historis dan data contoh tetap dipertahankan.
- Riwayat pembeli mengembalikan maksimal 10 pesanan terbaru. Gunakan `nextCursor` sebagai `before` di `GET /api/orders` sampai nilainya `null`. Riwayat penjual masih mengambil seluruh pesanan toko.
- Cookie lama memerlukan login ulang setelah pembaruan. Server menyimpan digest sesi dengan masa berlaku 30 hari. Logout dan pergantian akun mencabut sesi browser tersebut. Pembersihan sesi kedaluwarsa dilakukan saat sesi baru dibuat. Di mode demo, browser tanpa cookie kembali ke akun pembeli contoh.
- Jika perlu kembali ke versi sebelum tabel sesi, rotasi `NUSARAYA_AUTH_SECRET` sebelum menjalankan versi lama agar cookie lama tidak aktif kembali. Tabel tambahan dapat dibiarkan. Gunakan salinan database terpisah saat menguji perubahan.

## Verifikasi

Jalankan `npm run typecheck`, `npm run lint`, `npm run build`, lalu `npm test`. Pemeriksaan lint bawaan menggunakan TypeScript dan pemeriksaan sintaks Node. Uji integrasi menjalankan dua server lokal secara bergantian, masing-masing dengan database sementara dan webhook nonaktif. Uji mencakup checkout bersamaan, stok lintas varian, kuota voucher, harga grosir, pencairan satu kali, ulasan lintas varian, paginasi, pencabutan sesi, dan transaksi COD dua akun non-demo. Workflow `.github/workflows/verify.yml` menjalankan pemeriksaan ini untuk pull request dan push ke `main`.

Service worker aktif pada build produksi. Untuk menguji offline, buka beranda secara online dahulu, tunggu daftar produk, matikan jaringan lalu muat ulang. Hanya katalog yang ditujukan untuk dibaca offline. Harga dan stok diperiksa lagi saat checkout.

## 5 Pilar Fitur Utama

1. **Pemberdayaan UMKM Daerah (`/seller`)**:
   - **AI Copywriting & Photo Studio Enhancer**: Hapus background foto berantakan menjadi foto studio bersih berformat **WebP** + generator judul/narasi budaya & saran 3 tier harga grosir otomatis.
   - **Kasir (POS) Toko Fisik Sinkron Stok**: Transaksi kasir fisik otomatis memotong stok produk di marketplace online secara real-time + Buku Kas Laba-Rugi UMKM.
   - **Harga Grosir & Eceran Bertingkat (Multi-Tier B2B/B2C)** & **Mode Pre-Order (PO) Panen / Produksi**.
2. **Logistik Hiper-Lokal (`/checkout` & `/product/[id]`)**:
   - **Ojek Pangkalan / Kurir Desa** (pengiriman dalam 1 kabupaten tiba 1-3 jam, tarif Rp 6.000).
   - **Consolidation Shipping via Titik Kumpul Hub BUMDes Kecamatan** (hemat ongkir 40%).
   - **Kalkulator Berat Aktual & Volumetrik Kargo Otomatis** (rekomendasi JNE Trucking / Indah Cargo / Tol Laut untuk pesanan >= 5 kg).
3. **Pembayaran & Inklusi Keuangan Daerah (`/checkout`, `/mitra`, `/seller`)**:
   - **NusaPay, QRIS Dinamis Visual, Virtual Account BRI Briva & BPD Bank Daerah, COD**.
   - **Sistem "Bayar Tunai di Agen / BUMDes" (Cash-In Point)** menggunakan Kode Setor Tunai 8-Digit yang dilunasi di `/mitra`.
   - **NusaModal**: Credit Scoring Internal UMKM (300–850) & pencairan Talangan Modal / Rujukan KUR Daerah + **PPOB Satu Pintu** (Token PLN 20-digit, Pulsa, PDAM, BPJS, PBB).
4. **Eksplorasi & Identitas Daerah (`/`, `/jastip`, `/admin`)**:
   - Filter bertingkat **6 Kepulauan → Provinsi → Kabupaten/Kota → Kategori Budaya**.
   - **Sertifikasi Resmi "Asli Daerah"** (Dinas Koperasi/UMKM & Indikasi Geografis).
   - **NusaJastip Pelancong**: Titip kuliner basah/segar antarkota dengan sistem Escrow NusaPay.
5. **Infrastruktur Lapangan & Ketahanan Sinyal**:
   - **Mode Hemat Data (`Lite Mode 3G`)** di Topbar + **PWA Service Worker & Offline Catalog Cache**.
   - **Notifikasi Multi-Kanal WhatsApp Business Penjual** (Outbox log + webhook + 1-klik `wa.me`).
