import React from 'react';
import Link from 'next/link';

export function FooterNusantara() {
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8 text-xs">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white font-black flex items-center justify-center text-base">
              N
            </div>
            <span className="font-black text-lg text-white">NusaRaya.id</span>
          </div>
          <p className="text-slate-400 leading-relaxed">
            Super-App E-Commerce, Logistik Hiper-Lokal Ojek Desa & Hub BUMDes, Inklusi Keuangan
            Agen Tunai, PPOB, dan Pemberdayaan UMKM 38 Provinsi Indonesia.
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <span className="px-2 py-1 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
              Lite Mode 3G Ready
            </span>
            <span className="px-2 py-1 rounded bg-amber-950 text-amber-300 border border-amber-800">
              PWA Offline Cache
            </span>
          </div>
        </div>

        <div>
          <h4 className="font-extrabold text-white text-sm mb-3">5 Pilar Ekosistem Daerah</h4>
          <ul className="space-y-2 text-slate-400">
            <li>
              <Link href="/seller" className="hover:text-emerald-400">
                • AI Copywriting & Photo Studio UMKM
              </Link>
            </li>
            <li>
              <Link href="/seller" className="hover:text-emerald-400">
                • Kasir POS Sinkron Stok Fisik-Online
              </Link>
            </li>
            <li>
              <Link href="/mitra" className="hover:text-emerald-400">
                • Loket Bayar Tunai di Agen / BUMDes
              </Link>
            </li>
            <li>
              <Link href="/jastip" className="hover:text-emerald-400">
                • NusaJastip Kuliner Basah Pelancong
              </Link>
            </li>
            <li>
              <Link href="/admin" className="hover:text-emerald-400">
                • Sertifikasi Resmi &ldquo;Asli Daerah&rdquo; Dinas
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-extrabold text-white text-sm mb-3">Logistik Hiper-Lokal & Kargo</h4>
          <div className="flex flex-wrap gap-1.5">
            {[
              'Ojek Pangkalan / Kurir Desa (1-3 Jam)',
              'Konsolidasi Hub BUMDes (-40%)',
              'JNE Trucking (JTR)',
              'Indah Logistik Cargo',
              'Tol Laut Nusantara',
              'Pos Indonesia Pelosok',
              'J&T & SiCepat',
            ].map((c) => (
              <span
                key={c}
                className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-200 border border-slate-700"
              >
                {c}
              </span>
            ))}
          </div>
        </div>

        <div>
          <h4 className="font-extrabold text-white text-sm mb-3">Pembayaran Inklusif Daerah</h4>
          <div className="flex flex-wrap gap-1.5">
            {[
              'Dompet NusaPay',
              'QRIS Dinamis',
              'Tunai di Agen Warung / BUMDes',
              'BRI Briva Desa',
              'BPD Bank Daerah',
              'Mandiri / BNI / BCA / BSI',
              'COD Kurir Lokal',
              'NusaModal / KUR Mikro',
            ].map((p) => (
              <span
                key={p}
                className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-200 border border-slate-700"
              >
                {p}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-slate-800 py-4 text-center text-[11px] text-slate-500">
        © 2026 NusaRaya Indonesia — Membangun Kemandirian Ekonomi Desa, UMKM, BUMDes & Masyarakat 38 Provinsi.
      </div>
    </footer>
  );
}
