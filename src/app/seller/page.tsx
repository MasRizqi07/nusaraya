'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Calculator,
  Package,
  TrendingUp,
  MessageSquare,
  ExternalLink,
  CheckCircle2,
  Plus,
  Send,
  Wand2,
  Store,
  X,
  Upload,
  Image as ImageIcon,
} from 'lucide-react';
import { nextOrderStep, stepLabels, type OrderStep } from '@/lib/order-flow';
import { resolveUnitPrice } from '@/lib/pricing';
import { FINANCING_SCHEMES } from '@/lib/commerce-catalog';
import { useApp } from '@/context/AppContext';
import {
  CULTURAL_CATEGORIES,
  formatPaymentStatus,
  formatRupiah,
  formatWaEvent,
} from '@/lib/format';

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
  const { demoMode, refreshAuth, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<'ai_product' | 'pos' | 'orders_wa' | 'financing'>(
    'ai_product'
  );

  // POS & Store Data
  const [posData, setPosData] = useState<any | null>(null);
  const [processing, setProcessing] = useState(false);
  const [recordingCashflow, setRecordingCashflow] = useState(false);
  const [posCart, setPosCart] = useState<
    { product_id: number; title: string; price: number; tiers: string; qty: number }[]
  >([]);
  const [posCustomer, setPosCustomer] = useState('Pelanggan Toko Fisik');
  const [posPayment, setPosPayment] = useState<'TUNAI' | 'QRIS' | 'TRANSFER'>('TUNAI');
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
  const [testingWa, setTestingWa] = useState(false);
  const [sellerOrders, setSellerOrders] = useState<SellerOrder[]>([]);
  const [waLogs, setWaLogs] = useState<any[]>([]);

  // NusaModal Credit Scoring & Loans
  const [finData, setFinData] = useState<any | null>(null);
  const [loanAmount, setLoanAmount] = useState(5000000);
  const [loanTenor, setLoanTenor] = useState(3);
  const [loanSchemeId, setLoanSchemeId] = useState<'talangan_0' | 'kur_daerah' | 'modal_panen'>(
    'talangan_0'
  );
  const [applyingLoan, setApplyingLoan] = useState(false);

  // Studio Produk State
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rawImagePreview, setRawImagePreview] = useState<string | null>(null);
  const [enhancedImageWebp, setEnhancedImageWebp] = useState<string | null>(null);
  const [aiKeywords, setAiKeywords] = useState('kopi arabika sangrai kayu bakar madu hutan');
  const [aiLoading, setAiLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);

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
        ['/api/pos', '/api/orders?scope=seller', '/api/notifications/whatsapp', '/api/financing'].map(
          async (path) => {
            const res = await fetch(path, {
              cache: 'no-store',
              signal: AbortSignal.timeout(15000),
            });
            if (!res.ok) throw new Error(path);
            return res.json();
          }
        )
      );
      setPosData(pos);
      setSellerOrders(orders.orders || []);
      setWaLogs(wa.logs || []);
      setFinData(financing);
      if (financing?.scoring?.score < 780) {
        setLoanSchemeId(financing.scoring.score >= 700 ? 'kur_daerah' : 'modal_panen');
      }
    } catch {
      setLoadFailed(true);
    }
  };

  useEffect(() => {
    void loadAllSellerData();
  }, []);

  const generateSampleRawPhoto = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#8b7e74';
    ctx.fillRect(0, 0, 480, 360);
    for (let i = 0; i < 35; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#7b6f66' : '#96887d';
      ctx.fillRect((i * 47) % 460, (i * 31) % 340, 36, 22);
    }
    ctx.fillStyle = '#065f46';
    ctx.beginPath();
    ctx.roundRect(150, 65, 180, 230, 22);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(170, 120, 140, 75);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRODUK UMKM', 240, 152);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('ASLI DAERAH', 240, 175);
    setRawImagePreview(canvas.toDataURL('image/png'));
    setEnhancedImageWebp(null);
    showToast('Foto contoh siap dibersihkan latarnya.', 'info');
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
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, 480, 360);

      const imgData = ctx.getImageData(0, 0, 480, 360);
      const d = imgData.data;
      const bgR = d[0];
      const bgG = d[1];
      const bgB = d[2];

      for (let i = 0; i < d.length; i += 4) {
        const dist =
          Math.abs(d[i] - bgR) + Math.abs(d[i + 1] - bgG) + Math.abs(d[i + 2] - bgB);
        if (dist < 85) {
          d[i] = 250;
          d[i + 1] = 248;
          d[i + 2] = 244;
        } else {
          d[i] = Math.min(255, Math.round((d[i] - 128) * 1.12 + 134));
          d[i + 1] = Math.min(255, Math.round((d[i + 1] - 128) * 1.12 + 134));
          d[i + 2] = Math.min(255, Math.round((d[i + 2] - 128) * 1.12 + 134));
        }
      }
      ctx.putImageData(imgData, 0, 0);

      const webpDataUrl = canvas.toDataURL('image/webp', 0.82);
      setEnhancedImageWebp(webpDataUrl);
      showToast('Latar belakang dibersihkan dan foto dikonversi ke format WebP.');
    };
    img.src = rawImagePreview;
  };

  const handleGenerateAiCopy = async () => {
    if (aiLoading) return;
    setAiLoading(true);
    try {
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
          base_price: Math.max(1000, Math.round(Number(newProd.price) || 65000)),
          is_preorder: newProd.is_preorder,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.generated) {
        showToast(data.error || 'Gagal menyusun draf teks produk.', 'error');
        return;
      }
      setNewProd((prev) => ({
        ...prev,
        title: data.generated.title,
        description: data.generated.description,
        story_origin: data.generated.story_origin,
        authenticity_claim: data.generated.authenticity_claim,
        original_price: data.generated.recommended_original_price,
        wholesale_tiers: data.generated.wholesale_tiers,
      }));
      showToast('Draf judul, deskripsi, dan 3 tingkat harga grosir berhasil diisi.');
    } catch {
      showToast('Koneksi terputus saat menyusun draf produk.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handlePublishProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishing) return;
    setPublishing(true);
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newProd,
          image_url: enhancedImageWebp || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Gagal menyimpan produk baru.', 'error');
        return;
      }
      setNewProd((prev) => ({ ...prev, title: '', description: '' }));
      showToast('Produk baru berhasil tayang di katalog dan kasir POS.');
      await loadAllSellerData();
    } catch {
      showToast('Koneksi terputus saat menerbitkan produk.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const addToPosCart = (prod: any) => {
    setPosCart((prev) => {
      const existing = prev.find((i) => i.product_id === prod.id);
      if (existing) {
        return prev.map((i) =>
          i.product_id === prod.id ? { ...i, qty: Math.min(prod.stock, i.qty + 1) } : i
        );
      }
      return [
        ...prev,
        {
          product_id: prod.id,
          title: prod.title,
          price: prod.price,
          tiers: prod.wholesale_tiers_json,
          qty: 1,
        },
      ];
    });
  };

  const pricedItems = posCart.map((item) => ({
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
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Transaksi POS gagal diproses.', 'error');
        return;
      }
      setLastPosReceipt(data.receipt);
      setPosCart([]);
      await loadAllSellerData();
      showToast('Transaksi POS selesai. Stok marketplace otomatis tersinkron.');
    } catch {
      showToast('Periksa riwayat kasir sebelum mencoba lagi.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleRecordCashflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recordingCashflow) return;
    setRecordingCashflow(true);
    try {
      const res = await fetch('/api/pos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'record_cashflow', ...expenseForm }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Catatan buku kas gagal disimpan.', 'error');
        return;
      }
      setExpenseForm({ ...expenseForm, note: '' });
      await loadAllSellerData();
      showToast('Catatan buku kas UMKM tersimpan.');
    } catch {
      showToast('Koneksi terputus saat menyimpan catatan kas.', 'error');
    } finally {
      setRecordingCashflow(false);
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
      const data = await res.json().catch(() => ({}));
      if (res.ok) showToast(`Status pesanan kini ${stepLabels[target].toLowerCase()}.`);
      else showToast(data.error || 'Pesanan gagal diperbarui.', 'error');
      await loadAllSellerData();
    } catch {
      showToast('Periksa koneksi lalu muat ulang daftar pesanan.', 'error');
    } finally {
      setUpdatingOrder(null);
    }
  };

  const handleTestWaGateway = async () => {
    if (testingWa) return;
    setTestingWa(true);
    try {
      const res = await fetch('/api/notifications/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_code: 'TEST-WA-UMKM',
          event_type: 'MANUAL_WA_ALERT',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Gagal mengirim uji notifikasi WhatsApp.', 'error');
        return;
      }
      await loadAllSellerData();
      showToast('Notifikasi uji WhatsApp tercatat pada outbox toko.');
    } catch {
      showToast('Koneksi terputus saat menguji WhatsApp.', 'error');
    } finally {
      setTestingWa(false);
    }
  };

  const handleApplyLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (applyingLoan) return;
    setApplyingLoan(true);
    try {
      const res = await fetch('/api/financing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: loanAmount,
          tenor_months: loanTenor,
          scheme_id: loanSchemeId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Pengajuan pembiayaan gagal diproses.', 'error');
        return;
      }
      await refreshAuth();
      await loadAllSellerData();
      showToast(
        data.loan?.status === 'CAIR_AKTIF'
          ? `Simulasi pencairan ${formatRupiah(loanAmount)} masuk ke saldo NusaPay.`
          : `Pengajuan ${formatRupiah(loanAmount)} tercatat dengan status menunggu verifikasi.`
      );
    } catch {
      showToast('Koneksi terputus saat mengirim pengajuan modal.', 'error');
    } finally {
      setApplyingLoan(false);
    }
  };

  if (loadFailed) {
    return (
      <div className="market-width py-12">
        <div className="surface-card max-w-md mx-auto rounded-2xl p-8 text-center space-y-4">
          <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-300">
            Data toko gagal dimuat. Periksa koneksi internet Anda lalu coba lagi.
          </p>
          <button
            type="button"
            onClick={() => void loadAllSellerData()}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold"
          >
            Muat ulang toko
          </button>
        </div>
      </div>
    );
  }

  if (!posData) {
    return (
      <div className="market-width py-12 text-center" role="status">
        <p className="text-sm font-semibold text-[var(--text-secondary)]">
          Memuat ruang penjual UMKM...
        </p>
      </div>
    );
  }

  const storeInfo = posData.store;
  const activeScore = finData?.scoring?.score ?? 0;

  return (
    <div className="market-width py-6 space-y-6">
      {/* Editorial Workspace Header */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--brand-strong)]">
            <Store size={15} aria-hidden="true" />
            <span>Portal Penjual UMKM</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold">{storeInfo?.name || 'Toko UMKM Daerah'}</h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            {storeInfo?.kabupaten}, {storeInfo?.province} · Hub: {storeInfo?.hub_name} · WhatsApp:{' '}
            <span className="font-mono">{storeInfo?.phone_wa}</span>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left sm:text-right">
          <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-secondary)]">Laba Bersih Kas</div>
            <div className="font-extrabold text-base text-[var(--brand-strong)] num-tabular mt-0.5">
              {formatRupiah(posData?.summary?.netProfit || 0)}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-secondary)]">Transaksi POS</div>
            <div className="font-extrabold text-base num-tabular mt-0.5">
              {storeInfo?.pos_sales_count || 0} struk
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-secondary)]">Skor Kredit UMKM</div>
            <div className="font-extrabold text-base text-[#b45309] dark:text-amber-300 num-tabular mt-0.5">
              {finData?.scoring?.score ?? 0} / 850
            </div>
          </div>
        </div>
      </section>

      {/* Workspace Tabs */}
      <div
        role="tablist"
        aria-label="Menu operasional penjual"
        className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
      >
        {(
          [
            { id: 'ai_product', label: 'Studio Produk' },
            { id: 'pos', label: 'Kasir POS & Buku Kas' },
            { id: 'orders_wa', label: `Pesanan & WA (${sellerOrders.length})` },
            { id: 'financing', label: 'NusaModal UMKM' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => setActiveTab(t.id)}
            className={`min-h-[48px] px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-colors ${
              activeTab === t.id
                ? 'bg-emerald-700 border-emerald-700 text-white'
                : 'surface-card hover:border-emerald-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: STUDIO PRODUK */}
      {activeTab === 'ai_product' && (
        <div role="tabpanel" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 surface-card rounded-2xl p-5 space-y-4">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Camera size={19} aria-hidden="true" className="text-[var(--brand-strong)]" />
              <span>Penjernih Foto & Kompresi WebP</span>
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Bersihkan latar belakang sederhana dan konversi foto produk ke format WebP hemat data langsung di browser.
            </p>

            <div className="flex flex-wrap gap-2">
              <label className="inline-flex min-h-[44px] items-center gap-2 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-strong)] hover:border-emerald-700 text-xs font-bold focus-within:outline focus-within:outline-2 focus-within:outline-[var(--focus-ring)]">
                <Upload size={15} aria-hidden="true" />
                <span>Pilih Foto dari Perangkat</span>
                <input
                  id="seller-photo-upload"
                  name="photo"
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={generateSampleRawPhoto}
                className="inline-flex min-h-[44px] items-center gap-2 px-3.5 rounded-xl border border-[#b45309]/50 bg-amber-100/70 dark:bg-amber-950/50 text-amber-950 dark:text-amber-100 text-xs font-bold"
              >
                <ImageIcon size={15} aria-hidden="true" />
                <span>Muat Foto Contoh</span>
              </button>
            </div>

            <canvas ref={canvasRef} className="hidden" />

            <div className="grid grid-cols-2 gap-3 text-center text-xs">
              <div className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                <div className="font-bold mb-1.5 text-[var(--text-secondary)]">Foto Asli</div>
                {rawImagePreview ? (
                  <img
                    src={rawImagePreview}
                    width={480}
                    height={360}
                    alt="Pratinjau foto asli sebelum dibersihkan"
                    className="w-full h-36 object-cover rounded-lg"
                  />
                ) : (
                  <div className="h-36 flex items-center justify-center text-[var(--text-muted)]">
                    Belum ada foto
                  </div>
                )}
              </div>
              <div className="p-2.5 rounded-xl border border-emerald-700/35 bg-[var(--brand-soft)]">
                <div className="font-bold mb-1.5 text-[var(--brand-strong)]">Hasil WebP</div>
                {enhancedImageWebp ? (
                  <img
                    src={enhancedImageWebp}
                    width={480}
                    height={360}
                    alt="Pratinjau foto hasil pembersihan latar WebP"
                    className="w-full h-36 object-cover rounded-lg"
                  />
                ) : (
                  <div className="h-36 flex items-center justify-center text-[var(--text-secondary)]">
                    Klik tombol proses
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={runPhotoStudioEnhancer}
              className="w-full min-h-[44px] py-3 rounded-xl bg-[#b45309] hover:bg-[#92400e] text-white font-bold text-xs flex items-center justify-center gap-2"
            >
              <Wand2 size={16} aria-hidden="true" />
              <span>Proses Latar & Konversi ke WebP</span>
            </button>
          </div>

          <div className="lg:col-span-7 surface-card rounded-2xl p-5 space-y-4">
            <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-2.5">
              <label htmlFor="seller-ai-keywords" className="block font-bold text-sm">
                Bantu Susun Judul, Deskripsi & Harga Grosir (Template Lokal)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="seller-ai-keywords"
                  type="text"
                  value={aiKeywords}
                  onChange={(e) => setAiKeywords(e.target.value)}
                  placeholder="Contoh: tenun ikat pewarna akar mengkudu"
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm"
                />
                <button
                  type="button"
                  onClick={() => void handleGenerateAiCopy()}
                  disabled={aiLoading}
                  className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-60 shrink-0"
                >
                  {aiLoading ? 'Menyusun...' : 'Isi Draf Otomatis'}
                </button>
              </div>
            </div>

            <form onSubmit={handlePublishProduct} className="space-y-3.5 text-xs">
              <div>
                <label htmlFor="prod-title" className="block font-bold mb-1">
                  Judul produk marketplace
                </label>
                <input
                  id="prod-title"
                  type="text"
                  required
                  value={newProd.title}
                  onChange={(e) => setNewProd({ ...newProd, title: e.target.value })}
                  placeholder="Masukkan judul produk atau gunakan tombol isi draf"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="prod-tag" className="block font-bold mb-1">
                    Kategori budaya
                  </label>
                  <select
                    id="prod-tag"
                    value={newProd.cultural_tag}
                    onChange={(e) => setNewProd({ ...newProd, cultural_tag: e.target.value })}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-xs"
                  >
                    {CULTURAL_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="prod-price" className="block font-bold mb-1">
                    Harga eceran (Rp)
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    min={100}
                    required
                    value={newProd.price}
                    onChange={(e) => setNewProd({ ...newProd, price: Number(e.target.value) })}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm num-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="prod-stock" className="block font-bold mb-1">
                    Stok awal (POS)
                  </label>
                  <input
                    id="prod-stock"
                    type="number"
                    min={0}
                    required
                    value={newProd.stock}
                    onChange={(e) => setNewProd({ ...newProd, stock: Number(e.target.value) })}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm num-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="prod-weight" className="block font-bold mb-1">
                    Berat (gram)
                  </label>
                  <input
                    id="prod-weight"
                    type="number"
                    min={10}
                    required
                    value={newProd.weight_gram}
                    onChange={(e) =>
                      setNewProd({ ...newProd, weight_gram: Number(e.target.value) })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm num-tabular"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-2.5">
                <label className="flex min-h-[36px] items-center gap-2.5 font-bold">
                  <input
                    id="seller-is-preorder"
                    name="isPreorder"
                    type="checkbox"
                    checked={newProd.is_preorder}
                    onChange={(e) => setNewProd({ ...newProd, is_preorder: e.target.checked })}
                    className="accent-emerald-700 w-5 h-5"
                  />
                  <span>Aktifkan mode Pre-Order (PO) Panen atau Produksi Kriya</span>
                </label>
                {newProd.is_preorder && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label htmlFor="prod-harvest" className="block font-bold mb-1">
                        Jadwal panen / selesai produksi
                      </label>
                      <input
                        id="prod-harvest"
                        type="text"
                        value={newProd.harvest_date}
                        onChange={(e) => setNewProd({ ...newProd, harvest_date: e.target.value })}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="prod-po-quota" className="block font-bold mb-1">
                        Kuota batch PO
                      </label>
                      <input
                        id="prod-po-quota"
                        type="number"
                        min={1}
                        value={newProd.preorder_quota}
                        onChange={(e) =>
                          setNewProd({ ...newProd, preorder_quota: Number(e.target.value) })
                        }
                        className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] num-tabular"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-2">
                <div className="font-bold">Pratinjau harga grosir bertingkat:</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {newProd.wholesale_tiers.map((t, i) => (
                    <div
                      key={i}
                      className="p-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)]"
                    >
                      <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        {t.label}
                      </div>
                      <div className="font-extrabold text-[var(--brand-strong)] num-tabular">
                        Min. {t.minQty} pcs: {formatRupiah(t.price)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="prod-desc" className="block font-bold mb-1">
                  Deskripsi & kisah asal produk
                </label>
                <textarea
                  id="prod-desc"
                  rows={4}
                  required
                  value={newProd.description}
                  onChange={(e) => setNewProd({ ...newProd, description: e.target.value })}
                  className="w-full p-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={publishing}
                className="w-full min-h-[48px] py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm disabled:opacity-60"
              >
                {publishing ? 'Menyimpan produk...' : 'Tayangkan Produk ke Katalog & Kasir POS'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: KASIR POS FISIK & BUKU KAS */}
      {activeTab === 'pos' && (
        <div role="tabpanel" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 surface-card rounded-2xl p-5 space-y-5">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Calculator size={19} aria-hidden="true" className="text-[var(--brand-strong)]" />
              <span>Layar Kasir Toko Fisik (Stok Sinkron Otomatis)</span>
            </h2>

            {!posData?.products?.length ? (
              <div className="p-6 rounded-xl bg-[var(--bg-subtle)] text-center text-sm text-[var(--text-secondary)]">
                Toko belum memiliki produk. Tambahkan produk pertama di tab Studio Produk.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {posData.products.map((prod: any) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => addToPosCart(prod)}
                    disabled={prod.stock <= 0}
                    className="min-h-[76px] p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-emerald-700 disabled:opacity-45 text-left flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-xs line-clamp-1">{prod.title}</div>
                      <div className="font-extrabold text-sm text-[var(--brand-strong)] num-tabular mt-1">
                        {formatRupiah(prod.price)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="px-2 py-0.5 rounded-md bg-[var(--brand-soft)] text-[var(--brand-strong)] text-xs font-bold num-tabular">
                        Stok: {prod.stock}
                      </span>
                      <div className="text-xs text-[var(--brand-strong)] font-bold mt-1 inline-flex items-center gap-0.5">
                        <Plus size={13} aria-hidden="true" /> Tambah
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
              <h3 className="font-bold text-sm">Pencatatan Buku Kas Harian UMKM</h3>
              <form
                onSubmit={handleRecordCashflow}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs items-end"
              >
                <div>
                  <label htmlFor="cf-type" className="block font-bold mb-1">
                    Jenis kas
                  </label>
                  <select
                    id="cf-type"
                    value={expenseForm.entry_type}
                    onChange={(e) => setExpenseForm({ ...expenseForm, entry_type: e.target.value })}
                    className="w-full min-h-[44px] px-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
                  >
                    <option value="OUT">Pengeluaran (-)</option>
                    <option value="IN">Pemasukan (+)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cf-amount" className="block font-bold mb-1">
                    Nominal (Rp)
                  </label>
                  <input
                    id="cf-amount"
                    type="number"
                    min={1000}
                    required
                    value={expenseForm.amount}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, amount: Number(e.target.value) })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] num-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="cf-note" className="block font-bold mb-1">
                    Keterangan
                  </label>
                  <input
                    id="cf-note"
                    type="text"
                    required
                    value={expenseForm.note}
                    onChange={(e) => setExpenseForm({ ...expenseForm, note: e.target.value })}
                    placeholder="Contoh: Beli kemasan"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={recordingCashflow}
                  className="min-h-[44px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold disabled:opacity-60"
                >
                  {recordingCashflow ? 'Menyimpan...' : 'Catat Kas'}
                </button>
              </form>

              {!posData?.ledger?.length ? (
                <p className="text-xs text-[var(--text-secondary)] py-3">
                  Belum ada catatan arus kas untuk toko ini.
                </p>
              ) : (
                <div className="max-h-52 overflow-y-auto space-y-2 text-xs">
                  {posData.ledger.map((l: any) => (
                    <div
                      key={l.id}
                      className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold">{l.category}</span>:{' '}
                        <span className="text-[var(--text-secondary)]">{l.note}</span>
                      </div>
                      <span
                        className={`font-extrabold shrink-0 num-tabular ${
                          l.entry_type === 'IN'
                            ? 'text-[var(--brand-strong)]'
                            : 'text-red-700 dark:text-red-300'
                        }`}
                      >
                        {l.entry_type === 'IN' ? '+' : '-'}
                        {formatRupiah(l.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 surface-card rounded-2xl p-5 space-y-4">
            <h3 className="font-display font-bold text-lg">Struk Kasir POS Aktif</h3>
            {posCart.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-secondary)] border border-dashed border-[var(--border-strong)] rounded-xl">
                Pilih produk di sebelah kiri untuk melayani transaksi toko fisik.
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                {pricedItems.map((it) => (
                  <div
                    key={it.product_id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{it.title}</div>
                      <div className="text-[var(--text-secondary)] num-tabular">
                        {it.qty} x {formatRupiah(it.price)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-extrabold num-tabular">
                        {formatRupiah(it.qty * it.price)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Hapus ${it.title} dari struk POS`}
                        onClick={() =>
                          setPosCart((prev) => prev.filter((x) => x.product_id !== it.product_id))
                        }
                        className="grid h-11 w-11 place-items-center rounded-lg text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-3 text-xs pt-2 border-t border-[var(--border-subtle)]">
              <div>
                <label htmlFor="pos-customer" className="block font-bold mb-1">
                  Nama pelanggan
                </label>
                <input
                  id="pos-customer"
                  type="text"
                  value={posCustomer}
                  onChange={(e) => setPosCustomer(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="pos-pay-method" className="block font-bold mb-1">
                    Metode bayar
                  </label>
                  <select
                    id="pos-pay-method"
                    value={posPayment}
                    onChange={(e) =>
                      setPosPayment(e.target.value as 'TUNAI' | 'QRIS' | 'TRANSFER')
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] font-semibold"
                  >
                    <option value="TUNAI">Uang Tunai</option>
                    <option value="QRIS">QRIS Toko Fisik</option>
                    <option value="TRANSFER">Transfer Bank</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="pos-cash-in" className="block font-bold mb-1">
                    Uang diterima (Rp)
                  </label>
                  <input
                    id="pos-cash-in"
                    type="number"
                    disabled={posPayment !== 'TUNAI'}
                    value={cashReceived}
                    onChange={(e) => setCashReceived(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] font-bold num-tabular disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--brand-soft)] space-y-1 num-tabular">
                <div className="flex justify-between font-bold">
                  <span>Total belanja POS</span>
                  <span>{formatRupiah(posTotal)}</span>
                </div>
                <div className="flex justify-between text-[var(--brand-strong)] font-extrabold">
                  <span>Kembalian tunai</span>
                  <span>
                    {formatRupiah(
                      posPayment === 'TUNAI' ? Math.max(0, cashReceived - posTotal) : 0
                    )}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handlePosCheckout()}
                disabled={
                  processing ||
                  posCart.length === 0 ||
                  (posPayment === 'TUNAI' && cashReceived < posTotal)
                }
                className="w-full min-h-[48px] py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-600 dark:disabled:text-slate-400 text-white font-bold text-sm"
              >
                {processing ? 'Menyimpan transaksi...' : 'Selesaikan POS & Sinkronkan Stok'}
              </button>
            </div>

            {lastPosReceipt && (
              <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-dashed border-[var(--border-strong)] text-xs font-mono space-y-1">
                <div className="font-bold text-[var(--brand-strong)] flex items-center gap-1.5">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>STRUK: {lastPosReceipt.receiptCode}</span>
                </div>
                <div>Pelanggan: {lastPosReceipt.customerName}</div>
                <div>Total: {formatRupiah(lastPosReceipt.totalAmount)}</div>
                <div>Kembalian: {formatRupiah(lastPosReceipt.changeAmount)}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PESANAN & WHATSAPP */}
      {activeTab === 'orders_wa' && (
        <div role="tabpanel" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 surface-card rounded-2xl p-5 space-y-3.5">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Package size={19} aria-hidden="true" className="text-[var(--brand-strong)]" />
              <span>Pesanan Marketplace Masuk</span>
            </h2>
            {sellerOrders.length === 0 ? (
              <p className="py-6 text-sm text-[var(--text-secondary)]">
                Belum ada pesanan masuk untuk toko ini.
              </p>
            ) : (
              sellerOrders.map((o) => {
                const target = nextOrderStep(o.order_status);
                const awaitingPayment =
                  o.payment_status === 'WAITING_AGENT_CASH' ||
                  o.payment_status === 'WAITING_PAYMENT';
                return (
                  <div
                    key={o.id}
                    className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[var(--brand-strong)]">
                        <span className="font-mono">{o.order_code}</span> · {o.buyer_name}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md bg-amber-200 text-amber-950 font-bold text-[11px]">
                        {o.order_status === 'MENUNGGU_BAYAR'
                          ? formatPaymentStatus(o.payment_status)
                          : stepLabels[o.order_status]}
                      </span>
                    </div>
                    <div className="text-[var(--text-secondary)]">
                      Kurir: <strong className="text-[var(--text-primary)]">{o.courier_name}</strong> · Total:{' '}
                      <strong className="text-[var(--text-primary)] num-tabular">
                        {formatRupiah(o.grand_total)}
                      </strong>{' '}
                      ({formatPaymentStatus(o.payment_status)})
                    </div>
                    {target === 'SELESAI' ? (
                      <p className="text-[var(--text-secondary)] font-medium">
                        Menunggu konfirmasi penerimaan dari pembeli.
                      </p>
                    ) : target && !awaitingPayment ? (
                      <button
                        type="button"
                        disabled={updatingOrder !== null}
                        onClick={() => void handleAdvanceSellerOrder(o.id, target)}
                        className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold disabled:opacity-60"
                      >
                        {updatingOrder === o.id
                          ? 'Menyimpan...'
                          : `Tandai ${stepLabels[target].toLowerCase()}`}
                      </button>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>

          <div className="lg:col-span-5 surface-card rounded-2xl p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <MessageSquare size={18} aria-hidden="true" className="text-[var(--brand-strong)]" />
                <span>Outbox Notifikasi WhatsApp</span>
              </h2>
              <button
                type="button"
                disabled={testingWa}
                onClick={() => void handleTestWaGateway()}
                className="min-h-[44px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Send size={14} aria-hidden="true" />
                <span>{testingWa ? 'Mengirim...' : 'Uji Kirim WA'}</span>
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Catatan notifikasi pesanan yang diteruskan ke webhook WhatsApp atau tautan manual wa.me.
            </p>
            {waLogs.length === 0 ? (
              <p className="py-6 text-xs text-[var(--text-secondary)]">
                Belum ada log notifikasi WhatsApp untuk toko ini.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {waLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-xl bg-[var(--brand-soft)] border border-emerald-700/25 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold text-[var(--brand-strong)]">
                      <span className="font-mono">+{log.recipient_phone}</span>
                      <span>{formatWaEvent(log.event_type)}</span>
                    </div>
                    <p className="whitespace-pre-line text-xs text-[var(--text-primary)] line-clamp-4">
                      {log.message}
                    </p>
                    <a
                      href={log.wa_me_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1 text-xs font-bold text-[var(--brand-strong)] underline"
                    >
                      <span>Buka di WhatsApp</span>
                      <ExternalLink size={13} aria-hidden="true" />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: NUSAMODAL */}
      {activeTab === 'financing' && (
        <div role="tabpanel">
          {!finData ? (
            <div className="surface-card rounded-2xl p-8 text-center text-sm text-[var(--text-secondary)]">
              Data pembiayaan belum tersedia. Muat ulang halaman untuk memeriksa ulang.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 surface-card rounded-2xl p-6 space-y-4">
                <h2 className="font-display font-bold text-lg flex items-center gap-2">
                  <TrendingUp size={19} aria-hidden="true" className="text-[var(--brand-strong)]" />
                  <span>Skor Kelayakan Usaha UMKM (NusaModal)</span>
                </h2>

                <div className="p-5 rounded-xl bg-[#0e1b17] text-white flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs text-emerald-200">Skor Kelayakan Internal</div>
                    <div className="text-4xl font-extrabold text-amber-300 mt-1 num-tabular">
                      {finData.scoring.score}{' '}
                      <span className="text-sm font-semibold text-white">/ 850</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-200 mt-1">
                      {finData.scoring.tierLabel}
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="text-xs text-emerald-200">Sisa Limit Aktif</div>
                    <div className="text-lg font-extrabold num-tabular">
                      {formatRupiah(finData.scoring.availableLimit)}
                    </div>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  {finData.scoring.breakdown.map((b: any) => (
                    <div key={b.label}>
                      <div className="flex justify-between font-bold mb-1 num-tabular">
                        <span>{b.label}</span>
                        <span>
                          +{b.points} / {b.max} poin
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div
                          className="h-full bg-emerald-700 rounded-full"
                          style={{ width: `${Math.min(100, (b.points / b.max) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 surface-card rounded-2xl p-6 space-y-4">
                <h3 className="font-display font-bold text-lg">Ajukan Fasilitas Modal Kerja</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {demoMode
                    ? 'Mode demo: pengajuan yang memenuhi syarat langsung disimulasikan cair ke saldo NusaPay.'
                    : 'Mode non-demo: pengajuan dicatat dengan status menunggu verifikasi tanpa pencairan otomatis.'}
                </p>

                <form onSubmit={handleApplyLoan} className="space-y-3.5 text-xs">
                  <div>
                    <label htmlFor="loan-scheme" className="block font-bold mb-1">
                      Pilih skema pembiayaan (ditentukan server berdasarkan skor)
                    </label>
                    <select
                      id="loan-scheme"
                      value={loanSchemeId}
                      onChange={(e) =>
                        setLoanSchemeId(
                          e.target.value as 'talangan_0' | 'kur_daerah' | 'modal_panen'
                        )
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] font-semibold"
                    >
                      {FINANCING_SCHEMES.map((s) => (
                        <option key={s.id} value={s.id} disabled={activeScore < s.minScore}>
                          {s.label} (Min. skor {s.minScore})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="loan-amount" className="block font-bold mb-1">
                        Nominal pengajuan (Rp)
                      </label>
                      <input
                        id="loan-amount"
                        type="number"
                        min={500000}
                        step={500000}
                        value={loanAmount}
                        onChange={(e) => setLoanAmount(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] font-bold num-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="loan-tenor" className="block font-bold mb-1">
                        Tenor (bulan)
                      </label>
                      <select
                        id="loan-tenor"
                        value={loanTenor}
                        onChange={(e) => setLoanTenor(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] font-semibold"
                      >
                        <option value={1}>1 Bulan</option>
                        <option value={3}>3 Bulan</option>
                        <option value={6}>6 Bulan</option>
                        <option value={12}>12 Bulan</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={applyingLoan}
                    className="w-full min-h-[48px] py-3 rounded-xl bg-[#b45309] hover:bg-[#92400e] text-white font-bold text-sm disabled:opacity-60 num-tabular"
                  >
                    {applyingLoan
                      ? 'Memproses pengajuan...'
                      : `Ajukan Modal ${formatRupiah(loanAmount)}`}
                  </button>
                </form>

                {finData.loans?.length > 0 && (
                  <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2 text-xs">
                    <div className="font-bold">Riwayat fasilitas modal:</div>
                    {finData.loans.map((ln: any) => (
                      <div
                        key={ln.id}
                        className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold">{ln.scheme_name}</div>
                          <div className="text-[var(--text-secondary)] num-tabular">
                            Cicilan: {formatRupiah(ln.monthly_installment)}/bln ({ln.tenor_months}{' '}
                            bln) · {ln.status.replace(/_/g, ' ')}
                          </div>
                        </div>
                        <span className="font-extrabold text-[var(--brand-strong)] num-tabular shrink-0">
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
      )}
    </div>
  );
}
