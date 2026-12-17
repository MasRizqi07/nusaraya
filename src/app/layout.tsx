import type { Metadata } from 'next';
import './globals.css';
import { AccountGate } from '@/components/AccountGate';
import { AppProvider } from '@/context/AppContext';
import { NavbarSuperApp } from '@/components/NavbarSuperApp';
import { FloatingWidgets } from '@/components/FloatingWidgets';
import { FooterNusantara } from '@/components/FooterNusantara';

export const metadata: Metadata = {
  title: 'NusaRaya — Super-App E-Commerce, Logistik Desa & UMKM 38 Provinsi Indonesia',
  description:
    'Gabungan Marketplace Multi-Toko UMKM, Flash Sale, PPOB, Mitra Warung BUMDes, Logistik Ojek Desa & Hub Kecamatan, AI UMKM, Kasir POS, dan Jastip Pelancong.',
  icons: { icon: '/nusa.svg' },
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className="min-h-screen flex flex-col">
        <AppProvider>
          <a href="#utama" className="sr-only focus:not-sr-only focus:p-3">Langsung ke konten</a>
          <NavbarSuperApp />
          <main id="utama" className="flex-1"><AccountGate>{children}</AccountGate></main>
          <FloatingWidgets />
          <FooterNusantara />
        </AppProvider>
      </body>
    </html>
  );
}
