'use client';

import React, { useEffect, useState } from 'react';
import { Banknote, BookOpen, Package, Zap, CheckCircle2, ShoppingCart } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatRupiah } from '@/lib/format';

export default function MitraWarungPage() {
  const { refreshAuth, addToCart, showToast } = useApp();

  const [pendingCashOrders, setPendingCashOrders] = useState<any[]>([]);
  const [cashCodeInput, setCashCodeInput] = useState('');
  const [settledReceipt, setSettledReceipt] = useState<any | null>(null);

  const [wholesaleProducts, setWholesaleProducts] = useState<any[]>([]);
  const [kasbonData, setKasbonData] = useState<{
    kasbonList: any[];
    totalUnpaid: number;
    totalPaid: number;
  }>({ kasbonList: [], totalUnpaid: 0, totalPaid: 0 });

  const [kasbonForm, setKasbonForm] = useState({
    customer_name: '',
    customer_phone: '',
    items_note: '',
    amount: 65000,
    due_date: 'Minggu Depan',
  });

  // Quick Agent PPOB state
  const [ppobMeter, setPpobMeter] = useState('54120088776');
  const [ppobAmount, setPpobAmount] = useState(51500);
  const [agentTokenReceipt, setAgentTokenReceipt] = useState<any | null>(null);

  const loadMitraData = React.useCallback(async () => {
    const [cashRes, prodRes, kasRes] = await Promise.all([
      fetch('/api/cash-in', { cache: 'no-store' }),
      fetch('/api/products?wholesale=1', { cache: 'no-store' }),
      fetch('/api/mitra/kasbon', { cache: 'no-store' }),
    ]);
    if (cashRes.ok) {
      const cData = await cashRes.json();
      setPendingCashOrders(cData.pendingOrders || []);
      if (cData.pendingOrders?.[0]) {
        setCashCodeInput(current => current || cData.pendingOrders[0].cash_agent_code);
      }
    }
    if (prodRes.ok) {
      setWholesaleProducts(((await prodRes.json()).products || []).slice(0, 6));
    }
    if (kasRes.ok) {
      setKasbonData(await kasRes.json());
    }
  }, []);

  useEffect(() => {
    loadMitraData().catch(() => showToast('Data mitra gagal dimuat.', 'error'));
  }, [loadMitraData, showToast]);

  const handleConfirmCashIn = async (codeToSettle: string) => {
    const res = await fetch('/api/cash-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cash_agent_code: codeToSettle }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Gagal memproses setoran tunai', 'error');
      return;
    }
    setCashCodeInput('');
    setSettledReceipt(data.settled);
    await refreshAuth();
    loadMitraData();
    showToast('Setoran Tunai Warga Lunas! Komisi Agen +Rp 2.500 tercatat.');
  };

  const handleAgentPpob = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/ppob', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_type: 'TOKEN_PLN',
        customer_number: ppobMeter,
        product_label: `Loket Agen Token PLN (${formatRupiah(ppobAmount)})`,
        amount: ppobAmount,
        as_mitra: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Gagal transaksi loket PPOB', 'error');
      return;
    }
    setAgentTokenReceipt(data.receipt);
    await refreshAuth();
    showToast('Token PLN tercetak! Komisi Loket Mitra +Rp 2.500 otomatis dikreditkan.');
  };

  const handleAddKasbon = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/mitra/kasbon', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(kasbonForm),
    });
    if (res.ok) {
      setKasbonForm({ ...kasbonForm, customer_name: '', items_note: '' });
      loadMitraData();
      showToast('Catatan kasbon pelanggan warung tersimpan!');
    }
  };

  const markKasbonPaid = async (id: number) => {
    const res = await fetch('/api/mitra/kasbon', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_paid', id }),
    });
    if (res.ok) {
      loadMitraData();
      showToast('Kasbon ditandai LUNAS!');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-7">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-cyan-900 via-teal-800 to-emerald-900 text-white p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl space-y-1.5">
          <span className="px-3 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black">
            PORTAL MITRA WARUNG & LOKET BUMDES DESA
          </span>
          <h1 className="text-2xl sm:text-3xl font-black">
            🏪 Warung Kelontong Naik Kelas Jadi Pusat Ekonomi & Keuangan Desa
          </h1>
          <p className="text-xs text-cyan-100">
            Terima pembayaran tunai pesanan e-commerce warga yang belum punya rekening bank (Cash-In Point), jualan Token PLN berkomisi, kulakan sembako harga grosir, & kelola Buku Kasbon Digital!
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* MODULE 1: LOKET BAYAR TUNAI DI AGEN / BUMDES (CASH-IN POINT - PILAR 3) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-black text-base flex items-center gap-2">
              <Banknote className="w-5 h-5 text-emerald-600" />
              <span>Loket Terima Setoran Tunai Pesanan Warga (Cash-In Point)</span>
            </h2>
            <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-amber-100 text-amber-900">
              Komisi Agen +Rp 2.500 / Transaksi
            </span>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={cashCodeInput}
              onChange={(e) => setCashCodeInput(e.target.value.toUpperCase())}
              placeholder="Masukkan Kode Tunai 8-Digit (contoh: NR-7741-90)"
              className="flex-1 px-4 py-2.5 rounded-xl border font-mono font-bold text-sm uppercase dark:bg-slate-800 dark:border-slate-700"
            />
            <button
              onClick={() => handleConfirmCashIn(cashCodeInput)}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs"
            >
              Terima Tunai & Lunasi
            </button>
          </div>

          {settledReceipt && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 text-xs space-y-1">
              <div className="font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> SETORAN TUNAI BERHASIL DILUNASI!
              </div>
              <div>
                Pesanan <strong>{settledReceipt.orderCode}</strong> a.n.{' '}
                <strong>{settledReceipt.buyerName}</strong> sebesar{' '}
                <strong>{formatRupiah(settledReceipt.amountCollected)}</strong> kini resmi LUNAS.
              </div>
              <div className="font-bold text-amber-700 dark:text-amber-300">
                Komisi Loket Anda: +{formatRupiah(settledReceipt.agentCommission)} • Notifikasi WA otomatis terkirim ke {settledReceipt.storeName}!
              </div>
            </div>
          )}

          <div className="space-y-2 pt-1">
            <div className="text-xs font-extrabold text-slate-500">
              Daftar Warga Menunggu Setor Tunai ({pendingCashOrders.length}):
            </div>
            {pendingCashOrders.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-500">
                Semua kode setor tunai warga saat ini sudah lunas. Kamu bisa membuat pesanan baru dengan metode &ldquo;Bayar Tunai di Agen / BUMDes&rdquo; di halaman Checkout!
              </div>
            ) : (
              pendingCashOrders.map((po) => (
                <div
                  key={po.id}
                  className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-black text-sm font-mono text-amber-900 dark:text-amber-200">
                      Kode: {po.cash_agent_code} — {formatRupiah(po.grand_total)}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      Pembeli: {po.buyer_name} ({po.buyer_kabupaten}) → Toko: {po.store_name}
                    </div>
                  </div>
                  <button
                    onClick={() => handleConfirmCashIn(po.cash_agent_code)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white font-black"
                  >
                    Terima Uang Tunai
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* MODULE 2: LOKET AGEN PPOB BERKOMISI */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-sm">
          <h2 className="font-black text-base flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-500" />
            <span>Loket Agen Listrik PLN & Pulsa (Harga Modal Mitra)</span>
          </h2>
          <form onSubmit={handleAgentPpob} className="space-y-3 text-xs">
            <div>
              <label className="block font-bold mb-1">No. Meter PLN / HP Pelanggan Warung</label>
              <input
                type="text"
                required
                value={ppobMeter}
                onChange={(e) => setPpobMeter(e.target.value)}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800 font-mono font-bold"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[21500, 51500, 101500, 201500].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setPpobAmount(amt)}
                  className={`p-2.5 rounded-xl border text-left ${
                    ppobAmount === amt
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="font-black">{formatRupiah(amt)}</div>
                  <div className="text-[10px] text-emerald-600 font-bold">
                    Modal Agen: {formatRupiah(amt - 2500)}
                  </div>
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black"
            >
              Cetak Token PLN Pelanggan (Untung +Rp 2.500)
            </button>
          </form>

          {agentTokenReceipt && (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-dashed font-mono text-xs space-y-1">
              <div className="font-black text-emerald-600">TOKEN PLN 20-DIGIT:</div>
              <div className="text-sm font-black">{agentTokenReceipt.tokenOrRef}</div>
              <div className="text-[11px] text-amber-600 font-sans font-bold">
                Untung Bersih Warung: +{formatRupiah(agentTokenReceipt.commission)}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MODULE 3: KULAKAN GROSIR SEMBAKO WARUNG B2B */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-black text-base flex items-center gap-2">
              <Package className="w-5 h-5 text-emerald-600" />
              <span>Kulakan Stok Warung Harga Grosir B2B Langsung dari Koperasi & BUMDes</span>
            </h2>
            <p className="text-xs text-slate-500">
              1 klik langsung memasukkan jumlah minimum Tier Grosir ke keranjang kulakan warung!
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
          {wholesaleProducts.map((p) => {
            const firstTier = p.wholesale_tiers?.[0] || { minQty: 5, price: p.price };
            return (
              <div
                key={p.id}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-2xl">{p.image_emoji}</span>
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-black text-[10px]">
                      Min. {firstTier.minQty} pcs
                    </span>
                  </div>
                  <div className="font-extrabold text-sm line-clamp-2">{p.title}</div>
                  <div className="text-slate-400 line-through">Eceran: {formatRupiah(p.price)}</div>
                  <div className="text-base font-black text-emerald-700 dark:text-emerald-400">
                    Harga Kulakan: {formatRupiah(firstTier.price)} / pcs
                  </div>
                </div>
                <button
                  onClick={() => addToCart(p.id, firstTier.minQty)}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center justify-center gap-1.5"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>Kulakan {firstTier.minQty} pcs ke Keranjang</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* MODULE 4: BUKU KASBON DIGITAL PELANGGAN WARUNG */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-black text-base flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-cyan-600" />
            <span>Buku Kasbon & Catatan Utang Pelanggan Warung</span>
          </h2>
          <div className="flex gap-3 text-xs font-extrabold">
            <span className="text-rose-600">
              Belum Lunas: {formatRupiah(kasbonData.totalUnpaid)}
            </span>
            <span className="text-emerald-600">
              Sudah Tertagih: {formatRupiah(kasbonData.totalPaid)}
            </span>
          </div>
        </div>

        <form onSubmit={handleAddKasbon} className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
          <input
            type="text"
            required
            placeholder="Nama Tetangga / Pelanggan"
            value={kasbonForm.customer_name}
            onChange={(e) => setKasbonForm({ ...kasbonForm, customer_name: e.target.value })}
            className="p-2.5 rounded-xl border dark:bg-slate-800"
          />
          <input
            type="text"
            required
            placeholder="Barang yang Dikasbon"
            value={kasbonForm.items_note}
            onChange={(e) => setKasbonForm({ ...kasbonForm, items_note: e.target.value })}
            className="p-2.5 rounded-xl border dark:bg-slate-800 sm:col-span-2"
          />
          <input
            type="number"
            required
            placeholder="Nominal Rp"
            value={kasbonForm.amount}
            onChange={(e) => setKasbonForm({ ...kasbonForm, amount: Number(e.target.value) })}
            className="p-2.5 rounded-xl border dark:bg-slate-800"
          />
          <button
            type="submit"
            className="py-2.5 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-black"
          >
            + Catat Kasbon
          </button>
        </form>

        <div className="space-y-2 text-xs">
          {kasbonData.kasbonList.map((k) => (
            <div
              key={k.id}
              className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border dark:border-slate-700 flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <div className="font-extrabold">
                  {k.customer_name} • <span className="text-slate-500">{k.items_note}</span>
                </div>
                <div className="text-[11px] text-slate-500">Jatuh Tempo: {k.due_date}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-black text-sm">{formatRupiah(k.amount)}</span>
                {k.status === 'BELUM_LUNAS' ? (
                  <button
                    onClick={() => markKasbonPaid(k.id)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
                  >
                    Tandai Lunas
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-black">
                    ✓ LUNAS
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
