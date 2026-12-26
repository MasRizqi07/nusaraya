'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Camera,
  Calculator,
  Package,
  TrendingUp,
  MessageSquare,
  ExternalLink,
  CheckCircle2,
  Plus,
  Send,
} from 'lucide-react';
import { nextOrderStep, stepLabels, type OrderStep } from '@/lib/order-flow';
import { resolveUnitPrice } from '@/lib/pricing';
import { useApp } from '@/context/AppContext';
import { CULTURAL_CATEGORIES, formatRupiah } from '@/lib/format';

interface SellerOrder {
  id: number;
  order_status: OrderStep | 'MENUNGGU_BAYAR';
  order_code: string;
  buyer_name: string;
  courier_name: string;
  grand_total: number;
  payment_status: string;
}

export default function SellerCenterPage() {
  const { refreshAuth, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<'ai_product' | 'pos' | 'orders_wa' | 'financing'>(
    'ai_product'
  );

  // POS & Store Data
  const [posData, setPosData] = useState<any | null>(null);
  const [processing, setProcessing] = useState(false);
  const [posCart, setPosCart] = useState<{ product_id: number; title: string; price: number; tiers: string; qty: number }[]>([]);
  const [posCustomer, setPosCustomer] = useState('Pelanggan Toko Fisik (Walk-in)');
  const [posPayment, setPosPayment] = useState('TUNAI');
  const [cashReceived, setCashReceived] = useState(200000);
  const [lastPosReceipt, setLastPosReceipt] = useState<any | null>(null);
  const [expenseForm, setExpenseForm] = useState({
    entry_type: 'OUT',
    category: 'Bahan Baku & Kemasan UMKM',
    amount: 75000,
    note: '',
  });

  // Seller Orders & WhatsApp Outbox
  const [loadFailed, setLoadFailed] = useState(false);
  const [updatingOrder, setUpdatingOrder] = useState<number | null>(null);
  const [sellerOrders, setSellerOrders] = useState<SellerOrder[]>([]);
  const [waLogs, setWaLogs] = useState<any[]>([]);

  // NusaModal Credit Scoring & Loans
  const [finData, setFinData] = useState<any | null>(null);
  const [loanAmount, setLoanAmount] = useState(5000000);
  const [loanTenor, setLoanTenor] = useState(3);
  const [loanScheme, setLoanScheme] = useState(
    'Talangan Panen & Produksi 0% (Subsidi BUMDes 30 Hari)'
  );

  // AI Copywriting & Photo Enhancer Studio State
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rawImagePreview, setRawImagePreview] = useState<string | null>(null);
  const [enhancedImageWebp, setEnhancedImageWebp] = useState<string | null>(null);
  const [aiKeywords, setAiKeywords] = useState('kopi arabika sangrai kayu bakar madu hutan');
  const [aiLoading, setAiLoading] = useState(false);

  const [newProd, setNewProd] = useState({
    title: '',
    cultural_tag: 'Rempah_Bumi',
    price: 65000,
    original_price: 82000,
    stock: 45,
    weight_gram: 500,
    length_cm: 20,
    width_cm: 15,
    height_cm: 10,
    is_preorder: false,
    preorder_days: 5,
    harvest_date: 'Panen Kebun: Minggu Depan',
    preorder_quota: 30,
    authenticity_claim: '',
    description: '',
    story_origin: '',
    wholesale_tiers: [
      { minQty: 5, price: 58000, label: 'Grosir Warung (5+)' },
      { minQty: 15, price: 52500, label: 'Grosir Agen (15+)' },
    ],
  });

  const loadAllSellerData = async () => {
    setLoadFailed(false);
    try {
      const [pos, orders, wa, financing] = await Promise.all(
        ['/api/pos', '/api/orders?scope=seller', '/api/notifications/whatsapp', '/api/financing']
          .map(async path => {
            const res = await fetch(path, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
            if (!res.ok) throw new Error();
            return res.json();
          })
      );
      setPosData(pos);
      setSellerOrders(orders.orders);
      setWaLogs(wa.logs);
      setFinData(financing);
    } catch {
      setLoadFailed(true);
    }
  };

  useEffect(() => {
    loadAllSellerData();
  }, []);

  // Generate sample cluttered UMKM raw photo on Canvas so user can test Photo Enhancer in 1 click!
  const generateSampleRawPhoto = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 360;
    const ctx = canvas.getContext('2d')!;
    // Messy dull brownish/grayish table background
    ctx.fillStyle = '#8b7e74';
    ctx.fillRect(0, 0, 480, 360);
    for (let i = 0; i < 35; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#7b6f66' : '#96887d';
      ctx.fillRect((i * 47) % 460, (i * 31) % 340, 36, 22);
    }
    // Draw product package in the center
    ctx.fillStyle = '#065f46';
    ctx.beginPath();
    ctx.roundRect(150, 65, 180, 230, 22);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(170, 120, 140, 75);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRODUK UMKM', 240, 152);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('ASLI DAERAH', 240, 175);
    setRawImagePreview(canvas.toDataURL('image/png'));
    setEnhancedImageWebp(null);
    showToast('Foto mentah UMKM (background berantakan) siap dijernihkan!', 'info');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRawImagePreview(String(reader.result));
      setEnhancedImageWebp(null);
    };
    reader.readAsDataURL(file);
  };

  // Real HTML5 Canvas Pixel Background Remover & Studio Contrast Enhancer -> Compressed WebP!
  const runPhotoStudioEnhancer = () => {
    if (!rawImagePreview) {
      generateSampleRawPhoto();
      return;
    }
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current || document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 360;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, 480, 360);

      const imgData = ctx.getImageData(0, 0, 480, 360);
      const d = imgData.data;
      // Sample corner pixel as background reference
      const bgR = d[0];
      const bgG = d[1];
      const bgB = d[2];

      // Clean warm studio backdrop gradient + contrast boost on foreground product
      for (let i = 0; i < d.length; i += 4) {
        const dist =
          Math.abs(d[i] - bgR) + Math.abs(d[i + 1] - bgG) + Math.abs(d[i + 2] - bgB);
        if (dist < 85) {
          // Replace messy background with clean Studio Cream-White
          d[i] = 248;
          d[i + 1] = 250;
          d[i + 2] = 246;
        } else {
          // Enhance clarity & brightness of product pixels (+12% contrast boost)
          d[i] = Math.min(255, Math.round((d[i] - 128) * 1.15 + 136));
          d[i + 1] = Math.min(255, Math.round((d[i + 1] - 128) * 1.15 + 136));
          d[i + 2] = Math.min(255, Math.round((d[i + 2] - 128) * 1.15 + 136));
        }
      }
      ctx.putImageData(imgData, 0, 0);

      // Stamp clean Nusantara Authenticity Studio Seal
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.roundRect(14, 14, 175, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('✓ STUDIO ASLI UMKM WEBP', 24, 33);

      const webpDataUrl = canvas.toDataURL('image/webp', 0.82);
      setEnhancedImageWebp(webpDataUrl);
      showToast('Background berantakan dihapus & foto dikompresi ke WebP Studio!');
    };
    img.src = rawImagePreview;
  };

  const handleGenerateAiCopy = async () => {
    setAiLoading(true);
    const origin = posData?.store
      ? `${posData.store.kabupaten}, ${posData.store.province}`
      : 'Kab. Aceh Tengah, Aceh';
    const res = await fetch('/api/ai-umkm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        keywords: aiKeywords,
        origin,
        cultural_tag: newProd.cultural_tag,
        base_price: newProd.price,
        is_preorder: newProd.is_preorder,
      }),
    });
    const data = await res.json();
    setAiLoading(false);
    if (res.ok && data.generated) {
      setNewProd((prev) => ({
        ...prev,
        title: data.generated.title,
        description: data.generated.description,
        story_origin: data.generated.story_origin,
        authenticity_claim: data.generated.authenticity_claim,
        original_price: data.generated.recommended_original_price,
        wholesale_tiers: data.generated.wholesale_tiers,
      }));
      showToast('AI Copywriting & 3-Tier Harga Grosir otomatis terisi!');
    }
  };

  const handlePublishProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...newProd,
        image_url: enhancedImageWebp || rawImagePreview || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Gagal menyimpan produk', 'error');
      return;
    }
    showToast('Produk UMKM baru berhasil tayang di Marketplace & Kasir POS!');
    loadAllSellerData();
  };

  // POS Helpers
  const addToPosCart = (prod: any) => {
    setPosCart((prev) => {
      const existing = prev.find((i) => i.product_id === prod.id);
      if (existing) {
        return prev.map((i) =>
          i.product_id === prod.id ? { ...i, qty: Math.min(prod.stock, i.qty + 1) } : i
        );
      }
      return [...prev, { product_id: prod.id, title: prod.title, price: prod.price, tiers: prod.wholesale_tiers_json, qty: 1 }];
    });
  };

  const pricedItems = posCart.map(item => ({
    ...item,
    price: resolveUnitPrice(item.price, item.tiers, item.qty).unitPrice,
  }));
  const posTotal = pricedItems.reduce((acc, i) => acc + i.price * i.qty, 0);

  const handlePosCheckout = async () => {
    if (processing) return;
    setProcessing(true);
    try {
      const res = await fetch('/api/pos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'checkout_pos',
          items: posCart.map(({ product_id, qty }) => ({ product_id, qty })),
          expected_total: posTotal,
          customer_name: posCustomer,
          payment_method: posPayment,
          cash_received: posPayment === 'TUNAI' ? cashReceived : posTotal,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Transaksi POS gagal', 'error');
        return;
      }
      setLastPosReceipt(data.receipt);
      setPosCart([]);
      loadAllSellerData();
      showToast('Transaksi POS sukses! Stok Marketplace otomatis tersinkronisasi.');
    } catch { showToast('Periksa riwayat kasir sebelum mencoba lagi.', 'error'); }
    finally { setProcessing(false); }
  };

  const handleRecordCashflow = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/pos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'record_cashflow', ...expenseForm }),
    });
    if (res.ok) {
      setExpenseForm({ ...expenseForm, note: '' });
      loadAllSellerData();
      showToast('Catatan Buku Kas UMKM tersimpan!');
    }
  };

  const handleAdvanceSellerOrder = async (orderId: number, target: OrderStep) => {
    if (updatingOrder !== null) return;
    setUpdatingOrder(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'advance_status', target_status: target }),
      });
      const data = await res.json();
      if (res.ok) showToast(`Status pesanan kini ${stepLabels[target].toLowerCase()}.`);
      else showToast(data.error || 'Pesanan gagal diperbarui.', 'error');
      await loadAllSellerData();
    } catch {
      showToast('Periksa koneksi dan muat ulang untuk melihat status terbaru.', 'error');
    } finally {
      setUpdatingOrder(null);
    }
  };

  const handleTestWaGateway = async () => {
    const res = await fetch('/api/notifications/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        store_id: posData?.store?.id || 1,
        recipient_phone: posData?.store?.phone_wa || '081360004512',
        recipient_name: posData?.store?.name || 'UMKM Daerah',
      }),
    });
    if (res.ok) {
      loadAllSellerData();
      showToast('Notifikasi Uji WhatsApp Business berhasil dikirim ke Outbox!');
    }
  };

  const handleApplyLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/financing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: loanAmount,
        tenor_months: loanTenor,
        scheme_name: loanScheme,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Gagal mencairkan modal', 'error');
      return;
    }
    await refreshAuth();
    loadAllSellerData();
    showToast(`Dana Modal ${formatRupiah(loanAmount)} langsung cair ke Saldo NusaPay!`);
  };

  if (loadFailed) {
    return (
      <div className="text-center py-12 space-y-4">
        <p role="alert">Data toko gagal dimuat. Periksa koneksi dan coba lagi.</p>
        <button onClick={loadAllSellerData} className="rounded-xl px-4 py-3 bg-emerald-800 text-white">Coba lagi</button>
      </div>
    );
  }
  if (!posData) return <p role="status" className="text-center py-12">Memuat toko…</p>;
  const storeInfo = posData.store;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-6">
      {/* Seller Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-900 via-teal-800 to-slate-900 text-white p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
        <div>
          <span className="px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
            SELLER CENTER & PEMBERDAYAAN UMKM DAERAH
          </span>
          <h1 className="text-xl sm:text-2xl font-black mt-1">
            {storeInfo?.avatar_emoji || '🏪'} {storeInfo?.name || 'Koperasi UMKM Daerah'}
          </h1>
          <p className="text-xs text-emerald-200">
            📍 {storeInfo?.kabupaten}, {storeInfo?.province} • Hub Konsolidasi: {storeInfo?.hub_name} • WA Aktif:{' '}
            {storeInfo?.phone_wa}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center bg-white/10 p-3 rounded-2xl backdrop-blur text-xs">
          <div>
            <div className="text-emerald-200 text-[10px]">Laba Bersih Kas</div>
            <div className="font-black text-sm">
              {formatRupiah(posData?.summary?.netProfit || 0)}
            </div>
          </div>
          <div className="border-x border-white/15 px-3">
            <div className="text-emerald-200 text-[10px]">Transaksi POS</div>
            <div className="font-black text-sm">{storeInfo?.pos_sales_count || 0} Struk</div>
          </div>
          <div>
            <div className="text-emerald-200 text-[10px]">Skor Kredit UMKM</div>
            <div className="font-black text-sm text-amber-300">
              {finData?.scoring?.score ?? '—'} / 850
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2" role="group" aria-label="Menu penjual">
        {([
          { id: 'ai_product', label: 'Studio produk' },
          { id: 'pos', label: 'Kasir dan buku kas' },
          { id: 'orders_wa', label: `Pesanan dan WhatsApp (${sellerOrders.length})` },
          { id: 'financing', label: 'NusaModal' },
        ] as const).map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            aria-pressed={activeTab === t.id}
            className={`px-2 py-3 min-h-12 rounded-xl text-sm font-bold border ${
              activeTab === t.id
                ? 'bg-emerald-800 border-emerald-800 text-white'
                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 hover:border-emerald-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: AI COPYWRITING & PHOTO ENHANCER STUDIO */}
      {activeTab === 'ai_product' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: AI Photo Studio */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl border p-5 space-y-4">
            <div className="flex items-center gap-2 font-black text-base">
              <Camera className="w-5 h-5 text-emerald-600" />
              <span>AI Photo Enhancer & Hapus Background</span>
            </div>
            <p className="text-xs text-slate-500">
              Jernihkan foto produk HP yang gelap/berantakan menjadi foto studio bersih berformat{' '}
              <strong>WebP hemat kuota</strong> hanya dengan 1 klik!
            </p>

            <div className="flex flex-wrap gap-2">
              <label className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold cursor-pointer">
                📷 Pilih Foto dari HP/PC
                <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </label>
              <button
                type="button"
                onClick={generateSampleRawPhoto}
                className="px-3.5 py-2 rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 text-xs font-bold"
              >
                🖼️ Muat Sampel Foto Mentah UMKM
              </button>
            </div>

            <canvas ref={canvasRef} className="hidden" />

            <div className="grid grid-cols-2 gap-3 text-center text-[11px]">
              <div className="p-2 rounded-2xl border bg-slate-50 dark:bg-slate-800">
                <div className="font-bold mb-1 text-slate-500">Sebelum (Foto Mentah)</div>
                {rawImagePreview ? (
                  <img src={rawImagePreview} alt="Raw" className="w-full h-36 object-cover rounded-xl" />
                ) : (
                  <div className="h-36 flex items-center justify-center text-slate-400">
                    Belum ada foto
                  </div>
                )}
              </div>
              <div className="p-2 rounded-2xl border border-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/30">
                <div className="font-bold mb-1 text-emerald-700 dark:text-emerald-300">
                  Sesudah (Studio WebP)
                </div>
                {enhancedImageWebp ? (
                  <img
                    src={enhancedImageWebp}
                    alt="Enhanced"
                    className="w-full h-36 object-cover rounded-xl"
                  />
                ) : (
                  <div className="h-36 flex items-center justify-center text-slate-400">
                    Klik tombol jernihkan
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={runPhotoStudioEnhancer}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs shadow flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>Hapus Background Berantakan & Jernihkan Foto</span>
            </button>
          </div>

          {/* Right: AI Copywriting + Multi-Tier Wholesale & PO Panen Form */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border p-5 space-y-4">
            <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 space-y-2.5">
              <div className="font-black text-sm text-purple-900 dark:text-purple-200 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-purple-600" />
                <span>AI Copywriting & Penentu Harga Grosir Otomatis</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={aiKeywords}
                  onChange={(e) => setAiKeywords(e.target.value)}
                  placeholder="Ketik 2-4 kata kunci sederhana (misal: tenun ikat pewarna akar mengkudu)"
                  className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border text-xs bg-white dark:bg-slate-900 dark:border-slate-700"
                />
                <button
                  type="button"
                  onClick={handleGenerateAiCopy}
                  disabled={aiLoading}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black"
                >
                  {aiLoading ? 'Menulis...' : '✨ Buatkan Judul, Cerita & Grosir'}
                </button>
              </div>
            </div>

            <form onSubmit={handlePublishProduct} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Judul Produk Marketplace</label>
                <input
                  type="text"
                  required
                  value={newProd.title}
                  onChange={(e) => setNewProd({ ...newProd, title: e.target.value })}
                  placeholder="Klik tombol AI di atas atau ketik judul produk..."
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">Kategori Budaya</label>
                  <select
                    value={newProd.cultural_tag}
                    onChange={(e) => setNewProd({ ...newProd, cultural_tag: e.target.value })}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                  >
                    {CULTURAL_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Harga Eceran (Rp)</label>
                  <input
                    type="number"
                    required
                    value={newProd.price}
                    onChange={(e) => setNewProd({ ...newProd, price: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Stok Awal (Sinkron POS)</label>
                  <input
                    type="number"
                    required
                    value={newProd.stock}
                    onChange={(e) => setNewProd({ ...newProd, stock: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Berat (Gram)</label>
                  <input
                    type="number"
                    required
                    value={newProd.weight_gram}
                    onChange={(e) =>
                      setNewProd({ ...newProd, weight_gram: Number(e.target.value) })
                    }
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                  />
                </div>
              </div>

              {/* Pre-Order Panen / Produksi Toggle */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border dark:border-slate-700 space-y-2">
                <label className="flex items-center gap-2 font-extrabold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newProd.is_preorder}
                    onChange={(e) => setNewProd({ ...newProd, is_preorder: e.target.checked })}
                    className="accent-emerald-600 w-4 h-4"
                  />
                  <span>🌱 Aktifkan Mode &ldquo;Pre-Order (PO) Panen / Produksi Kriya&rdquo;</span>
                </label>
                {newProd.is_preorder && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <input
                      type="text"
                      value={newProd.harvest_date}
                      onChange={(e) => setNewProd({ ...newProd, harvest_date: e.target.value })}
                      placeholder="Jadwal Panen / Selesai Produksi"
                      className="p-2 rounded-xl border dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      value={newProd.preorder_quota}
                      onChange={(e) =>
                        setNewProd({ ...newProd, preorder_quota: Number(e.target.value) })
                      }
                      placeholder="Kuota Batch PO"
                      className="p-2 rounded-xl border dark:bg-slate-900"
                    />
                  </div>
                )}
              </div>

              {/* Multi-Tier Wholesale Preview */}
              <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                <div className="font-extrabold text-amber-900 dark:text-amber-200 mb-1.5">
                  📦 Harga Grosir Bertingkat (Otomatis untuk Pembeli Partai & Mitra Warung):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {newProd.wholesale_tiers.map((t, i) => (
                    <div key={i} className="p-2 rounded-xl bg-white dark:bg-slate-900 border">
                      <div className="text-[10px] font-bold text-slate-500">{t.label}</div>
                      <div className="font-black text-emerald-700 dark:text-emerald-400">
                        Min {t.minQty} pcs → {formatRupiah(t.price)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Deskripsi & Narasi Budaya Produk</label>
                <textarea
                  rows={4}
                  required
                  value={newProd.description}
                  onChange={(e) => setNewProd({ ...newProd, description: e.target.value })}
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow"
              >
                Tayangkan Produk ke Marketplace & Kasir POS Sekarang
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: KASIR POS FISIK & BUKU KAS SINKRON STOK */}
      {activeTab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-black text-base flex items-center gap-2">
                <Calculator className="w-5 h-5 text-emerald-600" />
                <span>Layar Kasir Toko Fisik (Klik Produk — Stok Sinkron Otomatis)</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {posData?.products?.map((prod: any) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => addToPosCart(prod)}
                  disabled={prod.stock <= 0}
                  className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500 text-left flex items-center justify-between gap-2 transition"
                >
                  <div>
                    <div className="text-xl">{prod.image_emoji}</div>
                    <div className="font-bold text-xs line-clamp-1 mt-1">{prod.title}</div>
                    <div className="font-black text-xs text-emerald-700 dark:text-emerald-400">
                      {formatRupiah(prod.price)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[11px] font-black">
                      Stok: {prod.stock}
                    </span>
                    <div className="text-[10px] text-emerald-600 font-bold mt-1 flex items-center justify-end">
                      <Plus className="w-3 h-3" /> Tambah
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Buku Kas & Laba Rugi UMKM */}
            <div className="pt-4 border-t dark:border-slate-800 space-y-3">
              <h3 className="font-extrabold text-sm">📒 Pencatatan Kas & Pengeluaran Harian UMKM</h3>
              <form onSubmit={handleRecordCashflow} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                <select
                  value={expenseForm.entry_type}
                  onChange={(e) => setExpenseForm({ ...expenseForm, entry_type: e.target.value })}
                  className="p-2 rounded-xl border dark:bg-slate-800"
                >
                  <option value="OUT">Pengeluaran (-)</option>
                  <option value="IN">Pemasukan (+)</option>
                </select>
                <input
                  type="number"
                  value={expenseForm.amount}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, amount: Number(e.target.value) })
                  }
                  placeholder="Nominal Rp"
                  className="p-2 rounded-xl border dark:bg-slate-800"
                />
                <input
                  type="text"
                  required
                  value={expenseForm.note}
                  onChange={(e) => setExpenseForm({ ...expenseForm, note: e.target.value })}
                  placeholder="Keterangan (misal: Beli kemasan)"
                  className="p-2 rounded-xl border dark:bg-slate-800"
                />
                <button
                  type="submit"
                  className="py-2 px-3 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white font-bold"
                >
                  Catat Kas
                </button>
              </form>

              <div className="max-h-48 overflow-y-auto space-y-1.5 text-xs">
                {posData?.ledger?.map((l: any) => (
                  <div
                    key={l.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-bold">{l.category}</span> —{' '}
                      <span className="text-slate-500">{l.note}</span>
                    </div>
                    <span
                      className={`font-black ${
                        l.entry_type === 'IN' ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {l.entry_type === 'IN' ? '+' : '-'}
                      {formatRupiah(l.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: POS Checkout & Thermal Receipt */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl border p-5 space-y-4">
            <h3 className="font-black text-base">Struk Kasir POS Aktif</h3>
            {posCart.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 border border-dashed rounded-2xl">
                Klik produk di sebelah kiri untuk melayani pembeli langsung di toko fisik/warung.
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                {pricedItems.map((it) => (
                  <div key={it.product_id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <div>
                      <div className="font-bold">{it.title}</div>
                      <div className="text-slate-500">
                        {it.qty} x {formatRupiah(it.price)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold">{formatRupiah(it.qty * it.price)}</span>
                      <button
                        onClick={() =>
                          setPosCart((prev) => prev.filter((x) => x.product_id !== it.product_id))
                        }
                        className="text-rose-500 font-bold"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2.5 text-xs pt-2 border-t dark:border-slate-800">
              <input
                type="text"
                value={posCustomer}
                onChange={(e) => setPosCustomer(e.target.value)}
                placeholder="Nama Pelanggan Fisik"
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={posPayment}
                  onChange={(e) => setPosPayment(e.target.value)}
                  className="p-2.5 rounded-xl border dark:bg-slate-800 font-bold"
                >
                  <option value="TUNAI">Uang Tunai</option>
                  <option value="QRIS_TOKO">QRIS Toko Fisik</option>
                </select>
                <input
                  type="number"
                  disabled={posPayment !== 'TUNAI'} value={cashReceived}
                  onChange={(e) => setCashReceived(Number(e.target.value))}
                  placeholder="Uang Diterima"
                  className="p-2.5 rounded-xl border dark:bg-slate-800 font-bold"
                />
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 space-y-1">
                <div className="flex justify-between font-bold">
                  <span>Total Belanja POS:</span>
                  <span>{formatRupiah(posTotal)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 dark:text-emerald-300 font-black">
                  <span>Kembalian Tunai:</span>
                  <span>{formatRupiah(posPayment === 'TUNAI' ? Math.max(0, cashReceived - posTotal) : 0)}</span>
                </div>
              </div>

              <button
                onClick={handlePosCheckout}
                disabled={processing || posCart.length === 0 || (posPayment === 'TUNAI' && cashReceived < posTotal)}
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white font-black"
              >
                Selesaikan Kasir POS & Sinkronkan Stok Online
              </button>
            </div>

            {lastPosReceipt && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-dashed text-xs font-mono space-y-1">
                <div className="font-black text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> STRUK CETAK: {lastPosReceipt.receiptCode}
                </div>
                <div>Pelanggan: {lastPosReceipt.customerName}</div>
                <div>Total: {formatRupiah(lastPosReceipt.totalAmount)}</div>
                <div>Kembalian: {formatRupiah(lastPosReceipt.changeAmount)}</div>
                <div className="text-[10px] text-slate-500 pt-1">
                  Stok di Marketplace Online otomatis telah dipotong!
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PESANAN MASUK & WHATSAPP BUSINESS GATEWAY */}
      {activeTab === 'orders_wa' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border p-5 space-y-3">
            <h2 className="font-black text-base flex items-center gap-2">
              <Package className="w-5 h-5 text-emerald-600" />
              <span>Pesanan Marketplace Masuk ke Toko Ini</span>
            </h2>
            {sellerOrders.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada pesanan masuk.</p>
            ) : (
              sellerOrders.map((o) => {
                const target = nextOrderStep(o.order_status);
                return (
                  <div key={o.id} className="p-4 rounded-2xl border dark:border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-emerald-700 dark:text-emerald-400">
                        {o.order_code} — {o.buyer_name}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                        {o.order_status === 'MENUNGGU_BAYAR' ? 'Menunggu pembayaran' : stepLabels[o.order_status]}
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      Kurir: <strong>{o.courier_name}</strong> • Total:{' '}
                      <strong>{formatRupiah(o.grand_total)}</strong> ({o.payment_status})
                    </div>
                    {target === 'SELESAI' ? (
                      <p>Menunggu konfirmasi penerimaan dari pembeli.</p>
                    ) : target && o.payment_status !== 'WAITING_AGENT_CASH' ? (
                      <button
                        disabled={updatingOrder !== null}
                        onClick={() => handleAdvanceSellerOrder(o.id, target)}
                        className="px-4 py-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold disabled:opacity-60"
                      >
                        {updatingOrder === o.id ? 'Menyimpan…' : `Tandai ${stepLabels[target].toLowerCase()}`}
                      </button>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl border p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-black text-sm flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-600" />
                <span>Log Notifikasi WhatsApp Business Penjual</span>
              </h2>
              <button
                onClick={handleTestWaGateway}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1"
              >
                <Send className="w-3 h-3" /> Uji Kirim WA
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Pedagang daerah otomatis menerima rincian pesanan baru langsung ke WhatsApp tanpa takut terlewat!
            </p>
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {waLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                    <span>WA → +{log.recipient_phone}</span>
                    <span>{log.event_type}</span>
                  </div>
                  <p className="whitespace-pre-line text-[11px] text-slate-700 dark:text-slate-200 line-clamp-4">
                    {log.message}
                  </p>
                  <a
                    href={log.wa_me_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 underline"
                  >
                    Buka di WhatsApp <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: NUSAMODAL UMKM CREDIT SCORING & KUR DAERAH */}
      {activeTab === 'financing' && finData && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-3xl border p-6 space-y-4">
            <div className="flex items-center gap-2 font-black text-base">
              <TrendingUp className="w-5 h-5 text-emerald-600" />
              <span>Scoring Kredit Internal UMKM (NusaModal & KUR Daerah)</span>
            </div>

            <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-900 to-teal-950 text-white flex items-center justify-between">
              <div>
                <div className="text-xs text-emerald-200">Skor Kelayakan Usaha Real-Time</div>
                <div className="text-4xl font-black text-amber-300 mt-1">
                  {finData.scoring.score}{' '}
                  <span className="text-sm font-bold text-white">/ 850</span>
                </div>
                <div className="text-xs font-bold mt-1">{finData.scoring.tierLabel}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-emerald-200">Sisa Limit Talangan Aktif</div>
                <div className="text-lg font-black">
                  {formatRupiah(finData.scoring.availableLimit)}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              {finData.scoring.breakdown.map((b: any) => (
                <div key={b.label}>
                  <div className="flex justify-between font-bold mb-1">
                    <span>{b.label}</span>
                    <span>
                      +{b.points} / {b.max} poin
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${Math.min(100, (b.points / b.max) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-3xl border p-6 space-y-4">
            <h3 className="font-black text-base">Ajukan Pencairan Talangan Modal / KUR Mikro</h3>
            <form onSubmit={handleApplyLoan} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Pilih Skema Pembiayaan Produktif</label>
                <select
                  value={loanScheme}
                  onChange={(e) => setLoanScheme(e.target.value)}
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 font-bold"
                >
                  <option>Talangan Panen & Produksi 0% (Subsidi BUMDes 30 Hari)</option>
                  <option>Modal Kerja Bahan Baku Kriya/UMKM (Margin Mikro 0.5%/bln)</option>
                  <option>Rujukan KUR Mikro BPD Bank Pembangunan Daerah</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Nominal Pencairan (Rp)</label>
                  <input
                    type="number"
                    min={500000}
                    step={500000}
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Tenor (Bulan)</label>
                  <select
                    value={loanTenor}
                    onChange={(e) => setLoanTenor(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 font-bold"
                  >
                    <option value={1}>1 Bulan (Pasca Panen)</option>
                    <option value={3}>3 Bulan</option>
                    <option value={6}>6 Bulan</option>
                    <option value={12}>12 Bulan (KUR Mikro)</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-sm shadow"
              >
                Cairkan {formatRupiah(loanAmount)} ke Saldo NusaPay Instan
              </button>
            </form>

            {finData.loans?.length > 0 && (
              <div className="pt-3 border-t dark:border-slate-800 space-y-2 text-xs">
                <div className="font-extrabold">Riwayat Fasilitas Modal Aktif:</div>
                {finData.loans.map((ln: any) => (
                  <div
                    key={ln.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold">{ln.scheme_name}</div>
                      <div className="text-[11px] text-slate-500">
                        Cicilan: {formatRupiah(ln.monthly_installment)}/bln ({ln.tenor_months} bln)
                      </div>
                    </div>
                    <span className="font-black text-emerald-600">
                      {formatRupiah(ln.principal_amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
