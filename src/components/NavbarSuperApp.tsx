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
  X,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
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
    if (pathname !== '/') router.push('/#katalog-utama');
    else document.getElementById('katalog-utama')?.scrollIntoView();
  };

  const handleRoleSwitch = async (
    role: 'buyer' | 'seller' | 'mitra' | 'admin',
    targetPath: string
  ) => {
    await switchDemoRole(role);
    setSearchQuery('');
    router.push(targetPath);
  };

  const handleTopUp = async () => {
    const res = await fetch('/api/wallet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'topup', amount: topUpAmount, method: topUpMethod }),
    });
    if (!res.ok) return showToast((await res.json()).error, 'error');
    await refreshAuth();
    setShowTopUp(false);
    showToast(`Saldo simulasi bertambah ${formatRupiah(topUpAmount)}.`);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: authTab,
        ...authForm,
      }),
    });
    const data = await res.json();
    setAuthForm((form) => ({ ...form, password: '' }));
    if (!res.ok) {
      setAuthError(data.error || 'Autentikasi gagal');
      return;
    }
    await refreshAuth();
    setShowAuthModal(false);
    showToast(authTab === 'login' ? 'Berhasil masuk!' : 'Akun baru berhasil dibuat!');
  };

  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);
  const dialog = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    if (showAuthModal || showTopUp) dialog.current?.showModal();
    else dialog.current?.close();
  }, [showAuthModal, showTopUp]);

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

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="bg-[#f2f7f4] dark:bg-slate-900">
        <div className="market-width flex items-center justify-between gap-2 h-9 text-xs text-[#39554d] dark:text-slate-200">
          <label className="flex items-center gap-1.5 min-w-0">
            <MapPin size={15} className="text-emerald-700 shrink-0 dark:text-emerald-300" />
            <span className="hidden sm:inline">Kirim ke</span>
            <select
              aria-label="Lokasi pengiriman"
              className="min-w-0 appearance-none cursor-pointer bg-transparent font-semibold dark:bg-slate-900 dark:text-slate-100"
              value={user?.kabupaten || ''}
              onChange={(e) => {
                if (!user) return setShowAuthModal(true);
                const loc = BUYER_LOCATIONS.find((l) => l.kabupaten === e.target.value);
                if (loc) submit(() => updateLocation(loc));
              }}
            >
              {!user && <option value="">Pilih lokasi</option>}
              {BUYER_LOCATIONS.map((loc) => (
                <option key={loc.kabupaten}>{loc.kabupaten}</option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" size={14} className="shrink-0" />
          </label>
          <div className="flex shrink-0 items-center gap-3 sm:gap-6">
            {demoMode && (
              <button
                onClick={() => setShowAuthModal(true)}
                className="hidden sm:flex items-center gap-1"
              >
                Mode demo <ChevronDown size={12} />
              </button>
            )}
            <Link prefetch={false} href="/jastip" className="hidden md:block">
              NusaJastip
            </Link>
            <Link prefetch={false} href="/seller" className="hidden md:flex gap-1.5 items-center">
              <Store size={14} /> Toko Saya
            </Link>
            <button
              aria-pressed={liteMode}
              className="flex items-center gap-1 aria-pressed:text-emerald-700"
              onClick={() => setLiteMode(!liteMode)}
            >
              <Zap size={14} fill={liteMode ? 'currentColor' : 'none'} />
              Hemat Data
            </button>
            <button
              aria-label="Mode gelap"
              aria-pressed={darkMode}
              onClick={() => setDarkMode(!darkMode)}
            >
              {darkMode ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
      </div>
      <nav
        aria-label="Navigasi utama"
        className="market-width flex flex-wrap items-center gap-x-3 gap-y-3 py-3 md:py-4 md:gap-6 xl:gap-9"
      >
        <Link
          prefetch={false}
          href="/"
          className="mr-auto flex items-center gap-1.5 text-[22px] lg:text-[27px] font-black tracking-[-0.055em] text-[#006750] dark:text-emerald-300"
          onClick={() => setSearchQuery('')}
        >
          <img width="42" height="37" className="w-8 lg:w-[42px]" src="/nusa.svg" alt="" />
          NusaRaya
        </Link>
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          className="order-last md:order-none relative flex w-full md:w-auto md:flex-1 items-center"
        >
          <input
            type="search"
            aria-label="Cari produk, toko atau daerah"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari produk, toko, atau daerah"
            className="h-11 w-full rounded-full border border-[#d4dfda] bg-[#f8faf9] pl-5 pr-14 text-sm placeholder:text-slate-600 dark:placeholder:text-slate-300 focus:border-emerald-700 dark:border-slate-600 dark:bg-slate-800"
          />
          <button
            aria-label="Cari"
            className="absolute right-1.5 rounded-full p-2 bg-[#00765b] text-white hover:bg-emerald-900"
          >
            <Search size={18} />
          </button>
        </form>
        <div className="flex items-center gap-3 sm:gap-5 lg:gap-6">
          <button
            onClick={() => (user ? setShowTopUp(true) : setShowAuthModal(true))}
            className="hidden lg:flex items-center gap-2 text-sm font-bold"
          >
            <Wallet size={21} className="text-emerald-700 dark:text-emerald-300" />
            {user ? formatRupiah(user.nusapay_balance) : 'NusaPay'}
          </button>
          <Link prefetch={false} href="/orders" aria-label="Pesanan saya" title="Pesanan saya">
            <PackageCheck size={22} />
          </Link>
          <Link
            prefetch={false}
            href="/checkout"
            aria-label={'Keranjang, ' + cartCount + ' barang'}
            className="relative"
          >
            <ShoppingCart size={22} />
            {cartCount > 0 && (
              <span className="absolute -top-2.5 -right-2 rounded-full bg-orange-600 text-white text-[10px] px-1.5 font-bold">
                {cartCount}
              </span>
            )}
          </Link>
          <button
            onClick={() => setShowAuthModal(true)}
            aria-label="Menu akun"
            className="flex items-center gap-2 border-l pl-3 sm:pl-5 dark:border-slate-700"
          >
            <span className="grid h-8 w-8 rounded-full bg-[#dff3ea] text-[#00634d] place-items-center font-bold text-sm">
              {user ? user.name.trim().slice(0, 1).toUpperCase() : <UserRound size={18} />}
            </span>
            <span className="hidden sm:block font-semibold text-sm max-w-24 truncate">
              {user ? user.name.trim().split(' ')[0] : 'Masuk'}
            </span>
            <ChevronDown size={14} className="hidden sm:block" />
          </button>
        </div>
      </nav>
      {isNetworkOffline && (
        <button
          className="block w-full py-2 text-xs font-bold text-amber-950 bg-amber-100"
          onClick={() => setIsOfflineSimulated(false)}
        >
          {isOfflineSimulated
            ? 'Simulasi offline aktif · Kembali online'
            : 'Tidak terhubung · Menampilkan katalog tersimpan'}
        </button>
      )}
      <dialog
        ref={dialog}
        aria-label={showAuthModal ? 'Menu akun' : 'Dompet NusaPay'}
        onClose={() => {
          setShowAuthModal(false);
          setShowTopUp(false);
        }}
        className="m-auto max-h-[90dvh] w-[min(95vw,28rem)] rounded-2xl bg-white text-inherit backdrop:bg-black/60 dark:bg-slate-900"
      >
        {/* NusaPay Top-Up Modal */}
        {showTopUp && (
          <div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-extrabold text-lg flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-emerald-600" />
                  <span>Simulasi isi saldo NusaPay</span>
                </h3>
                <button
                  aria-label="Tutup"
                  onClick={() => setShowTopUp(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-slate-500 mb-3">
                Saldo saat ini:{' '}
                <strong className="text-emerald-600">
                  {formatRupiah(user?.nusapay_balance || 0)}
                </strong>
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
                disabled={busy}
                onClick={() => submit(handleTopUp)}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-lg"
              >
                Konfirmasi Top-Up {formatRupiah(topUpAmount)} Instan
              </button>
            </div>
          </div>
        )}

        {/* Login / Register & Demo Account Modal */}
        {showAuthModal && (
          <div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-extrabold text-lg">Akun Ekosistem NusaRaya</h3>
                <button
                  aria-label="Tutup"
                  onClick={() => setShowAuthModal(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mb-3 flex flex-wrap gap-2 text-xs font-semibold">
                {user && (
                  <button
                    className="p-2 rounded-lg border"
                    onClick={() => {
                      setShowAuthModal(false);
                      setShowTopUp(true);
                    }}
                  >
                    NusaPay · {formatRupiah(user.nusapay_balance)}
                  </button>
                )}
                <button
                  className="p-2 rounded-lg border"
                  onClick={() => {
                    setIsOfflineSimulated(!isOfflineSimulated);
                    setShowAuthModal(false);
                  }}
                >
                  Simulasi offline
                </button>
                {user && (
                  <button
                    className="p-2 rounded-lg border"
                    onClick={() =>
                      submit(async () => {
                        const res = await fetch('/api/auth', {
                          method: 'POST',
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
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 mb-4 text-xs">
                  <div className="font-bold text-emerald-800 dark:text-emerald-300 mb-1.5">
                    Aktif sebagai: {user?.name} ({user?.role?.toUpperCase()})
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => {
                        handleRoleSwitch('buyer', '/');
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
              )}

              <div className="flex gap-2 mb-3 text-xs font-bold">
                <button
                  onClick={() => setAuthTab('login')}
                  className={`flex-1 py-2 rounded-lg ${
                    authTab === 'login'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  Masuk Email
                </button>
                <button
                  onClick={() => setAuthTab('register')}
                  className={`flex-1 py-2 rounded-lg ${
                    authTab === 'register'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  Daftar Akun / UMKM Baru
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submit(() => handleAuthSubmit(e));
                }}
                className="space-y-2.5 text-sm"
              >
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
                      {demoMode && <option value="mitra">Agen Mitra Warung / Loket BUMDes</option>}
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
                  autoComplete="email"
                  required
                  placeholder="Email (contoh: budi@nusaraya.id)"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                />
                <input
                  type="password"
                  minLength={authTab === 'register' ? 8 : 1}
                  autoComplete={authTab === 'register' ? 'new-password' : 'current-password'}
                  required
                  placeholder="Kata sandi"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                />
                {authError && (
                  <p role="alert" className="text-sm text-red-700 dark:text-red-300">
                    {authError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  {authTab === 'login' ? 'Masuk Sekarang' : 'Daftar & Masuk'}
                </button>
              </form>
            </div>
          </div>
        )}
      </dialog>
    </header>
  );
}
