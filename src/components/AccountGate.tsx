'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';

const areas = {
  '/seller': { role: 'seller', name: 'Penjual' },
  '/mitra': { role: 'mitra', name: 'Mitra' },
  '/admin': { role: 'admin', name: 'Admin' },
} as const;

export function AccountGate({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user, authReady, demoMode, switchDemoRole } = useApp();
  const area = Object.entries(areas).find(([url]) => url === path)?.[1];
  if (!area && !['/orders', '/checkout'].includes(path)) return children;
  if (!authReady)
    return (
      <p className="p-10 text-center" role="status">
        Memuat akun…
      </p>
    );
  if (user && (!area || user.role === area.role)) return <div key={user.id}>{children}</div>;

  return (
    <section className="mx-auto my-14 max-w-md text-center space-y-4 px-5">
      <h1 className="text-2xl font-extrabold">
        {area ? 'Ruang ' + area.name : 'Masuk untuk melanjutkan'}
      </h1>
      <p>Gunakan menu akun di bagian atas untuk masuk{area && ' sebagai ' + area.name}.</p>
      {area && demoMode && (
        <button
          onClick={() => switchDemoRole(area.role)}
          className="rounded-full py-3 px-5 bg-emerald-800 text-white font-bold"
        >
          Gunakan akun demo {area.name}
        </button>
      )}
      <Link href="/" className="block text-sm underline">
        Kembali ke beranda
      </Link>
    </section>
  );
}
