'use client';

import React, { useState } from 'react';
import { Zap, Smartphone, Droplets, HeartPulse, Landmark, Copy, CheckCircle2, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatRupiah } from '@/lib/format';

const SERVICES = [
  {
    id: 'TOKEN_PLN',
    label: 'Token Listrik PLN',
    icon: Zap,
    placeholder: 'No. Meter / ID Pelanggan PLN',
    defaultNum: '54120099881',
    options: [
      { label: 'Token PLN 20.000', amount: 21500 },
      { label: 'Token PLN 50.000', amount: 51500 },
      { label: 'Token PLN 100.000', amount: 101500 },
      { label: 'Token PLN 200.000', amount: 201500 },
    ],
  },
  {
    id: 'PULSA_DATA',
    label: 'Pulsa & Paket Data',
    icon: Smartphone,
    placeholder: 'Nomor HP (Telkomsel/Indosat/XL/Tri)',
    defaultNum: '081288990011',
    options: [
      { label: 'Pulsa Reguler 25.000', amount: 26000 },
      { label: 'Pulsa Reguler 50.000', amount: 50500 },
      { label: 'Paket Data Nusantara 15GB', amount: 42000 },
      { label: 'Paket Data Merdeka 35GB', amount: 79000 },
    ],
  },
  {
    id: 'PDAM_DAERAH',
    label: 'PDAM Kabupaten',
    icon: Droplets,
    placeholder: 'Nomor Sambungan PDAM Daerah',
    defaultNum: '340499182',
    options: [
      { label: 'Tagihan PDAM Sleman / DIY', amount: 68500 },
      { label: 'Tagihan PDAM Kabupaten / Kota', amount: 94000 },
    ],
  },
  {
    id: 'BPJS_KES',
    label: 'BPJS Kesehatan',
    icon: HeartPulse,
    placeholder: 'Nomor VA Keluarga BPJS',
    defaultNum: '88888012938192',
    options: [
      { label: 'Iuran BPJS Kelas 3 (1 Bulan)', amount: 35000 },
      { label: 'Iuran BPJS Keluarga (3 Jiwa)', amount: 105000 },
    ],
  },
  {
    id: 'PBB_PAJAK',
    label: 'Pajak PBB Daerah',
    icon: Landmark,
    placeholder: 'Nomor Objek Pajak (NOP) Desa/Kab',
    defaultNum: '34.04.120.004.012-0091.0',
    options: [
      { label: 'SPPT PBB Pedesaan Tahunan', amount: 75000 },
      { label: 'Retribusi Pasar / UMKM Daerah', amount: 30000 },
    ],
  },
];

export function PpobQuickWidget() {
  const { refreshAuth, showToast } = useApp();
  const [activeId, setActiveId] = useState('TOKEN_PLN');
  const currentService = SERVICES.find((s) => s.id === activeId) || SERVICES[0];

  const [customerNumber, setCustomerNumber] = useState(currentService.defaultNum);
  const [selectedIdx, setSelectedIdx] = useState(1);
  const [loading, setLoading] = useState(false);
  const [receipt, setReceipt] = useState<any | null>(null);

  const handleTabChange = (svcId: string) => {
    const svc = SERVICES.find((s) => s.id === svcId) || SERVICES[0];
    setActiveId(svcId);
    setCustomerNumber(svc.defaultNum);
    setSelectedIdx(0);
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    const opt = currentService.options[selectedIdx] || currentService.options[0];
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch('/api/ppob', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_type: currentService.id,
          customer_number: customerNumber,
          product_label: opt.label,
          amount: opt.amount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Pembayaran gagal', 'error');
        return;
      }
      await refreshAuth();
      setReceipt(data.receipt);
      showToast(`Transaksi ${opt.label} Berhasil! +150 Koin Nusa.`);
    } catch { showToast('Periksa transaksi sebelum mencoba lagi.', 'error'); }
    finally { setLoading(false); }
  };

  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="font-extrabold text-base flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-500" />
            <span>Top-Up, Pulsa, Token PLN & Tagihan Daerah (PPOB Satu Pintu)</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Simulasi pembayaran. Nomor token hanya untuk demonstrasi.
          </p>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
          Bonus +150 Koin Nusa / Transaksi
        </span>
      </div>

      {/* Service Tabs */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-2 mb-3 border-b dark:border-slate-800">
        {SERVICES.map((s) => {
          const Icon = s.icon;
          const active = s.id === activeId;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => handleTabChange(s.id)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold shrink-0 transition ${
                active
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-emerald-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={handlePay} className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-4">
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            {currentService.placeholder}
          </label>
          <input
            type="text"
            required
            aria-label={currentService.placeholder} value={customerNumber}
            onChange={(e) => setCustomerNumber(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold"
          />
        </div>

        <div className="lg:col-span-5">
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            Pilih Nominal / Tagihan
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {currentService.options.map((opt, idx) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`p-2 rounded-xl border text-left transition ${
                  selectedIdx === idx
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                    : 'border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                }`}
              >
                <div className="text-[11px] font-bold truncate">{opt.label}</div>
                <div className="text-xs font-black text-emerald-700 dark:text-emerald-400">
                  {formatRupiah(opt.amount)}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-3">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs shadow-md transition"
          >
            {loading
              ? 'Memproses...'
              : `Bayar ${formatRupiah(
                  (currentService.options[selectedIdx] || currentService.options[0]).amount
                )}`}
          </button>
        </div>
      </form>

      {/* Official Digital Receipt & 20-Digit Token Modal */}
      {receipt && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border dark:border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-emerald-600 font-extrabold">
                <CheckCircle2 className="w-6 h-6" />
                <span>Struk Resmi PPOB NusaRaya</span>
              </div>
              <button onClick={() => setReceipt(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-dashed border-slate-300 dark:border-slate-700 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Layanan:</span>
                <span className="font-bold">{receipt.productLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">ID Pelanggan / No:</span>
                <span className="font-mono font-bold">{receipt.customerNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Bayar:</span>
                <span className="font-extrabold text-emerald-600">
                  {formatRupiah(receipt.amount)}
                </span>
              </div>
              {receipt.commission > 0 && (
                <div className="flex justify-between text-amber-600 font-bold">
                  <span>Komisi Loket Mitra Warung:</span>
                  <span>+{formatRupiah(receipt.commission)}</span>
                </div>
              )}

              <div className="pt-2 border-t dark:border-slate-700">
                <div className="text-[11px] text-slate-500 mb-1">
                  {receipt.serviceType === 'TOKEN_PLN'
                    ? 'NOMOR TOKEN STROOM PLN (20 DIGIT):'
                    : 'KODE REFERENSI LUNAS:'}
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200 font-mono font-black text-sm tracking-wider flex items-center justify-between">
                  <span>{receipt.tokenOrRef}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(receipt.tokenOrRef);
                      showToast('Nomor Token / Referensi berhasil disalin!');
                    }}
                    className="p-1 hover:bg-emerald-200 dark:hover:bg-emerald-900 rounded"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <button
              onClick={() => setReceipt(null)}
              className="mt-4 w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs"
            >
              Selesai & Tutup Struk
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
