'use client';

import React, { useEffect, useState } from 'react';
import {
  Banknote,
  BookOpen,
  Package,
  Zap,
  CheckCircle2,
  ShoppingCart,
  Building2,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { getPpobByService } from '@/lib/commerce-catalog';
import { formatRupiah } from '@/lib/format';

const PLN_ITEMS = getPpobByService('TOKEN_PLN');

export default function MitraWarungPage() {
  const { refreshAuth, addToCart, showToast } = useApp();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [pendingCashOrders, setPendingCashOrders] = useState<any[]>([]);
  const [cashCodeInput, setCashCodeInput] = useState('');
  const [settlingCode, setSettlingCode] = useState<string | null>(null);
  const [settledReceipt, setSettledReceipt] = useState<any | null>(null);

  const [wholesaleProducts, setWholesaleProducts] = useState<any[]>([]);
  const [addingCartId, setAddingCartId] = useState<number | null>(null);

  const [kasbonData, setKasbonData] = useState<{
    kasbonList: any[];
    totalUnpaid: number;
    totalPaid: number;
  }>({ kasbonList: [], totalUnpaid: 0, totalPaid: 0 });
  const [addingKasbon, setAddingKasbon] = useState(false);
  const [markingKasbonId, setMarkingKasbonId] = useState<number | null>(null);

  const [kasbonForm, setKasbonForm] = useState({
    customer_name: '',
    customer_phone: '',
    items_note: '',
    amount: 65000,
    due_date: 'Minggu Depan',
  });

  const [ppobMeter, setPpobMeter] = useState('54120088776');
  const [selectedSku, setSelectedSku] = useState(PLN_ITEMS[1]?.sku || PLN_ITEMS[0].sku);
  const [processingPpob, setProcessingPpob] = useState(false);
  const [agentTokenReceipt, setAgentTokenReceipt] = useState<any | null>(null);

  const activePln = PLN_ITEMS.find((p) => p.sku === selectedSku) || PLN_ITEMS[0];

  const loadMitraData = React.useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [cashRes, prodRes, kasRes] = await Promise.all([
        fetch('/api/cash-in', { cache: 'no-store' }),
        fetch('/api/products?wholesale=1', { cache: 'no-store' }),
        fetch('/api/mitra/kasbon', { cache: 'no-store' }),
      ]);
      if (!cashRes.ok || !kasRes.ok) {
        throw new Error('Data loket mitra gagal dimuat.');
      }
      const cData = await cashRes.json();
      setPendingCashOrders(cData.pendingOrders || []);
      const firstUnmasked = (cData.pendingOrders || []).find(
        (po: { code_masked?: boolean }) => !po.code_masked
      );
      if (firstUnmasked) {
        setCashCodeInput((current) => current || firstUnmasked.cash_agent_code);
      }
      if (prodRes.ok) {
        setWholesaleProducts(((await prodRes.json()).products || []).slice(0, 6));
      }
      setKasbonData(await kasRes.json());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Data mitra tidak dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMitraData();
  }, [loadMitraData]);

  const handleConfirmCashIn = async (codeToSettle: string) => {
    const cleaned = codeToSettle.trim().toUpperCase();
    if (!cleaned || settlingCode !== null) return;
    setSettlingCode(cleaned);
    try {
      const res = await fetch('/api/cash-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cash_agent_code: cleaned }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Gagal memproses setoran tunai.', 'error');
        return;
      }
      setCashCodeInput('');
      setSettledReceipt(data.settled);
      await refreshAuth();
      await loadMitraData();
      showToast(
        `Setoran tunai lunas. Komisi agen +${formatRupiah(data.settled?.agentCommission || 0)}.`
      );
    } catch {
      showToast('Koneksi terputus saat mengonfirmasi setoran tunai.', 'error');
    } finally {
      setSettlingCode(null);
    }
  };

  const handleAgentPpob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processingPpob) return;
    setProcessingPpob(true);
    try {
      const res = await fetch('/api/ppob', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: activePln.sku,
          customer_number: ppobMeter,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Gagal memproses transaksi loket PPOB.', 'error');
        return;
      }
      setAgentTokenReceipt(data.receipt);
      await refreshAuth();
      showToast(
        `Token PLN simulasi tercetak. Komisi loket +${formatRupiah(data.receipt?.commission || 0)}.`
      );
    } catch {
      showToast('Koneksi terputus saat mencetak token PLN.', 'error');
    } finally {
      setProcessingPpob(false);
    }
  };

  const handleAddKasbon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingKasbon) return;
    setAddingKasbon(true);
    try {
      const res = await fetch('/api/mitra/kasbon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(kasbonForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Gagal menyimpan catatan kasbon.', 'error');
        return;
      }
      setKasbonForm({ ...kasbonForm, customer_name: '', items_note: '' });
      await loadMitraData();
      showToast('Catatan kasbon pelanggan warung tersimpan.');
    } catch {
      showToast('Koneksi terputus saat mencatat kasbon.', 'error');
    } finally {
      setAddingKasbon(false);
    }
  };

  const markKasbonPaid = async (id: number) => {
    if (markingKasbonId !== null) return;
    setMarkingKasbonId(id);
    try {
      const res = await fetch('/api/mitra/kasbon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_paid', id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Gagal memperbarui status kasbon.', 'error');
        return;
      }
      await loadMitraData();
      showToast('Catatan kasbon ditandai lunas.');
    } catch {
      showToast('Koneksi terputus saat menandai lunas.', 'error');
    } finally {
      setMarkingKasbonId(null);
    }
  };

  return (
    <div className="market-width py-6 space-y-6">
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-1.5">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--brand-strong)]">
          <Building2 size={15} aria-hidden="true" />
          <span>Portal Mitra Warung & Loket BUMDes</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold">
          Loket Setor Tunai, Agen PPOB, & Buku Kasbon Warung
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-3xl">
          Terima setoran tunai pesanan warga menggunakan kode 8-digit, layani token listrik PLN
          dengan harga modal agen, kulakan grosir B2B, dan catat kasbon pelanggan warung.
        </p>
      </section>

      {loading ? (
        <div role="status" className="surface-card rounded-2xl p-10 text-center text-sm font-semibold text-[var(--text-secondary)]">
          Memuat data loket Mitra Warung...
        </div>
      ) : loadError ? (
        <div role="alert" className="surface-card rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-red-700 dark:text-red-300">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadMitraData()}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold"
          >
            Muat ulang data
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Cash-In Point */}
            <section className="lg:col-span-7 surface-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="font-display font-bold text-lg flex items-center gap-2">
                  <Banknote size={19} aria-hidden="true" className="text-[var(--brand-strong)]" />
                  <span>Loket Terima Setoran Tunai Warga</span>
                </h2>
                <span className="text-xs font-bold px-3 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-950 dark:text-amber-100">
                  Komisi agen hingga Rp 2.500
                </span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="mitra-cash-code" className="block text-xs font-bold">
                  Kode setor tunai 8-digit dari pembeli
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="mitra-cash-code"
                    type="text"
                    value={cashCodeInput}
                    onChange={(e) => setCashCodeInput(e.target.value.toUpperCase())}
                    placeholder="Masukkan kode 8-digit (contoh: 48291034)"
                    className="flex-1 min-h-[44px] px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] font-mono font-bold text-sm uppercase"
                  />
                  <button
                    type="button"
                    disabled={settlingCode !== null || !cashCodeInput.trim()}
                    onClick={() => void handleConfirmCashIn(cashCodeInput)}
                    className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs disabled:opacity-60 shrink-0"
                  >
                    {settlingCode ? 'Memproses...' : 'Terima Tunai & Lunasi'}
                  </button>
                </div>
              </div>

              {settledReceipt && (
                <div className="p-4 rounded-xl bg-[var(--brand-soft)] border border-emerald-700/30 text-xs space-y-1">
                  <div className="font-bold text-[var(--brand-strong)] flex items-center gap-1.5">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>Setoran tunai berhasil dilunasi</span>
                  </div>
                  <div>
                    Pesanan <strong className="font-mono">{settledReceipt.orderCode}</strong> a.n.{' '}
                    <strong>{settledReceipt.buyerName}</strong> sebesar{' '}
                    <strong className="num-tabular">
                      {formatRupiah(settledReceipt.amountCollected)}
                    </strong>{' '}
                    kini lunas.
                  </div>
                  <div className="font-bold text-[#92400e] dark:text-amber-300 num-tabular">
                    Komisi loket Anda: +{formatRupiah(settledReceipt.agentCommission)} · Notifikasi WA tercatat ke {settledReceipt.storeName}.
                  </div>
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <div className="text-xs font-bold text-[var(--text-secondary)]">
                  Antrean pesanan menunggu setor tunai ({pendingCashOrders.length}):
                </div>
                {pendingCashOrders.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[var(--bg-subtle)] text-xs text-[var(--text-secondary)]">
                    Belum ada pesanan menunggu setoran tunai saat ini. Buat pesanan dengan metode
                    Bayar Tunai di Agen pada halaman Checkout untuk menguji loket ini.
                  </div>
                ) : (
                  pendingCashOrders.map((po) => (
                    <div
                      key={po.id}
                      className="p-3.5 rounded-xl bg-amber-100/60 dark:bg-amber-950/40 border border-amber-700/30 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-sm font-mono num-tabular">
                          Kode: {po.cash_agent_code} · {formatRupiah(po.grand_total)}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          Pembeli: {po.buyer_name} ({po.buyer_kabupaten}) · Toko: {po.store_name}
                        </div>
                      </div>
                      {!po.code_masked ? (
                        <button
                          type="button"
                          disabled={settlingCode !== null}
                          onClick={() => void handleConfirmCashIn(po.cash_agent_code)}
                          className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold disabled:opacity-60"
                        >
                          {settlingCode === po.cash_agent_code ? 'Memproses...' : 'Terima Tunai'}
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-[var(--text-secondary)]">
                          Masukkan kode asli dari pembeli di kolom atas
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Agent PPOB */}
            <section className="lg:col-span-5 surface-card rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Zap size={19} aria-hidden="true" className="text-[#b45309] dark:text-amber-400" />
                <span>Loket Agen Token PLN (Harga Modal)</span>
              </h2>
              <form onSubmit={handleAgentPpob} className="space-y-3.5 text-xs">
                <div>
                  <label htmlFor="mitra-pln-meter" className="block font-bold mb-1">
                    Nomor meter PLN pelanggan warung
                  </label>
                  <input
                    id="mitra-pln-meter"
                    type="text"
                    required
                    value={ppobMeter}
                    onChange={(e) => setPpobMeter(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] font-mono font-bold text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PLN_ITEMS.map((item) => (
                    <button
                      key={item.sku}
                      type="button"
                      aria-pressed={selectedSku === item.sku}
                      onClick={() => setSelectedSku(item.sku)}
                      className={`min-h-[56px] p-2.5 rounded-xl border text-left transition-colors ${
                        selectedSku === item.sku
                          ? 'border-emerald-700 bg-[var(--brand-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-emerald-700'
                      }`}
                    >
                      <div className="font-extrabold text-sm num-tabular">
                        {formatRupiah(item.price)}
                      </div>
                      <div className="text-[11px] text-[var(--brand-strong)] font-semibold num-tabular">
                        Modal: {formatRupiah(item.price - item.mitraCommission)}
                      </div>
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={processingPpob}
                  className="w-full min-h-[48px] py-3 rounded-xl bg-[#b45309] hover:bg-[#92400e] text-white font-bold text-sm disabled:opacity-60 num-tabular"
                >
                  {processingPpob
                    ? 'Mencetak token...'
                    : `Cetak Token (Komisi +${formatRupiah(activePln.mitraCommission)})`}
                </button>
              </form>

              {agentTokenReceipt && (
                <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-dashed border-[var(--border-strong)] font-mono text-xs space-y-1">
                  <div className="font-bold text-[var(--brand-strong)]">
                    TOKEN PLN SIMULASI (20 DIGIT):
                  </div>
                  <div className="text-sm font-extrabold">{agentTokenReceipt.tokenOrRef}</div>
                  <div className="text-xs text-[#92400e] dark:text-amber-300 font-sans font-bold num-tabular">
                    Komisi loket: +{formatRupiah(agentTokenReceipt.commission)}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Wholesale B2B */}
          <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Package size={19} aria-hidden="true" className="text-[var(--brand-strong)]" />
                <span>Kulakan Stok Warung Harga Grosir B2B</span>
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Masukkan jumlah minimum grosir langsung ke keranjang kulakan warung.
              </p>
            </div>

            {wholesaleProducts.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)] py-4">
                Belum ada produk grosir tersedia saat ini.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                {wholesaleProducts.map((p) => {
                  const firstTier = p.wholesale_tiers?.[0] || { minQty: 5, price: p.price };
                  return (
                    <div
                      key={p.id}
                      className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-amber-200 text-amber-950 font-bold text-[11px] num-tabular">
                          Min. {firstTier.minQty} pcs
                        </span>
                        <div className="font-bold text-sm line-clamp-2">{p.title}</div>
                        <div className="text-[var(--text-muted)] line-through num-tabular">
                          Eceran: {formatRupiah(p.price)}
                        </div>
                        <div className="text-base font-extrabold text-[var(--brand-strong)] num-tabular">
                          Kulakan: {formatRupiah(firstTier.price)} / pcs
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={addingCartId === p.id}
                        onClick={async () => {
                          setAddingCartId(p.id);
                          try {
                            await addToCart(p.id, firstTier.minQty);
                          } finally {
                            setAddingCartId(null);
                          }
                        }}
                        className="w-full min-h-[44px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        <ShoppingCart size={15} aria-hidden="true" />
                        <span>
                          {addingCartId === p.id
                            ? 'Menambahkan...'
                            : `Kulakan ${firstTier.minQty} pcs`}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Kasbon Book */}
          <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <BookOpen size={19} aria-hidden="true" className="text-[var(--brand-strong)]" />
                <span>Buku Kasbon Pelanggan Warung</span>
              </h2>
              <div className="flex flex-wrap gap-4 text-xs font-bold num-tabular">
                <span className="text-red-700 dark:text-red-300">
                  Belum lunas: {formatRupiah(kasbonData.totalUnpaid)}
                </span>
                <span className="text-[var(--brand-strong)]">
                  Sudah tertagih: {formatRupiah(kasbonData.totalPaid)}
                </span>
              </div>
            </div>

            <form
              onSubmit={handleAddKasbon}
              className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs items-end"
            >
              <div>
                <label htmlFor="kasbon-name" className="block font-bold mb-1">
                  Nama pelanggan
                </label>
                <input
                  id="kasbon-name"
                  type="text"
                  required
                  placeholder="Contoh: Ibu Siti"
                  value={kasbonForm.customer_name}
                  onChange={(e) => setKasbonForm({ ...kasbonForm, customer_name: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="kasbon-items" className="block font-bold mb-1">
                  Barang belanja
                </label>
                <input
                  id="kasbon-items"
                  type="text"
                  required
                  placeholder="Contoh: Beras 5 kg dan minyak goreng"
                  value={kasbonForm.items_note}
                  onChange={(e) => setKasbonForm({ ...kasbonForm, items_note: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
                />
              </div>
              <div>
                <label htmlFor="kasbon-amount" className="block font-bold mb-1">
                  Nominal (Rp)
                </label>
                <input
                  id="kasbon-amount"
                  type="number"
                  min={500}
                  required
                  value={kasbonForm.amount}
                  onChange={(e) => setKasbonForm({ ...kasbonForm, amount: Number(e.target.value) })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] num-tabular"
                />
              </div>
              <button
                type="submit"
                disabled={addingKasbon}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold disabled:opacity-60"
              >
                {addingKasbon ? 'Menyimpan...' : 'Catat Kasbon'}
              </button>
            </form>

            {kasbonData.kasbonList.length === 0 ? (
              <p className="py-4 text-xs text-[var(--text-secondary)]">
                Belum ada catatan kasbon pelanggan.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {kasbonData.kasbonList.map((k) => (
                  <div
                    key={k.id}
                    className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold">
                        {k.customer_name} ·{' '}
                        <span className="font-normal text-[var(--text-secondary)]">
                          {k.items_note}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        Jatuh tempo: {k.due_date}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-extrabold text-sm num-tabular">
                        {formatRupiah(k.amount)}
                      </span>
                      {k.status === 'BELUM_LUNAS' ? (
                        <button
                          type="button"
                          disabled={markingKasbonId !== null}
                          onClick={() => void markKasbonPaid(k.id)}
                          className="min-h-[44px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold disabled:opacity-60"
                        >
                          {markingKasbonId === k.id ? 'Menyimpan...' : 'Tandai Lunas'}
                        </button>
                      ) : (
                        <span className="px-3 py-1 rounded-lg bg-[var(--brand-soft)] text-[var(--brand-strong)] font-bold">
                          Lunas
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
