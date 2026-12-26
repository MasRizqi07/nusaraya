'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, PackageCheck, RefreshCw, Star, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatRupiah } from '@/lib/format';
import { orderSteps, stepLabels, type OrderStep } from '@/lib/order-flow';

interface Order {
  id: number;
  order_code: string;
  order_status: OrderStep | 'MENUNGGU_BAYAR';
  store_name: string;
  grand_total: number;
  payment_status: string;
  payment_channel_detail: string | null;
  cash_agent_code: string | null;
  courier_name: string;
  local_driver_name: string | null;
  tracking_number: string | null;
  is_reviewed: number;
  items: {
    id: number;
    product_title: string;
    variant: string;
    qty: number;
    unit_price: number;
  }[];
  timelines: { id: number; status_label: string; description: string }[];
}

interface OrderPage {
  orders: Order[];
  nextCursor: number | null;
}

const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 bg-emerald-800 text-white hover:bg-emerald-900 disabled:opacity-60 text-sm font-bold';
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 border border-slate-400 text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60';
const muted = 'text-slate-600 dark:text-slate-300';

function Tracking({ order }: { order: Order }) {
  if (order.payment_status === 'WAITING_AGENT_CASH') {
    return (
      <div className="bg-amber-50 text-amber-950 rounded-xl p-4">
        Tunjukkan kode <strong className="font-mono text-base">{order.cash_agent_code}</strong> saat
        membayar di loket mitra atau BUMDes.
      </div>
    );
  }
  const current = orderSteps.findIndex(step => step === order.order_status);
  return (
    <ol aria-label="Tahap pengiriman" className="grid grid-cols-3 sm:grid-cols-6 gap-x-1 gap-y-3 text-xs">
      {orderSteps.map((step, index) => (
        <li
          key={step}
          aria-current={index === current ? 'step' : undefined}
          className={`border-t-4 pt-2 ${index <= current
            ? 'border-emerald-700 dark:border-emerald-400 text-emerald-900 dark:text-emerald-200 font-bold'
            : 'border-slate-200 dark:border-slate-700 ' + muted}`}
        >
          {index < current ? <Check size={14} className="inline" aria-label="Sudah" /> : `${index + 1}. `}
          {stepLabels[step]}
        </li>
      ))}
    </ol>
  );
}

type Action = 'receive' | 'review';

function OrderDialog({ order, action, close, saved }: {
  order: Order;
  action: Action;
  close: () => void;
  saved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rating, setRating] = useState(0);
  const review = action === 'review';

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  function dismiss() {
    dialog.current?.close();
    close();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const comment = new FormData(event.currentTarget).get('comment');
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(review
          ? { action: 'submit_review', rating, comment }
          : { action: 'advance_status', target_status: 'SELESAI' }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || 'Gagal menyimpan. Periksa status pesanan.');
        return;
      }
      dialog.current?.close();
      saved();
    } catch {
      setError('Koneksi terputus. Periksa status pesanan sebelum mencoba lagi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="action-title" onCancel={event => {
      event.preventDefault();
      if (!busy) dismiss();
    }} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-5 bg-white dark:bg-slate-900 text-inherit backdrop:bg-black/60">
      <form onSubmit={submit} className="space-y-4 text-sm">
        <div className="flex justify-between items-center">
          <h2 id="action-title" className="font-black text-lg">{review ? 'Ulas pesanan' : 'Paket sudah diterima?'}</h2>
          <button type="button" aria-label="Tutup" className="p-3" disabled={busy} onClick={dismiss}><X size={20} /></button>
        </div>
        <p>{order.store_name} · {order.order_code}</p>
        {review ? (
          <>
            <fieldset disabled={busy}>
              <legend className="mb-2">Nilai untuk semua produk dalam pesanan ini</legend>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map(value => (
                  <label key={value} className="flex-1 cursor-pointer">
                    <input type="radio" className="peer sr-only" name="rating" value={value} required
                      aria-label={`${value} bintang`} checked={rating === value} onChange={() => setRating(value)} />
                    <span className="flex items-center justify-center gap-1 h-11 rounded-lg border border-slate-400 peer-checked:bg-amber-200 peer-checked:text-slate-950 peer-checked:border-amber-800 peer-focus-visible:ring-2 ring-emerald-600">
                      <Star size={15} fill={rating >= value ? 'currentColor' : 'none'} />{value}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="block">Komentar (opsional)
              <textarea name="comment" disabled={busy} maxLength={1000} rows={3}
                className="block mt-2 w-full rounded-xl border border-slate-400 p-3 dark:bg-slate-800" />
            </label>
          </>
        ) : (
          <p>Pastikan semua barang sudah sampai dan sesuai. Setelah kamu konfirmasi, dana pesanan akan diteruskan ke penjual.</p>
        )}
        {error && <p role="alert" className="text-red-800 dark:text-red-300">{error}</p>}
        <button type="submit" disabled={busy} className={primary + ' w-full'}>
          {busy ? 'Menyimpan…' : review ? 'Kirim ulasan' : 'Ya, selesaikan pesanan'}
        </button>
      </form>
    </dialog>
  );
}

