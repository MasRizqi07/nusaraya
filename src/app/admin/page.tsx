'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck, Ticket, BarChart3, Award } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { nextOrderStep, stepLabels, type OrderStep } from '@/lib/order-flow';
import { formatRupiah } from '@/lib/format';

interface DemoShipment {
  id: number;
  order_code: string;
  order_status: OrderStep;
  store_name: string;
}

export default function AdminDinasPage() {
  const [shipping, setShipping] = useState(false);
  const { showToast } = useApp();
  const [adminData, setAdminData] = useState<any | null>(null);

  const [certForm, setCertForm] = useState({
    store_id: 1,
    badge: 'Asli_Daerah',
    cert_number: 'IG-DINAS-2026-9901',
    cert_authority: 'Dinas Koperasi & UKM Provinsi & MPIG Daerah',
  });

  const [voucherForm, setVoucherForm] = useState({
    code: 'DESAMAJU50',
    title: 'Subsidi Belanja Produk Desa & BUMDes Rp 50.000',
    discount_type: 'FIXED',
    discount_value: 50000,
    max_discount: 50000,
    min_purchase: 150000,
    badge_text: 'SUBSIDI DESA',
  });

  const loadAdmin = async () => {
    const res = await fetch('/api/admin', { cache: 'no-store' });
    if (res.ok) {
      setAdminData(await res.json());
    }
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  async function simulateShipment(id: number, target: OrderStep) {
    if (shipping) return;
    setShipping(true);
    try {
      const response = await fetch(`/api/orders/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'advance_status', target_status: target }),
      });
      if (!response.ok) showToast('Status berubah. Periksa kembali daftar pengiriman.', 'error');
      await loadAdmin();
    } catch {
      showToast('Periksa koneksi dan muat ulang daftar pengiriman.', 'error');
    } finally {
      setShipping(false);
    }
  }

  const handleCertifyStore = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'certify_store', ...certForm }),
    });
    if (res.ok) {
      loadAdmin();
      showToast('Sertifikat Resmi "Asli Daerah" berhasil diterbitkan untuk UMKM!');
    }
  };

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/vouchers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create', ...voucherForm }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Gagal membuat voucher', 'error');
      return;
    }
    loadAdmin();
    showToast(`Voucher Nasional ${voucherForm.code} berhasil tayang di Beranda Pembeli!`);
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-rose-900 via-slate-900 to-emerald-950 text-white p-6 sm:p-8 space-y-2">
        <span className="px-3 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black">
          PANEL ADMIN NASIONAL & SERTIFIKASI DINAS KOPERASI / UMKM
        </span>
        <h1 className="text-2xl sm:text-3xl font-black flex items-center gap-2">
          <ShieldCheck className="w-7 h-7 text-amber-300" />
          <span>Pusat Kendali Ekosistem & Verifikasi &ldquo;Asli Daerah&rdquo; 38 Provinsi</span>
        </h1>
        <p className="text-xs text-slate-300">
          Kelola sertifikasi keaslian produk daerah bersama Dinas Koperasi/Dekranasda, pantau perputaran ekonomi per kepulauan, dan terbitkan subsidi voucher ongkir nasional.
        </p>
      </div>

      {/* Top Metrics */}
      {adminData && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          {[
            { label: 'Sentra UMKM/BUMDes', val: adminData.totals.totalStores },
            { label: 'Produk Daerah Aktif', val: adminData.totals.totalProducts },
            { label: 'Pesanan Marketplace', val: adminData.totals.totalOrders },
            { label: 'Struk Kasir POS Fisik', val: adminData.totals.totalPosReceipts },
            { label: 'Rute NusaJastip', val: adminData.totals.totalJastipTrips },
            { label: 'Pengguna Terdaftar', val: adminData.totals.totalUsers },
          ].map((m) => (
            <div key={m.label} className="bg-white dark:bg-slate-900 p-4 rounded-2xl border">
              <div className="text-slate-500 text-[11px]">{m.label}</div>
              <div className="font-black text-xl text-emerald-700 dark:text-emerald-400 mt-1">
                {m.val}
              </div>
            </div>
          ))}
        </div>
      )}

      {adminData?.demoShipments?.length > 0 && (
        <section className="rounded-2xl border p-5 space-y-3 text-sm">
          <h2 className="font-bold text-base">Simulasi pengiriman toko contoh</h2>
          <p>Daftar ini memuat hingga 20 pesanan terlama dari toko tanpa akun penjual. Pembeli tetap mengonfirmasi penerimaan.</p>
          {adminData.demoShipments.map((order: DemoShipment) => {
            const target = nextOrderStep(order.order_status);
            if (!target || target === 'SELESAI') return null;
            return (
              <div key={order.id} className="flex flex-wrap justify-between items-center gap-2">
                <span>{order.order_code} · {order.store_name} · {stepLabels[order.order_status]}</span>
                <button disabled={shipping} onClick={() => simulateShipment(order.id, target)}
                  className="rounded-xl bg-emerald-800 text-white px-4 py-3 font-bold hover:bg-emerald-900 disabled:opacity-60">
                  Tandai {stepLabels[target].toLowerCase()}
                </button>
              </div>
            );
          })}
        </section>
      )}

      {/* Island GMV Distribution */}
      {adminData?.islandStats && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border p-5 sm:p-6 space-y-3">
          <h2 className="font-black text-base flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-600" />
            <span>Sebaran Perputaran Ekonomi (GMV) per Kepulauan Nusantara</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {adminData.islandStats.map((st: any) => (
              <div key={st.island} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border dark:border-slate-700">
                <div className="font-extrabold text-sm">{st.island.replace('_', ' & ')}</div>
                <div className="text-slate-500 mt-0.5">
                  {st.store_count} Sentra Toko • {st.product_count} Komoditas Unggulan
                </div>
                <div className="font-black text-base text-emerald-700 dark:text-emerald-400 mt-1.5">
                  GMV {formatRupiah(st.estimated_gmv)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Official "Asli Daerah" Certification Panel (Pillar 4) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border p-5 sm:p-6 space-y-4">
          <h2 className="font-black text-base flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            <span>Terbitkan Lencana & Sertifikat &ldquo;Asli Daerah&rdquo; (Dinas UMKM / IG)</span>
          </h2>

          <form onSubmit={handleCertifyStore} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-bold mb-1">Pilih Toko UMKM / Koperasi</label>
              <select
                value={certForm.store_id}
                onChange={(e) => setCertForm({ ...certForm, store_id: Number(e.target.value) })}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800 font-bold"
              >
                {adminData?.stores?.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.kabupaten})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Lencana Resmi</label>
              <select
                value={certForm.badge}
                onChange={(e) => setCertForm({ ...certForm, badge: e.target.value })}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800 font-bold"
              >
                <option value="Asli_Daerah">🏅 Asli Daerah (Sertifikasi Dinas / IG)</option>
                <option value="BUMDes">🏡 BUMDes Resmi Desa</option>
                <option value="NusaMall">🏬 NusaMall Official Daerah</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Nomor Registrasi Sertifikat</label>
              <input
                type="text"
                required
                value={certForm.cert_number}
                onChange={(e) => setCertForm({ ...certForm, cert_number: e.target.value })}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Instansi / Asosiasi Penerbit</label>
              <input
                type="text"
                required
                value={certForm.cert_authority}
                onChange={(e) => setCertForm({ ...certForm, cert_authority: e.target.value })}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800"
              />
            </div>
            <button
              type="submit"
              className="sm:col-span-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black"
            >
              Sahkan Sertifikat Keaslian Daerah (+25 Poin Credit Score UMKM)
            </button>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto pt-2 text-xs">
            {adminData?.stores?.map((s: any) => (
              <div key={s.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between gap-2">
                <div>
                  <div className="font-extrabold">
                    {s.avatar_emoji} {s.name} ({s.kabupaten})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {s.cert_number} — {s.cert_authority}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-black text-[10px] shrink-0">
                  {s.badge}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Create National Subsidy Voucher */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl border p-5 sm:p-6 space-y-4">
          <h2 className="font-black text-base flex items-center gap-2">
            <Ticket className="w-5 h-5 text-rose-600" />
            <span>Buat Voucher Subsidi Ongkir / Promo Daerah Baru</span>
          </h2>
          <form onSubmit={handleCreateVoucher} className="space-y-3 text-xs">
            <input
              type="text"
              required
              placeholder="Kode Voucher (misal: DESAMAJU50)"
              value={voucherForm.code}
              onChange={(e) =>
                setVoucherForm({ ...voucherForm, code: e.target.value.toUpperCase() })
              }
              className="w-full p-2.5 rounded-xl border dark:bg-slate-800 font-mono font-bold"
            />
            <input
              type="text"
              required
              placeholder="Judul Kampanye Promo"
              value={voucherForm.title}
              onChange={(e) => setVoucherForm({ ...voucherForm, title: e.target.value })}
              className="w-full p-2.5 rounded-xl border dark:bg-slate-800"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Nilai Potongan (Rp)"
                value={voucherForm.discount_value}
                onChange={(e) =>
                  setVoucherForm({
                    ...voucherForm,
                    discount_value: Number(e.target.value),
                    max_discount: Number(e.target.value),
                  })
                }
                className="p-2.5 rounded-xl border dark:bg-slate-800"
              />
              <input
                type="number"
                placeholder="Minimal Belanja (Rp)"
                value={voucherForm.min_purchase}
                onChange={(e) =>
                  setVoucherForm({ ...voucherForm, min_purchase: Number(e.target.value) })
                }
                className="p-2.5 rounded-xl border dark:bg-slate-800"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black"
            >
              Terbitkan Voucher ke Beranda Nasional
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
