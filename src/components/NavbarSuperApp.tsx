'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  MapPin,
  Search,
  ShoppingCart,
  Wallet,
  Zap,
  Sun,
  Moon,
  Store,
  PackageCheck,
  UserRound,
  ChevronDown,
  Menu,
  Plane,
  Building2,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { ModalDialog } from '@/components/ModalDialog';
import { BUYER_LOCATIONS, formatRupiah } from '@/lib/format';

export function NavbarSuperApp() {
  const {
    user,
    demoMode,
    cartCount,
    liteMode,
    setLiteMode,
    darkMode,
    setDarkMode,
    isOfflineSimulated,
    setIsOfflineSimulated,
    isNetworkOffline,
    isBrowserOffline,
    searchQuery,
    setSearchQuery,
    switchDemoRole,
    updateLocation,
    refreshAuth,
    showToast,
  } = useApp();

  const pathname = usePathname();
  const router = useRouter();

  const [showTopUp, setShowTopUp] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState(250000);
  const [topUpMethod, setTopUpMethod] = useState('Simulasi QRIS Nusantara');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);

  const [authForm, setAuthForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'buyer',
    storeName: '',
    kabupaten: 'Kab. Sleman',
    province: 'DI Yogyakarta',
    island: 'Jawa',
  });

  const submit = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch {
      if (showAuthModal) setAuthError('Koneksi terputus. Silakan coba lagi.');
      else showToast('Gagal terhubung. Periksa koneksi lalu coba lagi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pathname !== '/') router.push('/#katalog-utama');
    else document.getElementById('katalog-utama')?.scrollIntoView();
  };

  const handleRoleSwitch = async (
    role: 'buyer' | 'seller' | 'mitra' | 'admin',
    targetPath: string
  ) => {
    await submit(async () => {
      const ok = await switchDemoRole(role);
      if (!ok) return;
      setSearchQuery('');
      setShowAuthModal(false);
      router.push(targetPath);
    });
  };

  const handleTopUp = async () => {
    const res = await fetch('/api/wallet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'topup', amount: topUpAmount, method: topUpMethod }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error || 'Isi saldo gagal diproses.', 'error');
      return;
    }
    await refreshAuth();
    setShowTopUp(false);
    showToast(`Saldo simulasi bertambah ${formatRupiah(topUpAmount)}.`);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    await submit(async () => {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: authTab,
          ...authForm,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setAuthForm((form) => ({ ...form, password: '' }));
      if (!res.ok) {
        setAuthError(data.error || 'Autentikasi gagal. Periksa data Anda.');
        return;
      }
      await refreshAuth();
      setShowAuthModal(false);
      showToast(authTab === 'login' ? 'Berhasil masuk ke akun Anda.' : 'Akun baru berhasil dibuat.');
    });
  };

  const navLinks = [
    { href: '/', label: 'Katalog Utama', icon: ShoppingBag },
    { href: '/jastip', label: 'NusaJastip', icon: Plane },
    { href: '/seller', label: 'Portal Penjual UMKM', icon: Store },
    { href: '/mitra', label: 'Loket Mitra Warung', icon: Building2 },
    { href: '/orders', label: 'Riwayat Pesanan', icon: PackageCheck },
    ...(demoMode || user?.role === 'admin'
      ? [{ href: '/admin', label: 'Admin Dinas', icon: ShieldCheck }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]">
      {/* Top Utility Bar */}
      <div className="bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)]">
        <div className="market-width flex items-center justify-between gap-2 min-h-[44px] py-1 text-xs text-[var(--text-secondary)]">
          <label className="flex items-center gap-1.5 min-w-0 min-h-[44px]">
            <MapPin size={15} aria-hidden="true" className="text-[var(--brand-strong)] shrink-0" />
            <span className="hidden sm:inline">Kirim ke</span>
            <select
              id="nav-location-select"
              name="location"
              aria-label="Lokasi pengiriman"
              className="min-w-0 min-h-[36px] appearance-none bg-transparent font-semibold text-[var(--text-primary)] pr-1"
              value={user?.kabupaten || ''}
              onChange={(e) => {
                if (!user) return setShowAuthModal(true);
                const loc = BUYER_LOCATIONS.find((l) => l.kabupaten === e.target.value);
                if (loc) void submit(async () => { await updateLocation(loc); });
              }}
            >
              {!user && <option value="">Pilih lokasi</option>}
              {BUYER_LOCATIONS.map((loc) => (
                <option key={loc.kabupaten} value={loc.kabupaten} className="bg-[var(--surface-card)] text-[var(--text-primary)]">
                  {loc.kabupaten}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" size={14} className="shrink-0" />
          </label>

          <div className="flex shrink-0 items-center gap-1 sm:gap-3">
            {demoMode && (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="hidden sm:inline-flex min-h-[44px] items-center gap-1 px-2 rounded-lg font-semibold hover:bg-[var(--surface-card)]"
              >
                Mode demo <ChevronDown size={13} aria-hidden="true" />
              </button>
            )}
            <Link
              prefetch={false}
              href="/jastip"
              className="hidden lg:inline-flex min-h-[44px] items-center px-2 rounded-lg font-semibold hover:text-[var(--brand-strong)]"
            >
              NusaJastip
            </Link>
            <Link
              prefetch={false}
              href="/seller"
              className="hidden lg:inline-flex min-h-[44px] items-center gap-1.5 px-2 rounded-lg font-semibold hover:text-[var(--brand-strong)]"
            >
              <Store size={14} aria-hidden="true" /> Toko Saya
            </Link>
            <Link
              prefetch={false}
              href="/mitra"
              className="hidden xl:inline-flex min-h-[44px] items-center gap-1.5 px-2 rounded-lg font-semibold hover:text-[var(--brand-strong)]"
            >
              <Building2 size={14} aria-hidden="true" /> Mitra Warung
            </Link>
            {(demoMode || user?.role === 'admin') && (
              <Link
                prefetch={false}
                href="/admin"
                className="hidden xl:inline-flex min-h-[44px] items-center gap-1.5 px-2 rounded-lg font-semibold hover:text-[var(--brand-strong)]"
              >
                <ShieldCheck size={14} aria-hidden="true" /> Admin
              </Link>
            )}
            <button
              type="button"
              aria-pressed={liteMode}
              className={`inline-flex min-h-[44px] items-center gap-1.5 px-2.5 rounded-lg font-semibold transition-colors ${
                liteMode
                  ? 'bg-[var(--brand-soft)] text-[var(--brand-strong)]'
                  : 'hover:bg-[var(--surface-card)]'
              }`}
              onClick={() => setLiteMode(!liteMode)}
            >
              <Zap size={14} aria-hidden="true" fill={liteMode ? 'currentColor' : 'none'} />
              <span>Hemat Data</span>
            </button>
            <button
              type="button"
              aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              aria-pressed={darkMode}
              onClick={() => setDarkMode(!darkMode)}
              className="grid h-11 w-11 place-items-center rounded-lg hover:bg-[var(--surface-card)]"
            >
              {darkMode ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main Navigation Row */}
      <nav
        aria-label="Navigasi utama"
        className="market-width flex flex-wrap items-center gap-x-1.5 gap-y-2 py-2.5 md:py-3.5 md:gap-5"
      >
        <button
          type="button"
          onClick={() => setShowMobileNav(true)}
          aria-label="Buka menu navigasi"
          className="inline-flex lg:hidden h-11 w-11 sm:w-auto sm:px-2.5 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] text-xs font-bold hover:bg-[var(--bg-subtle)] shrink-0"
        >
          <Menu size={18} aria-hidden="true" />
          <span className="hidden sm:inline">Menu</span>
        </button>

        <Link
          prefetch={false}
          href="/"
          className="mr-auto flex items-center gap-1.5 font-display text-lg sm:text-xl lg:text-2xl font-bold tracking-tight text-[var(--brand-strong)] shrink-0"
          onClick={() => setSearchQuery('')}
        >
          <img width={32} height={28} className="w-7 sm:w-8 lg:w-9 h-auto" src="/nusa.svg" alt="" />
          <span>NusaRaya</span>
        </Link>

        <form
          onSubmit={handleSearchSubmit}
          role="search"
          className="order-last md:order-none relative flex w-full md:w-auto md:flex-1 items-center"
        >
          <input
            id="nav-search-input"
            name="q"
            type="search"
            aria-label="Cari produk, toko, atau daerah"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kopi Gayo, tenun Sumba, beras Merapi, atau daerah..."
            className="h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] pl-4 pr-14 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-700"
          />
          <button
            type="submit"
            aria-label="Cari produk"
            className="absolute right-1 grid h-9 w-11 place-items-center rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
          >
            <Search size={18} aria-hidden="true" />
          </button>
        </form>

        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => (user ? setShowTopUp(true) : setShowAuthModal(true))}
            className="hidden lg:inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-bold hover:bg-[var(--bg-subtle)] num-tabular"
          >
            <Wallet size={20} aria-hidden="true" className="text-[var(--brand-strong)]" />
            <span>{user ? formatRupiah(user.nusapay_balance) : 'NusaPay'}</span>
          </button>

          <Link
            prefetch={false}
            href="/orders"
            aria-label="Riwayat pesanan saya"
            title="Riwayat pesanan saya"
            className="grid h-11 w-11 place-items-center rounded-xl hover:bg-[var(--bg-subtle)]"
          >
            <PackageCheck size={21} aria-hidden="true" />
          </Link>

          <Link
            prefetch={false}
            href="/checkout"
            aria-label={`Keranjang belanja, ${cartCount} barang`}
            className="relative grid h-11 w-11 place-items-center rounded-xl hover:bg-[var(--bg-subtle)]"
          >
            <ShoppingCart size={21} aria-hidden="true" />
            {cartCount > 0 && (
              <span className="absolute top-1 right-0.5 min-w-[20px] h-5 px-1 grid place-items-center rounded-full bg-[#c2410c] text-white text-[11px] font-bold num-tabular">
                {cartCount}
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            aria-label="Menu akun"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] p-1 sm:pl-1.5 sm:pr-3 hover:bg-[var(--bg-subtle)]"
          >
            <span className="grid h-8 w-8 rounded-lg bg-[var(--brand-soft)] text-[var(--brand-strong)] place-items-center font-bold text-sm">
              {user ? user.name.trim().slice(0, 1).toUpperCase() : <UserRound size={17} aria-hidden="true" />}
            </span>
            <span className="hidden sm:block font-semibold text-sm max-w-24 truncate">
              {user ? user.name.trim().split(' ')[0] : 'Masuk'}
            </span>
            <ChevronDown size={14} aria-hidden="true" className="hidden sm:block" />
          </button>
        </div>
      </nav>

      {/* Honest Offline Banner: clickable only for simulation, status-only when genuinely offline */}
      {isNetworkOffline && (
        isOfflineSimulated && !isBrowserOffline ? (
          <button
            type="button"
            className="block w-full min-h-[44px] py-2 px-4 text-xs font-bold text-amber-950 bg-amber-200 hover:bg-amber-300"
            onClick={() => setIsOfflineSimulated(false)}
          >
            Simulasi offline aktif. Klik untuk kembali online.
          </button>
        ) : (
          <div
            role="status"
            className="w-full py-2.5 px-4 text-center text-xs font-bold text-amber-950 bg-amber-200"
          >
            Perangkat sedang offline. Menampilkan katalog tersimpan terakhir.
          </div>
        )
      )}

      {/* Mobile Navigation Drawer Dialog */}
      <ModalDialog
        open={showMobileNav}
        title="Navigasi NusaRaya"
        onClose={() => setShowMobileNav(false)}
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-2">
          {user && (
            <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 mb-3">
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">{user.name}</div>
                <div className="text-xs text-[var(--text-secondary)] num-tabular">
                  NusaPay: {formatRupiah(user.nusapay_balance)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowMobileNav(false);
                  setShowTopUp(true);
                }}
                className="min-h-[44px] px-3 rounded-xl bg-emerald-700 text-white text-xs font-bold shrink-0"
              >
                Dompet
              </button>
            </div>
          )}

          <nav aria-label="Menu portal mobile" className="space-y-1.5">
            {navLinks.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setShowMobileNav(false)}
                  className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold border transition-colors ${
                    active
                      ? 'bg-[var(--brand-soft)] border-emerald-700 text-[var(--brand-strong)]'
                      : 'border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </ModalDialog>

      {/* NusaPay Top-Up Modal */}
      <ModalDialog
        open={showTopUp}
        title="Dompet NusaPay"
        onClose={() => setShowTopUp(false)}
        busy={busy}
      >
        <div className="space-y-4 text-sm">
          <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between">
            <span className="text-[var(--text-secondary)] font-medium">Saldo aktif</span>
            <strong className="text-lg font-extrabold text-[var(--brand-strong)] num-tabular">
              {formatRupiah(user?.nusapay_balance || 0)}
            </strong>
          </div>

          {!demoMode ? (
            <div className="p-4 rounded-xl border border-amber-700/40 bg-amber-50 dark:bg-amber-950/50 text-xs text-amber-950 dark:text-amber-100 space-y-1.5">
              <p className="font-bold">Mode Non-Demo Aktif</p>
              <p>
                Pengisian saldo instan dinonaktifkan di luar mode demo karena belum terhubung ke
                gerbang pembayaran produksi.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[var(--text-secondary)]">
                  Pilih nominal simulasi isi saldo
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[100000, 250000, 500000, 1000000, 2500000, 5000000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTopUpAmount(amt)}
                      className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold border num-tabular transition-colors ${
                        topUpAmount === amt
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'border-[var(--border-subtle)] hover:border-emerald-700'
                      }`}
                    >
                      {formatRupiah(amt)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="topup-method" className="block text-xs font-bold mb-1.5">
                  Kanal simulasi pembayaran
                </label>
                <select
                  id="topup-method"
                  value={topUpMethod}
                  onChange={(e) => setTopUpMethod(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm"
                >
                  <option>Simulasi QRIS Nusantara</option>
                  <option>Simulasi BRI Virtual Account (Briva)</option>
                  <option>Simulasi BPD Bank Daerah</option>
                  <option>Simulasi Setor Tunai Agen Mitra / BUMDes</option>
                </select>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void submit(handleTopUp)}
                className="w-full min-h-[44px] py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm disabled:opacity-60"
              >
                {busy ? 'Memproses...' : `Simulasikan Isi Saldo ${formatRupiah(topUpAmount)}`}
              </button>
            </>
          )}
        </div>
      </ModalDialog>

      {/* Account, Demo Role Switch & Login/Register Modal */}
      <ModalDialog
        open={showAuthModal}
        title="Akun NusaRaya"
        onClose={() => setShowAuthModal(false)}
        busy={busy}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            {user && (
              <button
                type="button"
                className="min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] num-tabular"
                onClick={() => {
                  setShowAuthModal(false);
                  setShowTopUp(true);
                }}
              >
                NusaPay: {formatRupiah(user.nusapay_balance)}
              </button>
            )}
            <button
              type="button"
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]"
              onClick={() => {
                setIsOfflineSimulated(!isOfflineSimulated);
                setShowAuthModal(false);
              }}
            >
              {isOfflineSimulated ? 'Matikan simulasi offline' : 'Simulasi offline'}
            </button>
            {user && (
              <button
                type="button"
                disabled={busy}
                className="min-h-[44px] px-3 rounded-xl border border-red-700/40 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
                onClick={() =>
                  void submit(async () => {
                    const res = await fetch('/api/auth', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ action: 'logout' }),
                    });
                    if (!res.ok) throw new Error('logout');
                    window.location.assign('/');
                  })
                }
              >
                Keluar
              </button>
            )}
          </div>

          {demoMode && (
            <div className="p-3.5 rounded-xl bg-[var(--brand-soft)] border border-emerald-700/30 text-xs space-y-2.5">
              <div className="font-bold text-[var(--brand-strong)]">
                Akun aktif: {user?.name || 'Belum masuk'} {user?.role ? `(${user.role.toUpperCase()})` : ''}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { role: 'buyer', path: '/', label: 'Pembeli (Budi)', icon: ShoppingBag },
                  { role: 'seller', path: '/seller', label: 'Penjual Kopi Gayo', icon: Store },
                  { role: 'mitra', path: '/mitra', label: 'Mitra BUMDes', icon: Building2 },
                  { role: 'admin', path: '/admin', label: 'Admin Dinas', icon: ShieldCheck },
                ] as const).map(({ role, path, label, icon: Icon }) => (
                  <button
                    key={role}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRoleSwitch(role, path)}
                    className="min-h-[44px] py-2 px-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-emerald-700 text-left font-semibold flex items-center gap-2 disabled:opacity-60"
                  >
                    <Icon size={15} aria-hidden="true" className="text-[var(--brand-strong)] shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div role="tablist" aria-label="Pilihan masuk atau daftar" className="flex gap-2 text-xs font-bold">
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'login'}
              onClick={() => {
                setAuthTab('login');
                setAuthError('');
              }}
              className={`flex-1 min-h-[44px] rounded-xl transition-colors ${
                authTab === 'login'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
              }`}
            >
              Masuk Email
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'register'}
              onClick={() => {
                setAuthTab('register');
                setAuthError('');
              }}
              className={`flex-1 min-h-[44px] rounded-xl transition-colors ${
                authTab === 'register'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
              }`}
            >
              Daftar Akun Baru
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3 text-sm">
            {authTab === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-bold mb-1">
                    Nama lengkap
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    placeholder="Masukkan nama lengkap"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-role" className="block text-xs font-bold mb-1">
                    Peran akun
                  </label>
                  <select
                    id="auth-role"
                    value={authForm.role}
                    onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
                  >
                    <option value="buyer">Pembeli</option>
                    <option value="seller">Penjual UMKM / Koperasi Daerah</option>
                    {demoMode && <option value="mitra">Mitra Warung / Loket BUMDes</option>}
                  </select>
                </div>
                {authForm.role === 'seller' && (
                  <div>
                    <label htmlFor="auth-store" className="block text-xs font-bold mb-1">
                      Nama toko UMKM (opsional)
                    </label>
                    <input
                      id="auth-store"
                      type="text"
                      placeholder="Contoh: Koperasi Kopi Gayo"
                      value={authForm.storeName}
                      onChange={(e) => setAuthForm({ ...authForm, storeName: e.target.value })}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
                    />
                  </div>
                )}
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-bold mb-1">
                Alamat email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                placeholder="email@contoh.id"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-bold mb-1">
                Kata sandi {authTab === 'register' && '(minimal 8 karakter)'}
              </label>
              <input
                id="auth-password"
                type="password"
                minLength={authTab === 'register' ? 8 : 1}
                autoComplete={authTab === 'register' ? 'new-password' : 'current-password'}
                required
                placeholder="Masukkan kata sandi"
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
              />
            </div>

            {authError && (
              <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-300">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold disabled:opacity-60"
            >
              {busy ? 'Memproses...' : authTab === 'login' ? 'Masuk ke Akun' : 'Buat Akun & Masuk'}
            </button>
          </form>
        </div>
      </ModalDialog>
    </header>
  );
}
