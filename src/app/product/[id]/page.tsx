'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ShieldCheck,
  ShoppingCart,
  Star,
  Truck,
  Bike,
  CalendarClock,
  MessageCircle,
  Heart,
  Send,
  Package,
  AlertTriangle,
  MapPin,
  Store,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatRating, formatRupiah, formatStoreBadge } from '@/lib/format';
import { resolveUnitPrice } from '@/lib/pricing';

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const productId = Number(params?.id);

  const {
    liteMode,
    user,
    wishlistIds,
    addToCart,
    toggleWishlist,
    openStoreChat,
    showToast,
  } = useApp();

  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedVariant, setSelectedVariant] = useState('Standar');
  const [qty, setQty] = useState(1);
  const [shippingAnalysis, setShippingAnalysis] = useState<any | null>(null);
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingError, setShippingError] = useState('');
  const [activeTab, setActiveTab] = useState<'story' | 'reviews' | 'qna'>('story');
  const [questionInput, setQuestionInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [buying, setBuying] = useState(false);
  const [asking, setAsking] = useState(false);

  const [attempt, retry] = useState(0);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadDetail() {
      setLoading(true);
      setMissing(false);
      setData(null);
      try {
        if (!Number.isSafeInteger(productId) || productId < 1) {
          setMissing(true);
          return;
        }
        const res = await fetch('/api/products/' + productId, { signal: controller.signal });
        if (res.status === 404) {
          setMissing(true);
          return;
        }
        if (!res.ok) throw new Error('product');
        const json = await res.json();
        setData(json);
        setSelectedVariant(json.product.variants?.[0] || 'Standar');
        const initAvail = json.product.is_preorder
          ? Math.min(json.product.preorder_quota, json.product.stock)
          : json.product.stock;
        setQty(initAvail > 0 ? 1 : 0);
      } catch {
        if (!controller.signal.aborted) setData(null);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadDetail();
    return () => controller.abort();
  }, [productId, attempt]);

  useEffect(() => {
    if (!data?.product || data.product.id !== productId) return;
    const controller = new AbortController();
    setShippingLoading(true);
    setShippingError('');
    fetch('/api/shipping', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: productId, qty: Math.max(1, qty) }),
    })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Simulasi ongkir tidak tersedia.');
        return d;
      })
      .then((d) => setShippingAnalysis(d.analysis))
      .catch((err) => {
        if (!controller.signal.aborted) {
          setShippingError(err instanceof Error ? err.message : 'Simulasi ongkir gagal dimuat.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setShippingLoading(false);
      });
    return () => controller.abort();
  }, [data, productId, qty, user?.kabupaten]);

  if (loading) {
    return (
      <div className="market-width py-12 text-center" role="status">
        <p className="text-sm font-semibold text-[var(--text-secondary)]">Memuat detail produk...</p>
      </div>
    );
  }

  if (!data?.product) {
    return (
      <div className="market-width py-12">
        <div className="surface-card max-w-md mx-auto rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-xl font-bold">
            {missing ? 'Produk tidak ditemukan' : 'Produk gagal dimuat'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {missing
              ? 'Produk mungkin sudah dihapus atau tautan tidak valid.'
              : 'Periksa koneksi internet Anda lalu coba muat ulang.'}
          </p>
          <div className="flex justify-center gap-3">
            {!missing && (
              <button
                type="button"
                onClick={() => retry((n) => n + 1)}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold"
              >
                Coba lagi
              </button>
            )}
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center px-4 rounded-xl border border-[var(--border-subtle)] text-sm font-bold"
            >
              Kembali ke katalog
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const p = data.product;
  const available = p.is_preorder ? Math.min(p.preorder_quota, p.stock) : p.stock;
  const outOfStock = available < 1;
  const effectiveQty = outOfStock ? 1 : Math.max(1, Math.min(available, qty));
  const pricing = resolveUnitPrice(p.price, p.wholesale_tiers_json, effectiveQty);
  const isWished = wishlistIds.includes(p.id);

  const handleAddToCart = async () => {
    if (adding || buying || outOfStock) return;
    setAdding(true);
    try {
      await addToCart(p.id, effectiveQty, selectedVariant);
    } finally {
      setAdding(false);
    }
  };

  const handleBuyNow = async () => {
    if (adding || buying || outOfStock) return;
    setBuying(true);
    try {
      if (await addToCart(p.id, effectiveQty, selectedVariant)) {
        router.push('/checkout');
      }
    } finally {
      setBuying(false);
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (asking || !questionInput.trim()) return;
    setAsking(true);
    try {
      const res = await fetch(`/api/products/${p.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ask', question: questionInput }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || 'Masuk terlebih dahulu untuk mengirim pertanyaan.', 'error');
        return;
      }
      setQuestionInput('');
      showToast('Pertanyaan terkirim. Balasan simulasi telah ditambahkan.');
      const refreshed = await fetch(`/api/products/${p.id}`);
      if (refreshed.ok) {
        const refreshedJson = await refreshed.json().catch(() => null);
        if (refreshedJson?.product) {
          setData(refreshedJson);
        }
      }
    } catch {
      showToast('Gagal mengirim pertanyaan. Periksa koneksi Anda.', 'error');
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="market-width py-6 space-y-8">
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center gap-2 text-sm font-bold text-[var(--brand-strong)] hover:underline"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        <span>Kembali ke Katalog Utama</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Left Visual & Certification Card */}
        <div className="lg:col-span-5 space-y-4">
          <div className="surface-card rounded-2xl aspect-square flex items-center justify-center relative overflow-hidden bg-[var(--bg-subtle)]">
            {p.image_url && !liteMode ? (
              <img
                fetchPriority="high"
                width={600}
                height={600}
                src={p.image_url}
                alt={p.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-[var(--text-muted)]">
                <Package size={44} aria-hidden="true" />
                <span className="text-sm font-semibold">Foto disembunyikan (Mode Hemat Data)</span>
              </div>
            )}
            <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0b1412]/85 text-white text-xs font-bold">
                <MapPin size={13} aria-hidden="true" />
                {p.kabupaten}, {p.province}
              </span>
              {Boolean(p.is_preorder) && (
                <span className="px-3 py-1 rounded-lg bg-amber-300 text-slate-950 text-xs font-bold">
                  Pre-Order Panen
                </span>
              )}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[var(--brand-soft)] border border-emerald-700/25 space-y-2.5">
            <div className="flex items-center gap-2 text-[var(--brand-strong)] font-bold text-sm">
              <ShieldCheck size={18} aria-hidden="true" className="shrink-0" />
              <span>Keterangan Keaslian Daerah</span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-primary)]">{p.authenticity_claim}</p>
            {p.cert_number && (
              <div className="text-xs bg-[var(--surface-card)] p-3 rounded-xl border border-[var(--border-subtle)] space-y-1">
                <div>
                  <strong>Nomor Registrasi:</strong>{' '}
                  <span className="font-mono font-bold text-[var(--brand-strong)]">
                    {p.cert_number}
                  </span>
                </div>
                <div>
                  <strong>Lembaga Pencatat:</strong> {p.cert_authority}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Product Config, Wholesale & Shipping */}
        <div className="lg:col-span-7 space-y-5">
          <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="px-2.5 py-0.5 rounded-md bg-emerald-700 text-white font-bold">
                {formatStoreBadge(p.store_badge)}
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-[var(--text-primary)] num-tabular">
                <Star size={14} aria-hidden="true" className="text-amber-500 fill-amber-500" />
                {formatRating(p.rating)} ({p.review_count} ulasan)
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold num-tabular">
                Terjual {p.sold_count.toLocaleString('id-ID')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold num-tabular">
                Stok tersinkron POS: <strong className="text-[var(--text-primary)]">{p.stock}</strong>
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold leading-snug">{p.title}</h1>

            <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-1.5">
              <div className="flex items-baseline gap-2.5 flex-wrap num-tabular">
                <span className="text-2xl sm:text-3xl font-extrabold text-[var(--brand-strong)]">
                  {formatRupiah(pricing.unitPrice)}
                </span>
                <span className="text-xs font-semibold text-[var(--text-secondary)]">/ pcs</span>
                {p.original_price > pricing.unitPrice && (
                  <del className="text-sm text-[var(--text-muted)]">
                    {formatRupiah(p.original_price)}
                  </del>
                )}
                <span className="px-2.5 py-0.5 rounded-md bg-amber-300 text-slate-950 text-xs font-bold">
                  {pricing.appliedTier}
                </span>
              </div>
              {pricing.isWholesale && (
                <p className="text-xs font-bold text-[var(--brand-strong)] num-tabular">
                  Harga grosir aktif. Anda hemat {formatRupiah(pricing.savingsPerUnit * effectiveQty)} untuk {effectiveQty} pcs.
                </p>
              )}
            </div>

            {p.wholesale_tiers?.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Package size={15} aria-hidden="true" className="text-[#b45309] dark:text-amber-400" />
                  <span>Harga eceran dan grosir bertingkat (klik untuk atur jumlah):</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={() => setQty(1)}
                    className={`min-h-[56px] p-2.5 rounded-xl border text-left text-xs transition-colors disabled:opacity-50 ${
                      !pricing.isWholesale
                        ? 'border-emerald-700 bg-[var(--brand-soft)]'
                        : 'border-[var(--border-subtle)] hover:border-emerald-700'
                    }`}
                  >
                    <div className="text-[11px] text-[var(--text-secondary)] font-semibold">Satuan (1+)</div>
                    <div className="font-extrabold text-sm num-tabular">{formatRupiah(p.price)}</div>
                  </button>
                  {p.wholesale_tiers.map((tier: { minQty: number; price: number; label: string }) => {
                    const active = pricing.unitPrice === tier.price;
                    return (
                      <button
                        key={tier.minQty}
                        type="button"
                        disabled={tier.minQty > available}
                        onClick={() => setQty(tier.minQty)}
                        className={`min-h-[56px] p-2.5 rounded-xl border text-left text-xs transition-colors disabled:opacity-50 ${
                          active
                            ? 'border-[#b45309] bg-amber-100/70 dark:bg-amber-950/50'
                            : 'border-[var(--border-subtle)] hover:border-[#b45309]'
                        }`}
                      >
                        <div className="text-[11px] text-[#92400e] dark:text-amber-300 font-bold truncate">
                          {tier.label}
                        </div>
                        <div className="font-extrabold text-sm text-[var(--brand-strong)] num-tabular">
                          {formatRupiah(tier.price)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {Boolean(p.is_preorder) && (
              <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-strong)] flex items-start gap-3 text-xs">
                <CalendarClock size={18} aria-hidden="true" className="text-[#b45309] dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">
                    Mode Pre-Order Panen / Produksi ({p.harvest_date || `${p.preorder_days} Hari`})
                  </div>
                  <div className="text-[var(--text-secondary)] mt-0.5">
                    Sisa kuota batch: <strong className="num-tabular">{available} slot</strong>. Dana ditahan hingga barang selesai dipanen dan diterima.
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <span className="block text-xs font-bold mb-2">Pilih varian kemasan</span>
                <div className="flex flex-wrap gap-2">
                  {p.variants.map((v: string) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={selectedVariant === v}
                      onClick={() => setSelectedVariant(v)}
                      className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border transition-colors ${
                        selectedVariant === v
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'border-[var(--border-subtle)] hover:border-emerald-700'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="product-qty" className="block text-xs font-bold mb-2 num-tabular">
                  Jumlah pesanan (Subtotal: {outOfStock ? 'Rp 0' : formatRupiah(pricing.unitPrice * effectiveQty)})
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Kurangi jumlah"
                    disabled={outOfStock || effectiveQty <= 1}
                    onClick={() => setQty(Math.max(1, effectiveQty - 1))}
                    className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--border-strong)] font-bold text-base hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                  >
                    -
                  </button>
                  <input
                    id="product-qty"
                    type="number"
                    min={outOfStock ? 0 : 1}
                    max={available}
                    disabled={outOfStock}
                    value={outOfStock ? 0 : effectiveQty}
                    onChange={(e) =>
                      setQty(
                        Math.max(
                          1,
                          Math.min(available, Math.floor(Number(e.target.value)) || 1)
                        )
                      )
                    }
                    className="w-20 min-h-[44px] text-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] font-bold text-sm num-tabular disabled:opacity-50"
                  />
                  <button
                    type="button"
                    aria-label="Tambah jumlah"
                    disabled={outOfStock || effectiveQty >= available}
                    onClick={() => setQty(Math.min(available, effectiveQty + 1))}
                    className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--border-strong)] font-bold text-base hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                disabled={outOfStock || adding || buying}
                onClick={() => void handleAddToCart()}
                className="flex-1 min-w-[175px] min-h-[48px] py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-600 dark:disabled:text-slate-400 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <ShoppingCart size={17} aria-hidden="true" />
                <span>
                  {outOfStock ? 'Stok Habis' : adding ? 'Menambahkan...' : 'Masukkan Keranjang'}
                </span>
              </button>
              <button
                type="button"
                disabled={outOfStock || adding || buying}
                onClick={() => void handleBuyNow()}
                className="flex-1 min-w-[175px] min-h-[48px] py-3 px-4 rounded-xl bg-[#b45309] hover:bg-[#92400e] disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-600 dark:disabled:text-slate-400 text-white font-bold text-sm transition-colors"
              >
                {outOfStock ? 'Tidak Tersedia' : buying ? 'Membuka Checkout...' : 'Beli & Checkout'}
              </button>
              <button
                type="button"
                onClick={() => openStoreChat(p.store_id, p.store_name)}
                className="min-h-[48px] px-4 rounded-xl border border-[var(--border-strong)] hover:border-emerald-700 font-bold text-xs inline-flex items-center gap-1.5"
              >
                <MessageCircle size={16} aria-hidden="true" className="text-[var(--brand-strong)]" />
                <span>Chat Toko</span>
              </button>
              <button
                type="button"
                aria-pressed={isWished}
                aria-label={isWished ? 'Hapus dari favorit' : 'Simpan ke favorit'}
                onClick={() => void toggleWishlist(p.id)}
                className={`grid h-12 w-12 place-items-center rounded-xl border transition-colors ${
                  isWished
                    ? 'bg-red-50 dark:bg-red-950/50 border-red-700/40 text-red-700 dark:text-red-300'
                    : 'border-[var(--border-strong)] hover:border-red-700'
                }`}
              >
                <Heart size={18} aria-hidden="true" fill={isWished ? 'currentColor' : 'none'} />
              </button>
            </div>
          </div>

          {/* Shipping Simulator with Loading & Error States */}
          <section className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <Truck size={18} aria-hidden="true" className="text-[var(--brand-strong)]" />
                <span>
                  Simulasi Pengiriman ({p.kabupaten} ke {user?.kabupaten || 'Kab. Sleman'})
                </span>
              </h2>
              {shippingAnalysis && (
                <span className="text-xs font-semibold text-[var(--text-secondary)] num-tabular">
                  Berat tagih: {shippingAnalysis.chargeableWeightKg} kg
                </span>
              )}
            </div>

            {shippingLoading ? (
              <div role="status" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="h-24 rounded-xl bg-[var(--bg-subtle)] motion-safe:animate-pulse" />
                <div className="h-24 rounded-xl bg-[var(--bg-subtle)] motion-safe:animate-pulse" />
              </div>
            ) : shippingError ? (
              <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-300">
                {shippingError}
              </p>
            ) : shippingAnalysis ? (
              <>
                {shippingAnalysis.isCargoRecommended && (
                  <div className="p-3 rounded-xl bg-amber-100/70 dark:bg-amber-950/60 border border-amber-700/30 text-xs text-amber-950 dark:text-amber-100 flex items-start gap-2">
                    <AlertTriangle size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
                    <span className="font-semibold">{shippingAnalysis.cargoReason}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {shippingAnalysis.options.map((opt: any) => (
                    <div
                      key={opt.id}
                      className={`p-3.5 rounded-xl border ${
                        opt.isRecommended
                          ? 'border-emerald-700 bg-[var(--brand-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-primary)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-700 text-white">
                          {opt.badge}
                        </span>
                        <div className="text-right num-tabular">
                          {opt.originalCost && (
                            <del className="text-[11px] text-[var(--text-muted)] mr-1.5">
                              {formatRupiah(opt.originalCost)}
                            </del>
                          )}
                          <span className="font-extrabold text-[var(--brand-strong)]">
                            {formatRupiah(opt.cost)}
                          </span>
                        </div>
                      </div>
                      <div className="font-bold mt-1.5 flex items-center gap-1.5">
                        {opt.category === 'Ojek_Desa' && (
                          <Bike size={14} aria-hidden="true" className="text-[var(--brand-strong)]" />
                        )}
                        <span>{opt.name}</span>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] mt-0.5">{opt.eta}</div>
                      {opt.driverName && (
                        <div className="text-xs font-semibold text-[var(--brand-strong)] mt-0.5">
                          Kurir: {opt.driverName}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : null}
          </section>

          {/* Store Profile Strip */}
          <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                <Store size={20} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm truncate">{p.store_name}</div>
                <div className="text-xs text-[var(--text-secondary)] truncate">
                  {p.kabupaten}, {p.province} · Hub: {p.hub_name}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openStoreChat(p.store_id, p.store_name)}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--brand-soft)] hover:bg-emerald-700 hover:text-white text-[var(--brand-strong)] text-xs font-bold transition-colors"
            >
              Tanya Penjual
            </button>
          </div>
        </div>
      </div>

      {/* Bottom ARIA Tabs */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div
          role="tablist"
          aria-label="Informasi detail produk"
          className="flex gap-2 overflow-x-auto no-scrollbar border-b border-[var(--border-subtle)] pb-3 text-xs font-bold"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'story'}
            onClick={() => setActiveTab('story')}
            className={`min-h-[44px] px-4 rounded-xl shrink-0 transition-colors ${
              activeTab === 'story'
                ? 'bg-emerald-700 text-white'
                : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
            }`}
          >
            Deskripsi & Cerita Daerah
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'reviews'}
            onClick={() => setActiveTab('reviews')}
            className={`min-h-[44px] px-4 rounded-xl shrink-0 transition-colors ${
              activeTab === 'reviews'
                ? 'bg-emerald-700 text-white'
                : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
            }`}
          >
            Ulasan Pembeli ({data.reviews?.length || 0})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'qna'}
            onClick={() => setActiveTab('qna')}
            className={`min-h-[44px] px-4 rounded-xl shrink-0 transition-colors ${
              activeTab === 'qna'
                ? 'bg-emerald-700 text-white'
                : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
            }`}
          >
            Diskusi Produk ({data.discussions?.length || 0})
          </button>
        </div>

        {activeTab === 'story' && (
          <div role="tabpanel" className="space-y-4 text-sm leading-relaxed max-w-[70ch]">
            <p className="whitespace-pre-line text-[var(--text-primary)]">{p.description}</p>
            <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-1">
              <h3 className="font-bold text-sm text-[var(--brand-strong)]">
                Asal-Usul Daerah ({p.kabupaten}, {p.province})
              </h3>
              <p className="text-sm text-[var(--text-secondary)]">{p.story_origin}</p>
            </div>
          </div>
        )}

        {activeTab === 'reviews' && (
          <div role="tabpanel" className="space-y-3">
            {!data.reviews?.length ? (
              <p className="py-6 text-sm text-[var(--text-secondary)]">
                Belum ada ulasan pembeli untuk produk ini. Ulasan dikirim setelah pesanan selesai di Riwayat Pesanan.
              </p>
            ) : (
              data.reviews.map((rev: any) => (
                <div
                  key={rev.id}
                  className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">
                      {rev.user_name} ({rev.user_city})
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#92400e] dark:text-amber-300 num-tabular">
                      <Star size={14} aria-hidden="true" className="fill-amber-500 text-amber-500" />
                      {rev.rating} / 5
                    </span>
                  </div>
                  {rev.comment && <p className="text-[var(--text-secondary)]">{rev.comment}</p>}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'qna' && (
          <div role="tabpanel" className="space-y-4">
            <form onSubmit={handleAskQuestion} className="flex flex-col sm:flex-row gap-2">
              <label htmlFor="product-qna-input" className="sr-only">
                Tulis pertanyaan tentang produk
              </label>
              <input
                id="product-qna-input"
                type="text"
                required
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Tanyakan stok grosir, jadwal panen, atau pengiriman ke kota Anda..."
                className="flex-1 min-h-[44px] px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm"
              />
              <button
                type="submit"
                disabled={asking || !questionInput.trim()}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Send size={15} aria-hidden="true" />
                <span>{asking ? 'Mengirim...' : 'Kirim Diskusi'}</span>
              </button>
            </form>

            {!data.discussions?.length ? (
              <p className="py-4 text-sm text-[var(--text-secondary)]">
                Belum ada diskusi pada produk ini. Ajukan pertanyaan pertama Anda di atas.
              </p>
            ) : (
              <div className="space-y-3">
                {data.discussions.map((d: any) => (
                  <div
                    key={d.id}
                    className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm space-y-2"
                  >
                    <div>
                      <span className="font-bold">{d.user_name}:</span> <span>{d.question}</span>
                    </div>
                    {d.answer && (
                      <div className="pl-3 border-l-2 border-emerald-700 text-[var(--text-secondary)]">
                        <strong className="text-[var(--brand-strong)]">Balasan {d.answered_by}:</strong>{' '}
                        {d.answer}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
