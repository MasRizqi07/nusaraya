'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Heart, MapPin, Package, Scale, ShoppingCart, Star, BadgeCheck } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import type { Product } from '@/lib/catalog';
import { formatCompact, formatRating, formatRupiah } from '@/lib/format';

export function ProductCardNusa({ product: p }: { product: Product }) {
  const { liteMode, user, wishlistIds, compareList, addToCart, toggleWishlist, toggleCompare } =
    useApp();
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);
  const wished = wishlistIds.includes(p.id);
  const compared = compareList.some((item) => item.id === p.id);
  const discount =
    p.original_price > p.price ? Math.round(100 * (1 - p.price / p.original_price)) : 0;
  const stock = p.is_preorder ? Math.min(p.stock, p.preorder_quota) : p.stock;
  const href = '/product/' + p.id;

  return (
    <article className="product-tile surface-card group flex min-w-0 flex-col overflow-hidden rounded-2xl">
      <div className="relative">
        <Link
          prefetch={false}
          href={href}
          aria-label={p.title}
          className={`grid place-items-center overflow-hidden bg-[var(--bg-subtle)] ${
            liteMode ? 'h-20' : 'aspect-[1.18]'
          }`}
        >
          {!liteMode && p.image_url && !failed ? (
            <img
              src={p.image_url}
              alt={p.title}
              loading="lazy"
              width={410}
              height={348}
              onError={() => setFailed(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex flex-col items-center gap-1 text-[var(--text-muted)]">
              <Package size={24} aria-hidden="true" />
              <span className="text-xs font-semibold">Mode hemat data</span>
            </div>
          )}
        </Link>

        {discount > 0 && (
          <span className="absolute top-2.5 left-2.5 rounded-lg bg-[#c2410c] px-2 py-1 text-xs font-bold text-white num-tabular">
            -{discount}%
          </span>
        )}

        <button
          type="button"
          aria-pressed={wished}
          aria-label={wished ? `Hapus ${p.title} dari favorit` : `Simpan ${p.title} ke favorit`}
          onClick={() => void toggleWishlist(p.id)}
          className="absolute top-1.5 right-1.5 grid h-11 w-11 place-items-center rounded-full bg-[var(--surface-card)]/95 text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-sm hover:text-red-700"
        >
          <Heart
            size={18}
            aria-hidden="true"
            className={wished ? 'text-red-700 dark:text-red-400 fill-current' : ''}
          />
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-3.5">
        <div className="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
          <MapPin size={13} aria-hidden="true" className="shrink-0 text-[var(--brand-strong)]" />
          <span className="truncate">
            {p.kabupaten.replace(/^(Kab\. |Kota )/, '')}, {p.province}
          </span>
          {p.cert_number && (
            <BadgeCheck
              aria-label="Toko bersertifikat"
              size={14}
              className="shrink-0 text-[var(--brand-strong)]"
            />
          )}
        </div>

        <Link
          prefetch={false}
          href={href}
          className="line-clamp-2 min-h-10 text-sm leading-5 font-semibold text-[var(--text-primary)] hover:text-[var(--brand-strong)]"
        >
          {p.title}
        </Link>

        <div className="flex flex-wrap items-baseline gap-x-2 num-tabular">
          <strong className="text-base sm:text-lg font-extrabold tracking-tight">
            {formatRupiah(p.price)}
          </strong>
          {discount > 0 && (
            <del className="text-xs text-[var(--text-muted)]">{formatRupiah(p.original_price)}</del>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 text-xs text-[var(--text-secondary)] num-tabular">
          <Star aria-hidden="true" className="fill-amber-500 text-amber-500" size={13} />
          <span>{formatRating(p.rating)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatCompact(p.sold_count)} terjual</span>
        </div>

        <span className="mb-1 text-xs font-semibold text-[var(--brand-strong)] truncate">
          {p.is_preorder
            ? `Pre-order: ${p.harvest_date || `Kuota ${stock}`}`
            : user?.kabupaten === p.kabupaten
            ? 'Ojek Desa (1-3 jam)'
            : p.lowest_wholesale_price
            ? `Grosir mulai ${formatRupiah(p.lowest_wholesale_price)}`
            : p.store_name}
        </span>

        <div className="mt-auto flex items-center gap-1.5 pt-1">
          <button
            type="button"
            aria-label={`Bandingkan ${p.title}`}
            aria-pressed={compared}
            onClick={() => toggleCompare(p)}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border transition-colors ${
              compared
                ? 'bg-amber-200 border-amber-700 text-slate-950'
                : 'border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Scale size={17} aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={stock < 1 || adding}
            onClick={async () => {
              setAdding(true);
              try {
                await addToCart(p.id);
              } finally {
                setAdding(false);
              }
            }}
            className="flex flex-1 min-w-0 min-h-[44px] items-center justify-center gap-1 sm:gap-1.5 rounded-xl bg-[var(--brand-soft)] text-[var(--brand-strong)] border border-emerald-700/20 px-2 sm:px-2.5 text-xs font-bold whitespace-nowrap break-normal hover:bg-emerald-700 hover:text-white disabled:opacity-50 transition-colors"
          >
            <ShoppingCart size={15} aria-hidden="true" className="hidden sm:inline-block shrink-0" />
            <span>
              {adding ? 'Proses...' : stock < 1 ? 'Habis' : p.is_preorder ? 'Ikut PO' : 'Keranjang'}
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}
