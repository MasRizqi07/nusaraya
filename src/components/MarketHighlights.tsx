'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Coins,
  Compass,
  Heart,
  Plane,
  Smartphone,
  Sprout,
  Ticket,
  Zap,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';

const slides = [
  {
    label: 'Pilihan UMKM Indonesia',
    first: 'Belanja Lokal,',
    second: 'Bangga Nusantara',
    action: 'Jelajahi Produk',
    filter: 'all',
  },
  {
    label: 'Dari kebun petani',
    first: 'Pesan Sekarang,',
    second: 'Kirim Saat Panen',
    action: 'Lihat Pre-order',
    filter: 'preorder',
  },
  {
    label: 'Untuk usaha lokal',
    first: 'Belanja Banyak,',
    second: 'Harga Lebih Hemat',
    action: 'Lihat Grosir',
    filter: 'wholesale',
  },
] as const;

export type Highlight = (typeof slides)[number]['filter'] | 'saved';

export function MarketHighlights({
  explore,
  checkIn,
}: {
  explore: (mode: Highlight) => void;
  checkIn: () => void;
}) {
  const { liteMode, user } = useApp();
  const [index, setIndex] = useState(0);
  const slide = slides[index];
  const shortcuts = [
    { icon: Compass, label: 'Jelajah Daerah', color: '#007961', bg: '#d9f5e9', href: '#wilayah' },
    {
      icon: Boxes,
      label: 'Grosir',
      color: '#bc5b16',
      bg: '#ffecd5',
      action: () => explore('wholesale'),
    },
    {
      icon: Sprout,
      label: 'Pre-order',
      color: '#558415',
      bg: '#ebf5d7',
      action: () => explore('preorder'),
    },
    { icon: Plane, label: 'NusaJastip', color: '#2564b0', bg: '#e1efff', href: '/jastip' },
    { icon: Smartphone, label: 'Pulsa & Tagihan', color: '#7451b4', bg: '#efe8ff', href: '#ppob' },
    { icon: Ticket, label: 'Voucher', color: '#d13946', bg: '#ffe5e7', href: '#voucher' },
    { icon: Coins, label: 'Koin Harian', color: '#b97403', bg: '#fff2c9', action: checkIn },
    {
      icon: Heart,
      label: 'Favorit',
      color: '#c33e74',
      bg: '#fce4f0',
      action: () => explore('saved'),
    },
  ];

  return (
    <>
      <section
        className={liteMode ? 'market-hero lite' : 'market-hero'}
        aria-label="Pilihan NusaRaya"
      >
        {!liteMode && (
          <img src="/terraces.webp" fetchPriority="high" width={1920} height={640} alt="" />
        )}
        <div className="hero-copy">
          <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[.16em]">
            <span className="h-0.5 w-6 bg-current" />
            {slide.label}
          </div>
          <h1 aria-live="polite">
            {slide.first}
            <br />
            {slide.second}
          </h1>
          <button
            onClick={() => explore(slide.filter)}
            className="inline-flex items-center gap-4 rounded-full bg-[#00684e] px-5 py-3 text-[13px] sm:text-sm font-bold text-white hover:bg-emerald-950"
          >
            {slide.action} <ArrowRight size={17} />
          </button>
        </div>
        <div className="absolute bottom-3 sm:bottom-5 inset-x-0 flex items-center justify-center gap-1">
          {slides.map((s, i) => (
            <button
              key={s.label}
              aria-label={s.label}
              aria-pressed={index === i}
              onClick={() => setIndex(i)}
              className="py-2 px-0.5"
            >
              <span
                className={`block h-2 rounded-full shadow-sm transition-all ${i === index ? 'w-6 bg-white' : 'w-2 bg-white/60'}`}
              />
            </button>
          ))}
        </div>
        <div className="absolute bottom-4 right-4 sm:right-6 sm:bottom-6 flex gap-2">
          <button
            aria-label="Promo sebelumnya"
            onClick={() => setIndex((index + slides.length - 1) % slides.length)}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            aria-label="Promo berikutnya"
            onClick={() => setIndex((index + 1) % slides.length)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </section>
      <nav
        aria-label="Layanan"
        className="grid grid-cols-4 md:grid-cols-8 gap-y-5 border-b border-stone-200 dark:border-slate-800 py-6 sm:py-7"
      >
        {shortcuts.map(({ icon: Icon, label, color, bg, href, action }) => {
          const content = (
            <>
              <span className="shortcut-icon" style={{ color, backgroundColor: bg }}>
                <Icon size={27} strokeWidth={1.85} />
              </span>
              {label}
            </>
          );
          return href ? (
            <Link prefetch={false} key={label} href={href} className="shortcut">
              {content}
            </Link>
          ) : (
            <button
              className="shortcut"
              key={label}
              onClick={action}
              title={label === 'Koin Harian' ? 'Saldo ' + (user?.nusa_coins || 0) + ' koin' : label}
            >
              {content}
            </button>
          );
        })}
      </nav>
    </>
  );
}

export function FlashHeading({ onAll }: { onAll: () => void }) {
  const [remaining, setRemaining] = useState<number>();
  useEffect(() => {
    const tick = () => setRemaining(86400 - ((Math.floor(Date.now() / 1000) + 7 * 3600) % 86400));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="flex flex-wrap items-center gap-2 sm:gap-4 mb-4">
      <h2 className="flex items-center gap-1.5 text-lg sm:text-2xl font-extrabold tracking-tight">
        <Zap className="text-[#f45625] fill-[#f45625]" />
        Flash Sale
      </h2>
      <div
        className="flex items-center gap-1 text-xs font-bold text-[#af321e]"
        role="timer"
        aria-label="Waktu hingga tengah malam WIB"
      >
        <span className="hidden sm:inline mr-1 text-slate-500 dark:text-slate-300 font-medium">
          Promo harian
        </span>
        {[3600, 60, 1].map((unit, i) => (
          <span key={unit} className="flex items-center gap-1">
            {i > 0 && ':'}
            <b className="rounded-md bg-[#dc4026] text-white tabular-nums py-1 px-1.5 sm:px-2 sm:text-sm">
              {remaining === undefined
                ? '––'
                : String(Math.floor(remaining / unit) % 60).padStart(2, '0')}
            </b>
          </span>
        ))}
      </div>
      <button
        onClick={onAll}
        className="ml-auto flex items-center gap-1 text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-300"
      >
        Lihat semua <ChevronRight size={16} />
      </button>
    </div>
  );
}
