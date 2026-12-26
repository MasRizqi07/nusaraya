'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Ticket, Map, Plane, Store, RotateCcw, MessageCircle } from 'lucide-react';
import { MarketHighlights, FlashHeading, type Highlight } from '@/components/MarketHighlights';
import type { Product } from '@/lib/catalog';
import { useApp } from '@/context/AppContext';
import { CULTURAL_CATEGORIES, ISLAND_REGIONS, formatRupiah } from '@/lib/format';
import { ProductCardNusa } from '@/components/ProductCardNusa';
import { PpobQuickWidget } from '@/components/PpobQuickWidget';

const modes = {
  all: 'Semua produk',
  flash: 'Flash Sale',
  saved: 'Favorit',
  certified: 'Bersertifikat',
  wholesale: 'Grosir',
  preorder: 'Pre-order',
  cod: 'Bisa COD',
  ojek_lokal: 'Ojek Desa',
  bumdes: 'BUMDes',
  nusamall: 'NusaMall',
};

function Skeleton() {
  return (
    <div role="status" aria-label="Memuat produk" className="sale-row no-scrollbar">
      {Array.from({ length: 5 }, (_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-stone-100 dark:bg-slate-800 h-96 motion-safe:animate-pulse"
        />
      ))}
    </div>
  );
}

