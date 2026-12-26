import React from 'react';
import Link from 'next/link';

export function FooterNusantara() {
  return (
    <footer className="bg-[#0e1b17] text-slate-200 border-t border-[#243832]">
      <div className="market-width py-12 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <img src="/nusa.svg" width={34} height={30} alt="" />
            <span className="font-display font-bold text-xl text-white">NusaRaya</span>
          </div>
          <p className="text-slate-300 leading-relaxed text-xs sm:text-sm">
            Marketplace prototipe untuk produk UMKM, koperasi, dan BUMDes regional Indonesia.
            Foto katalog bawaan berupa ilustrasi, sedangkan pembayaran dan pengiriman berjalan
            sebagai simulasi lokal.
          </p>
          <div className="flex flex-wrap gap-2 pt-1 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-[#142a23] text-emerald-200 border border-emerald-800">
              Mode Hemat Data
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#2a1f10] text-amber-200 border border-amber-800">
              Cache Katalog Offline
            </span>
          </div>
        </div>

        <div>
          <h2 className="font-display font-bold text-white text-base mb-3">Portal Ekosistem</h2>
          <ul className="space-y-2 text-xs sm:text-sm text-slate-300">
            <li>
              <Link prefetch={false} href="/seller" className="inline-flex min-h-[36px] items-center hover:text-emerald-300 underline-offset-4 hover:underline">
                Portal Penjual UMKM & Kasir POS
              </Link>
            </li>
            <li>
              <Link prefetch={false} href="/mitra" className="inline-flex min-h-[36px] items-center hover:text-emerald-300 underline-offset-4 hover:underline">
                Loket Mitra Warung & Setor Tunai BUMDes
              </Link>
            </li>
            <li>
              <Link prefetch={false} href="/jastip" className="inline-flex min-h-[36px] items-center hover:text-emerald-300 underline-offset-4 hover:underline">
                NusaJastip Pelancong Antarkota
              </Link>
            </li>
            <li>
              <Link prefetch={false} href="/orders" className="inline-flex min-h-[36px] items-center hover:text-emerald-300 underline-offset-4 hover:underline">
                Riwayat & Pelacakan Pesanan
              </Link>
            </li>
            <li>
              <Link prefetch={false} href="/admin" className="inline-flex min-h-[36px] items-center hover:text-emerald-300 underline-offset-4 hover:underline">
                Admin Verifikasi Sertifikasi Daerah
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-4">
          <div>
            <h2 className="font-display font-bold text-white text-base mb-2.5">
              Opsi Logistik & Pembayaran Simulasi
            </h2>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                'Ojek Desa 1 Kabupaten',
                'Konsolidasi Hub BUMDes',
                'Kargo Volumetrik',
                'Pos Pelosok & Reguler',
                'Dompet NusaPay',
                'Setor Tunai Agen 8-Digit',
                'Simulasi QRIS & VA',
                'Bayar di Tempat (COD)',
              ].map((item) => (
                <span
                  key={item}
                  className="px-2.5 py-1 rounded-lg bg-[#162722] text-slate-200 border border-[#2a423b]"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-[#243832] py-4 px-4 text-center text-xs text-slate-300">
        © 2026 NusaRaya Indonesia. Prototipe pemberdayaan UMKM, Koperasi, dan BUMDes regional.
      </div>
    </footer>
  );
}
