'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { PackageCheck, Truck, CheckCircle2, Star, Banknote, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatRupiah } from '@/lib/format';

const STEPS = [
  'DIPROSES',
  'DIKEMAS_UMKM',
  'DIJEMPUT_KURIR',
  'DALAM_PENGIRIMAN',
  'TIBA_DI_TUJUAN',
  'SELESAI',
];

export default function OrdersTrackingPage() {
  const { refreshAuth, showToast } = useApp();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewOrder, setReviewOrder] = useState<any | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('Produk daerah asli luar biasa bagus dan pengiriman hemat!');

  const loadOrders = async () => {
    setLoading(true);
    const res = await fetch('/api/orders', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const advanceOrder = async (orderId: number, targetStatus?: string) => {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'advance_status', target_status: targetStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Gagal memperbarui status', 'error');
      return;
    }
    await refreshAuth();
    loadOrders();
    showToast(
      data.nextStatus === 'SELESAI'
        ? 'Pesanan Selesai! Dana Escrow cair ke UMKM & kamu dapat cashback Koin Nusa!'
        : `Status pengiriman maju ke: ${data.nextStatus}`
    );
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrder) return;
    const res = await fetch(`/api/orders/${reviewOrder.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'submit_review', rating, comment }),
    });
    if (res.ok) {
      setReviewOrder(null);
      loadOrders();
      showToast('Terima kasih! Ulasanmu membantu reputasi & credit score UMKM Daerah.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6 space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-black flex items-center gap-2">
          <PackageCheck className="w-6 h-6 text-emerald-600" />
          <span>Riwayat Pesanan & Pelacakan Logistik Desa-ke-Kota</span>
        </h1>
        <p className="text-xs text-slate-500">
          Pantau perjalanan paket dari Ojek Desa, Hub Konsolidasi BUMDes Kecamatan, hingga tiba di rumahmu.
        </p>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm font-bold text-slate-500">Memuat pesanan...</div>
      ) : orders.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border p-12 text-center space-y-3">
          <h2 className="font-extrabold">Belum Ada Pesanan</h2>
          <Link href="/" className="inline-block px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">
            Mulai Belanja
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((ord) => {
            const stepIdx = Math.max(0, STEPS.indexOf(ord.order_status));
            const isWaitingCash = ord.payment_status === 'WAITING_AGENT_CASH';

            return (
              <div
                key={ord.id}
                className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b dark:border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-sm text-emerald-700 dark:text-emerald-400">
                        {ord.order_code}
                      </span>
                      <span className="text-xs font-extrabold">• 🏪 {ord.store_name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold">
                        {ord.order_status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Kurir: <strong>{ord.courier_name}</strong>
                      {ord.local_driver_name && ` (${ord.local_driver_name})`}
                      {ord.tracking_number && ` • Resi: ${ord.tracking_number}`}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">{ord.payment_channel_detail}</div>
                    <div className="font-black text-base text-emerald-700 dark:text-emerald-400">
                      {formatRupiah(ord.grand_total)}
                    </div>
                  </div>
                </div>

                {/* Cash-In Pending Alert */}
                {isWaitingCash && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-400 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <Banknote className="w-5 h-5 text-amber-600 shrink-0" />
                      <div>
                        <div className="font-black text-amber-900 dark:text-amber-200">
                          Menunggu Setoran Tunai di Loket Agen Warung / BUMDes — Kode:{' '}
                          <span className="font-mono text-sm underline">{ord.cash_agent_code}</span>
                        </div>
                        <div className="text-[11px] text-amber-800 dark:text-amber-300">
                          Setor uang tunai ke Mitra Warung terdekat menggunakan kode di atas.
                        </div>
                      </div>
                    </div>
                    <Link
                      href="/mitra"
                      className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-black"
                    >
                      Lunasi di Loket Mitra (/mitra) →
                    </Link>
                  </div>
                )}

                {/* Order Items */}
                <div className="space-y-2">
                  {ord.items?.map((it: any) => (
                    <div key={it.id} className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl">{it.product_emoji}</span>
                        <div>
                          <div className="font-bold">{it.product_title}</div>
                          <div className="text-[11px] text-slate-500">
                            {it.qty} x {formatRupiah(it.unit_price)} ({it.variant} • {it.applied_tier})
                          </div>
                        </div>
                      </div>
                      <span className="font-extrabold">{formatRupiah(it.qty * it.unit_price)}</span>
                    </div>
                  ))}
                </div>

                {/* 5-Stage Visual Stepper */}
                {!isWaitingCash && (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 pt-1">
                    {STEPS.map((st, i) => {
                      const done = i <= stepIdx;
                      return (
                        <div
                          key={st}
                          className={`p-2 rounded-xl text-center text-[10px] font-extrabold border ${
                            done
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {st.replace(/_/g, ' ')}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Detailed Timeline History */}
                <div className="space-y-2 pl-3 border-l-2 border-emerald-500 text-xs">
                  {ord.timelines?.map((tl: any) => (
                    <div key={tl.id}>
                      <div className="font-extrabold text-slate-800 dark:text-slate-200">
                        {tl.status_label}
                      </div>
                      <div className="text-[11px] text-slate-500">{tl.description}</div>
                    </div>
                  ))}
                </div>

                {/* Interactive Action Buttons */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t dark:border-slate-800">
                  {!isWaitingCash && ord.order_status !== 'SELESAI' && (
                    <>
                      <button
                        onClick={() => advanceOrder(ord.id)}
                        className="px-3.5 py-2 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold flex items-center gap-1.5 hover:bg-emerald-50"
                      >
                        <Truck className="w-3.5 h-3.5" /> Simulasikan Pergerakan Kurir
                      </button>
                      <button
                        onClick={() => advanceOrder(ord.id, 'SELESAI')}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Pesanan Diterima (Cairkan Escrow)
                      </button>
                    </>
                  )}

                  {ord.order_status === 'SELESAI' && !ord.is_reviewed && (
                    <button
                      onClick={() => setReviewOrder(ord)}
                      className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-black flex items-center gap-1.5"
                    >
                      <Star className="w-3.5 h-3.5" /> Beri Rating & Ulasan UMKM
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Review Modal */}
      {reviewOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Ulas Pesanan {reviewOrder.store_name}</h3>
              <button onClick={() => setReviewOrder(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitReview} className="space-y-3 text-xs">
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRating(r)}
                    className={`px-3 py-1.5 rounded-lg font-bold border ${
                      rating >= r ? 'bg-amber-400 text-slate-950 border-amber-500' : ''
                    }`}
                  >
                    ⭐ {r}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="w-full p-3 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-black"
              >
                Kirim Ulasan
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
