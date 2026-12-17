'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  MapPin,
  Search,
  ShoppingCart,
  Wallet,
  Coins,
  Zap,
  Wifi,
  WifiOff,
  Sun,
  Moon,
  Store,
  ShieldCheck,
  Plane,
  PackageCheck,
  UserCheck,
  PlusCircle,
  X,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { BUYER_LOCATIONS, formatRupiah } from '@/lib/format';

export function NavbarSuperApp() {
  const {
    user,
    cartCount,
    liteMode,
    setLiteMode,
    darkMode,
    setDarkMode,
    isOfflineSimulated,
    setIsOfflineSimulated,
    isNetworkOffline,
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
  const [topUpMethod, setTopUpMethod] = useState('QRIS Nusantara Dinamis');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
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

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pathname !== '/') {
      router.push('/');
    }
  };

  const handleRoleSwitch = async (role: 'buyer' | 'seller' | 'mitra' | 'admin', targetPath: string) => {
    await switchDemoRole(role);
    router.push(targetPath);
  };

  const handleTopUp = async () => {
    const res = await fetch('/api/wallet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'topup', amount: topUpAmount, method: topUpMethod }),
    });
    if (res.ok) {
      await refreshAuth();
      setShowTopUp(false);
      showToast(`Top-Up ${formatRupiah(topUpAmount)} via ${topUpMethod} berhasil masuk NusaPay!`);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: authTab,
        ...authForm,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Autentikasi gagal', 'error');
      return;
    }
    await refreshAuth();
    setShowAuthModal(false);
    showToast(authTab === 'login' ? 'Berhasil masuk!' : 'Akun baru berhasil dibuat!');
  };

  const trendingChips = [
    'Kopi Gayo',
    'Batik Tulis',
    'Beras Merapi',
    'Tenun Sumba',
    'Rendang Padang',
    'Durian Parigi',
    'Cakalang Fufu',
    'Rotan Borneo',
  ];

  return (
    <header className="sticky top-0 z-40 shadow-sm">
      {/* Offline Mode Warning Banner */}
      {isNetworkOffline && (
        <div className="bg-amber-500 text-slate-950 text-xs font-bold px-4 py-1.5 text-center flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5" />
          <span>
            MODE OFFLINE / SINYAL DESA TERPUTUS — Menampilkan Katalog Tersimpan dari Offline Cache Perangkat!
          </span>
          {isOfflineSimulated && (
            <button
              onClick={() => setIsOfflineSimulated(false)}
              className="underline ml-2 font-extrabold"
            >
              Sambungkan Kembali
            </button>
          )}
        </div>
      )}

      {/* 1. Top Super-App Utility & Role Switcher Strip */}
      <div className="bg-emerald-950 text-emerald-50 text-xs border-b border-emerald-900">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2">
          {/* Location Selector for Hyper-local Shipping */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-emerald-900/80 px-2.5 py-1 rounded-full border border-emerald-700/60">
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-emerald-200 hidden sm:inline">Kirim ke:</span>
              <select
                aria-label="Pilih Kabupaten Pengiriman"
                value={user?.kabupaten || 'Kab. Sleman'}
                onChange={(e) => {
                  const found = BUYER_LOCATIONS.find((l) => l.kabupaten === e.target.value);
                  if (found) updateLocation(found);
                }}
                className="bg-transparent font-semibold text-white focus:outline-none cursor-pointer"
              >
                {BUYER_LOCATIONS.map((loc) => (
                  <option key={loc.kabupaten} value={loc.kabupaten} className="text-slate-900">
                    {loc.kabupaten}, {loc.province}
                  </option>
                ))}
              </select>
            </div>

            {/* Lite Mode 3G Toggle (Pillar 5) */}
            <button
              onClick={() => setLiteMode(!liteMode)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold transition ${
                liteMode
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'bg-emerald-900/70 text-emerald-100 hover:bg-emerald-800'
              }`}
              title="Kompres aset visual untuk koneksi 3G/Edge di daerah pelosok"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{liteMode ? 'Lite 3G Aktif (-78% Data)' : 'Mode Hemat 3G'}</span>
            </button>

            {/* Offline Cache Simulator Toggle */}
            <button
              onClick={() => setIsOfflineSimulated(!isOfflineSimulated)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full font-medium transition ${
                isNetworkOffline
                  ? 'bg-red-500 text-white'
                  : 'bg-emerald-900/70 text-emerald-200 hover:bg-emerald-800'
              }`}
              title="Uji ketahanan PWA Offline Catalog Cache saat sinyal hilang"
            >
              {isNetworkOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">
                {isNetworkOffline ? 'Offline Cache' : 'Uji Offline'}
              </span>
            </button>
          </div>

          {/* 1-Click Ecosystem Role Switcher */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-emerald-300 hidden lg:inline mr-1">1-Klik Pindah Portal:</span>
            <button
              onClick={() => handleRoleSwitch('buyer', '/')}
              className={`px-2.5 py-0.5 rounded-full font-semibold transition ${
                user?.role === 'buyer' && pathname === '/'
                  ? 'bg-emerald-500 text-white'
                  : 'bg-emerald-900/80 hover:bg-emerald-800 text-emerald-100'
              }`}
            >
              🛒 Pembeli
            </button>
            <button
              onClick={() => handleRoleSwitch('seller', '/seller')}
              className={`px-2.5 py-0.5 rounded-full font-semibold transition ${
                pathname.startsWith('/seller')
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-emerald-900/80 hover:bg-emerald-800 text-emerald-100'
              }`}
            >
              🏪 Seller UMKM (AI & POS)
            </button>
            <button
              onClick={() => handleRoleSwitch('mitra', '/mitra')}
              className={`px-2.5 py-0.5 rounded-full font-semibold transition ${
                pathname.startsWith('/mitra')
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-emerald-900/80 hover:bg-emerald-800 text-emerald-100'
              }`}
            >
              🏠 Mitra Warung & BUMDes
            </button>
            <button
              onClick={() => handleRoleSwitch('admin', '/admin')}
              className={`px-2.5 py-0.5 rounded-full font-semibold transition ${
                pathname.startsWith('/admin')
                  ? 'bg-rose-500 text-white'
                  : 'bg-emerald-900/80 hover:bg-emerald-800 text-emerald-100'
              }`}
            >
              🛡️ Admin Dinas
            </button>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-1 rounded-full bg-emerald-900 hover:bg-emerald-800 text-amber-300 ml-1"
              aria-label="Toggle Dark Mode"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* 2. Main Super-App Search & Wallet Header */}
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3 flex-wrap lg:flex-nowrap">
            {/* Brand Logo */}
            <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 via-teal-600 to-amber-500 flex items-center justify-center text-white font-black text-xl shadow-md group-hover:scale-105 transition">
                N
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-xl tracking-tight text-emerald-700 dark:text-emerald-400">
                    NusaRaya
                  </span>
                  <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                    38 Provinsi
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-none">
                  UMKM • BUMDes • Logistik Desa • PPOB
                </p>
              </div>
            </Link>

            {/* Central Smart Search Bar */}
            <form onSubmit={handleSearchSubmit} className="flex-1 min-w-[240px] max-w-2xl">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (pathname !== '/') router.push('/');
                  }}
                  placeholder="Cari Kopi Gayo, Batik Tulis Pekalongan, Beras Merapi, PO Panen, Grosir Warung..."
                  className="w-full pl-10 pr-24 py-2.5 text-sm rounded-xl border-2 border-emerald-600/70 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:border-emerald-600 dark:text-white"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-20 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  className="absolute right-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                >
                  Cari
                </button>
              </div>
            </form>

            {/* Right Action Buttons: Wallet, Jastip, Orders, Cart, Account */}
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {/* NusaPay Quick Pill */}
              <button
                onClick={() => setShowTopUp(true)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/70 border border-emerald-200 dark:border-emerald-800 text-left transition"
              >
                <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <span>NusaPay</span>
                    <PlusCircle className="w-3 h-3 text-emerald-600" />
                  </div>
                  <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                    {formatRupiah(user?.nusapay_balance || 0)}
                  </div>
                </div>
              </button>

              {/* Koin Nusa Pill */}
              <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800">
                <Coins className="w-4 h-4 text-amber-500" />
                <div>
                  <div className="text-[10px] text-amber-700 dark:text-amber-300">Koin Nusa</div>
                  <div className="text-xs font-extrabold text-amber-800 dark:text-amber-200">
                    {(user?.nusa_coins || 0).toLocaleString('id-ID')}
                  </div>
                </div>
              </div>

              {/* Cart & Checkout Link */}
              <Link
                href="/checkout"
                className="relative flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
              >
                <ShoppingCart className="w-4 h-4" />
                <span className="hidden sm:inline">Keranjang</span>
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black">
                  {cartCount}
                </span>
              </Link>

              {/* Account / Auth Button */}
              <button
                onClick={() => setShowAuthModal(true)}
                className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
              >
                <UserCheck className="w-4 h-4 text-emerald-600" />
                <span className="max-w-[100px] truncate">{user?.name?.split(' ')[0] || 'Akun'}</span>
              </button>
            </div>
          </div>

          {/* 3. Sub-Navigation & Trending Regional Chips */}
          <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar text-xs pt-0.5">
            <nav className="flex items-center gap-1.5 shrink-0">
              <Link
                href="/"
                className={`px-3 py-1 rounded-lg font-bold transition ${
                  pathname === '/'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                🏠 Beranda Super-App
              </Link>
              <Link
                href="/jastip"
                className={`flex items-center gap-1 px-3 py-1 rounded-lg font-bold transition ${
                  pathname.startsWith('/jastip')
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Plane className="w-3.5 h-3.5 text-amber-500" />
                <span>NusaJastip Pelancong</span>
              </Link>
              <Link
                href="/orders"
                className={`flex items-center gap-1 px-3 py-1 rounded-lg font-bold transition ${
                  pathname.startsWith('/orders')
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <PackageCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>Pesanan & Lacak Kurir</span>
              </Link>
              <Link
                href="/seller"
                className={`flex items-center gap-1 px-3 py-1 rounded-lg font-bold transition ${
                  pathname.startsWith('/seller')
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Store className="w-3.5 h-3.5 text-amber-600" />
                <span>Seller UMKM & POS</span>
              </Link>
              <Link
                href="/mitra"
                className={`flex items-center gap-1 px-3 py-1 rounded-lg font-bold transition ${
                  pathname.startsWith('/mitra')
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>🏪 Loket Mitra & BUMDes</span>
              </Link>
              <Link
                href="/admin"
                className={`flex items-center gap-1 px-3 py-1 rounded-lg font-bold transition ${
                  pathname.startsWith('/admin')
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-rose-500" />
                <span>Sertifikasi Dinas</span>
              </Link>
            </nav>

            <div className="hidden lg:flex items-center gap-1.5 text-[11px] text-slate-500 shrink-0">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">Populer:</span>
              {trendingChips.slice(0, 5).map((chip) => (
                <button
                  key={chip}
                  onClick={() => {
                    setSearchQuery(chip);
                    if (pathname !== '/') router.push('/');
                  }}
                  className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-slate-700 dark:text-slate-300 transition"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* NusaPay Top-Up Modal */}
      {showTopUp && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-extrabold text-lg flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-600" />
                <span>Isi Saldo Dompet NusaPay</span>
              </h3>
              <button onClick={() => setShowTopUp(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Saldo saat ini:{' '}
              <strong className="text-emerald-600">{formatRupiah(user?.nusapay_balance || 0)}</strong>
            </p>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {[100000, 250000, 500000, 1000000, 2500000, 5000000].map((amt) => (
                <button
                  key={amt}
                  onClick={() => setTopUpAmount(amt)}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                    topUpAmount === amt
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'border-slate-200 dark:border-slate-700 hover:border-emerald-500'
                  }`}
                >
                  {formatRupiah(amt)}
                </button>
              ))}
            </div>
            <label className="block text-xs font-bold mb-1">Metode Inklusi Keuangan Daerah</label>
            <select
              value={topUpMethod}
              onChange={(e) => setTopUpMethod(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm mb-4"
            >
              <option>QRIS Nusantara Dinamis (Bebas Biaya Admin)</option>
              <option>BRI Virtual Account (Briva Pelosok Desa)</option>
              <option>BPD Bank Pembangunan Daerah (Jatim/Jateng/Nagari/Sulselbar)</option>
              <option>Mandiri / BNI / BCA / BSI Syariah VA</option>
              <option>Setor Tunai di Loket Agen Mitra Warung / BUMDes</option>
            </select>
            <button
              onClick={handleTopUp}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-lg"
            >
              Konfirmasi Top-Up {formatRupiah(topUpAmount)} Instan
            </button>
          </div>
        </div>
      )}

      {/* Login / Register & Demo Account Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-extrabold text-lg">Akun Ekosistem NusaRaya</h3>
              <button onClick={() => setShowAuthModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 mb-4 text-xs">
              <div className="font-bold text-emerald-800 dark:text-emerald-300 mb-1.5">
                Aktif sebagai: {user?.name} ({user?.role?.toUpperCase()})
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => {
                    switchDemoRole('buyer');
                    setShowAuthModal(false);
                  }}
                  className="py-1.5 px-2 rounded-lg bg-white dark:bg-slate-800 border text-left font-semibold hover:border-emerald-500"
                >
                  🛒 Akun Pembeli (Budi)
                </button>
                <button
                  onClick={() => {
                    handleRoleSwitch('seller', '/seller');
                    setShowAuthModal(false);
                  }}
                  className="py-1.5 px-2 rounded-lg bg-white dark:bg-slate-800 border text-left font-semibold hover:border-emerald-500"
                >
                  🏪 Seller Kopi Gayo
                </button>
                <button
                  onClick={() => {
                    handleRoleSwitch('mitra', '/mitra');
                    setShowAuthModal(false);
                  }}
                  className="py-1.5 px-2 rounded-lg bg-white dark:bg-slate-800 border text-left font-semibold hover:border-emerald-500"
                >
                  🏠 Mitra Warung BUMDes
                </button>
                <button
                  onClick={() => {
                    handleRoleSwitch('admin', '/admin');
                    setShowAuthModal(false);
                  }}
                  className="py-1.5 px-2 rounded-lg bg-white dark:bg-slate-800 border text-left font-semibold hover:border-emerald-500"
                >
                  🛡️ Admin Dinas UMKM
                </button>
              </div>
            </div>

            <div className="flex gap-2 mb-3 text-xs font-bold">
              <button
                onClick={() => setAuthTab('login')}
                className={`flex-1 py-2 rounded-lg ${
                  authTab === 'login' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                Masuk Email
              </button>
              <button
                onClick={() => setAuthTab('register')}
                className={`flex-1 py-2 rounded-lg ${
                  authTab === 'register' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                Daftar Akun / UMKM Baru
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-2.5 text-sm">
              {authTab === 'register' && (
                <>
                  <input
                    type="text"
                    required
                    placeholder="Nama Lengkap"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                  />
                  <select
                    value={authForm.role}
                    onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                  >
                    <option value="buyer">Pembeli Masyarakat Umum</option>
                    <option value="seller">Penjual UMKM / Petani / Pengrajin Daerah</option>
                    <option value="mitra">Agen Mitra Warung / Loket BUMDes</option>
                  </select>
                  {authForm.role === 'seller' && (
                    <input
                      type="text"
                      placeholder="Nama Toko UMKM / Koperasi Daerah"
                      value={authForm.storeName}
                      onChange={(e) => setAuthForm({ ...authForm, storeName: e.target.value })}
                      className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                    />
                  )}
                </>
              )}
              <input
                type="email"
                required
                placeholder="Email (contoh: budi@nusaraya.id)"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
              />
              <input
                type="password"
                required
                placeholder="Password (demo: nusaraya123)"
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                {authTab === 'login' ? 'Masuk Sekarang' : 'Daftar & Masuk'}
              </button>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}
