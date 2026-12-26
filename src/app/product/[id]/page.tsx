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
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatRating, formatRupiah } from '@/lib/format';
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
  const [activeTab, setActiveTab] = useState<'story' | 'reviews' | 'qna'>('story');
  const [questionInput, setQuestionInput] = useState('');

  const [attempt, retry] = useState(0);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function loadDetail() {
      setLoading(true);
      setMissing(false);
      setData(null);
      try {
        if (!Number.isSafeInteger(productId) || productId < 1) return setMissing(true);
        const res = await fetch('/api/products/' + productId, { signal: controller.signal });
        if (res.status === 404) return setMissing(true);
        if (!res.ok) throw new Error('product');
        const json = await res.json();
        setData(json);
        setSelectedVariant(json.product.variants[0] || 'Standar');
        setQty(1);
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
    setShippingAnalysis(null);
    fetch('/api/shipping', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: productId, qty }),
    })
      .then(r => r.json())
      .then(d => setShippingAnalysis(d.analysis))
      .catch(() => { if (!controller.signal.aborted) showToast('Estimasi pengiriman belum tersedia.', 'info'); });
    return () => controller.abort();
  }, [data, productId, qty, user?.kabupaten, showToast]);

  if (loading) return <p role="status" className="p-10 text-center">Memuat produk…</p>;
  if (!data?.product) {
    return <div className="p-10 text-center space-y-4">
      <h1 className="text-xl font-bold">{missing ? 'Produk tidak ditemukan' : 'Produk gagal dimuat'}</h1>
      {!missing && <button onClick={() => retry(n => n + 1)}>Coba lagi</button>}
      <Link href="/" className="block underline">Kembali ke katalog</Link>
    </div>;
  }

  const p = data.product;
  const available = p.is_preorder ? Math.min(p.preorder_quota, p.stock) : p.stock;
  const pricing = resolveUnitPrice(p.price, p.wholesale_tiers_json, qty);
  const isWished = wishlistIds.includes(p.id);

  const handleBuyNow = async () => {
    if (await addToCart(p.id, qty, selectedVariant)) router.push('/checkout');
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionInput.trim()) return;
    const res = await fetch(`/api/products/${p.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'ask', question: questionInput }),
    });
    if (res.ok) {
      setQuestionInput('');
      showToast('Pertanyaan terkirim & dijawab toko!');
      retry(n => n + 1);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
      >
        <ArrowLeft className="w-4 h-4" /> Kembali ke Beranda Super-App
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Left Visual & Official Certification Card */}
        <div className="lg:col-span-5 space-y-4">
          <div
            className={`rounded-3xl h-80 sm:h-96 bg-gradient-to-br ${p.image_gradient} flex items-center justify-center relative overflow-hidden shadow-lg`}
          >
            {p.image_url && !liteMode ? (
              <img width={410} height={410} src={p.image_url} alt={p.title} className="w-full h-full object-cover" />
            ) : (
              <span className="text-9xl drop-shadow-xl">{p.image_emoji}</span>
            )}
            <div className="absolute top-4 left-4 flex flex-wrap gap-1.5">
              <span className="px-3 py-1 rounded-full bg-black/50 backdrop-blur text-white text-xs font-extrabold">
                📍 {p.kabupaten}, {p.province}
              </span>
              {Boolean(p.is_preorder) && (
                <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-black">
                  🌱 Mode Pre-Order Panen/Kriya
                </span>
              )}
            </div>
          </div>

          {/* Official "Asli Daerah" Verification Certificate Box (Pillar 4) */}
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 space-y-2">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-black text-sm">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>Sertifikasi & Jaminan &ldquo;Asli Daerah&rdquo;</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 font-medium">
              {p.authenticity_claim}
            </p>
            {p.cert_number && (
              <div className="text-[11px] bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 space-y-0.5">
                <div>
                  <strong>Nomor Sertifikat:</strong>{' '}
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {p.cert_number}
                  </span>
                </div>
                <div>
                  <strong>Lembaga Verifikator:</strong> {p.cert_authority}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center/Right Product Configuration, Multi-Tier Wholesale & Hyper-Local Shipping */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-md bg-emerald-600 text-white font-black">
                {p.store_badge?.replace('_', ' ')}
              </span>
              <span className="flex items-center gap-1 font-bold">
                <Star className="w-4 h-4 text-amber-400 fill-amber-400" /> {formatRating(p.rating)} (
                {p.review_count} ulasan)
              </span>
              <span className="text-slate-400">•</span>
              <span className="text-slate-600 dark:text-slate-400 font-semibold">
                Terjual {p.sold_count.toLocaleString('id-ID')}
              </span>
              <span className="text-slate-400">•</span>
              <span className="text-slate-600 dark:text-slate-400 font-semibold">
                Stok Real-Time (Sinkron POS): <strong>{p.stock}</strong>
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-black leading-snug">{p.title}</h1>

            {/* Dynamic Live Price Box */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border dark:border-slate-700">
              <div className="flex items-baseline gap-3 flex-wrap">
                <span className="text-2xl sm:text-3xl font-black text-emerald-700 dark:text-emerald-400">
                  {formatRupiah(pricing.unitPrice)}
                </span>
                <span className="text-xs font-bold text-slate-500">/ pcs</span>
                {p.original_price > pricing.unitPrice && (
                  <span className="text-sm text-slate-400 line-through">
                    {formatRupiah(p.original_price)}
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black">
                  {pricing.appliedTier}
                </span>
              </div>
              {pricing.isWholesale && (
                <div className="text-xs font-bold text-emerald-600 mt-1">
                  🎉 Harga Grosir Aktif! Kamu hemat{' '}
                  {formatRupiah(pricing.savingsPerUnit * qty)} untuk pembelian {qty} pcs.
                </div>
              )}
            </div>

            {/* Multi-Tier Wholesale Pricing Table (Pillar 1) */}
            {p.wholesale_tiers?.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-amber-500" />
                  <span>Tabel Harga Eceran & Grosir Bertingkat (Klik untuk Terapkan Kuantitas):</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setQty(1)}
                    className={`p-2.5 rounded-xl border text-left text-xs transition ${
                      !pricing.isWholesale
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="text-[10px] text-slate-500 font-bold">Satuan (1+ pcs)</div>
                    <div className="font-black text-sm">{formatRupiah(p.price)}</div>
                  </button>
                  {p.wholesale_tiers.map((tier: any) => {
                    const active = pricing.unitPrice === tier.price;
                    return (
                      <button
                        key={tier.minQty}
                        type="button"
                        disabled={tier.minQty > available} onClick={() => setQty(tier.minQty)}
                        className={`p-2.5 rounded-xl border text-left text-xs transition ${
                          active
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60 ring-2 ring-amber-400/40'
                            : 'border-slate-200 dark:border-slate-700 hover:border-amber-400'
                        }`}
                      >
                        <div className="text-[10px] text-amber-700 dark:text-amber-300 font-extrabold truncate">
                          {tier.label}
                        </div>
                        <div className="font-black text-sm text-emerald-700 dark:text-emerald-400">
                          {formatRupiah(tier.price)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Pre-Order Harvest / Production Banner */}
            {Boolean(p.is_preorder) && (
              <div className="p-3.5 rounded-2xl bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 flex items-start gap-3 text-xs">
                <CalendarClock className="w-5 h-5 text-purple-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold text-purple-900 dark:text-purple-200">
                    Mode Pre-Order Panen / Produksi Langsung ({p.harvest_date || `${p.preorder_days} Hari`})
                  </div>
                  <div className="text-purple-700 dark:text-purple-300 mt-0.5">
                    Sisa Kuota Batch Panen/Tenun: <strong>{available} slot</strong>.
                    Dana aman di Escrow NusaRaya hingga produk selesai dipanen & dikirim.
                  </div>
                </div>
              </div>
            )}

            {/* Variants & Quantity Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-extrabold mb-1.5">Pilih Varian / Kemasan:</label>
                <div className="flex flex-wrap gap-1.5">
                  {p.variants.map((v: string) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        selectedVariant === v
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'border-slate-200 dark:border-slate-700 hover:border-emerald-500'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5">
                  Jumlah Pesanan (Subtotal: {formatRupiah(pricing.unitPrice * qty)}):
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQty(Math.max(1, qty - 1))}
                    className="w-9 h-9 rounded-xl border font-black text-base hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={1}
                    aria-label="Jumlah produk" max={available}
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, Math.min(available, Math.floor(Number(e.target.value)) || 1)))}
                    className="w-20 text-center py-2 rounded-xl border font-extrabold text-sm dark:bg-slate-800 dark:border-slate-700"
                  />
                  <button
                    type="button"
                    disabled={qty >= available} onClick={() => setQty(Math.min(available, qty + 1))}
                    className="w-9 h-9 rounded-xl border font-black text-base hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                disabled={qty > available} onClick={() => addToCart(p.id, qty, selectedVariant)}
                className="flex-1 min-w-[170px] py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md transition"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>+ Masukkan Keranjang</span>
              </button>
              <button
                disabled={qty > available} onClick={handleBuyNow}
                className="flex-1 min-w-[170px] py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-sm shadow-md transition"
              >
                Beli & Checkout Sekarang
              </button>
              <button
                onClick={() => openStoreChat(p.store_id, p.store_name)}
                className="py-3 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500 font-bold text-xs flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4 text-emerald-600" /> Chat UMKM
              </button>
              <button
                onClick={() => toggleWishlist(p.id)}
                className={`py-3 px-3.5 rounded-xl border font-bold text-xs ${
                  isWished ? 'bg-rose-50 border-rose-300 text-rose-600' : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                <Heart className="w-4 h-4" fill={isWished ? 'currentColor' : 'none'} />
              </button>
            </div>
          </div>

          {/* Smart Hyper-Local & Volumetric Cargo Shipping Simulator (Pillar 2) */}
          {shippingAnalysis && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-extrabold text-sm flex items-center gap-2">
                  <Truck className="w-4 h-4 text-emerald-600" />
                  <span>
                    Simulasi Logistik Hiper-Lokal & Kargo ({p.kabupaten} →{' '}
                    {user?.kabupaten || 'Kab. Sleman'})
                  </span>
                </h3>
                <span className="text-[11px] font-bold text-slate-500">
                  Berat Tagih: {shippingAnalysis.chargeableWeightKg} kg (Aktual{' '}
                  {(shippingAnalysis.actualWeightGram / 1000).toFixed(1)} kg | Volumetrik{' '}
                  {(shippingAnalysis.volumetricWeightGram / 1000).toFixed(1)} kg)
                </span>
              </div>

              {shippingAnalysis.isCargoRecommended && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span className="font-semibold">{shippingAnalysis.cargoReason}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {shippingAnalysis.options.map((opt: any) => (
                  <div
                    key={opt.id}
                    className={`p-3 rounded-xl border ${
                      opt.isRecommended
                        ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/40'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-black px-2 py-0.5 rounded bg-emerald-600 text-white">
                        {opt.badge}
                      </span>
                      <div className="text-right">
                        {opt.originalCost && (
                          <span className="text-[10px] text-slate-400 line-through mr-1">
                            {formatRupiah(opt.originalCost)}
                          </span>
                        )}
                        <span className="font-black text-emerald-700 dark:text-emerald-400">
                          {formatRupiah(opt.cost)}
                        </span>
                      </div>
                    </div>
                    <div className="font-extrabold mt-1.5 flex items-center gap-1">
                      {opt.category === 'Ojek_Desa' && <Bike className="w-3.5 h-3.5 text-emerald-600" />}
                      <span>{opt.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{opt.eta}</div>
                    {opt.driverName && (
                      <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                        🛵 {opt.driverName}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Store Profile Strip */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="text-3xl">{p.store_emoji}</div>
              <div>
                <div className="font-extrabold text-sm">{p.store_name}</div>
                <div className="text-xs text-slate-500">
                  {p.kabupaten}, {p.province} • Titik Konsolidasi: {p.hub_name}
                </div>
              </div>
            </div>
            <button
              onClick={() => openStoreChat(p.store_id, p.store_name)}
              className="px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold"
            >
              Tanya Penjual
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Tabs: Cerita Daerah, Ulasan, & Diskusi Tanya Jawab */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex gap-2 border-b dark:border-slate-800 pb-3 text-xs font-extrabold">
          <button
            onClick={() => setActiveTab('story')}
            className={`px-4 py-2 rounded-xl ${
              activeTab === 'story' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
            }`}
          >
            📖 Deskripsi & Cerita Asal Daerah
          </button>
          <button
            onClick={() => setActiveTab('reviews')}
            className={`px-4 py-2 rounded-xl ${
              activeTab === 'reviews' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
            }`}
          >
            ⭐ Ulasan Pembeli ({data.reviews?.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('qna')}
            className={`px-4 py-2 rounded-xl ${
              activeTab === 'qna' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
            }`}
          >
            💬 Diskusi Produk ({data.discussions?.length || 0})
          </button>
        </div>

        {activeTab === 'story' && (
          <div className="space-y-4 text-sm leading-relaxed">
            <p className="whitespace-pre-line text-slate-700 dark:text-slate-300">{p.description}</p>
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
              <div className="font-extrabold text-amber-900 dark:text-amber-300 mb-1">
                🌾 Dampak Sosial & Asal-Usul Daerah ({p.kabupaten}, {p.province})
              </div>
              <p className="text-xs text-amber-950 dark:text-amber-200">{p.story_origin}</p>
            </div>
          </div>
        )}

        {activeTab === 'reviews' && (
          <div className="space-y-3">
            {data.reviews?.length === 0 && (
              <p className="text-xs text-slate-500">Belum ada ulasan untuk produk ini.</p>
            )}
            {data.reviews?.map((rev: any) => (
              <div key={rev.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border dark:border-slate-700 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold">
                    {rev.user_name} ({rev.user_city})
                  </span>
                  <span className="text-amber-500 font-black">{'⭐'.repeat(rev.rating)}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{rev.comment}</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'qna' && (
          <div className="space-y-4">
            <form onSubmit={handleAskQuestion} className="flex gap-2">
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Tanyakan ketersediaan grosir, jadwal PO panen, atau pengiriman ke kotamu..."
                className="flex-1 px-4 py-2.5 rounded-xl border text-xs dark:bg-slate-800 dark:border-slate-700"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> Kirim Diskusi
              </button>
            </form>

            <div className="space-y-3">
              {data.discussions?.map((d: any) => (
                <div key={d.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border dark:border-slate-700 text-xs space-y-2">
                  <div>
                    <span className="font-extrabold text-slate-800 dark:text-slate-200">
                      {d.user_name}:
                    </span>{' '}
                    <span>{d.question}</span>
                  </div>
                  {d.answer && (
                    <div className="pl-3 border-l-2 border-emerald-500 text-emerald-800 dark:text-emerald-300">
                      <strong>Balasan {d.answered_by}:</strong> {d.answer}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