export default function OrdersTrackingPage() {
  const { refreshAuth, showToast } = useApp();
  const [page, setPage] = useState<OrderPage | null>(null);
  const [cursors, setCursors] = useState<number[]>([]);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [dialog, setDialog] = useState<{ order: Order; action: Action } | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const before = cursors.at(-1);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch(before ? `/api/orders?before=${before}` : '/api/orders', {
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        });
        if (!res.ok) throw new Error();
        const result: OrderPage = await res.json();
        if (!Array.isArray(result.orders)) throw new Error();
        if (!controller.signal.aborted) setPage(result);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [before, retry]);

  function openDialog(button: HTMLButtonElement, order: Order, action: Action) {
    trigger.current = button;
    setDialog({ order, action });
  }

  function reload(history = cursors) {
    setPage(null);
    setFailed(false);
    setCursors(history);
    setRetry(count => count + 1);
    heading.current?.focus();
  }

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-5 text-sm">
      <header className="flex flex-wrap gap-3 items-center justify-between">
        <h1 ref={heading} tabIndex={-1} className="text-xl sm:text-2xl font-black flex items-center gap-2 scroll-mt-40">
          <PackageCheck className="text-emerald-700 dark:text-emerald-300" /> Riwayat pesanan
        </h1>
        {page && <button className={secondary} onClick={() => reload()}><RefreshCw size={16} /> Perbarui</button>}
      </header>

      {failed ? (
        <div className="py-10 text-center space-y-4">
          <p role="alert">Riwayat pesanan gagal dimuat. Periksa koneksi atau masuk kembali.</p>
          <button className={primary} onClick={() => reload()}>Coba lagi</button>
        </div>
      ) : !page ? (
        <p role="status" className="py-10 text-center">Memuat pesanan…</p>
      ) : !page.orders.length ? (
        <div className="py-10 text-center space-y-4">
          <h2 className="font-bold">{before ? 'Tidak ada pesanan lain' : 'Belum ada pesanan'}</h2>
          {!before && <Link href="/" className={primary}>Mulai belanja</Link>}
        </div>
      ) : page.orders.map(order => (
        <article key={order.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 dark:bg-slate-900 p-4 sm:p-6 space-y-5">
          <header className="flex flex-wrap gap-2 justify-between items-start">
            <div>
              <p className={muted + ' text-xs mb-1'}>{order.order_code}</p>
              <h2 className="font-extrabold text-base">{order.store_name}</h2>
            </div>
            <strong className="text-emerald-800 dark:text-emerald-300">
              {order.order_status === 'MENUNGGU_BAYAR' ? 'Menunggu pembayaran' : stepLabels[order.order_status]}
            </strong>
          </header>
          <ul className="space-y-3">
            {order.items.map(item => (
              <li key={item.id} className="flex flex-wrap gap-2 justify-between">
                <div className="flex-1 basis-44">
                  <p className="font-semibold">{item.product_title}</p>
                  <p className={muted}>{item.variant} · <span className="whitespace-nowrap">{item.qty} × {formatRupiah(item.unit_price)}</span></p>
                </div>
                <span>{formatRupiah(item.qty * item.unit_price)}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2 justify-between border-t dark:border-slate-700 pt-3">
            <span className={muted}>{order.payment_channel_detail}</span>
            <strong>Total {formatRupiah(order.grand_total)}</strong>
          </div>
          <Tracking order={order} />
          <details>
            <summary className="cursor-pointer font-bold py-2">Detail pengiriman</summary>
            <p>{order.courier_name} {order.local_driver_name}</p>
            {order.tracking_number && <p className={muted}>Resi {order.tracking_number}</p>}
            <ol className="mt-3 pl-4 border-l-2 border-emerald-600 space-y-3">
              {order.timelines.map(event => (
                <li key={event.id}><strong>{event.status_label}</strong><p className={muted}>{event.description}</p></li>
              ))}
            </ol>
          </details>
          {order.order_status === 'TIBA_DI_TUJUAN' && (
            <button className={primary} onClick={event => openDialog(event.currentTarget, order, 'receive')}>Konfirmasi penerimaan</button>
          )}
          {order.order_status === 'SELESAI' && (order.is_reviewed
            ? <p className={muted}>Ulasan sudah dikirim.</p>
            : <button className={primary} onClick={event => openDialog(event.currentTarget, order, 'review')}>Beri ulasan</button>)}
        </article>
      ))}
      {(before || page?.nextCursor) && (
        <nav aria-label="Halaman pesanan" className="flex flex-wrap gap-2 justify-between items-center">
          <button className={secondary} disabled={!before} onClick={() => reload(cursors.slice(0, -1))}>Lebih baru</button>
          <span>Halaman {cursors.length + 1}</span>
          <button className={secondary} disabled={!page?.nextCursor} onClick={() => {
            if (page?.nextCursor) reload([...cursors, page.nextCursor]);
          }}>Lebih lama</button>
        </nav>
      )}
      {dialog && <OrderDialog {...dialog} close={() => {
        setDialog(null);
        trigger.current?.focus();
      }} saved={() => {
        setDialog(null);
        reload();
        void refreshAuth();
        showToast(dialog.action === 'review' ? 'Ulasan terkirim.' : 'Pesanan selesai.');
      }} />}
    </section>
  );
}
