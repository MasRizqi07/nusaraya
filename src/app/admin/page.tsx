'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck, Ticket, BarChart3, Award } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { nextOrderStep, stepLabels, type OrderStep } from '@/lib/order-flow';
import { formatRupiah, formatStoreBadge } from '@/lib/format';

interface DemoShipment {
  id: number;
  order_code: string;
  order_status: OrderStep;
  store_name: string;
}

export default function AdminDinasPage() {
  const { showToast } = useApp();
  const [adminData, setAdminData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [shipping, setShipping] = useState(false);
  const [certifying, setCertifying] = useState(false);
  const [creatingVoucher, setCreatingVoucher] = useState(false);

  const [certForm, setCertForm] = useState({
    store_id: 1,
    badge: 'Asli_Daerah',
    cert_number: 'IG-DINAS-2026-9901',
    cert_authority: 'Dinas Koperasi & UKM Provinsi',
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

  const loadAdmin = React.useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch('/api/admin', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Data pusat kendali gagal dimuat.');
      }
      setAdminData(data);
      if (data.stores?.length) {
        setCertForm((prev) => ({
          ...prev,
          store_id: data.stores.some((s: { id: number }) => s.id === prev.store_id)
            ? prev.store_id
            : data.stores[0].id,
        }));
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Koneksi terputus saat memuat data admin.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  async function simulateShipment(id: number, target: OrderStep) {
    if (shipping) return;
    setShipping(true);
    try {
      const response = await fetch(`/api/orders/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'advance_status', target_status: target }),
      });
      if (!response.ok) {
        showToast('Status pesanan berubah. Daftar pengiriman dimuat ulang.', 'error');
      } else {
        showToast(`Status pengiriman ditandai ${stepLabels[target].toLowerCase()}.`);
      }
      await loadAdmin();
    } catch {
      showToast('Periksa koneksi dan muat ulang daftar pengiriman.', 'error');
    } finally {
      setShipping(false);
    }
  }

  const handleCertifyStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (certifying) return;
    setCertifying(true);
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'certify_store', ...certForm }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Gagal menyimpan sertifikasi toko.', 'error');
        return;
      }
      await loadAdmin();
      showToast('Sertifikasi toko berhasil diperbarui.');
    } catch {
      showToast('Koneksi terputus saat mengesahkan sertifikat.', 'error');
    } finally {
      setCertifying(false);
    }
  };

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingVoucher) return;
    setCreatingVoucher(true);
    try {
      const res = await fetch('/api/vouchers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', ...voucherForm }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Gagal membuat voucher baru.', 'error');
        return;
      }
      await loadAdmin();
      showToast(`Voucher ${voucherForm.code} berhasil diterbitkan ke beranda.`);
    } catch {
      showToast('Koneksi terputus saat membuat voucher.', 'error');
    } finally {
      setCreatingVoucher(false);
    }
  };

  return (
    <div className="market-width py-6 space-y-6">
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-1.5">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--brand-strong)]">
          <ShieldCheck size={15} aria-hidden="true" />
          <span>Panel Admin & Verifikasi Sertifikasi Daerah</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold">
          Pusat Kendali Ekosistem & Sertifikasi Asli Daerah
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-3xl">
          Kelola sertifikasi keaslian produk UMKM bersama dinas terkait, pantau perputaran ekonomi
          per kepulauan pada katalog aktif, dan terbitkan voucher subsidi ongkir.
        </p>
      </section>

      {loading ? (
        <div role="status" className="surface-card rounded-2xl p-10 text-center text-sm font-semibold text-[var(--text-secondary)]">
          Memuat data panel admin...
        </div>
      ) : loadError ? (
        <div role="alert" className="surface-card rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-red-700 dark:text-red-300">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadAdmin()}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold"
          >
            Muat ulang data
          </button>
        </div>
      ) : adminData ? (
        <>
          {/* Top Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            {[
              { label: 'Sentra UMKM', val: adminData.totals.totalStores },
              { label: 'Produk Aktif', val: adminData.totals.totalProducts },
              { label: 'Pesanan', val: adminData.totals.totalOrders },
              { label: 'Struk Kasir POS', val: adminData.totals.totalPosReceipts },
              { label: 'Rute Jastip', val: adminData.totals.totalJastipTrips },
              { label: 'Akun Terdaftar', val: adminData.totals.totalUsers },
            ].map((m) => (
              <div key={m.label} className="surface-card p-4 rounded-2xl">
                <div className="text-[var(--text-secondary)] text-xs">{m.label}</div>
                <div className="font-extrabold text-2xl text-[var(--brand-strong)] mt-1 num-tabular">
                  {m.val}
                </div>
              </div>
            ))}
          </div>

          {adminData.demoShipments?.length > 0 && (
            <section className="surface-card rounded-2xl p-5 space-y-3 text-sm">
              <h2 className="font-display font-bold text-lg">Simulasi pengiriman toko contoh</h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Menampilkan hingga 20 pesanan dari toko contoh tanpa akun penjual. Pembeli tetap
                mengonfirmasi penerimaan akhir di Riwayat Pesanan.
              </p>
              <div className="space-y-2">
                {adminData.demoShipments.map((order: DemoShipment) => {
                  const target = nextOrderStep(order.order_status);
                  if (!target || target === 'SELESAI') return null;
                  return (
                    <div
                      key={order.id}
                      className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex flex-wrap justify-between items-center gap-2 text-xs"
                    >
                      <span>
                        <strong className="font-mono">{order.order_code}</strong> · {order.store_name}{' '}
                        · {stepLabels[order.order_status]}
                      </span>
                      <button
                        type="button"
                        disabled={shipping}
                        onClick={() => void simulateShipment(order.id, target)}
                        className="min-h-[44px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 font-bold disabled:opacity-60"
                      >
                        Tandai {stepLabels[target].toLowerCase()}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Island GMV Distribution */}
          <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <BarChart3 size={19} aria-hidden="true" className="text-[var(--brand-strong)]" />
              <span>Sebaran Estimasi Perputaran Ekonomi per Kepulauan</span>
            </h2>
            {!adminData.islandStats?.length ? (
              <p className="text-sm text-[var(--text-secondary)]">
                Belum ada data transaksi per kepulauan.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {adminData.islandStats.map((st: any) => (
                  <div
                    key={st.island}
                    className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
                  >
                    <div className="font-bold text-sm">{st.island.replace('_', ' & ')}</div>
                    <div className="text-[var(--text-secondary)] mt-0.5 num-tabular">
                      {st.store_count} toko · {st.product_count} produk
                    </div>
                    <div className="font-extrabold text-base text-[var(--brand-strong)] mt-2 num-tabular">
                      {formatRupiah(st.estimated_gmv)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Certification Panel */}
            <section className="lg:col-span-7 surface-card rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Award size={19} aria-hidden="true" className="text-[#b45309] dark:text-amber-400" />
                <span>Terbitkan Sertifikasi Asli Daerah</span>
              </h2>

              <form
                onSubmit={handleCertifyStore}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
              >
                <div>
                  <label htmlFor="cert-store" className="block font-bold mb-1">
                    Pilih toko UMKM / koperasi
                  </label>
                  <select
                    id="cert-store"
                    value={certForm.store_id}
                    onChange={(e) => setCertForm({ ...certForm, store_id: Number(e.target.value) })}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] font-semibold"
                  >
                    {adminData.stores?.map((s: any) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.kabupaten})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cert-badge" className="block font-bold mb-1">
                    Lencana resmi
                  </label>
                  <select
                    id="cert-badge"
                    value={certForm.badge}
                    onChange={(e) => setCertForm({ ...certForm, badge: e.target.value })}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] font-semibold"
                  >
                    <option value="Asli_Daerah">Asli Daerah (Sertifikasi Dinas / IG)</option>
                    <option value="BUMDes">BUMDes Resmi Desa</option>
                    <option value="Koperasi">Koperasi Daerah</option>
                    <option value="UMKM">UMKM Terverifikasi</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="cert-number" className="block font-bold mb-1">
                    Nomor registrasi sertifikat
                  </label>
                  <input
                    id="cert-number"
                    type="text"
                    required
                    value={certForm.cert_number}
                    onChange={(e) => setCertForm({ ...certForm, cert_number: e.target.value })}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] font-mono"
                  />
                </div>

                <div>
                  <label htmlFor="cert-auth" className="block font-bold mb-1">
                    Instansi penerbit
                  </label>
                  <input
                    id="cert-auth"
                    type="text"
                    required
                    value={certForm.cert_authority}
                    onChange={(e) => setCertForm({ ...certForm, cert_authority: e.target.value })}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={certifying || !adminData.stores?.length}
                  className="sm:col-span-2 min-h-[48px] py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm disabled:opacity-60"
                >
                  {certifying ? 'Menyimpan sertifikat...' : 'Sahkan Sertifikat Keaslian Daerah'}
                </button>
              </form>

              <div className="space-y-2 max-h-64 overflow-y-auto pt-2 text-xs">
                {!adminData.stores?.length ? (
                  <p className="text-[var(--text-secondary)]">Belum ada toko terdaftar.</p>
                ) : (
                  adminData.stores.map((s: any) => (
                    <div
                      key={s.id}
                      className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">
                          {s.name} ({s.kabupaten})
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] truncate">
                          {s.cert_number || 'Belum bersertifikat'} ·{' '}
                          {s.cert_authority || 'Menunggu verifikasi'}
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-md bg-[var(--brand-soft)] text-[var(--brand-strong)] font-bold text-[11px] shrink-0">
                        {formatStoreBadge(s.badge)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Create Voucher */}
            <section className="lg:col-span-5 surface-card rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Ticket size={19} aria-hidden="true" className="text-[#c2410c] dark:text-amber-400" />
                <span>Buat Voucher Promo Baru</span>
              </h2>
              <form onSubmit={handleCreateVoucher} className="space-y-3 text-xs">
                <div>
                  <label htmlFor="v-code" className="block font-bold mb-1">
                    Kode voucher
                  </label>
                  <input
                    id="v-code"
                    type="text"
                    required
                    placeholder="Contoh: DESAMAJU50"
                    value={voucherForm.code}
                    onChange={(e) =>
                      setVoucherForm({ ...voucherForm, code: e.target.value.toUpperCase() })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] font-mono font-bold uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="v-title" className="block font-bold mb-1">
                    Judul promo
                  </label>
                  <input
                    id="v-title"
                    type="text"
                    required
                    value={voucherForm.title}
                    onChange={(e) => setVoucherForm({ ...voucherForm, title: e.target.value })}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="v-val" className="block font-bold mb-1">
                      Potongan (Rp)
                    </label>
                    <input
                      id="v-val"
                      type="number"
                      min={1000}
                      required
                      value={voucherForm.discount_value}
                      onChange={(e) =>
                        setVoucherForm({
                          ...voucherForm,
                          discount_value: Number(e.target.value),
                          max_discount: Number(e.target.value),
                        })
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] num-tabular"
                    />
                  </div>
                  <div>
                    <label htmlFor="v-min" className="block font-bold mb-1">
                      Min. belanja (Rp)
                    </label>
                    <input
                      id="v-min"
                      type="number"
                      min={0}
                      required
                      value={voucherForm.min_purchase}
                      onChange={(e) =>
                        setVoucherForm({ ...voucherForm, min_purchase: Number(e.target.value) })
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] num-tabular"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={creatingVoucher}
                  className="w-full min-h-[48px] py-3 rounded-xl bg-[#b45309] hover:bg-[#92400e] text-white font-bold text-sm disabled:opacity-60"
                >
                  {creatingVoucher ? 'Menerbitkan voucher...' : 'Terbitkan Voucher ke Beranda'}
                </button>
              </form>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
