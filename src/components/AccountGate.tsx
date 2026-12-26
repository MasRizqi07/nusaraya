'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { useApp } from '@/context/AppContext';

const areas = {
  '/seller': { role: 'seller', name: 'Penjual UMKM' },
  '/mitra': { role: 'mitra', name: 'Mitra Warung' },
  '/admin': { role: 'admin', name: 'Admin Dinas' },
} as const;

export function AccountGate({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user, authReady, demoMode, switchDemoRole } = useApp();
  const [switching, setSwitching] = useState(false);

  const area = Object.entries(areas).find(([url]) => url === path)?.[1];
  if (!area && !['/orders', '/checkout'].includes(path)) return children;

  if (!authReady) {
    return (
      <div className="mx-auto my-16 max-w-md px-5 text-center" role="status">
        <p className="text-sm font-semibold text-[var(--text-secondary)]">
          Memeriksa sesi akun Anda...
        </p>
      </div>
    );
  }

  if (user && (!area || user.role === area.role)) {
    return <div key={user.id}>{children}</div>;
  }

  return (
    <section className="mx-auto my-14 max-w-md px-5">
      <div className="surface-card rounded-2xl p-6 sm:p-8 text-center space-y-4">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-strong)]">
          <ShieldAlert size={24} aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold">
          {area ? `Ruang ${area.name}` : 'Masuk untuk melanjutkan'}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Gunakan menu akun di bagian atas untuk masuk
          {area ? ` menggunakan akun ${area.name}` : ' terlebih dahulu'}.
        </p>
        {area && demoMode && (
          <button
            type="button"
            disabled={switching}
            onClick={async () => {
              if (switching) return;
              setSwitching(true);
              try {
                await switchDemoRole(area.role);
              } finally {
                setSwitching(false);
              }
            }}
            className="w-full min-h-[44px] rounded-xl bg-emerald-700 hover:bg-emerald-800 px-5 py-3 text-sm font-bold text-white disabled:opacity-60 transition-colors"
          >
            {switching ? 'Mengalihkan akun...' : `Gunakan akun demo ${area.name}`}
          </button>
        )}
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center text-sm font-semibold text-[var(--brand-strong)] underline underline-offset-4"
        >
          Kembali ke beranda
        </Link>
      </div>
    </section>
  );
}
