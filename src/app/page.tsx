'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Ticket,
  Map,
  Plane,
  Store,
  RotateCcw,
  MessageCircle,
  MapPin,
  Star,
  Clock,
  BadgeCheck,
  ArrowRight,
} from 'lucide-react';
import { MarketHighlights, FlashHeading, type Highlight } from '@/components/MarketHighlights';
import type { Product } from '@/lib/catalog';
import { useApp } from '@/context/AppContext';
import {
  CULTURAL_CATEGORIES,
  ISLAND_REGIONS,
  formatRating,
  formatRupiah,
  formatStoreBadge,
} from '@/lib/format';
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
          className="rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] h-96 motion-safe:animate-pulse"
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
          setNotice('Menampilkan katalog tersimpan offline. Harga dan stok diperiksa ulang saat online.');
        } catch {
          setNotice('Katalog gagal dimuat. Periksa koneksi internet lalu coba lagi.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void catalog();
    if (!isNetworkOffline) {
      load('/api/vouchers')
        .then((data) => {
          if (!signal.aborted) setVouchers(data.vouchers || []);
        })
        .catch(() => {
          if (!controller.signal.aborted) setVouchers([]);
        });
      load('/api/jastip')
        .then((data) => {
          if (!signal.aborted) setJastipTrips((data.trips || []).slice(0, 3));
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
    if (!user) return showToast('Masuk terlebih dahulu melalui menu akun.', 'info');
    setPending(true);
    try {
      const res = await fetch(voucherId ? '/api/vouchers' : '/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(voucherId ? { voucher_id: voucherId } : { action: 'checkin' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return showToast(data.error || 'Permintaan klaim gagal.', 'error');
      await refreshAuth();
      if (voucherId) {
        setVouchers((list) =>
          list.map((v) => (v.id === voucherId ? { ...v, is_claimed: true } : v))
        );
      }
      showToast(
        data.message || 'Voucher berhasil diklaim dan siap dipakai saat checkout.',
        data.ok ? 'success' : 'info'
      );
    } catch {
      showToast('Klaim gagal. Periksa koneksi internet Anda.', 'error');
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
      <MarketHighlights explore={explore} checkIn={() => void claim()} />

      {/* Flash Sale Row */}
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
          <div className="surface-card rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            {notice || 'Belum ada produk promo aktif saat ini.'}
          </div>
        )}
      </section>

      <div className="mt-10 space-y-10">
        {/* Main Product Catalog */}
        <section id="katalog-utama" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              {searchQuery
                ? `Hasil pencarian "${searchQuery}"`
                : quickMode === 'saved'
                ? 'Daftar favorit saya'
                : 'Katalog produk UMKM'}
              <span
                className="text-sm font-sans font-semibold text-[var(--text-secondary)] ml-2 num-tabular"
                aria-live="polite"
              >
                ({filteredProducts.length} produk)
              </span>
            </h2>
            <button
              type="button"
              className="inline-flex min-h-[44px] items-center gap-1.5 px-3 rounded-xl text-sm text-[var(--brand-strong)] font-bold hover:bg-[var(--bg-subtle)]"
              onClick={resetAllFilters}
            >
              <RotateCcw size={15} aria-hidden="true" /> Reset filter
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              id="catalog-culture-filter"
              name="culture"
              aria-label="Filter kategori budaya"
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
              id="catalog-mode-filter"
              name="mode"
              aria-label="Filter jenis layanan produk"
              value={quickMode}
              onChange={(e) => setQuickMode(e.target.value)}
            >
              {Object.entries(modes).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <select
              id="catalog-sort-select"
              name="sort"
              aria-label="Urutkan produk"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="popular">Terlaris</option>
              <option value="price_asc">Harga termurah</option>
              <option value="price_desc">Harga tertinggi</option>
              <option value="rating">Penilaian tertinggi</option>
            </select>
            <a
              href="#wilayah"
              className="inline-flex min-h-[44px] items-center gap-1.5 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-sm font-semibold hover:border-emerald-700"
            >
              <Map size={16} aria-hidden="true" className="text-[var(--brand-strong)]" />
              <span>
                {selectedKabupaten || selectedProvince || activeIslandMeta?.shortLabel || 'Pilih wilayah'}
              </span>
            </a>
          </div>

          {selectedStoreId && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-[var(--text-secondary)]">
                Menampilkan toko: <strong>{stores.find((s) => s.id === selectedStoreId)?.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => setSelectedStoreId(null)}
                className="min-h-[36px] px-2.5 rounded-lg text-xs font-bold text-red-700 dark:text-red-300 underline"
              >
                Tampilkan semua toko
              </button>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="rounded-xl p-4 text-sm bg-amber-100 dark:bg-amber-950/60 border border-amber-700/30 text-amber-950 dark:text-amber-100 flex flex-wrap items-center justify-between gap-2"
            >
              <span>{notice}</span>
              <button
                type="button"
                className="min-h-[44px] px-3 rounded-lg font-bold underline"
                onClick={() => retry((n) => n + 1)}
              >
                Muat ulang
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
            <div className="surface-card rounded-2xl p-8 text-center space-y-3">
              <h3 className="font-bold text-base">
                {quickMode === 'saved'
                  ? 'Belum ada produk di daftar favorit Anda'
                  : 'Tidak ada produk yang cocok dengan filter ini'}
              </h3>
              <p className="text-sm text-[var(--text-secondary)]">
                Coba ubah kata kunci pencarian atau reset filter wilayah dan kategori.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-sm font-bold text-white"
              >
                Tampilkan semua produk
              </button>
            </div>
          )}
        </section>

        {/* PPOB Widget */}
        <div id="ppob">
          <PpobQuickWidget />
        </div>

        {/* Voucher Claim Center */}
        <section id="voucher" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2">
              <Ticket size={20} aria-hidden="true" className="text-[var(--brand-strong)]" />
              <span>Voucher Ongkir Hub BUMDes & Diskon UMKM</span>
            </h2>
            <Link
              prefetch={false}
              href="/checkout"
              className="inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-[var(--brand-strong)] hover:underline"
            >
              <span>Gunakan di Checkout</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          {!vouchers.length ? (
            <div className="surface-card rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
              {isNetworkOffline
                ? 'Daftar voucher tidak tersedia dalam mode offline.'
                : 'Belum ada voucher aktif saat ini.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {vouchers.map((v) => (
                <div
                  key={v.id}
                  className="surface-card p-4 rounded-2xl flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <span className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-emerald-700 text-white">
                      {v.badge_text}
                    </span>
                    <div className="font-bold text-sm leading-snug line-clamp-2">{v.title}</div>
                    <div className="text-xs text-[var(--text-secondary)] num-tabular">
                      Kode: <strong className="font-mono text-[var(--text-primary)]">{v.code}</strong>
                      <br />
                      Min. belanja {formatRupiah(v.min_purchase)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void claim(v.id)}
                    disabled={pending || v.is_claimed || !v.quota}
                    className={`w-full min-h-[44px] rounded-xl text-xs font-bold transition-colors ${
                      v.is_claimed
                        ? 'bg-[var(--brand-soft)] text-[var(--brand-strong)]'
                        : 'bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-50'
                    }`}
                  >
                    {v.is_used
                      ? 'Sudah dipakai'
                      : !v.quota
                      ? 'Kuota habis'
                      : v.is_claimed
                      ? 'Sudah diklaim'
                      : 'Klaim voucher'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Regional Explorer */}
        <section id="wilayah" className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2">
                <Map size={20} aria-hidden="true" className="text-[var(--brand-strong)]" />
                <span>Jelajah Daerah Asal Nusantara</span>
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
                Saring produk berdasarkan 6 kepulauan, 20 provinsi contoh, hingga kabupaten dan kategori budaya.
              </p>
            </div>
            {(selectedIsland ||
              selectedProvince ||
              selectedKabupaten ||
              selectedCulture ||
              quickMode !== 'all') && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex min-h-[44px] items-center gap-1.5 px-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-xs font-bold border border-red-700/20"
              >
                <RotateCcw size={14} aria-hidden="true" /> Reset filter
              </button>
            )}
          </div>

          <button
            type="button"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-[var(--brand-strong)] hover:underline"
            onClick={scrollToCatalog}
          >
            <span>Lihat {filteredProducts.length} produk sesuai pilihan</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSelectedIsland('');
                setSelectedProvince('');
                setSelectedKabupaten('');
              }}
              className={`min-h-[80px] p-3 rounded-xl border text-left transition-colors ${
                selectedIsland === ''
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] hover:border-emerald-700'
              }`}
            >
              <div className="font-mono text-xs font-bold uppercase tracking-wide opacity-85">
                IDN
              </div>
              <div className="font-bold text-xs mt-1">Seluruh Nusantara</div>
              <div className="text-[11px] opacity-85">Semua wilayah</div>
            </button>

            {ISLAND_REGIONS.map((isl) => {
              const active = selectedIsland === isl.id;
              return (
                <button
                  key={isl.id}
                  type="button"
                  onClick={() => {
                    setSelectedIsland(isl.id);
                    setSelectedProvince('');
                    setSelectedKabupaten('');
                  }}
                  className={`min-h-[80px] p-3 rounded-xl border text-left transition-colors ${
                    active
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] hover:border-emerald-700'
                  }`}
                >
                  <div className="font-mono text-xs font-bold uppercase tracking-wide opacity-85">
                    {isl.code}
                  </div>
                  <div className="font-bold text-xs mt-1">{isl.shortLabel}</div>
                  <div className="text-[11px] opacity-85 line-clamp-1">
                    {isl.provinces.length} provinsi
                  </div>
                </button>
              );
            })}
          </div>

          {activeIslandMeta && (
            <div className="p-4 rounded-xl bg-[var(--brand-soft)] border border-emerald-700/25 space-y-3">
              <div className="text-xs sm:text-sm font-bold text-[var(--brand-strong)]">
                {activeIslandMeta.label}: {activeIslandMeta.tagline}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[var(--text-secondary)]">Provinsi:</span>
                {activeIslandMeta.provinces.map((prov) => (
                  <button
                    key={prov.name}
                    type="button"
                    onClick={() => {
                      setSelectedProvince(selectedProvince === prov.name ? '' : prov.name);
                      setSelectedKabupaten('');
                    }}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border transition-colors ${
                      selectedProvince === prov.name
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-[var(--surface-card)] border-[var(--border-subtle)] hover:border-emerald-700'
                    }`}
                  >
                    {prov.name}
                  </button>
                ))}
              </div>

              {activeProvinceMeta && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-bold text-[var(--text-secondary)]">
                    Kabupaten / Kota:
                  </span>
                  {activeProvinceMeta.kabupatens.map((kab) => (
                    <button
                      key={kab}
                      type="button"
                      onClick={() => setSelectedKabupaten(selectedKabupaten === kab ? '' : kab)}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 px-3.5 rounded-xl text-xs font-bold border transition-colors ${
                        selectedKabupaten === kab
                          ? 'bg-[#b45309] text-white border-[#b45309]'
                          : 'bg-[var(--surface-card)] border-[var(--border-subtle)] hover:border-[#b45309]'
                      }`}
                    >
                      <MapPin size={13} aria-hidden="true" />
                      <span>{kab}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
            {CULTURAL_CATEGORIES.map((cat) => {
              const active = selectedCulture === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCulture(active ? '' : cat.id)}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold shrink-0 border transition-colors ${
                    active
                      ? 'bg-[#b45309] text-white border-[#b45309]'
                      : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] hover:border-[#b45309]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* NusaJastip Strip */}
        {jastipTrips.length > 0 && (
          <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2">
                  <Plane size={20} aria-hidden="true" className="text-[var(--brand-strong)]" />
                  <span>NusaJastip Pelancong: Titip Kuliner Segar Antarkota</span>
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
                  Titipkan kuliner basah daerah kepada pelancong yang pulang ke kota Anda dengan dana rekening bersama NusaPay.
                </p>
              </div>
              <Link
                prefetch={false}
                href="/jastip"
                className="inline-flex min-h-[44px] items-center gap-1.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                <span>Buka Portal NusaJastip</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {jastipTrips.map((trip) => (
                <div
                  key={trip.id}
                  className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--brand-strong)]">
                        {trip.origin_city} ke {trip.destination_city}
                      </span>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-[var(--brand-soft)] text-[var(--brand-strong)] num-tabular">
                        Sisa {trip.remaining_kg} kg
                      </span>
                    </div>
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <span>{trip.traveler_name}</span>
                      <span className="inline-flex items-center gap-0.5 text-[var(--text-secondary)] num-tabular">
                        <Star size={12} aria-hidden="true" className="fill-amber-500 text-amber-500" />
                        {formatRating(trip.traveler_rating)}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                      <strong>Rekomendasi:</strong> {trip.specialty_items}
                    </p>
                    <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1">
                      <Clock size={13} aria-hidden="true" />
                      <span>Berangkat: {trip.departure_date}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2.5 border-t border-[var(--border-subtle)]">
                    <span className="text-sm font-extrabold text-[var(--brand-strong)] num-tabular">
                      {formatRupiah(trip.fee_per_kg)} / kg
                    </span>
                    <Link
                      prefetch={false}
                      href="/jastip"
                      className="inline-flex min-h-[44px] items-center px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                    >
                      Titip Sekarang
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Regional Stores Directory */}
        {stores.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2">
                <Store size={20} aria-hidden="true" className="text-[var(--brand-strong)]" />
                <span>Sentra UMKM, Koperasi & BUMDes Daerah</span>
              </h2>
              {selectedStoreId && (
                <button
                  type="button"
                  onClick={() => setSelectedStoreId(null)}
                  className="min-h-[44px] px-3 text-xs font-bold text-red-700 dark:text-red-300 underline"
                >
                  Tampilkan Semua Toko
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {stores.slice(0, 8).map((s) => (
                <div
                  key={s.id}
                  className={`surface-card p-4 rounded-2xl flex flex-col justify-between gap-3 transition-colors ${
                    selectedStoreId === s.id ? 'border-emerald-700 ring-2 ring-emerald-700/20' : ''
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-md bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                        {formatStoreBadge(s.badge)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] num-tabular">
                        <Star size={13} aria-hidden="true" className="fill-amber-500 text-amber-500" />
                        {formatRating(s.rating)}
                      </span>
                    </div>
                    <div className="font-bold text-sm line-clamp-1">{s.name}</div>
                    <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1">
                      <MapPin size={13} aria-hidden="true" className="shrink-0" />
                      <span className="truncate">
                        {s.kabupaten}, {s.province}
                      </span>
                    </div>
                    {s.cert_number && (
                      <div className="text-xs text-[var(--brand-strong)] font-semibold flex items-center gap-1 truncate">
                        <BadgeCheck size={14} aria-hidden="true" className="shrink-0" />
                        <span className="truncate font-mono">{s.cert_number}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStoreId(selectedStoreId === s.id ? null : s.id);
                        scrollToCatalog();
                      }}
                      className="flex-1 min-h-[44px] px-3 rounded-xl bg-[var(--brand-soft)] hover:bg-emerald-700 hover:text-white text-[var(--brand-strong)] text-xs font-bold transition-colors"
                    >
                      {selectedStoreId === s.id ? 'Dipilih' : 'Lihat Produk'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Chat dengan ${s.name}`}
                      onClick={() => openStoreChat(s.id, s.name)}
                      className="min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] hover:border-emerald-700 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <MessageCircle size={14} aria-hidden="true" />
                      <span>Chat</span>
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
