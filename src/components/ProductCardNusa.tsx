'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Heart, MapPin, Scale, ShoppingCart, Star, BadgeCheck } from 'lucide-react';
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
  const discount = Math.round(100 * (1 - p.price / p.original_price));
  const stock = p.is_preorder ? Math.min(p.stock, p.preorder_quota) : p.stock;
  const href = '/product/' + p.id;

  return (
    <article className="product-tile group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white dark:bg-slate-900 dark:border-slate-700">
      <div className="relative">
        <Link
          prefetch={false}
          href={href}
          aria-label={p.title}
          className={`grid place-items-center overflow-hidden bg-orange-50 ${liteMode ? 'h-16' : 'aspect-[1.18]'}`}
        >
          {!liteMode && p.image_url && !failed ? (
            <img
              src={p.image_url}
              alt={p.title}
              loading="lazy"
              width={410}
              height={410}
              onError={() => setFailed(true)}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <span className="text-3xl">{p.image_emoji}</span>
          )}
        </Link>
        {discount > 0 && (
          <span className="absolute top-2.5 left-2.5 rounded-lg bg-[#e64627] px-2 py-1 text-xs font-bold text-white">
            -{discount}%
          </span>
        )}
        <button
          type="button"
          aria-pressed={wished}
          aria-label={'Favorit ' + p.title}
          onClick={() => toggleWishlist(p.id)}
          className="absolute top-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-white text-stone-800 shadow-sm hover:text-red-600"
        >
          <Heart size={17} className={wished ? 'text-red-600 fill-current' : ''} />
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-2.5 sm:p-3.5">
        <div className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
          <MapPin size={13} className="shrink-0 text-emerald-700 dark:text-emerald-300" />
          <span className="truncate">
            {p.kabupaten.replace(/^(Kab\. |Kota )/, '')}, {p.province}
          </span>
          {p.cert_number && (
            <BadgeCheck
              aria-label="Bersertifikat"
              size={14}
              className="shrink-0 text-emerald-700 dark:text-emerald-300"
            />
          )}
        </div>
        <Link
          prefetch={false}
          href={href}
          className="line-clamp-2 min-h-10 text-[13px] sm:text-sm leading-5 font-semibold hover:text-emerald-700"
        >
          {p.title}
        </Link>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <strong className="text-sm sm:text-lg tracking-tight">{formatRupiah(p.price)}</strong>
          {discount > 0 && (
            <del className="text-[11px] text-slate-500 dark:text-slate-400">
              {formatRupiah(p.original_price)}
            </del>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
          <Star className="fill-amber-400 text-amber-400" size={13} /> {formatRating(p.rating)} ·{' '}
          {formatCompact(p.sold_count)} terjual
        </div>
        <span className="mb-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
          {p.is_preorder
            ? 'Pre-order · ' + (p.harvest_date || 'Kuota ' + stock)
            : user?.kabupaten === p.kabupaten
              ? 'Ojek Desa · 1–3 jam'
              : p.lowest_wholesale_price
                ? 'Grosir mulai ' + formatRupiah(p.lowest_wholesale_price)
                : p.store_name}
        </span>
        <div className="mt-auto flex items-center gap-1">
          <button
            type="button"
            aria-label={'Bandingkan ' + p.title}
            aria-pressed={compared}
            onClick={() => toggleCompare(p)}
            className="p-2 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-800 aria-pressed:bg-amber-200 aria-pressed:text-stone-800"
          >
            <Scale size={17} />
          </button>
          <button
            disabled={stock < 1 || adding}
            onClick={async () => {
              setAdding(true);
              try {
                await addToCart(p.id);
              } finally {
                setAdding(false);
              }
            }}
            className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-50 text-emerald-900 py-2.5 text-[11px] sm:text-xs font-bold hover:bg-emerald-100 disabled:opacity-60"
          >
            <ShoppingCart size={14} />{' '}
            {adding ? 'Proses…' : stock < 1 ? 'Habis' : p.is_preorder ? 'Ikut PO' : 'Keranjang'}
          </button>
        </div>
      </div>
    </article>
  );
}