export default function HomePage() {
  const {
    user,
    wishlistIds,
    authReady,
    isNetworkOffline,
    searchQuery,
    setSearchQuery,
    refreshAuth,
    showToast,
    openStoreChat,
  } = useApp();

  const [products, setProducts] = useState<Product[]>([]);
  const [stores, setStores] = useState<
    {
      id: number;
      name: string;
      badge: string;
      rating: number;
      avatar_emoji: string;
      kabupaten: string;
      province: string;
      cert_number: string | null;
    }[]
  >([]);
  const [vouchers, setVouchers] = useState<
    {
      id: number;
      title: string;
      code: string;
      badge_text: string;
      min_purchase: number;
      is_claimed: boolean;
      is_used: boolean;
      quota: number;
    }[]
  >([]);
  const [jastipTrips, setJastipTrips] = useState<
    {
      id: number;
      avatar_emoji: string;
      origin_city: string;
      destination_city: string;
      remaining_kg: number;
      traveler_name: string;
      traveler_rating: number;
      specialty_items: string;
      departure_date: string;
      fee_per_kg: number;
    }[]
  >([]);
  const [loading, setLoading] = useState(true);

  // Rich Multi-Dimensional Geo & Cultural Filters (Pillar 4)
  const [selectedIsland, setSelectedIsland] = useState<string>('');
  const [selectedProvince, setSelectedProvince] = useState<string>('');
  const [selectedKabupaten, setSelectedKabupaten] = useState<string>('');
  const [selectedCulture, setSelectedCulture] = useState<string>('');
  const [selectedStoreId, setSelectedStoreId] = useState<number | null>(null);
  const [quickMode, setQuickMode] = useState<string>('all');
  const [sortBy, setSortBy] = useState('popular');
  const [attempt, retry] = useState(0);
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
    const key = 'nusaraya_catalog_v2';
    async function load(path: string) {
      const res = await fetch(path, { signal });
      if (!res.ok) throw new Error(path);
      return res.json();
    }
    async function catalog() {
      setLoading(true);
      setNotice('');
      try {
        if (isNetworkOffline) throw new Error('offline');
        const result = await load('/api/products');
        if (!Array.isArray(result.products) || !Array.isArray(result.stores))
          throw new Error('catalog');
        if (controller.signal.aborted) return;
        setProducts(result.products);
        setStores(result.stores);
        try {
          localStorage.setItem(key, JSON.stringify(result));
        } catch {
          setNotice('Ruang penyimpanan katalog offline tidak tersedia.');
        }
      } catch {
        if (controller.signal.aborted) return;
        try {
          const cache = JSON.parse(localStorage.getItem(key) || 'null');
          if (!Array.isArray(cache?.products) || !Array.isArray(cache.stores))
            throw new Error('cache');
          setProducts(cache.products);
          setStores(cache.stores);
          setNotice('Katalog tersimpan. Harga dan stok dapat berubah saat online.');
        } catch {
          setNotice('Katalog gagal dimuat. Periksa koneksi internet.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void catalog();
    if (!isNetworkOffline) {
      load('/api/vouchers')
        .then((data) => {
          if (!signal.aborted) setVouchers(data.vouchers);
        })
        .catch(() => {
          if (!controller.signal.aborted) setVouchers([]);
        });
      load('/api/jastip')
        .then((data) => {
          if (!signal.aborted) setJastipTrips(data.trips.slice(0, 3));
        })
        .catch(() => {
          if (!controller.signal.aborted) setJastipTrips([]);
        });
    } else {
      setVouchers([]);
      setJastipTrips([]);
    }
    return () => controller.abort();
  }, [authReady, isNetworkOffline, attempt, user?.id]);

  async function claim(voucherId?: number) {
    if (pending) return;
    if (!user) return showToast('Masuk dahulu melalui menu akun.', 'info');
    setPending(true);
    try {
      const res = await fetch(voucherId ? '/api/vouchers' : '/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(voucherId ? { voucher_id: voucherId } : { action: 'checkin' }),
      });
      const data = await res.json();
      if (!res.ok) return showToast(data.error, 'error');
      await refreshAuth();
      if (voucherId)
        setVouchers((list) =>
          list.map((v) => (v.id === voucherId ? { ...v, is_claimed: true } : v))
        );
      showToast(
        data.message || 'Voucher siap dipakai saat checkout.',
        data.ok ? 'success' : 'info'
      );
    } catch {
      showToast('Klaim gagal. Periksa koneksi.', 'error');
    } finally {
      setPending(false);
    }
  }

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
      const words = q.split(/\s+/);
      list = list.filter((p) => {
        const text = [p.title, p.description, p.province, p.kabupaten, p.store_name]
          .join(' ')
          .toLowerCase();
        return words.every((word) => text.includes(word));
      });
    }
    if (selectedIsland) list = list.filter((p) => p.island === selectedIsland);
    if (selectedProvince) list = list.filter((p) => p.province === selectedProvince);
    if (selectedKabupaten) list = list.filter((p) => p.kabupaten === selectedKabupaten);
    if (selectedCulture) list = list.filter((p) => p.cultural_tag === selectedCulture);
    if (selectedStoreId) list = list.filter((p) => p.store_id === selectedStoreId);

    if (quickMode === 'flash') list = list.filter((p) => p.is_flash_sale);
    if (quickMode === 'saved') list = list.filter((p) => wishlistIds.includes(p.id));
    if (quickMode === 'certified') list = list.filter((p) => Boolean(p.cert_number));
    if (quickMode === 'wholesale')
      list = list.filter((p) => p.wholesale_tiers && p.wholesale_tiers.length > 0);
    if (quickMode === 'preorder') list = list.filter((p) => Boolean(p.is_preorder));
    if (quickMode === 'cod') list = list.filter((p) => Boolean(p.is_cod_supported));
    if (quickMode === 'bumdes') list = list.filter((p) => p.store_badge === 'BUMDes');
    if (quickMode === 'nusamall') list = list.filter((p) => p.store_badge === 'NusaMall');
    if (quickMode === 'ojek_lokal') {
      list = list.filter((p) => p.kabupaten.toLowerCase() === user?.kabupaten.toLowerCase());
    }

    if (sortBy === 'price_asc') list.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price_desc') list.sort((a, b) => b.price - a.price);
    else if (sortBy === 'rating') list.sort((a, b) => b.rating - a.rating);
    else list.sort((a, b) => b.sold_count - a.sold_count);

    return list;
  }, [
    products,
    wishlistIds,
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
  const scrollToCatalog = () => {
    document.getElementById('katalog-utama')?.scrollIntoView();
  };

  function explore(mode: Highlight | 'flash') {
    resetAllFilters();
    setQuickMode(mode);
    scrollToCatalog();
  }

  return (
    <div className="market-width pt-4 sm:pt-6">
      <MarketHighlights explore={explore} checkIn={() => claim()} />
      <section className="pt-6">
        <FlashHeading onAll={() => explore('flash')} />
        {loading ? (
          <Skeleton />
        ) : flashSaleProducts.length ? (
          <div className="sale-row no-scrollbar">
            {flashSaleProducts.slice(0, 5).map((p) => (
              <ProductCardNusa key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <p>{notice || 'Belum ada produk promo.'}</p>
        )}
      </section>
      <div className="mt-9 space-y-8">
        <section id="katalog-utama" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {searchQuery
                ? 'Hasil pencarian'
                : quickMode === 'saved'
                  ? 'Favorit saya'
                  : 'Jelajahi produk'}
              <span
                className="text-sm font-medium text-slate-500 dark:text-slate-300 ml-2"
                aria-live="polite"
              >
                {filteredProducts.length} produk
              </span>
            </h2>
            <button
              className="flex gap-1 text-sm items-center text-emerald-800 dark:text-emerald-300 font-bold"
              onClick={resetAllFilters}
            >
              <RotateCcw size={15} /> Reset filter
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Kategori"
              value={selectedCulture}
              onChange={(e) => setSelectedCulture(e.target.value)}
            >
              <option value="">Semua kategori</option>
              {CULTURAL_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter produk"
              value={quickMode}
              onChange={(e) => setQuickMode(e.target.value)}
            >
              {Object.entries(modes).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <select aria-label="Urutkan" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="popular">Terlaris</option>
              <option value="price_asc">Harga termurah</option>
              <option value="price_desc">Harga tertinggi</option>
              <option value="rating">Rating tertinggi</option>
            </select>
            <a
              href="#wilayah"
              className="inline-flex items-center gap-1 px-3 text-sm font-semibold"
            >
              <Map size={16} />
              {selectedKabupaten || selectedProvince || activeIslandMeta?.shortLabel || 'Wilayah'}
            </a>
          </div>
          {selectedStoreId && (
            <p>Toko pilihan · {stores.find((s) => s.id === selectedStoreId)?.name}</p>
          )}
          {notice && (
            <div role="status" className="rounded-xl p-4 text-sm bg-amber-100 text-amber-950">
              {notice}
              <button className="ml-3 font-bold underline" onClick={() => retry((n) => n + 1)}>
                Coba lagi
              </button>
            </div>
          )}
          {loading ? (
            <Skeleton />
          ) : filteredProducts.length ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-5">
              {filteredProducts.map((product) => (
                <ProductCardNusa key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border p-8 text-center">
              <h3 className="font-bold">
                {quickMode === 'saved' ? 'Belum ada favorit yang cocok' : 'Produk tidak ditemukan'}
              </h3>
              <button
                onClick={resetAllFilters}
                className="mt-3 text-sm font-bold text-emerald-700 dark:text-emerald-300"
              >
                Tampilkan semua produk
              </button>
            </div>
          )}
        </section>
        <div id="ppob">
          <PpobQuickWidget />
        </div>
        <div id="voucher">
          {!vouchers.length && <p>Voucher belum tersedia.</p>}
          {/* SECTION 5: PUSAT KLAIM VOUCHER GRATIS ONGKIR & SUBSIDI DAERAH */}
          {vouchers.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-base flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-emerald-600" />
                  <span>Klaim Voucher Gratis Ongkir Hub BUMDes & Diskon UMKM</span>
                </h2>
                <Link
                  prefetch={false}
                  href="/checkout"
                  className="text-xs font-bold text-emerald-600 hover:underline"
                >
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
                      onClick={() => claim(v.id)}
                      disabled={pending || v.is_claimed || !v.quota}
                      className={`w-full py-1.5 rounded-lg text-xs font-extrabold transition ${
                        v.is_claimed
                          ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                      }`}
                    >
                      {v.is_used
                        ? 'Sudah dipakai'
                        : !v.quota
                          ? 'Habis'
                          : v.is_claimed
                            ? '✓ Sudah Diklaim'
                            : 'Klaim Voucher'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
        {/* SECTION 7: JELAJAH GEOGRAFIS & BUDAYA 38 PROVINSI (MULTI-LEVEL EXPLORER - PILAR 4) */}
        <section
          id="wilayah"
          className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-black text-lg flex items-center gap-2">
                <Map className="w-5 h-5 text-emerald-600" />
                <span>Jelajahi daerah asal</span>
              </h2>
              <p className="text-xs text-slate-500">
                Pilih pulau, provinsi, lalu kabupaten atau kota.
              </p>
            </div>
            {(selectedIsland ||
              selectedProvince ||
              selectedKabupaten ||
              selectedCulture ||
              quickMode !== 'all') && (
              <button
                onClick={resetAllFilters}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-xs font-bold"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Filter
              </button>
            )}
          </div>

          <button
            className="text-sm font-semibold text-emerald-700 dark:text-emerald-300"
            onClick={scrollToCatalog}
          >
            Lihat {filteredProducts.length} produk →
          </button>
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
              <div className="text-[10px] opacity-80">Semua wilayah</div>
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
                  }}
                  className={`p-3 rounded-2xl border text-left transition ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-emerald-500'
                  }`}
                >
                  <div className="font-mono text-xs font-semibold uppercase tracking-wide opacity-80">
                    {isl.code}
                  </div>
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
                {activeIslandMeta.label}: {activeIslandMeta.tagline}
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
                      onClick={() => setSelectedKabupaten(selectedKabupaten === kab ? '' : kab)}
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
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* SECTION 9: NUSAJASTIP PELANCONG KULINER SEGAR STRIP */}
        {jastipTrips.length > 0 && (
          <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-black text-base sm:text-lg flex items-center gap-2">
                  <Plane className="w-5 h-5 text-indigo-600" />
                  <span>
                    NusaJastip Pelancong — Titip Kuliner Basah & Oleh-Oleh Segar Antarkota
                  </span>
                </h2>
                <p className="text-xs text-slate-500">
                  Makanan basah yang tidak tahan ekspedisi biasa kini bisa dititipkan ke wisatawan
                  terverifikasi dengan Escrow NusaPay!
                </p>
              </div>
              <Link
                prefetch={false}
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
                    <div className="text-xs font-bold">
                      {trip.traveler_name} (⭐ {trip.traveler_rating})
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                      🍱 <strong>Bisa Titip:</strong> {trip.specialty_items}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      🕒 Berangkat: {trip.departure_date}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t dark:border-slate-700">
                    <span className="text-xs font-black text-emerald-700 dark:text-emerald-400">
                      Jasa {formatRupiah(trip.fee_per_kg)}/kg
                    </span>
                    <Link
                      prefetch={false}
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
      </div>
    </div>
  );
}
