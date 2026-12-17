'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: 'buyer' | 'seller' | 'mitra' | 'admin';
  phone_wa: string;
  kabupaten: string;
  province: string;
  island: string;
  address: string;
  nusapay_balance: number;
  nusa_coins: number;
  last_checkin_date?: string | null;
}

interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'info' | 'error';
}

interface AppContextValue {
  user: UserProfile | null;
  store: any | null;
  cartCount: number;
  wishlistIds: number[];
  claimedVouchers: any[];
  liteMode: boolean;
  setLiteMode: (v: boolean) => void;
  darkMode: boolean;
  setDarkMode: (v: boolean) => void;
  isOfflineSimulated: boolean;
  setIsOfflineSimulated: (v: boolean) => void;
  isNetworkOffline: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  compareList: any[];
  toggleCompare: (product: any) => void;
  clearCompare: () => void;
  activeChatStore: { id: number; name: string } | null;
  openStoreChat: (storeId: number, storeName: string) => void;
  closeStoreChat: () => void;
  refreshAuth: () => Promise<void>;
  addToCart: (productId: number, qty?: number, variant?: string) => Promise<void>;
  toggleWishlist: (productId: number) => Promise<void>;
  switchDemoRole: (role: 'buyer' | 'seller' | 'mitra' | 'admin') => Promise<void>;
  updateLocation: (loc: { kabupaten: string; province: string; island: string }) => Promise<void>;
  showToast: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [store, setStore] = useState<any | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [claimedVouchers, setClaimedVouchers] = useState<any[]>([]);
  const [liteMode, setLiteModeState] = useState(false);
  const [darkMode, setDarkModeState] = useState(false);
  const [isOfflineSimulated, setIsOfflineSimulated] = useState(false);
  const [browserOffline, setBrowserOffline] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [compareList, setCompareList] = useState<any[]>([]);
  const [activeChatStore, setActiveChatStore] = useState<{ id: number; name: string } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback(
    (message: string, type: 'success' | 'info' | 'error' = 'success') => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch('/api/auth', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user);
      setStore(data.store);
      setCartCount(data.cartCount || 0);
      setWishlistIds(data.wishlistIds || []);
      setClaimedVouchers(data.claimedVouchers || []);
    } catch {
      // Offline mode graceful fallback
    }
  }, []);

  useEffect(() => {
    refreshAuth();
    try {
      const savedLite = localStorage.getItem('nusaraya_lite_mode') === '1';
      setLiteModeState(savedLite);
      const savedDark = localStorage.getItem('nusaraya_dark_mode') === '1';
      setDarkModeState(savedDark);
      if (savedDark) document.documentElement.classList.add('dark');
    } catch {}

    if (typeof window !== 'undefined') {
      setBrowserOffline(!navigator.onLine);
      const onOnline = () => setBrowserOffline(false);
      const onOffline = () => setBrowserOffline(true);
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      }

      return () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      };
    }
  }, [refreshAuth]);

  const setLiteMode = (v: boolean) => {
    setLiteModeState(v);
    try {
      localStorage.setItem('nusaraya_lite_mode', v ? '1' : '0');
    } catch {}
    showToast(
      v
        ? 'Mode Hemat Data (3G/Pelosok) AKTIF — Aset berat dikompresi, hemat ~78% kuota!'
        : 'Mode Visual Penuh Super-App aktif kembali.',
      'info'
    );
  };

  const setDarkMode = (v: boolean) => {
    setDarkModeState(v);
    try {
      localStorage.setItem('nusaraya_dark_mode', v ? '1' : '0');
    } catch {}
    if (v) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  };

  const addToCart = async (productId: number, qty = 1, variant = 'Standar') => {
    const res = await fetch('/api/cart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'add', product_id: productId, qty, variant }),
    });
    if (res.ok) {
      await refreshAuth();
      showToast('Produk berhasil masuk Keranjang Belanja!');
    }
  };

  const toggleWishlist = async (productId: number) => {
    const res = await fetch('/api/wishlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: productId }),
    });
    if (res.ok) {
      const data = await res.json();
      await refreshAuth();
      showToast(
        data.wished ? 'Disimpan ke Wishlist Favorit!' : 'Dihapus dari Wishlist.',
        'info'
      );
    }
  };

  const switchDemoRole = async (role: 'buyer' | 'seller' | 'mitra' | 'admin') => {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'switch_demo', role }),
    });
    if (res.ok) {
      const data = await res.json();
      await refreshAuth();
      showToast(`Beralih ke akun: ${data.user?.name}`);
    }
  };

  const updateLocation = async (loc: {
    kabupaten: string;
    province: string;
    island: string;
  }) => {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_location', ...loc }),
    });
    if (res.ok) {
      await refreshAuth();
      showToast(`Lokasi pengiriman diubah ke ${loc.kabupaten}, ${loc.province}`);
    }
  };

  const toggleCompare = (product: any) => {
    setCompareList((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      if (exists) return prev.filter((p) => p.id !== product.id);
      if (prev.length >= 3) {
        showToast('Maksimal 3 produk untuk dibandingkan bersamaan.', 'info');
        return prev;
      }
      showToast(`"${product.title.slice(0, 28)}..." ditambahkan ke Perbandingan!`);
      return [...prev, product];
    });
  };

  return (
    <AppContext.Provider
      value={{
        user,
        store,
        cartCount,
        wishlistIds,
        claimedVouchers,
        liteMode,
        setLiteMode,
        darkMode,
        setDarkMode,
        isOfflineSimulated,
        setIsOfflineSimulated,
        isNetworkOffline: browserOffline || isOfflineSimulated,
        searchQuery,
        setSearchQuery,
        compareList,
        toggleCompare,
        clearCompare: () => setCompareList([]),
        activeChatStore,
        openStoreChat: (id, name) => setActiveChatStore({ id, name }),
        closeStoreChat: () => setActiveChatStore(null),
        refreshAuth,
        addToCart,
        toggleWishlist,
        switchDemoRole,
        updateLocation,
        showToast,
      }}
    >
      {children}

      {/* Global Toast Notifications */}
      <div className="fixed top-20 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto px-4 py-3 rounded-xl shadow-xl border text-sm font-medium transition-all ${
              t.type === 'error'
                ? 'bg-red-600 text-white border-red-500'
                : t.type === 'info'
                ? 'bg-slate-900 text-white border-slate-700 dark:bg-slate-800'
                : 'bg-emerald-600 text-white border-emerald-500'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
