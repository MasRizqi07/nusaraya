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
  Store,
  Package,
  MapPin,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { calculateDiscount, type CartGroup, type CheckoutResult } from '@/lib/checkout';
import { formatPaymentStatus, formatRupiah, formatStoreBadge } from '@/lib/format';

export default function CheckoutPage() {
  const { user, demoMode, liteMode, claimedVouchers, refreshAuth, showToast } = useApp();

  const [storeGroups, setStoreGroups] = useState<CartGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [courierSelections, setCourierSelections] = useState<Record<string, string>>({});
  const [voucherCode, setVoucherCode] = useState('');
  const [useCoins, setUseCoins] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('NusaPay');
  const [selectedBankVa, setSelectedBankVa] = useState('BRI Virtual Account (Briva)');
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
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setCartError(data.error || 'Keranjang tidak tersedia.');
          return;
        }
        if (controller.signal.aborted) return;
        const groups: CartGroup[] = data.storeGroups || [];
        setStoreGroups(groups);
        setShippingAddress((address) => address || data.buyer?.address || '');
        setCourierSelections((previous) => {
          const selected: Record<string, string> = {};
          for (const group of groups) {
            const options = group.shippingAnalysis?.options || [];
            const choice =
              options.find((o) => o.id === previous[group.store_id]) ||
              options.find((o) => o.isRecommended) ||
              options[0];
            if (choice) selected[group.store_id] = choice.id;
          }
          return selected;
        });
      } catch {
        if (!controller.signal.aborted) {
          setCartError('Periksa koneksi internet untuk memuat keranjang belanja.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadCart();
    return () => controller.abort();
  }, [revision, user?.id, user?.kabupaten]);

  useEffect(() => {
    setShippingAddress(user?.address || '');
  }, [user?.address]);

  const codUnavailable = storeGroups.some((g) =>
    g.items.some((i) => i.selected && !i.is_cod_supported)
  );

  // Automatically switch away from COD if a newly selected item does not support COD.
  useEffect(() => {
    if (codUnavailable && paymentMethod === 'COD') {
      setPaymentMethod('NusaPay');
      showToast('Metode COD tidak mendukung salah satu barang terpilih. Dialihkan ke NusaPay.', 'info');
    }
  }, [codUnavailable, paymentMethod, showToast]);

  async function changeItem(
    cartId: number,
    action: 'update_qty' | 'remove' | 'toggle_select',
    qty?: number
  ) {
    if (updating || submitting) return;
    setUpdating(true);
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, cart_id: cartId, qty }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Keranjang gagal diperbarui.', 'error');
        return;
      }
      await refreshAuth();
      reload((n) => n + 1);
    } catch {
      showToast('Keranjang gagal diperbarui. Periksa koneksi.', 'error');
    } finally {
      setUpdating(false);
    }
  }

  const combinedSubtotal = storeGroups.reduce((acc, g) => acc + g.subtotal, 0);
  const totalWholesaleSavings = storeGroups.reduce((acc, g) => acc + g.wholesaleSavings, 0);
  const combinedShipping = storeGroups.reduce((acc, g) => {
    if (!g.subtotal) return acc;
    const chosenId = courierSelections[String(g.store_id)];
    const opt =
      g.shippingAnalysis?.options?.find((o) => o.id === chosenId) ||
      g.shippingAnalysis?.options?.[0];
    return acc + (opt?.cost || 0);
  }, 0);

  const matchedVoucher = claimedVouchers.find((v) => v.code === voucherCode.trim().toUpperCase());
  const estimatedDiscount = calculateDiscount(matchedVoucher, combinedSubtotal, combinedShipping);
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
        ? 'Simulasi QRIS Nusantara'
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
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Checkout gagal diproses.', 'error');
        reload((n) => n + 1);
        return;
      }
      setCheckoutSuccess(data);
      await refreshAuth();
      showToast('Pesanan berhasil dibuat.');
    } catch {
      showToast('Koneksi terputus. Periksa riwayat pesanan sebelum mencoba lagi.', 'error');
      reload((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  };

  if (checkoutSuccess) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3 text-[var(--brand-strong)]">
            <CheckCircle2 size={32} aria-hidden="true" className="shrink-0 mt-0.5" />
            <div>
              <h1 className="text-2xl font-bold text-[var(--text-primary)]">
                Pesanan Berhasil Dibuat
              </h1>
              <p className="text-sm text-[var(--text-secondary)] mt-0.5">
                Pantau status pembayaran dan tahapan pengiriman per toko di halaman Riwayat Pesanan.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {checkoutSuccess.orders.map((ord) => (
              <div
                key={ord.orderCode}
                className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-2 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[var(--brand-strong)]">
                    <span className="font-mono">{ord.orderCode}</span> · {ord.storeName}
                  </span>
                  <strong className="num-tabular">{formatRupiah(ord.grandTotal)}</strong>
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  Logistik: <strong className="text-[var(--text-primary)]">{ord.courierName}</strong> · Status Bayar:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatPaymentStatus(ord.paymentStatus)}
                  </strong>
                </div>

                {ord.cashAgentCode && (
                  <div className="p-4 rounded-xl bg-amber-100 dark:bg-amber-950/70 border border-amber-700/40 text-amber-950 dark:text-amber-100 space-y-2">
                    <div className="font-bold text-xs uppercase tracking-wide">
                      Kode Setor Tunai Agen Warung / BUMDes (8-Digit)
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-extrabold text-xl tracking-widest">
                        {ord.cashAgentCode}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!ord.cashAgentCode) return;
                          try {
                            await navigator.clipboard.writeText(ord.cashAgentCode);
                            showToast('Kode setor tunai disalin.');
                          } catch {
                            showToast('Salin kode secara manual.', 'info');
                          }
                        }}
                        className="min-h-[44px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Copy size={14} aria-hidden="true" /> Salin Kode
                      </button>
                    </div>
                    {demoMode && (
                      <p className="text-xs">
                        Mode demo aktif: uji pelunasan kode ini lewat{' '}
                        <Link href="/mitra" className="font-bold underline">
                          Loket Mitra Warung (/mitra)
                        </Link>
                        .
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {checkoutSuccess.whatsappNotifications?.length > 0 && (
            <div className="p-4 rounded-xl bg-[var(--brand-soft)] border border-emerald-700/25 space-y-2.5">
              <div className="font-bold text-xs text-[var(--brand-strong)]">
                Tautan notifikasi WhatsApp untuk penjual UMKM:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {checkoutSuccess.whatsappNotifications.map((wa) => (
                  <a
                    key={wa.orderCode}
                    href={wa.waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs font-bold hover:border-emerald-700"
                  >
                    <span className="truncate">Kirim WA ke {wa.storeName}</span>
                    <ExternalLink size={15} aria-hidden="true" className="text-[var(--brand-strong)] shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/orders"
              className="flex-1 min-h-[48px] inline-flex items-center justify-center rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm"
            >
              Lacak Riwayat Pesanan
            </Link>
            <Link
              href="/"
              className="min-h-[48px] inline-flex items-center justify-center px-5 rounded-xl border border-[var(--border-strong)] font-bold text-sm hover:bg-[var(--bg-subtle)]"
            >
              Lanjut Belanja
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="market-width py-6 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
          <ShoppingCart size={24} aria-hidden="true" className="text-[var(--brand-strong)]" />
          <span>Keranjang & Checkout Multi-Toko</span>
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
          Transaksi menggunakan simulasi saldo, pembayaran, dan logistik lokal.
        </p>
      </div>

      {loading ? (
        <div role="status" className="surface-card rounded-2xl p-12 text-center text-sm font-semibold text-[var(--text-secondary)]">
          Memuat isi keranjang belanja...
        </div>
      ) : cartError ? (
        <div role="alert" className="surface-card rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-red-700 dark:text-red-300">{cartError}</p>
          <button
            type="button"
            onClick={() => reload((n) => n + 1)}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold"
          >
            Coba muat ulang
          </button>
        </div>
      ) : storeGroups.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center space-y-3">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-muted)]">
            <ShoppingCart size={28} aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold">Keranjang belanja masih kosong</h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Pilih produk UMKM daerah dari katalog utama untuk mulai menghitung ongkir dan harga grosir.
          </p>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm"
          >
            Jelajahi Katalog UMKM
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Address & Store Groups */}
          <div className="lg:col-span-8 space-y-5">
            <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-2">
              <label
                htmlFor="checkout-address"
                className="flex items-center gap-1.5 text-xs font-bold text-[var(--brand-strong)]"
              >
                <MapPin size={15} aria-hidden="true" />
                <span>
                  Alamat tujuan pengiriman ({user?.kabupaten}, {user?.province})
                </span>
              </label>
              <input
                id="checkout-address"
                type="text"
                required
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="Masukkan alamat lengkap penerima"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm"
              />
            </div>

            {storeGroups.map((group) => {
              const ship = group.shippingAnalysis;
              const selectedOptId = courierSelections[String(group.store_id)];

              return (
                <section
                  key={group.store_id}
                  className="surface-card rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                    <div>
                      <div className="font-bold text-sm flex flex-wrap items-center gap-2">
                        <Store size={16} aria-hidden="true" className="text-[var(--brand-strong)]" />
                        <span>{group.store_name}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded bg-[var(--brand-soft)] text-[var(--brand-strong)] font-bold">
                          {formatStoreBadge(group.store_badge)}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Asal: {group.store_kabupaten}, {group.store_province} · Hub: {group.store_hub_name}
                      </div>
                    </div>
                    <div className="text-xs font-bold text-[var(--text-secondary)] num-tabular">
                      Muatan: {ship.chargeableWeightKg} kg
                    </div>
                  </div>

                  <div className="space-y-3">
                    {group.items.map((item) => (
                      <div
                        key={item.cart_id}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <label className="grid h-11 w-8 shrink-0 place-items-center">
                            <input
                              id={`checkout-item-${item.cart_id}`}
                              name={`checkout-item-${item.cart_id}`}
                              type="checkbox"
                              aria-label={`Pilih ${item.title}`}
                              checked={item.selected}
                              disabled={submitting || updating}
                              onChange={() => void changeItem(item.cart_id, 'toggle_select')}
                              className="h-5 w-5 accent-emerald-700"
                            />
                          </label>
                          <div className="w-12 h-12 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] overflow-hidden grid place-items-center shrink-0">
                            {!liteMode && item.image_url ? (
                              <img
                                src={item.image_url}
                                className="w-12 h-12 object-cover"
                                width={48}
                                height={48}
                                alt=""
                              />
                            ) : (
                              <Package size={20} aria-hidden="true" className="text-[var(--text-muted)]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <Link
                              href={`/product/${item.product_id}`}
                              className="font-bold text-sm hover:text-[var(--brand-strong)] line-clamp-1"
                            >
                              {item.title}
                            </Link>
                            <div className="text-xs text-[var(--text-secondary)]">
                              Varian: {item.variant} ·{' '}
                              <span className="font-semibold text-[#92400e] dark:text-amber-300">
                                {item.applied_tier}
                              </span>
                            </div>
                            <div className="text-xs font-extrabold text-[var(--brand-strong)] mt-0.5 num-tabular">
                              {formatRupiah(item.unit_price)} / pcs
                              {item.is_wholesale && (
                                <span className="ml-2 text-[#92400e] dark:text-amber-300">
                                  (Hemat {formatRupiah(item.savings_total)})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 ml-auto">
                          <button
                            type="button"
                            aria-label={`Kurangi jumlah ${item.title}`}
                            disabled={updating || submitting}
                            onClick={() => void changeItem(item.cart_id, 'update_qty', item.qty - 1)}
                            className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] font-bold"
                          >
                            -
                          </button>
                          <span className="w-8 text-center font-bold text-sm num-tabular">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Tambah jumlah ${item.title}`}
                            disabled={updating || submitting}
                            onClick={() => void changeItem(item.cart_id, 'update_qty', item.qty + 1)}
                            className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] font-bold"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus ${item.title} dari keranjang`}
                            disabled={updating || submitting}
                            onClick={() => void changeItem(item.cart_id, 'remove')}
                            className="grid h-11 w-11 place-items-center text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl"
                          >
                            <Trash2 size={17} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {ship.isCargoRecommended && (
                    <div className="p-3 rounded-xl bg-amber-100/70 dark:bg-amber-950/60 border border-amber-700/30 text-xs text-amber-950 dark:text-amber-100 flex items-start gap-2">
                      <AlertTriangle size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
                      <span className="font-semibold">{ship.cargoReason}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <Truck size={16} aria-hidden="true" className="text-[var(--brand-strong)]" />
                      <span>Pilih layanan pengiriman toko ini:</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {ship.options.map((opt) => {
                        const active = selectedOptId === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setCourierSelections({
                                ...courierSelections,
                                [String(group.store_id)]: opt.id,
                              })
                            }
                            className={`min-h-[64px] p-3.5 rounded-xl border text-left text-xs transition-colors ${
                              active
                                ? 'border-emerald-700 bg-[var(--brand-soft)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-emerald-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-700 text-white">
                                {opt.badge}
                              </span>
                              <span className="font-extrabold text-[var(--brand-strong)] num-tabular">
                                {formatRupiah(opt.cost)}
                              </span>
                            </div>
                            <div className="font-bold mt-1.5 flex items-center gap-1.5">
                              {opt.category === 'Ojek_Desa' && (
                                <Bike size={14} aria-hidden="true" className="text-[var(--brand-strong)]" />
                              )}
                              <span>{opt.name}</span>
                            </div>
                            <div className="text-xs text-[var(--text-secondary)]">{opt.eta}</div>
                            {opt.driverName && (
                              <div className="text-xs font-semibold text-[var(--brand-strong)]">
                                Kurir: {opt.driverName}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          {/* Right: Payment, Voucher & Summary (sticky only on desktop lg+) */}
          <div className="lg:col-span-4 lg:sticky lg:top-28">
            <div className="surface-card rounded-2xl p-5 space-y-4">
              <h2 className="font-display font-bold text-lg">Pembayaran & Ringkasan</h2>

              <div className="space-y-2 text-xs">
                {[
                  {
                    id: 'NusaPay',
                    label: `Dompet NusaPay (${formatRupiah(user?.nusapay_balance || 0)})`,
                    desc: 'Langsung terverifikasi dari saldo akun',
                    icon: Wallet,
                  },
                  {
                    id: 'TUNAI_AGEN',
                    label: 'Bayar Tunai di Agen Warung / BUMDes',
                    desc: 'Terbitkan kode 8-digit untuk dibayar tunai di loket mitra',
                    icon: Banknote,
                  },
                  {
                    id: 'QRIS',
                    label: 'QRIS Nusantara (Simulasi)',
                    desc: demoMode
                      ? 'Simulasi demo: otomatis lunas saat konfirmasi'
                      : 'Pesanan masuk status Menunggu Pembayaran hingga diverifikasi',
                    icon: QrCode,
                  },
                  {
                    id: 'VA_BANK',
                    label: 'Virtual Account Bank Daerah / Nasional',
                    desc: demoMode
                      ? 'Simulasi demo: otomatis lunas saat konfirmasi'
                      : 'Pesanan masuk status Menunggu Pembayaran hingga diverifikasi',
                    icon: Building2,
                  },
                  {
                    id: 'COD',
                    label: 'Bayar di Tempat (COD)',
                    desc: codUnavailable
                      ? 'Tidak tersedia untuk salah satu produk terpilih.'
                      : 'Bayar tunai langsung ke kurir saat paket tiba',
                    icon: Truck,
                  },
                ].map((pm) => {
                  const Icon = pm.icon;
                  const active = paymentMethod === pm.id;
                  const disabled = pm.id === 'COD' && codUnavailable;
                  return (
                    <button
                      key={pm.id}
                      disabled={disabled}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`w-full min-h-[56px] p-3 rounded-xl border text-left flex items-start gap-2.5 transition-colors disabled:opacity-45 ${
                        active
                          ? 'border-emerald-700 bg-[var(--brand-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-emerald-700'
                      }`}
                    >
                      <Icon size={17} aria-hidden="true" className="text-[var(--brand-strong)] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-xs">{pm.label}</div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{pm.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {paymentMethod === 'QRIS' && (
                <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-dashed border-[var(--border-strong)] text-xs space-y-1">
                  <div className="font-bold text-[var(--text-primary)]">
                    Pratinjau Simulasi QRIS Lokal
                  </div>
                  <p className="text-[var(--text-secondary)]">
                    Prototipe ini tidak terhubung ke gerbang QRIS produksi. Tagihan simulasi:{' '}
                    <strong className="num-tabular text-[var(--text-primary)]">
                      {formatRupiah(grandTotal)}
                    </strong>
                    .
                  </p>
                </div>
              )}

              {paymentMethod === 'VA_BANK' && (
                <div>
                  <label htmlFor="va-bank-select" className="block text-xs font-bold mb-1">
                    Pilih bank Virtual Account
                  </label>
                  <select
                    id="va-bank-select"
                    value={selectedBankVa}
                    onChange={(e) => setSelectedBankVa(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-xs font-semibold"
                  >
                    <option>BRI Virtual Account (Briva)</option>
                    <option>BPD Bank Pembangunan Daerah</option>
                    <option>BSI Syariah Virtual Account</option>
                    <option>Mandiri / BNI / BCA Virtual Account</option>
                  </select>
                </div>
              )}

              {/* Voucher & Koin */}
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                <label
                  htmlFor="checkout-voucher"
                  className="flex items-center gap-1.5 text-xs font-bold"
                >
                  <Ticket size={15} aria-hidden="true" className="text-[var(--brand-strong)]" />
                  <span>Kode voucher promo</span>
                </label>
                <input
                  id="checkout-voucher"
                  type="text"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                  placeholder="Contoh: ONGKIRNUSA"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-xs font-mono font-bold uppercase"
                />
                {invalidVoucher && (
                  <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-300">
                    Klaim voucher dahulu dan penuhi minimum belanja, atau kosongkan kode.
                  </p>
                )}
                {claimedVouchers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {claimedVouchers
                      .filter((v) => !v.is_used && v.quota > 0)
                      .map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setVoucherCode(v.code)}
                          className="min-h-[36px] px-2.5 rounded-lg bg-[var(--brand-soft)] text-[var(--brand-strong)] text-xs font-mono font-bold border border-emerald-700/25"
                        >
                          {v.code}
                        </button>
                      ))}
                  </div>
                )}

                <label className="flex min-h-[44px] items-center justify-between p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs">
                  <span className="flex items-center gap-2 font-bold">
                    <Coins size={16} aria-hidden="true" className="text-[#b45309] dark:text-amber-400" />
                    <span className="num-tabular">
                      Tukar Koin Nusa ({(user?.nusa_coins || 0).toLocaleString('id-ID')})
                    </span>
                  </span>
                  <input
                    id="checkout-use-coins"
                    name="useCoins"
                    type="checkbox"
                    checked={useCoins}
                    onChange={(e) => setUseCoins(e.target.checked)}
                    className="accent-emerald-700 w-5 h-5"
                  />
                </label>
              </div>

              {/* Price Breakdown */}
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2 text-xs num-tabular">
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">
                    Subtotal produk ({storeGroups.length} toko)
                  </span>
                  <span className="font-bold">{formatRupiah(combinedSubtotal)}</span>
                </div>
                {totalWholesaleSavings > 0 && (
                  <div className="flex justify-between text-[#92400e] dark:text-amber-300 font-bold">
                    <span>Penghematan grosir</span>
                    <span>-{formatRupiah(totalWholesaleSavings)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">Total ongkos kirim</span>
                  <span className="font-bold">{formatRupiah(combinedShipping)}</span>
                </div>
                {estimatedDiscount > 0 && (
                  <div className="flex justify-between text-[var(--brand-strong)] font-bold">
                    <span>Diskon voucher ({voucherCode})</span>
                    <span>-{formatRupiah(estimatedDiscount)}</span>
                  </div>
                )}
                {coinsDiscount > 0 && (
                  <div className="flex justify-between text-[#92400e] dark:text-amber-300 font-bold">
                    <span>Potongan Koin Nusa</span>
                    <span>-{formatRupiah(coinsDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2.5 border-t border-[var(--border-subtle)] text-base font-extrabold">
                  <span>Total tagihan</span>
                  <span className="text-[var(--brand-strong)]">{formatRupiah(grandTotal)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleCheckout()}
                disabled={
                  submitting ||
                  updating ||
                  (codUnavailable && paymentMethod === 'COD') ||
                  !combinedSubtotal ||
                  invalidVoucher ||
                  !shippingAddress.trim()
                }
                className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-600 dark:disabled:text-slate-400 text-white font-bold text-sm transition-colors num-tabular"
              >
                {submitting
                  ? 'Memproses transaksi...'
                  : paymentMethod === 'TUNAI_AGEN'
                  ? 'Terbitkan Kode Setor Tunai 8-Digit'
                  : `Bayar Sekarang · ${formatRupiah(grandTotal)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
