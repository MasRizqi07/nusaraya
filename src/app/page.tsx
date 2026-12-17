'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Flame,
  Ticket,
  Coins,
  ShieldCheck,
  Map,
  Plane,
  Bike,
  CalendarClock,
  Sparkles,
  Store,
  ChevronRight,
  ChevronLeft,
  Filter,
  RotateCcw,
  MessageCircle,
  Truck,
  Banknote,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import {
  CULTURAL_CATEGORIES,
  ISLAND_REGIONS,
  formatRupiah,
} from '@/lib/format';
import { ProductCardNusa } from '@/components/ProductCardNusa';
import { PpobQuickWidget } from '@/components/PpobQuickWidget';

const HERO_SLIDES = [
  {
    badge: 'FESTIVAL EKONOMI 38 PROVINSI',
    title: 'Langsung dari Petani, Nelayan, Pengrajin & BUMDes Seluruh Nusantara',
    subtitle:
      'Harga jujur tanpa tengkulak panjang, dilengkapi Sertifikat Asli Daerah Dinas UMKM, Harga Grosir Multi-Tier, dan Pre-Order Panen Segar!',
    cta: 'Jelajahi Produk Bersertifikat',
    filterAction: 'certified',
    bg: 'from-emerald-800 via-teal-800 to-slate-900',
    emoji: '🇮🇩',
  },
  {
    badge: 'LOGISTIK HIPER-LOKAL & KONSOLIDASI HUB',
    title: 'Ojek Pangkalan Desa Tiba 1-3 Jam & Titik Kumpul Hub BUMDes Hemat 40%!',
    subtitle:
      'Belanja satu kabupaten diantar kurir ojek lokal desa dengan tarif Rp 6.000, atau belanja partai besar otomatis direkomendasikan Kargo Hemat.',
    cta: 'Lihat Produk Grosir & Kargo',
    filterAction: 'wholesale',
    bg: 'from-amber-700 via-orange-800 to-rose-950',
    emoji: '🛵',
  },
  {
    badge: 'INKLUSI KEUANGAN TANPA REKENING BANK',
    title: 'Bisa Bayar Tunai di Loket Warung Mitra / BUMDes Terdekat & QRIS Dinamis',
    subtitle:
      'Tidak punya kartu kredit atau m-banking? Cukup bawa Kode Setor Tunai 8-digit ke Warung Mitra NusaRaya di desamu.',
    cta: 'Buka Loket Mitra Warung',
    link: '/mitra',
    bg: 'from-cyan-800 via-blue-900 to-indigo-950',
    emoji: '🏪',
  },
];

