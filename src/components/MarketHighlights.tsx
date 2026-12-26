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
    action: 'Jelajahi Katalog',
    filter: 'all',
  },
  {
    label: 'Dari kebun petani daerah',
    first: 'Pesan Sekarang,',
    second: 'Kirim Saat Panen',
    action: 'Lihat Pre-Order',
    filter: 'preorder',
  },
  {
    label: 'Kulakan usaha dan warung',
    first: 'Belanja Banyak,',
    second: 'Harga Lebih Hemat',
    action: 'Lihat Harga Grosir',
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
    { icon: Compass, label: 'Jelajah Daerah', color: '#065f46', bg: '#dff3ea', href: '#wilayah' },
    { icon: Boxes, label: 'Grosir', color: '#9a3412', bg: '#ffedd5', action: () => explore('wholesale') },
    { icon: Sprout, label: 'Pre-order', color: '#3f6212', bg: '#ecfccb', action: () => explore('preorder') },
    { icon: Plane, label: 'NusaJastip', color: '#1e40af', bg: '#dbeafe', href: '/jastip' },
    { icon: Smartphone, label: 'Tagihan PPOB', color: '#5b21b6', bg: '#ede9fe', href: '#ppob' },
    { icon: Ticket, label: 'Voucher', color: '#9f1239', bg: '#ffe4e6', href: '#voucher' },
    { icon: Coins, label: 'Koin Harian', color: '#92400e', bg: '#fef3c7', action: checkIn },
    { icon: Heart, label: 'Favorit', color: '#9d174d', bg: '#fce7f3', action: () => explore('saved') },
  ];

  return (
    <>
      <section
        className={liteMode ? 'market-hero lite' : 'market-hero'}
        aria-label="Sorotan katalog NusaRaya"
      >
        {!liteMode && (
          <img
            src="/terraces.webp"
            fetchPriority="high"
            width={1920}
            height={640}
            alt="Hamparan sawah terasering Nusantara"
          />
        )}
        <div className="hero-copy">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--brand-strong)]">
            <span className="h-0.5 w-6 bg-current" aria-hidden="true" />
            <span>{slide.label}</span>
          </div>
          <h1 aria-live="polite">
            {slide.first}
            <br />
            {slide.second}
          </h1>
          <button
            type="button"
            onClick={() => explore(slide.filter)}
            className="inline-flex min-h-[44px] items-center gap-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 px-5 py-3 text-sm font-bold text-white transition-colors"
          >
            <span>{slide.action}</span>
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>

        <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-1">
          {slides.map((s, i) => (
            <button
              key={s.label}
              type="button"
              aria-label={`Slide ${i + 1}: ${s.label}`}
              aria-pressed={index === i}
              onClick={() => setIndex(i)}
              className="grid min-h-[44px] min-w-[32px] place-items-center"
            >
              <span
                className={`block h-2 rounded-full transition-all ${
                  i === index
                    ? 'w-7 bg-emerald-800 dark:bg-emerald-300'
                    : 'w-2 bg-emerald-900/40 dark:bg-white/40'
                }`}
              />
            </button>
          ))}
        </div>

        <div className="absolute bottom-3 right-3 sm:right-5 sm:bottom-5 flex gap-2">
          <button
            type="button"
            aria-label="Sorotan sebelumnya"
            onClick={() => setIndex((index + slides.length - 1) % slides.length)}
            className="grid h-11 w-11 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm hover:bg-[var(--bg-subtle)]"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Sorotan berikutnya"
            onClick={() => setIndex((index + 1) % slides.length)}
            className="grid h-11 w-11 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm hover:bg-[var(--bg-subtle)]"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </section>

      <nav
        aria-label="Pintasan layanan"
        className="grid grid-cols-4 md:grid-cols-8 gap-2 border-b border-[var(--border-subtle)] py-5 sm:py-6"
      >
        {shortcuts.map(({ icon: Icon, label, color, bg, href, action }) => {
          const content = (
            <>
              <span className="shortcut-icon" style={{ color, backgroundColor: bg }}>
                <Icon size={24} strokeWidth={1.9} aria-hidden="true" />
              </span>
              <span className="leading-tight">{label}</span>
            </>
          );
          return href ? (
            <Link prefetch={false} key={label} href={href} className="shortcut">
              {content}
            </Link>
          ) : (
            <button
              type="button"
              className="shortcut"
              key={label}
              onClick={action}
              title={label === 'Koin Harian' ? `Saldo ${user?.nusa_coins || 0} koin` : label}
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
      <h2 className="flex items-center gap-1.5 text-xl sm:text-2xl font-bold tracking-tight">
        <Zap size={22} aria-hidden="true" className="text-[#c2410c] fill-[#c2410c]" />
        <span>Flash Sale</span>
      </h2>
      <div
        className="flex items-center gap-1 text-xs font-bold text-[#9a3412] dark:text-amber-300"
        role="timer"
        aria-label="Sisa waktu promo harian hingga tengah malam WIB"
      >
        <span className="hidden sm:inline mr-1 text-[var(--text-secondary)] font-medium">
          Promo harian
        </span>
        {[3600, 60, 1].map((unit, i) => (
          <span key={unit} className="flex items-center gap-1">
            {i > 0 && ':'}
            <b className="rounded-md bg-[#c2410c] text-white num-tabular py-1 px-2 text-xs sm:text-sm font-mono">
              {remaining === undefined
                ? '--'
                : String(Math.floor(remaining / unit) % 60).padStart(2, '0')}
            </b>
          </span>
        ))}
      </div>
      <button
        type="button"
        onClick={onAll}
        className="ml-auto inline-flex min-h-[44px] items-center gap-1 px-2 text-sm font-bold text-[var(--brand-strong)] hover:underline"
      >
        <span>Lihat semua</span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
