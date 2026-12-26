'use client';

import React, { useState } from 'react';
import {
  Zap,
  Smartphone,
  Droplets,
  HeartPulse,
  Landmark,
  Copy,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { ModalDialog } from '@/components/ModalDialog';
import { getPpobByService, type PpobServiceType } from '@/lib/commerce-catalog';
import { formatRupiah } from '@/lib/format';

const SERVICE_META: {
  id: PpobServiceType;
  label: string;
  icon: typeof Zap;
  fieldLabel: string;
  placeholder: string;
  defaultNum: string;
}[] = [
  {
    id: 'TOKEN_PLN',
    label: 'Token PLN',
    icon: Zap,
    fieldLabel: 'Nomor meter atau ID pelanggan PLN',
    placeholder: 'Contoh: 54120099881',
    defaultNum: '54120099881',
  },
  {
    id: 'PULSA',
    label: 'Pulsa & Data',
    icon: Smartphone,
    fieldLabel: 'Nomor handphone',
    placeholder: 'Contoh: 081288990011',
    defaultNum: '081288990011',
  },
  {
    id: 'PDAM',
    label: 'PDAM Daerah',
    icon: Droplets,
    fieldLabel: 'Nomor sambungan PDAM',
    placeholder: 'Contoh: 340499182',
    defaultNum: '340499182',
  },
  {
    id: 'BPJS',
    label: 'BPJS Kesehatan',
    icon: HeartPulse,
    fieldLabel: 'Nomor virtual account BPJS',
    placeholder: 'Contoh: 88888012938192',
    defaultNum: '88888012938192',
  },
  {
    id: 'PBB_DAERAH',
    label: 'PBB Daerah',
    icon: Landmark,
    fieldLabel: 'Nomor objek pajak (NOP)',
    placeholder: 'Contoh: 340412000401200910',
    defaultNum: '340412000401200910',
  },
];

interface PpobReceipt {
  id: number;
  serviceType: string;
  customerNumber: string;
  productLabel: string;
  amount: number;
  commission: number;
  coinBonus?: number;
  tokenOrRef: string;
}

export function PpobQuickWidget() {
  const { refreshAuth, showToast } = useApp();
  const [activeId, setActiveId] = useState<PpobServiceType>('TOKEN_PLN');
  const currentMeta = SERVICE_META.find((s) => s.id === activeId) || SERVICE_META[0];
  const options = getPpobByService(activeId);

  const [customerNumber, setCustomerNumber] = useState(currentMeta.defaultNum);
  const [selectedSku, setSelectedSku] = useState(options[1]?.sku || options[0]?.sku || '');
  const [loading, setLoading] = useState(false);
  const [receipt, setReceipt] = useState<PpobReceipt | null>(null);

  const selectedOption = options.find((o) => o.sku === selectedSku) || options[0];

  const handleTabChange = (svcId: PpobServiceType) => {
    const svc = SERVICE_META.find((s) => s.id === svcId) || SERVICE_META[0];
    const nextOptions = getPpobByService(svcId);
    setActiveId(svcId);
    setCustomerNumber(svc.defaultNum);
    setSelectedSku(nextOptions[0]?.sku || '');
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || !selectedOption) return;
    setLoading(true);
    try {
      const res = await fetch('/api/ppob', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: selectedOption.sku,
          customer_number: customerNumber,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Pembayaran tagihan gagal diproses.', 'error');
        return;
      }
      await refreshAuth();
      setReceipt(data.receipt);
      showToast(
        `Simulasi ${selectedOption.label} berhasil. Bonus +${data.receipt?.coinBonus || 25} Koin Nusa.`
      );
    } catch {
      showToast('Periksa koneksi sebelum mencoba lagi.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="surface-card rounded-2xl p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2">
            <Zap size={20} aria-hidden="true" className="text-[#b45309] dark:text-amber-400" />
            <span>Pulsa, Token PLN, dan Tagihan Daerah</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
            Pembayaran bersifat simulasi lokal. Nomor token hanya untuk demonstrasi aplikasi.
          </p>
        </div>
        <span className="text-xs font-bold px-3 py-1 rounded-lg bg-[var(--brand-soft)] text-[var(--brand-strong)]">
          Bonus Koin Nusa per transaksi
        </span>
      </div>

      {/* ARIA Tablist */}
      <div
        role="tablist"
        aria-label="Kategori layanan PPOB"
        className="flex gap-2 overflow-x-auto no-scrollbar pb-2 border-b border-[var(--border-subtle)]"
      >
        {SERVICE_META.map((s) => {
          const Icon = s.icon;
          const active = s.id === activeId;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTabChange(s.id)}
              className={`inline-flex min-h-[44px] items-center gap-2 px-3.5 rounded-xl text-xs font-bold shrink-0 border transition-colors ${
                active
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-emerald-700'
              }`}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>

      <form
        role="tabpanel"
        onSubmit={handlePay}
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end"
      >
        <div className="lg:col-span-4">
          <label
            htmlFor="ppob-customer-num"
            className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5"
          >
            {currentMeta.fieldLabel}
          </label>
          <input
            id="ppob-customer-num"
            type="text"
            required
            placeholder={currentMeta.placeholder}
            value={customerNumber}
            onChange={(e) => setCustomerNumber(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm font-mono font-semibold"
          />
        </div>

        <div className="lg:col-span-5">
          <span className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
            Pilih nominal katalog
          </span>
          <div className="grid grid-cols-2 gap-2">
            {options.map((opt) => {
              const selected = selectedOption?.sku === opt.sku;
              return (
                <button
                  key={opt.sku}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedSku(opt.sku)}
                  className={`min-h-[48px] p-2.5 rounded-xl border text-left transition-colors ${
                    selected
                      ? 'border-emerald-700 bg-[var(--brand-soft)]'
                      : 'border-[var(--border-subtle)] hover:border-emerald-700'
                  }`}
                >
                  <div className="text-xs font-bold truncate">{opt.label}</div>
                  <div className="text-xs font-extrabold text-[var(--brand-strong)] num-tabular">
                    {formatRupiah(opt.price)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-3">
          <button
            type="submit"
            disabled={loading || !selectedOption}
            className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm disabled:opacity-60 num-tabular"
          >
            {loading
              ? 'Memproses...'
              : `Bayar ${selectedOption ? formatRupiah(selectedOption.price) : ''}`}
          </button>
        </div>
      </form>

      <ModalDialog
        open={Boolean(receipt)}
        title="Struk Simulasi PPOB NusaRaya"
        onClose={() => setReceipt(null)}
      >
        {receipt && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-2 text-[var(--brand-strong)] font-bold">
              <CheckCircle2 size={20} aria-hidden="true" />
              <span>Transaksi simulasi tercatat</span>
            </div>

            <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-dashed border-[var(--border-strong)] space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Layanan</span>
                <span className="font-bold text-right">{receipt.productLabel}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">ID Pelanggan</span>
                <span className="font-mono font-bold">{receipt.customerNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Total Bayar</span>
                <span className="font-extrabold text-[var(--brand-strong)] num-tabular">
                  {formatRupiah(receipt.amount)}
                </span>
              </div>
              {receipt.commission > 0 && (
                <div className="flex justify-between gap-2 text-[#92400e] dark:text-amber-300 font-bold">
                  <span>Komisi Mitra Warung</span>
                  <span className="num-tabular">+{formatRupiah(receipt.commission)}</span>
                </div>
              )}

              <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5">
                <div className="text-xs font-semibold text-[var(--text-secondary)]">
                  {receipt.serviceType === 'TOKEN_PLN'
                    ? 'Nomor token PLN simulasi (20 digit):'
                    : 'Kode referensi simulasi:'}
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--brand-soft)] text-[var(--brand-strong)] font-mono font-bold text-sm tracking-wider flex items-center justify-between gap-2">
                  <span className="break-all">{receipt.tokenOrRef}</span>
                  <button
                    type="button"
                    aria-label="Salin nomor token atau referensi"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(receipt.tokenOrRef);
                        showToast('Nomor referensi disalin.');
                      } catch {
                        showToast('Salin nomor referensi secara manual.', 'info');
                      }
                    }}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-[var(--surface-card)]"
                  >
                    <Copy size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm"
            >
              Selesai & Tutup Struk
            </button>
          </div>
        )}
      </ModalDialog>
    </section>
  );
}