export default function HomePage() {
  const {
    user,
    liteMode,
    isNetworkOffline,
    searchQuery,
    setSearchQuery,
    refreshAuth,
    showToast,
    openStoreChat,
  } = useApp();

  const [products, setProducts] = useState<any[]>([]);
  const [stores, setStores] = useState<any[]>([]);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [jastipTrips, setJastipTrips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Carousel & Countdown state
  const [heroIdx, setHeroIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(3 * 3600 + 42 * 60 + 19);

  // Rich Multi-Dimensional Geo & Cultural Filters (Pillar 4)
  const [selectedIsland, setSelectedIsland] = useState<string>('');
  const [selectedProvince, setSelectedProvince] = useState<string>('');
  const [selectedKabupaten, setSelectedKabupaten] = useState<string>('');
  const [selectedCulture, setSelectedCulture] = useState<string>('');
  const [selectedStoreId, setSelectedStoreId] = useState<number | null>(null);
  const [quickMode, setQuickMode] = useState<
    'all' | 'certified' | 'wholesale' | 'preorder' | 'cod' | 'ojek_lokal' | 'bumdes' | 'nusamall'
  >('all');
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc' | 'rating'>('popular');

  // Countdown timer
  useEffect(() => {
    const t = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 7200));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    if (isNetworkOffline) {
      try {
        const cached = localStorage.getItem('nusaraya_offline_catalog');
        if (cached) {
          const parsed = JSON.parse(cached);
          setProducts(parsed.products || []);
          setStores(parsed.stores || []);
        }
      } catch {}
      setLoading(false);
      return;
    }

    try {
      const [prodRes, vocRes, jasRes] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/vouchers'),
        fetch('/api/jastip'),
      ]);
      if (prodRes.ok) {
        const pData = await prodRes.json();
        setProducts(pData.products || []);
        setStores(pData.stores || []);
        try {
          localStorage.setItem('nusaraya_offline_catalog', JSON.stringify(pData));
        } catch {}
      }
      if (vocRes.ok) {
        const vData = await vocRes.json();
        setVouchers(vData.vouchers || []);
      }
      if (jasRes.ok) {
        const jData = await jasRes.json();
        setJastipTrips((jData.trips || []).slice(0, 3));
      }
    } catch {
      // Fallback to localStorage offline cache
      try {
        const cached = localStorage.getItem('nusaraya_offline_catalog');
        if (cached) {
          const parsed = JSON.parse(cached);
          setProducts(parsed.products || []);
          setStores(parsed.stores || []);
        }
      } catch {}
    }
    setLoading(false);
  };

  useEffect(() => {
    loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNetworkOffline]);

  const handleDailyCheckIn = async () => {
    const res = await fetch('/api/wallet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'checkin' }),
    });
    const data = await res.json();
    await refreshAuth();
    showToast(data.message, data.ok ? 'success' : 'info');
  };

  const handleClaimVoucher = async (voucherId: number) => {
    const res = await fetch('/api/vouchers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voucher_id: voucherId }),
    });
    if (res.ok) {
      await refreshAuth();
      const vocRes = await fetch('/api/vouchers');
      if (vocRes.ok) setVouchers((await vocRes.json()).vouchers || []);
      showToast('Voucher berhasil diklaim! Siap dipakai saat Checkout.');
    }
  };

  const resetAllFilters = () => {
    setSelectedIsland('');
    setSelectedProvince('');
    setSelectedKabupaten('');
    setSelectedCulture('');
    setSelectedStoreId(null);
    setQuickMode('all');
    setSearchQuery('');
    setSortBy('popular');
  };

  const activeIslandMeta = ISLAND_REGIONS.find((i) => i.id === selectedIsland);
  const activeProvinceMeta = activeIslandMeta?.provinces.find((p) => p.name === selectedProvince);

  // Client-side instant filtering (works seamlessly both Online AND in Offline Cache Mode!)
  const filteredProducts = useMemo(() => {
    let list = [...products];
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.province.toLowerCase().includes(q) ||
          p.kabupaten.toLowerCase().includes(q) ||
          p.store_name.toLowerCase().includes(q)
      );
    }
    if (selectedIsland) list = list.filter((p) => p.island === selectedIsland);
    if (selectedProvince) list = list.filter((p) => p.province === selectedProvince);
    if (selectedKabupaten) list = list.filter((p) => p.kabupaten === selectedKabupaten);
    if (selectedCulture) list = list.filter((p) => p.cultural_tag === selectedCulture);
    if (selectedStoreId) list = list.filter((p) => p.store_id === selectedStoreId);

    if (quickMode === 'certified') list = list.filter((p) => Boolean(p.cert_number));
    if (quickMode === 'wholesale')
      list = list.filter((p) => p.wholesale_tiers && p.wholesale_tiers.length > 0);
    if (quickMode === 'preorder') list = list.filter((p) => Boolean(p.is_preorder));
    if (quickMode === 'cod') list = list.filter((p) => Boolean(p.is_cod_supported));
    if (quickMode === 'bumdes') list = list.filter((p) => p.store_badge === 'BUMDes');
    if (quickMode === 'nusamall') list = list.filter((p) => p.store_badge === 'NusaMall');
    if (quickMode === 'ojek_lokal' && user?.kabupaten) {
      list = list.filter((p) => p.kabupaten.toLowerCase() === user.kabupaten.toLowerCase());
    }

    if (sortBy === 'price_asc') list.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price_desc') list.sort((a, b) => b.price - a.price);
    else if (sortBy === 'rating') list.sort((a, b) => b.rating - a.rating);
    else list.sort((a, b) => b.sold_count - a.sold_count);

    return list;
  }, [
    products,
    searchQuery,
    selectedIsland,
    selectedProvince,
    selectedKabupaten,
    selectedCulture,
    selectedStoreId,
    quickMode,
    sortBy,
    user?.kabupaten,
  ]);

  const flashSaleProducts = useMemo(
    () => products.filter((p) => Boolean(p.is_flash_sale)),
    [products]
  );
  const preorderProducts = useMemo(
    () => products.filter((p) => Boolean(p.is_preorder)),
    [products]
  );

  const hh = String(Math.floor(secondsLeft / 3600)).padStart(2, '0');
  const mm = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const scrollToCatalog = () => {
    document.getElementById('katalog-utama')?.scrollIntoView({ behavior: 'smooth' });
  };

  const quickGridButtons = [
    { label: 'Sertifikat Asli', emoji: '🏅', action: () => { setQuickMode('certified'); scrollToCatalog(); } },
    { label: 'Ojek Desa 1-3j', emoji: '🛵', action: () => { setQuickMode('ojek_lokal'); scrollToCatalog(); } },
    { label: 'Grosir Warung', emoji: '📦', action: () => { setQuickMode('wholesale'); scrollToCatalog(); } },
    { label: 'PO Panen Segar', emoji: '🌱', action: () => { setQuickMode('preorder'); scrollToCatalog(); } },
    { label: 'Produk BUMDes', emoji: '🏡', action: () => { setQuickMode('bumdes'); scrollToCatalog(); } },
    { label: 'NusaMall Resmi', emoji: '🏬', action: () => { setQuickMode('nusamall'); scrollToCatalog(); } },
    { label: 'Bisa Bayar COD', emoji: '🤝', action: () => { setQuickMode('cod'); scrollToCatalog(); } },
    { label: 'Rempah & Kopi', emoji: '☕', action: () => { setSelectedCulture('Rempah_Bumi'); scrollToCatalog(); } },
    { label: 'Batik & Tenun', emoji: '🧶', action: () => { setSelectedCulture('Kriya_Tenun'); scrollToCatalog(); } },
    { label: 'Oleh-Oleh Khas', emoji: '🍛', action: () => { setSelectedCulture('Oleh_Oleh'); scrollToCatalog(); } },
    { label: 'Hasil Nelayan', emoji: '🐟', action: () => { setSelectedCulture('Hasil_Laut'); scrollToCatalog(); } },
    { label: 'Madu & Herbal', emoji: '🍯', action: () => { setSelectedCulture('Herbal_Jamu'); scrollToCatalog(); } },
    { label: 'Jastip Kuliner', emoji: '✈️', href: '/jastip' },
    { label: 'Loket Tunai Agen', emoji: '💵', href: '/mitra' },
    { label: 'AI & Kasir POS', emoji: '🤖', href: '/seller' },
    { label: 'Lacak Paket', emoji: '🚚', href: '/orders' },
  ];

  const currentSlide = HERO_SLIDES[heroIdx];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-7">
      {/* SECTION 1: NUSAPAY, CHECK-IN KOIN & REGIONAL INCLUSION ACTION STRIP */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2.5 pr-4 border-r dark:border-slate-800">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-black">
              Rp
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Saldo Dompet NusaPay</div>
              <div className="font-black text-sm text-emerald-700 dark:text-emerald-400">
                {formatRupiah(user?.nusapay_balance || 0)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-600 flex items-center justify-center">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Reward Koin Nusa</div>
              <div className="font-black text-sm text-amber-700 dark:text-amber-300">
                {(user?.nusa_coins || 0).toLocaleString('id-ID')} Koin
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleDailyCheckIn}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-extrabold text-xs shadow-sm transition"
          >
            <Coins className="w-4 h-4" />
            <span>Check-in Harian (+750 Koin)</span>
          </button>
          <Link
            href="/mitra"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200 border border-cyan-200 dark:border-cyan-800 font-bold text-xs hover:bg-cyan-100 transition"
          >
            <Banknote className="w-4 h-4" />
            <span>Setor Tunai Agen / BUMDes</span>
          </Link>
          <Link
            href="/seller"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-800 font-bold text-xs hover:bg-purple-100 transition"
          >
            <Sparkles className="w-4 h-4" />
            <span>Buka UMKM (AI Photo & Modal KUR)</span>
          </Link>
        </div>
      </section>

      {/* SECTION 2: HERO PROMO CAROUSEL + DUAL SIDE CARDS (Condensed automatically in Lite Mode 3G!) */}
      {liteMode ? (
        <section className="p-4 rounded-2xl bg-emerald-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-400 text-slate-950">
              MODE HEMAT DATA 3G AKTIF
            </span>
            <h1 className="font-extrabold text-base mt-1">
              NusaRaya 38 Provinsi — Belanja UMKM, Ojek Desa, Hub BUMDes -40% & PPOB Ringan Tanpa Boros Kuota
            </h1>
          </div>
          <button
            onClick={scrollToCatalog}
            className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs"
          >
            Langsung ke Katalog
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div
            className={`lg:col-span-8 relative rounded-3xl bg-gradient-to-br ${currentSlide.bg} text-white p-6 sm:p-8 flex flex-col justify-between min-h-[250px] shadow-lg overflow-hidden`}
          >
            <div className="space-y-3 max-w-xl z-10">
              <span className="inline-block px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black tracking-wide">
                {currentSlide.badge}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black leading-tight">
                {currentSlide.title}
              </h1>
              <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
                {currentSlide.subtitle}
              </p>
            </div>

            <div className="flex items-center justify-between pt-5 z-10 flex-wrap gap-3">
              {currentSlide.link ? (
                <Link
                  href={currentSlide.link}
                  className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-md transition"
                >
                  {currentSlide.cta} →
                </Link>
              ) : (
                <button
                  onClick={() => {
                    setQuickMode(currentSlide.filterAction as any);
                    scrollToCatalog();
                  }}
                  className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-md transition"
                >
                  {currentSlide.cta} →
                </button>
              )}

              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    setHeroIdx((heroIdx - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
                  }
                  className="p-2 rounded-full bg-white/15 hover:bg-white/25"
                  aria-label="Slide Sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {HERO_SLIDES.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setHeroIdx(idx)}
                    className={`h-2 rounded-full transition-all ${
                      idx === heroIdx ? 'w-6 bg-amber-400' : 'w-2 bg-white/40'
                    }`}
                    aria-label={`Slide ${idx + 1}`}
                  />
                ))}
                <button
                  onClick={() => setHeroIdx((heroIdx + 1) % HERO_SLIDES.length)}
                  className="p-2 rounded-full bg-white/15 hover:bg-white/25"
                  aria-label="Slide Berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="hidden sm:block absolute -right-4 -bottom-6 text-[130px] opacity-20 select-none pointer-events-none">
              {currentSlide.emoji}
            </div>
          </div>

          <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
            <div className="rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 text-slate-950 p-5 flex flex-col justify-between shadow">
              <div>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-slate-950 text-amber-300">
                  TITIK KUMPUL HUB KECAMATAN
                </span>
                <h3 className="font-black text-base mt-2">
                  Konsolidasi Ongkir BUMDes Hemat 40% ke Seluruh Kota Besar!
                </h3>
              </div>
              <Link
                href="/checkout"
                className="mt-3 inline-flex items-center gap-1 text-xs font-black underline"
              >
                <Truck className="w-3.5 h-3.5" /> Cek Simulasi Ongkir Keranjang →
              </Link>
            </div>

            <div className="rounded-2xl bg-gradient-to-r from-indigo-700 to-purple-800 text-white p-5 flex flex-col justify-between shadow">
              <div>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-300 text-slate-950">
                  NUSAJASTIP PELANCONG
                </span>
                <h3 className="font-black text-base mt-2">
                  Titip Gudeg Basah, Sate Padang & Kuliner Segar Dibawa Traveler Hari Ini!
                </h3>
              </div>
              <Link
                href="/jastip"
                className="mt-3 inline-flex items-center gap-1 text-xs font-black text-amber-300 underline"
              >
                <Plane className="w-3.5 h-3.5" /> Lihat Rute Pelancong Aktif →
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 3: 16 SUPER-APP QUICK ACTION BUTTONS */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
          {quickGridButtons.map((btn) =>
            btn.href ? (
              <Link
                key={btn.label}
                href={btn.href}
                className="flex flex-col items-center justify-center p-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-slate-800 border border-transparent hover:border-emerald-200 transition text-center group"
              >
                <span className="text-2xl mb-1 group-hover:scale-110 transition">{btn.emoji}</span>
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 leading-tight">
                  {btn.label}
                </span>
              </Link>
            ) : (
              <button
                key={btn.label}
                onClick={btn.action}
                className="flex flex-col items-center justify-center p-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-slate-800 border border-transparent hover:border-emerald-200 transition text-center group"
              >
                <span className="text-2xl mb-1 group-hover:scale-110 transition">{btn.emoji}</span>
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 leading-tight">
                  {btn.label}
                </span>
              </button>
            )
          )}
        </div>
      </section>

      {/* SECTION 4: PPOB QUICK WIDGET (PULSA, TOKEN PLN, PDAM, BPJS, PAJAK DESA) */}
      <PpobQuickWidget />

      {/* SECTION 5: PUSAT KLAIM VOUCHER GRATIS ONGKIR & SUBSIDI DAERAH */}
      {vouchers.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-base flex items-center gap-2">
              <Ticket className="w-5 h-5 text-emerald-600" />
              <span>Klaim Voucher Gratis Ongkir Hub BUMDes & Diskon UMKM</span>
            </h2>
            <Link href="/checkout" className="text-xs font-bold text-emerald-600 hover:underline">
              Gunakan di Checkout →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {vouchers.map((v) => (
              <div
                key={v.id}
                className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-slate-900 dark:to-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 flex flex-col justify-between gap-2"
              >
                <div>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded bg-emerald-600 text-white">
                    {v.badge_text}
                  </span>
                  <div className="font-extrabold text-xs mt-1.5 line-clamp-2">{v.title}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Kode: <strong className="font-mono">{v.code}</strong> • Min.{' '}
                    {formatRupiah(v.min_purchase)}
                  </div>
                </div>
                <button
                  onClick={() => handleClaimVoucher(v.id)}
                  disabled={v.is_claimed}
                  className={`w-full py-1.5 rounded-lg text-xs font-extrabold transition ${
                    v.is_claimed
                      ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                  }`}
                >
                  {v.is_claimed ? '✓ Sudah Diklaim' : 'Klaim Voucher'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 6: FLASH SALE KILAT NUSANTARA */}
      {flashSaleProducts.length > 0 && (
        <section className="rounded-3xl bg-gradient-to-r from-rose-600 via-orange-600 to-amber-500 p-4 sm:p-6 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 text-white">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1.5 font-black text-xl">
                <Flame className="w-6 h-6 fill-amber-300 text-amber-300" />
                <span>FLASH SALE KILAT DAERAH</span>
              </div>
              <div className="flex items-center gap-1 font-mono font-black text-xs text-slate-950">
                <span className="px-2 py-1 rounded-lg bg-amber-300">{hh}</span>
                <span className="text-white">:</span>
                <span className="px-2 py-1 rounded-lg bg-amber-300">{mm}</span>
                <span className="text-white">:</span>
                <span className="px-2 py-1 rounded-lg bg-amber-300">{ss}</span>
              </div>
            </div>
            <span className="text-xs font-bold bg-black/25 px-3 py-1 rounded-full">
              Langsung dari Koperasi & Sentra Produksi!
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {flashSaleProducts.slice(0, 4).map((p) => (
              <ProductCardNusa key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* SECTION 7: JELAJAH GEOGRAFIS & BUDAYA 38 PROVINSI (MULTI-LEVEL EXPLORER - PILAR 4) */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-black text-lg flex items-center gap-2">
              <Map className="w-5 h-5 text-emerald-600" />
              <span>Jelajah Nusantara: Filter Kepulauan, Provinsi, Kabupaten & Budaya</span>
            </h2>
            <p className="text-xs text-slate-500">
              Temukan produk otentik berdasarkan asal geografis dan warisan budaya daerah Indonesia
            </p>
          </div>
          {(selectedIsland || selectedProvince || selectedKabupaten || selectedCulture || quickMode !== 'all') && (
            <button
              onClick={resetAllFilters}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-xs font-bold"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Filter
            </button>
          )}
        </div>

        {/* Island Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2">
          <button
            onClick={() => {
              setSelectedIsland('');
              setSelectedProvince('');
              setSelectedKabupaten('');
            }}
            className={`p-3 rounded-2xl border text-left transition ${
              selectedIsland === ''
                ? 'bg-emerald-600 text-white border-emerald-600 shadow'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-emerald-500'
            }`}
          >
            <div className="text-xl">🇮🇩</div>
            <div className="font-extrabold text-xs mt-1">Seluruh Nusantara</div>
            <div className="text-[10px] opacity-80">38 Provinsi</div>
          </button>

          {ISLAND_REGIONS.map((isl) => {
            const active = selectedIsland === isl.id;
            return (
              <button
                key={isl.id}
                onClick={() => {
                  setSelectedIsland(isl.id);
                  setSelectedProvince('');
                  setSelectedKabupaten('');
                  scrollToCatalog();
                }}
                className={`p-3 rounded-2xl border text-left transition ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-emerald-500'
                }`}
              >
                <div className="text-xl">{isl.emoji}</div>
                <div className="font-extrabold text-xs mt-1">{isl.shortLabel}</div>
                <div className="text-[10px] opacity-80 line-clamp-1">
                  {isl.provinces.length} Provinsi Sentra
                </div>
              </button>
            );
          })}
        </div>

        {/* Dynamic Province Drill-down */}
        {activeIslandMeta && (
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
            <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
              {activeIslandMeta.emoji} {activeIslandMeta.label}: {activeIslandMeta.tagline}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 mr-1">Pilih Provinsi:</span>
              {activeIslandMeta.provinces.map((prov) => (
                <button
                  key={prov.name}
                  onClick={() => {
                    setSelectedProvince(selectedProvince === prov.name ? '' : prov.name);
                    setSelectedKabupaten('');
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                    selectedProvince === prov.name
                      ? 'bg-emerald-700 text-white'
                      : 'bg-white dark:bg-slate-800 border hover:border-emerald-500'
                  }`}
                >
                  {prov.name}
                </button>
              ))}
            </div>

            {activeProvinceMeta && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-bold text-slate-500 mr-1">
                  Pilih Kabupaten / Kota:
                </span>
                {activeProvinceMeta.kabupatens.map((kab) => (
                  <button
                    key={kab}
                    onClick={() =>
                      setSelectedKabupaten(selectedKabupaten === kab ? '' : kab)
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                      selectedKabupaten === kab
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-white dark:bg-slate-800 border hover:border-amber-500'
                    }`}
                  >
                    📍 {kab}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Cultural Identity Tags */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
          {CULTURAL_CATEGORIES.map((cat) => {
            const active = selectedCulture === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCulture(active ? '' : cat.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 border transition ${
                  active
                    ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                }`}
              >
                <span>{cat.emoji}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 8: MODE PRE-ORDER (PO) PANEN RAYA & PRODUKSI KRIYA TANGAN */}
      {preorderProducts.length > 0 && (
        <section className="bg-gradient-to-br from-emerald-950 to-teal-900 text-white rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded bg-amber-400 text-slate-950">
                PILAR UMKM & AGRIBISNIS DESA
              </span>
              <h2 className="font-black text-lg mt-1 flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-amber-300" />
                <span>Pre-Order (PO) Panen Raya & Produksi Kriya Tangan</span>
              </h2>
              <p className="text-xs text-emerald-200">
                Pesan langsung sebelum masa panen / selesai tenun — harga petani lebih stabil, produk diterima paling segar!
              </p>
            </div>
            <button
              onClick={() => {
                setQuickMode('preorder');
                scrollToCatalog();
              }}
              className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold"
            >
              Filter Semua PO ({preorderProducts.length}) →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-slate-900 dark:text-slate-100">
            {preorderProducts.map((p) => (
              <ProductCardNusa key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* SECTION 9: NUSAJASTIP PELANCONG KULINER SEGAR STRIP */}
      {jastipTrips.length > 0 && (
        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-black text-base sm:text-lg flex items-center gap-2">
                <Plane className="w-5 h-5 text-indigo-600" />
                <span>NusaJastip Pelancong — Titip Kuliner Basah & Oleh-Oleh Segar Antarkota</span>
              </h2>
              <p className="text-xs text-slate-500">
                Makanan basah yang tidak tahan ekspedisi biasa kini bisa dititipkan ke wisatawan terverifikasi dengan Escrow NusaPay!
              </p>
            </div>
            <Link
              href="/jastip"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold"
            >
              Buka Portal NusaJastip →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {jastipTrips.map((trip) => (
              <div
                key={trip.id}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                      {trip.avatar_emoji} {trip.origin_city} → {trip.destination_city}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      Sisa {trip.remaining_kg} kg
                    </span>
                  </div>
                  <div className="text-xs font-bold">{trip.traveler_name} (⭐ {trip.traveler_rating})</div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                    🍱 <strong>Bisa Titip:</strong> {trip.specialty_items}
                  </div>
                  <div className="text-[11px] text-slate-500">🕒 Berangkat: {trip.departure_date}</div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t dark:border-slate-700">
                  <span className="text-xs font-black text-emerald-700 dark:text-emerald-400">
                    Jasa {formatRupiah(trip.fee_per_kg)}/kg
                  </span>
                  <Link
                    href="/jastip"
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                  >
                    Titip Sekarang
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 10: TOKO KEBANGGAAN DAERAH TERVERIFIKASI DINAS / BUMDES */}
      {stores.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-black text-base sm:text-lg flex items-center gap-2">
              <Store className="w-5 h-5 text-emerald-600" />
              <span>Sentra UMKM, Koperasi & BUMDes Resmi Terverifikasi</span>
            </h2>
            {selectedStoreId && (
              <button
                onClick={() => setSelectedStoreId(null)}
                className="text-xs font-bold text-rose-600 underline"
              >
                Tampilkan Semua Toko
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {stores.slice(0, 8).map((s) => (
              <div
                key={s.id}
                className={`p-3.5 rounded-2xl border bg-white dark:bg-slate-900 flex flex-col justify-between gap-2.5 transition ${
                  selectedStoreId === s.id
                    ? 'border-emerald-600 ring-2 ring-emerald-500/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-2xl">{s.avatar_emoji}</span>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                      {s.badge.replace('_', ' ')} • ⭐ {s.rating}
                    </span>
                  </div>
                  <div className="font-extrabold text-xs line-clamp-1">{s.name}</div>
                  <div className="text-[11px] text-slate-500">
                    📍 {s.kabupaten}, {s.province}
                  </div>
                  {s.cert_number && (
                    <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold truncate">
                      🏅 Sertifikat: {s.cert_number}
                    </div>
                  )}
                </div>

                <div className="flex gap-1.5">
                  <button
                    onClick={() => {
                      setSelectedStoreId(selectedStoreId === s.id ? null : s.id);
                      scrollToCatalog();
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold"
                  >
                    {selectedStoreId === s.id ? '✓ Dipilih' : 'Lihat Produk'}
                  </button>
                  <button
                    onClick={() => openStoreChat(s.id, s.name)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-[11px] font-bold flex items-center gap-1"
                  >
                    <MessageCircle className="w-3 h-3 text-emerald-600" /> Chat
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 11: KATALOG UTAMA SUPER-EXPLORER */}
      <section id="katalog-utama" className="space-y-4 scroll-mt-28">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Filter className="w-4 h-4 text-emerald-600 mr-1" />
            {[
              { id: 'all', label: 'Semua Produk' },
              { id: 'certified', label: '🏅 Sertifikat Asli Daerah' },
              { id: 'ojek_lokal', label: `🛵 Ojek Desa (${user?.kabupaten || '1 Kab'})` },
              { id: 'wholesale', label: '📦 Grosir Bertingkat' },
              { id: 'preorder', label: '🌱 PO Panen/Kriya' },
              { id: 'bumdes', label: '🏡 BUMDes' },
              { id: 'cod', label: '🤝 Bisa COD' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setQuickMode(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  quickMode === tab.id
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-emerald-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-semibold">Urutkan:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
            >
              <option value="popular">Terlaris Nasional</option>
              <option value="price_asc">Harga Termurah</option>
              <option value="price_desc">Harga Tertinggi</option>
              <option value="rating">Rating Tertinggi</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-500 font-semibold">
            Memuat katalog produk UMKM 38 Provinsi...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border p-12 text-center space-y-3">
            <div className="text-4xl">🔍</div>
            <h3 className="font-extrabold text-base">
              Belum ada produk yang cocok dengan kombinasi filter ini
            </h3>
            <p className="text-xs text-slate-500">
              {quickMode === 'ojek_lokal'
                ? `Tip: Ubah lokasi pengiriman di pojok kiri atas (misal ke Kab. Sleman atau Kab. Aceh Tengah) untuk menguji produk satu kabupaten dengan Ojek Desa 1-3 Jam!`
                : 'Coba reset filter wilayah atau kata kunci pencarian untuk melihat seluruh katalog Nusantara.'}
            </p>
            <button
              onClick={resetAllFilters}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              Tampilkan Semua Produk Nusantara
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredProducts.map((product) => (
              <ProductCardNusa key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
