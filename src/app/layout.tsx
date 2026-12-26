import type { Metadata } from 'next';
import { Fraunces, IBM_Plex_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { AccountGate } from '@/components/AccountGate';
import { AppProvider } from '@/context/AppContext';
import { NavbarSuperApp } from '@/components/NavbarSuperApp';
import { FloatingWidgets } from '@/components/FloatingWidgets';
import { FooterNusantara } from '@/components/FooterNusantara';

const fontDisplay = Fraunces({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const fontSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

const fontMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'NusaRaya: Marketplace UMKM, Logistik Desa & Ekonomi Daerah Indonesia',
  description:
    'Marketplace multi-toko UMKM Nusantara dengan logistik Ojek Desa dan Hub BUMDes, kasir POS sinkron stok, PPOB, Mitra Warung, serta Jastip Pelancong.',
  icons: { icon: '/nusa.svg' },
  manifest: '/manifest.json',
};

const themeInitScript = `
(function(){
  try {
    if (localStorage.getItem('nusaraya_dark_mode') === '1') {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${fontDisplay.variable} ${fontSans.variable} ${fontMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen flex flex-col font-sans">
        <AppProvider>
          <a
            href="#utama"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-emerald-800 focus:px-4 focus:py-3 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg"
          >
            Langsung ke konten utama
          </a>
          <NavbarSuperApp />
          <main id="utama" tabIndex={-1} className="flex-1 pb-24 md:pb-16">
            <AccountGate>{children}</AccountGate>
          </main>
          <FloatingWidgets />
          <FooterNusantara />
        </AppProvider>
      </body>
    </html>
  );
}
