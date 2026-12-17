# NusaRaya — Super-App E-Commerce, Logistik Hiper-Lokal & Pemberdayaan Ekonomi Daerah Indonesia

Aplikasi web **Full-Stack Production-Ready** yang memadukan pengalaman marketplace besar Indonesia (Tokopedia, Shopee, Bukalapak, Lazada) dengan **5 Pilar Inovasi Khusus Daerah 38 Provinsi Indonesia**.

## Cara Menjalankan Proyek

```powershell
cd "D:\MY CODE\nusaraya"
npm run dev
```

Buka **`http://localhost:3000`** di browser. Database SQLite (`data/nusaraya.db`) beserta seluruh produk UMKM 6 Kepulauan, voucher, rute Jastip, kasbon warung, dan 4 akun ekosistem otomatis terinisialisasi saat pertama dijalankan.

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
