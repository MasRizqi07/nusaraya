'use client';

import React from 'react';
import Link from 'next/link';
import { Heart, MapPin, Scale, ShieldCheck, ShoppingCart, Star, Bike, CalendarClock } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatCompact, formatRupiah } from '@/lib/format';

export function ProductCardNusa({ product }: { product: any }) {
  const {
    user,
    liteMode,
    wishlistIds,
    compareList,
    addToCart,
    toggleWishlist,
    toggleCompare,
  } = useApp();

  const isWished = wishlistIds.includes(product.id);
  const isCompared = compareList.some((c) => c.id === product.id);
  const isSameKabupaten =
    user?.kabupaten &&
    product.kabupaten &&
    user.kabupaten.toLowerCase() === product.kabupaten.toLowerCase();

  const discountPct =
    product.original_price > product.price
      ? Math.round(((product.original_price - product.price) / product.original_price) * 100)
      : 0;

  return (
    <div className="group bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500/80 hover:shadow-lg transition flex flex-col justify-between overflow-hidden">
      <div>
        {/* Visual Header (Adapts automatically in Lite Mode 3G!) */}
        {liteMode ? (
          <div className="px-3.5 pt-3 pb-2 bg-slate-100 dark:bg-slate-800/80 flex items-center justify-between border-b dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-2xl">{product.image_emoji}</span>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                {product.store_badge?.replace('_', ' ')}
              </span>
            </div>
            {discountPct > 0 && (
              <span className="text-[11px] font-black text-rose-600">-{discountPct}%</span>
            )}
          </div>
        ) : (
          <div
            className={`relative h-44 bg-gradient-to-br ${product.image_gradient} flex items-center justify-center overflow-hidden`}
          >
            {product.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.image_url}
                alt={product.title}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
              />
            ) : (
              <span className="text-6xl drop-shadow-md group-hover:scale-110 transition duration-300">
                {product.image_emoji}
              </span>
            )}

            {/* Top-left Badges */}
            <div className="absolute top-2.5 left-2.5 flex flex-col gap-1">
              {product.store_badge === 'NusaMall' && (
                <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black shadow">
                  NusaMall Resmi
                </span>
              )}
              {product.store_badge === 'BUMDes' && (
                <span className="px-2 py-0.5 rounded-md bg-cyan-500 text-slate-950 text-[10px] font-black shadow">
                  BUMDes Desa
                </span>
              )}
              {product.store_badge === 'Asli_Daerah' && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950 text-[10px] font-black shadow flex items-center gap-0.5">
                  <ShieldCheck className="w-3 h-3" /> Asli Daerah
                </span>
              )}
              {Boolean(product.is_preorder) && (
                <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-black shadow flex items-center gap-0.5">
                  <CalendarClock className="w-3 h-3" /> PO Panen/Kriya
                </span>
              )}
            </div>

            {/* Discount Tag */}
            {discountPct > 0 && (
              <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[11px] font-black shadow">
                -{discountPct}%
              </div>
            )}

            {/* Quick Wishlist & Compare Floating Actions */}
            <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
              <button
                onClick={() => toggleCompare(product)}
                title="Bandingkan Produk"
                className={`p-1.5 rounded-full backdrop-blur shadow transition ${
                  isCompared
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-black/40 text-white hover:bg-black/60'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => toggleWishlist(product.id)}
                title="Simpan ke Wishlist"
                className={`p-1.5 rounded-full backdrop-blur shadow transition ${
                  isWished
                    ? 'bg-rose-500 text-white'
                    : 'bg-black/40 text-white hover:bg-black/60'
                }`}
              >
                <Heart className="w-3.5 h-3.5" fill={isWished ? 'currentColor' : 'none'} />
              </button>
            </div>
          </div>
        )}

        {/* Card Body */}
        <div className="p-3.5 space-y-2">
          <Link
            href={`/product/${product.id}`}
            className="font-bold text-sm leading-snug line-clamp-2 hover:text-emerald-600 dark:hover:text-emerald-400 transition block min-h-[2.5rem]"
          >
            {product.title}
          </Link>

          {/* Pricing & Multi-Tier Wholesale Highlight */}
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-black text-base text-emerald-700 dark:text-emerald-400">
                {formatRupiah(product.price)}
              </span>
              {product.original_price > product.price && (
                <span className="text-[11px] text-slate-400 line-through">
                  {formatRupiah(product.original_price)}
                </span>
              )}
            </div>
            {product.lowest_wholesale_price && (
              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                <span>📦 Grosir mulai {formatRupiah(product.lowest_wholesale_price)}/pcs</span>
              </div>
            )}
          </div>

          {/* Pre-Order Harvest Info */}
          {Boolean(product.is_preorder) && product.harvest_date && (
            <div className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
              🌱 {product.harvest_date}
            </div>
          )}

          {/* Hyper-Local Ojek Desa Indicator & Origin */}
          <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
              <span className="truncate font-medium">
                {product.kabupaten}, {product.province}
              </span>
            </div>

            {isSameKabupaten ? (
              <div className="flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md">
                <Bike className="w-3 h-3" />
                <span>Ojek Desa Tiba 1-3 Jam (Rp 6rb)</span>
              </div>
            ) : (
              <div className="flex flex-wrap gap-1 text-[10px]">
                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold">
                  Hub BUMDes -40%
                </span>
                {Boolean(product.is_cod_supported) && (
                  <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold">
                    Bisa COD
                  </span>
                )}
                {product.weight_gram >= 5000 && (
                  <span className="px-1.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 font-semibold">
                    Auto-Kargo
                  </span>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                {product.rating}
              </span>
              <span>Terjual {formatCompact(product.sold_count)} • Stok {product.stock}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="px-3.5 pb-3.5 pt-1 flex items-center gap-2">
        <Link
          href={`/product/${product.id}`}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-xs font-bold text-center transition"
        >
          Detail
        </Link>
        <button
          onClick={() => addToCart(product.id, 1)}
          disabled={product.stock <= 0}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white text-xs font-extrabold shadow-sm transition"
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          <span>{product.is_preorder ? '+ Ikut PO' : '+ Keranjang'}</span>
        </button>
      </div>
    </div>
  );
}
