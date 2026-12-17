'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ShoppingCart,
  Trash2,
  Truck,
  Bike,
  Ticket,
  Coins,
  Wallet,
  QrCode,
  Building2,
  Banknote,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Copy,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { calculateDiscount, type CartGroup, type CheckoutResult } from '@/lib/checkout';
import { formatRupiah } from '@/lib/format';

export default function CheckoutPage() {
  const { user, liteMode, claimedVouchers, refreshAuth, showToast } = useApp();

  const [storeGroups, setStoreGroups] = useState<CartGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [courierSelections, setCourierSelections] = useState<Record<string, string>>({});
  const [voucherCode, setVoucherCode] = useState('');
  const [useCoins, setUseCoins] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('NusaPay');
  const [selectedBankVa, setSelectedBankVa] = useState('BRI Virtual Account (Briva Pelosok Desa)');
  const [shippingAddress, setShippingAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutSuccess, setCheckoutSuccess] = useState<CheckoutResult | null>(null);

  const [revision, reload] = useState(0);
  const [cartError, setCartError] = useState('');
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCart() {
      setLoading(true);
      setCartError('');
      try {
        const res = await fetch('/api/cart', { cache: 'no-store', signal: controller.signal });
        const data = await res.json();
        if (!res.ok) return setCartError(data.error || 'Keranjang tidak tersedia.');
        if (controller.signal.aborted) return;
        setStoreGroups(data.storeGroups);
        setShippingAddress(address => address || data.buyer?.address || '');
        setCourierSelections(previous => {
          const selected: Record<string, string> = {};
          for (const group of data.storeGroups) {
            const options: { id: string; isRecommended: boolean }[] = group.shippingAnalysis.options;
            const choice = options.find(o => o.id === previous[group.store_id]) ||
              options.find(o => o.isRecommended) || options[0];
            selected[group.store_id] = choice.id;
          }
          return selected;
        });
      } catch {
        if (!controller.signal.aborted) setCartError('Periksa koneksi untuk memuat keranjang.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadCart();
    return () => controller.abort();
  }, [revision, user?.id, user?.kabupaten]);

  useEffect(() => { setShippingAddress(user?.address || ''); }, [user?.address]);

  async function changeItem(cartId: number, action: 'update_qty' | 'remove' | 'toggle_select', qty?: number) {
    if (updating || submitting) return;
    setUpdating(true);
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, cart_id: cartId, qty }),
      });
      if (!res.ok) return showToast((await res.json()).error, 'error');
      await refreshAuth();
      reload(n => n + 1);
    } catch { showToast('Keranjang gagal diperbarui.', 'error'); }
    finally { setUpdating(false); }
  }

  // Totals Calculation
  const combinedSubtotal = storeGroups.reduce((acc, g) => acc + g.subtotal, 0);
  const totalWholesaleSavings = storeGroups.reduce((acc, g) => acc + g.wholesaleSavings, 0);
  const combinedShipping = storeGroups.reduce((acc, g) => {
    if (!g.subtotal) return acc;
    const chosenId = courierSelections[String(g.store_id)];
    const opt =
      g.shippingAnalysis?.options?.find(o => o.id === chosenId) ||
      g.shippingAnalysis?.options?.[0];
    return acc + (opt?.cost || 0);
  }, 0);

  const matchedVoucher = claimedVouchers.find(v => v.code === voucherCode.trim().toUpperCase());
  const estimatedDiscount = calculateDiscount(matchedVoucher, combinedSubtotal, combinedShipping);
  const codUnavailable = storeGroups.some(g => g.items.some(i => i.selected && !i.is_cod_supported));
  const invalidVoucher = Boolean(voucherCode.trim()) && !estimatedDiscount;

  const afterDiscount = Math.max(0, combinedSubtotal + combinedShipping - estimatedDiscount);
  const coinsDiscount = useCoins
    ? Math.min(user?.nusa_coins || 0, Math.floor(afterDiscount * 0.25))
    : 0;
  const grandTotal = Math.max(0, afterDiscount - coinsDiscount);

  const handleCheckout = async () => {
    if (updating || submitting || invalidVoucher) return;
    setSubmitting(true);
    const channelDetail =
      paymentMethod === 'VA_BANK'
        ? selectedBankVa
        : paymentMethod === 'TUNAI_AGEN'
        ? 'Bayar Tunai di Agen Mitra Warung / BUMDes'
        : paymentMethod === 'QRIS'
        ? 'QRIS Nusantara Dinamis'
        : paymentMethod === 'COD'
        ? 'COD (Bayar di Tempat)'
        : 'Saldo Dompet NusaPay';

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courier_selections: courierSelections,
          voucher_code: voucherCode,
          use_coins: useCoins,
          expected_total: grandTotal,
          payment_method: paymentMethod,
          payment_channel_detail: channelDetail,
          shipping_address: shippingAddress,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Checkout gagal', 'error');
        reload(n => n + 1);
        return;
      }
      setCheckoutSuccess(data);
      await refreshAuth();
      showToast('Pesanan berhasil dibuat.');
    } catch {
      showToast('Koneksi terputus. Periksa riwayat pesanan sebelum mencoba lagi.', 'error');
      reload(n => n + 1);
    } finally { setSubmitting(false); }
  };

  if (checkoutSuccess) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-emerald-300 dark:border-emerald-800 p-6 sm:p-8 shadow-lg space-y-5">
          <div className="flex items-center gap-3 text-emerald-600">
            <CheckCircle2 className="w-9 h-9 shrink-0" />
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                Pesanan Berhasil Dibuat!
              </h1>
              <p className="text-xs text-slate-500">
                Periksa status pembayaran tiap toko di riwayat pesanan.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {checkoutSuccess.orders.map(ord => (
              <div
                key={ord.orderCode}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border dark:border-slate-700 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-sm text-emerald-700 dark:text-emerald-400">
                    {ord.orderCode} — {ord.storeName}
                  </span>
                  <span className="font-black text-sm">{formatRupiah(ord.grandTotal)}</span>
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Logistik: <strong>{ord.courierName}</strong> • Status Bayar:{' '}
                  <strong>{ord.paymentStatus}</strong>
                </div>

                {ord.cashAgentCode && (
                  <div className="p-3.5 rounded-xl bg-amber-100 dark:bg-amber-950 border border-amber-400 text-amber-950 dark:text-amber-200 space-y-1.5">
                    <div className="font-black text-xs uppercase">
                      💵 KODE SETOR TUNAI DI AGEN WARUNG / BUMDES (8-DIGIT):
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-black text-xl tracking-widest">
                        {ord.cashAgentCode}
                      </span>
                      <button
                        onClick={async () => {
                          if (!ord.cashAgentCode) return;
                          try {
                            await navigator.clipboard.writeText(ord.cashAgentCode);
                            showToast('Kode tunai disalin.');
                          } catch {
                            showToast('Salin kode secara manual.', 'info');
                          }
                        }}
                        className="px-3 py-1 rounded-lg bg-slate-900 text-white font-bold flex items-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" /> Salin Kode
                      </button>
                    </div>
                    <p className="text-[11px]">
                      Ingin langsung menguji pelunasan tunai kode ini sebagai pemilik warung? Klik tombol{' '}
                      <Link href="/mitra" className="font-black underline">
                        Buka Loket Cash-In Mitra Warung (/mitra) →
                      </Link>
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* WhatsApp Penjual Dispatch Cards (Pillar 5) */}
          {checkoutSuccess.whatsappNotifications?.length > 0 && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
              <div className="font-extrabold text-xs text-emerald-900 dark:text-emerald-200">
                📲 Integrasi WhatsApp Business Penjual UMKM (Tautan pesan siap dibuka):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {checkoutSuccess.whatsappNotifications.map(wa => (
                  <a
                    key={wa.orderCode}
                    href={wa.waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 flex items-center justify-between text-xs font-bold hover:bg-emerald-100 transition"
                  >
                    <span>Kirim WA Pesanan ke {wa.storeName}</span>
                    <ExternalLink className="w-4 h-4 text-emerald-600 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/orders"
              className="flex-1 py-3 rounded-xl bg-emerald-600 text-white font-black text-center text-xs"
            >
              Lacak Perjalanan Paket Sekarang →
            </Link>
            <Link
              href="/"
              className="px-5 py-3 rounded-xl border font-bold text-xs text-center"
            >
              Lanjut Belanja
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-black flex items-center gap-2">
            <ShoppingCart className="w-6 h-6 text-emerald-600" />
            <span>Keranjang Multi-Toko & Smart Checkout Nusantara</span>
          </h1>
          <p className="text-xs text-slate-500">
            Simulasi transaksi. Saldo, pembayaran, dan pengiriman menggunakan data uji.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm font-bold text-slate-500">
          Memuat keranjang belanja...
        </div>
      ) : cartError ? (
        <div role="alert">{cartError} <button className="underline" onClick={() => reload(n => n + 1)}>Coba lagi</button></div>
      ) : storeGroups.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border p-12 text-center space-y-3">
          <div className="text-5xl">🛒</div>
          <h2 className="font-extrabold text-lg">Keranjang Belanjamu Masih Kosong</h2>
          <p className="text-xs text-slate-500">
            Yuk pilih kopi Gayo, batik tulis Pekalongan, beras organik Merapi, atau PO panen petani daerah!
          </p>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-extrabold text-xs"
          >
            Jelajahi Produk 38 Provinsi
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Store Groups + Smart Shipping Selector */}
          <div className="lg:col-span-8 space-y-5">
            {/* Address Box */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <label className="block text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                📍 Alamat Tujuan Pengiriman ({user?.kabupaten}, {user?.province})
              </label>
              <input
                type="text"
                aria-label="Alamat tujuan" value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                className="w-full p-2.5 rounded-xl border text-xs font-medium bg-slate-50 dark:bg-slate-800 dark:border-slate-700"
              />
            </div>

            {storeGroups.map((group) => {
              const ship = group.shippingAnalysis;
              const selectedOptId = courierSelections[String(group.store_id)];

              return (
                <div
                  key={group.store_id}
                  className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b dark:border-slate-800 pb-3">
                    <div>
                      <div className="font-black text-sm flex items-center gap-2">
                        <span>🏪 {group.store_name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                          {group.store_badge}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Asal: {group.store_kabupaten}, {group.store_province} • Titik Kumpul:{' '}
                        {group.store_hub_name}
                      </div>
                    </div>
                    <div className="text-xs font-bold text-slate-500">
                      Muatan: {ship.chargeableWeightKg} kg
                    </div>
                  </div>

                  {/* Store Items */}
                  <div className="space-y-3">
                    {group.items.map(item => (
                      <div
                        key={item.cart_id}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-slate-700 flex items-center justify-center text-2xl shrink-0">
                            {!liteMode && item.image_url ? <img src={item.image_url} className="rounded-xl" width="48" height="48" alt="" /> : item.image_emoji}
                          </div>
                          <div>
                            <Link
                              href={`/product/${item.product_id}`}
                              className="font-extrabold text-xs sm:text-sm hover:text-emerald-600 line-clamp-1"
                            >
                              {item.title}
                            </Link>
                            <div className="text-[11px] text-slate-500">
                              Varian: {item.variant} •{' '}
                              <span className="font-bold text-amber-700 dark:text-amber-300">
                                {item.applied_tier}
                              </span>
                            </div>
                            <div className="text-xs font-black text-emerald-700 dark:text-emerald-400 mt-0.5">
                              {formatRupiah(item.unit_price)} / pcs
                              {item.is_wholesale && (
                                <span className="ml-2 text-[10px] text-amber-600">
                                  (Hemat Grosir {formatRupiah(item.savings_total)})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 ml-auto">
                          <input type="checkbox" aria-label={'Pilih ' + item.title} checked={item.selected}
                            disabled={submitting || updating} onChange={() => changeItem(item.cart_id, 'toggle_select')} />
                          <button
                            disabled={updating || submitting} onClick={() => changeItem(item.cart_id, 'update_qty', item.qty - 1)}
                            className="w-7 h-7 rounded-lg border font-black"
                          >
                            -
                          </button>
                          <span className="w-8 text-center font-extrabold text-xs">
                            {item.qty}
                          </span>
                          <button
                            disabled={updating || submitting} onClick={() => changeItem(item.cart_id, 'update_qty', item.qty + 1)}
                            className="w-7 h-7 rounded-lg border font-black"
                          >
                            +
                          </button>
                          <button
                            disabled={updating || submitting} onClick={() => changeItem(item.cart_id, 'remove')}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg ml-1"
                            title="Hapus"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Volumetric / Heavy Cargo Smart Alert */}
                  {ship.isCargoRecommended && (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span className="font-semibold">{ship.cargoReason}</span>
                    </div>
                  )}

                  {/* Hyper-Local / Hub / Cargo Courier Options */}
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-emerald-600" />
                      <span>Pilih Metode Pengiriman Toko Ini:</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {ship.options.map(opt => {
                        const active = selectedOptId === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setCourierSelections({
                                ...courierSelections,
                                [String(group.store_id)]: opt.id,
                              })
                            }
                            className={`p-3 rounded-xl border text-left text-xs transition ${
                              active
                                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 ring-2 ring-emerald-500/30'
                                : 'border-slate-200 dark:border-slate-800 hover:border-emerald-400'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-black px-2 py-0.5 rounded bg-emerald-600 text-white">
                                {opt.badge}
                              </span>
                              <span className="font-black text-emerald-700 dark:text-emerald-400">
                                {formatRupiah(opt.cost)}
                              </span>
                            </div>
                            <div className="font-extrabold mt-1 flex items-center gap-1">
                              {opt.category === 'Ojek_Desa' && (
                                <Bike className="w-3.5 h-3.5 text-emerald-600" />
                              )}
                              <span>{opt.name}</span>
                            </div>
                            <div className="text-[10px] text-slate-500">{opt.eta}</div>
                            {opt.driverName && (
                              <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                🛵 {opt.driverName}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Inclusive Payment Methods, Voucher, Coins & Final Summary */}
          <div className="lg:col-span-4 space-y-4 sticky top-28">
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
              <h3 className="font-black text-base">Metode Pembayaran Inklusif Daerah</h3>

              <div className="space-y-2 text-xs">
                {[
                  {
                    id: 'NusaPay',
                    label: `Saldo Dompet NusaPay (${formatRupiah(user?.nusapay_balance || 0)})`,
                    desc: 'Instan, bebas biaya admin + bonus Koin Nusa',
                    icon: Wallet,
                  },
                  {
                    id: 'TUNAI_AGEN',
                    label: 'Bayar Tunai di Agen Warung / BUMDes',
                    desc: 'Tanpa rekening bank! Setor uang tunai pakai Kode 8-Digit di Warung Mitra',
                    icon: Banknote,
                  },
                  {
                    id: 'QRIS',
                    label: 'QRIS Nusantara Dinamis',
                    desc: 'Scan dari semua e-wallet, mobile banking & BPD Daerah',
                    icon: QrCode,
                  },
                  {
                    id: 'VA_BANK',
                    label: 'Virtual Account BRI Briva / BPD Daerah / Nasional',
                    desc: 'BRI, Bank Jatim/Jateng/Nagari/Sulselbar, Mandiri, BNI, BCA, BSI',
                    icon: Building2,
                  },
                  {
                    id: 'COD',
                    label: 'COD (Bayar Tunai saat Kurir Tiba)',
                    desc: codUnavailable ? 'Ada produk yang tidak mendukung COD.' : 'Bayar langsung ke Ojek Desa atau kurir ekspedisi',
                    icon: Truck,
                  },
                ].map((pm) => {
                  const Icon = pm.icon;
                  const active = paymentMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      disabled={pm.id === 'COD' && codUnavailable}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`w-full p-3 rounded-2xl border text-left flex items-start gap-2.5 transition ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-extrabold">{pm.label}</div>
                        <div className="text-[11px] text-slate-500">{pm.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic QRIS Visual Preview */}
              {paymentMethod === 'QRIS' && (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border text-center space-y-2">
                  <div className="text-[11px] font-black text-rose-600">
                    QRIS DINAMIS NUSARAYA (NMID: ID202600389911)
                  </div>
                  <div className="w-32 h-32 mx-auto bg-white p-2 rounded-xl border grid grid-cols-5 gap-1">
                    {Array.from({ length: 25 }).map((_, i) => (
                      <div
                        key={i}
                        className={`rounded-sm ${
                          [0, 1, 2, 4, 5, 6, 10, 12, 14, 18, 20, 22, 23, 24].includes(i)
                            ? 'bg-slate-900'
                            : 'bg-emerald-500/30'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Nominal otomatis terkunci: <strong>{formatRupiah(grandTotal)}</strong>
                  </div>
                </div>
              )}

              {paymentMethod === 'VA_BANK' && (
                <select
                  value={selectedBankVa}
                  onChange={(e) => setSelectedBankVa(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-bold dark:bg-slate-800 dark:border-slate-700"
                >
                  <option>BRI Virtual Account (Briva Pelosok Desa)</option>
                  <option>BPD Bank Pembangunan Daerah (Jateng/Jatim/Nagari/Sulselbar)</option>
                  <option>BSI Syariah Virtual Account</option>
                  <option>Mandiri / BNI / BCA Virtual Account</option>
                </select>
              )}

              {/* Voucher & Koin Nusa */}
              <div className="pt-2 border-t dark:border-slate-800 space-y-2.5">
                <label className="block text-xs font-extrabold flex items-center gap-1">
                  <Ticket className="w-3.5 h-3.5 text-emerald-600" /> Kode Voucher Promo / Subsidi Ongkir
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    aria-label="Kode voucher" value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    placeholder="Contoh: ONGKIRNUSA"
                    className="flex-1 px-3 py-2 rounded-xl border text-xs font-mono font-bold uppercase dark:bg-slate-800 dark:border-slate-700"
                  />
                </div>
                {invalidVoucher && <p role="alert" className="text-red-700 text-xs">Klaim voucher dan penuhi minimum belanja, atau kosongkan kode.</p>}
                {claimedVouchers.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {claimedVouchers.filter(v => !v.is_used && v.quota > 0).map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setVoucherCode(v.code)}
                        className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold border border-emerald-200"
                      >
                        {v.code}
                      </button>
                    ))}
                  </div>
                )}

                <label className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 cursor-pointer text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200">
                    <Coins className="w-4 h-4 text-amber-500" />
                    Tukar Koin Nusa ({(user?.nusa_coins || 0).toLocaleString('id-ID')})
                  </span>
                  <input
                    type="checkbox"
                    checked={useCoins}
                    onChange={(e) => setUseCoins(e.target.checked)}
                    className="accent-emerald-600 w-4 h-4"
                  />
                </label>
              </div>

              {/* Price Breakdown */}
              <div className="pt-3 border-t dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal Produk ({storeGroups.length} Toko)</span>
                  <span className="font-bold">{formatRupiah(combinedSubtotal)}</span>
                </div>
                {totalWholesaleSavings > 0 && (
                  <div className="flex justify-between text-amber-600 font-bold">
                    <span>Penghematan Tier Grosir</span>
                    <span>-{formatRupiah(totalWholesaleSavings)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Ongkos Kirim</span>
                  <span className="font-bold">{formatRupiah(combinedShipping)}</span>
                </div>
                {estimatedDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-bold">
                    <span>Diskon Voucher ({voucherCode})</span>
                    <span>-{formatRupiah(estimatedDiscount)}</span>
                  </div>
                )}
                {coinsDiscount > 0 && (
                  <div className="flex justify-between text-amber-600 font-bold">
                    <span>Potongan Koin Nusa</span>
                    <span>-{formatRupiah(coinsDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t dark:border-slate-800 text-base font-black">
                  <span>Total Tagihan</span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {formatRupiah(grandTotal)}
                  </span>
                </div>
              </div>

              <button
                onClick={handleCheckout}
                disabled={submitting || updating || (codUnavailable && paymentMethod === 'COD') || !combinedSubtotal || invalidVoucher || !shippingAddress.trim()}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white font-black text-sm shadow-lg transition"
              >
                {submitting
                  ? 'Memproses Transaksi...'
                  : paymentMethod === 'TUNAI_AGEN'
                  ? 'Terbitkan Kode Bayar Tunai Agen 8-Digit'
                  : `Bayar Sekarang • ${formatRupiah(grandTotal)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
