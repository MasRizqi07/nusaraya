'use client';

import React, { useEffect, useState } from 'react';
import { MessageCircle, Scale, Send, Trash2, Star, Package } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { ModalDialog } from '@/components/ModalDialog';
import { formatRating, formatRupiah, formatStoreBadge } from '@/lib/format';

interface ChatMessage {
  id: number;
  sender_role: string;
  sender_name: string;
  message: string;
}

export function FloatingWidgets() {
  const {
    showToast,
    compareList,
    toggleCompare,
    clearCompare,
    activeChatStore,
    openStoreChat,
    closeStoreChat,
    addToCart,
  } = useApp();

  const [showCompareModal, setShowCompareModal] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);
  const [addingId, setAddingId] = useState<number | null>(null);

  useEffect(() => {
    if (!activeChatStore) return;
    const controller = new AbortController();
    setMessages([]);
    setChatLoading(true);
    setChatError('');
    fetch(`/api/chat?store_id=${activeChatStore.id}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Masuk terlebih dahulu untuk memulai chat toko.');
        return d;
      })
      .then((d) => setMessages(d.messages || []))
      .catch((err) => {
        if (!controller.signal.aborted) {
          setChatError(err instanceof Error ? err.message : 'Gagal memuat riwayat chat.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setChatLoading(false);
      });
    return () => controller.abort();
  }, [activeChatStore]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChatStore || !chatInput.trim() || sending) return;
    setSending(true);
    setChatError('');
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ store_id: activeChatStore.id, message: chatInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setChatError(data.error || 'Pesan gagal dikirim.');
        showToast(data.error || 'Pesan gagal dikirim.', 'error');
        return;
      }
      setChatInput('');
      const updated = await fetch(`/api/chat?store_id=${activeChatStore.id}`, {
        cache: 'no-store',
      }).then((r) => r.json());
      setMessages(updated.messages || []);
    } catch {
      showToast('Pesan gagal dikirim. Periksa koneksi Anda.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {/* Floating Bottom-Right Action Controls */}
      <div className="fixed bottom-4 right-4 z-30 flex flex-col items-end gap-2">
        {compareList.length > 0 && (
          <button
            type="button"
            onClick={() => setShowCompareModal(true)}
            className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2.5 rounded-full bg-amber-300 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-lg border border-amber-700/30 transition-colors"
          >
            <Scale size={16} aria-hidden="true" />
            <span>Bandingkan ({compareList.length}/3)</span>
          </button>
        )}

        <button
          type="button"
          aria-label="Buka chat toko UMKM"
          onClick={() =>
            activeChatStore
              ? closeStoreChat()
              : openStoreChat(1, 'Koperasi Petani Kopi & Rempah Gayo')
          }
          className="grid h-12 w-12 place-items-center rounded-full bg-emerald-700 hover:bg-emerald-800 text-white shadow-lg transition-colors"
        >
          <MessageCircle size={22} aria-hidden="true" />
        </button>
      </div>

      {/* Accessible Store Chat Modal */}
      <ModalDialog
        open={Boolean(activeChatStore)}
        title={activeChatStore ? `Chat: ${activeChatStore.name}` : 'Chat Toko'}
        onClose={closeStoreChat}
        busy={sending}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--text-secondary)]">
            Balasan pada prototipe ini menggunakan respons otomatis simulasi.
          </p>

          <div className="p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] min-h-[220px] max-h-[300px] overflow-y-auto space-y-2.5 text-xs">
            {chatLoading ? (
              <p role="status" className="text-center py-8 text-[var(--text-secondary)]">
                Memuat percakapan...
              </p>
            ) : chatError ? (
              <p role="alert" className="text-center py-6 font-semibold text-red-700 dark:text-red-300">
                {chatError}
              </p>
            ) : messages.length === 0 ? (
              <p className="text-center py-8 text-[var(--text-secondary)]">
                Belum ada pesan. Tanyakan stok grosir, jadwal pre-order panen, atau pengiriman Hub BUMDes.
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-xl max-w-[85%] ${
                    m.sender_role === 'buyer'
                      ? 'ml-auto bg-emerald-700 text-white'
                      : 'mr-auto bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  <div className="text-[11px] opacity-85 font-bold mb-0.5">{m.sender_name}</div>
                  <div>{m.message}</div>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            {['Bisa harga grosir warung?', 'Ongkir Hub BUMDes?', 'Info sertifikat daerah?'].map(
              (q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setChatInput(q)}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] hover:border-emerald-700 font-medium"
                >
                  {q}
                </button>
              )
            )}
          </div>

          <form onSubmit={sendMessage} className="flex gap-2">
            <label htmlFor="store-chat-input" className="sr-only">
              Ketik pesan untuk toko
            </label>
            <input
              id="store-chat-input"
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ketik pesan ke penjual..."
              className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm"
            />
            <button
              type="submit"
              disabled={sending || !chatInput.trim()}
              aria-label="Kirim pesan"
              className="grid h-11 w-12 shrink-0 place-items-center rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-50"
            >
              <Send size={18} aria-hidden="true" />
            </button>
          </form>
        </div>
      </ModalDialog>

      {/* Accessible Side-by-Side Product Comparison Modal */}
      <ModalDialog
        open={showCompareModal}
        title="Perbandingan Produk UMKM"
        onClose={() => setShowCompareModal(false)}
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-secondary)]">
              Membandingkan {compareList.length} dari maksimal 3 produk
            </span>
            {compareList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clearCompare();
                  setShowCompareModal(false);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 px-3 rounded-xl text-red-700 dark:text-red-300 font-bold hover:bg-red-50 dark:hover:bg-red-950/40"
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>Kosongkan daftar</span>
              </button>
            )}
          </div>

          {compareList.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
              Belum ada produk yang dipilih untuk dibandingkan.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {compareList.map((p) => (
                <div
                  key={p.id}
                  className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="aspect-[1.4] rounded-xl overflow-hidden bg-[var(--bg-subtle)] grid place-items-center">
                      {p.image_url ? (
                        <img
                          src={p.image_url}
                          alt={p.title}
                          width={320}
                          height={228}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package size={28} aria-hidden="true" className="text-[var(--text-muted)]" />
                      )}
                    </div>
                    <div className="font-bold text-sm line-clamp-2">{p.title}</div>
                    <div className="text-[var(--brand-strong)] font-extrabold text-base num-tabular">
                      {formatRupiah(p.price)}
                    </div>
                    {p.lowest_wholesale_price && (
                      <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-950 dark:text-amber-200 font-bold num-tabular">
                        Grosir termurah: {formatRupiah(p.lowest_wholesale_price)} / pcs
                      </div>
                    )}
                    <dl className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      <div>
                        <dt className="inline font-bold text-[var(--text-primary)]">Asal: </dt>
                        <dd className="inline">
                          {p.kabupaten}, {p.province}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline font-bold text-[var(--text-primary)]">Toko: </dt>
                        <dd className="inline">
                          {p.store_name} ({formatStoreBadge(p.store_badge)})
                        </dd>
                      </div>
                      <div>
                        <dt className="inline font-bold text-[var(--text-primary)]">Sertifikasi: </dt>
                        <dd className="inline">{p.cert_number || 'UMKM Lokal'}</dd>
                      </div>
                      <div>
                        <dt className="inline font-bold text-[var(--text-primary)]">Berat / Status: </dt>
                        <dd className="inline">
                          {p.weight_gram}g ·{' '}
                          {p.is_preorder
                            ? `Pre-order (${p.harvest_date || `${p.preorder_days} hari`})`
                            : 'Stok tersedia'}
                        </dd>
                      </div>
                      <div className="flex items-center gap-1">
                        <dt className="font-bold text-[var(--text-primary)]">Penilaian:</dt>
                        <dd className="inline-flex items-center gap-1 num-tabular">
                          <Star size={13} aria-hidden="true" className="fill-amber-500 text-amber-500" />
                          {formatRating(p.rating)} ({p.sold_count} terjual)
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      disabled={addingId === p.id}
                      onClick={async () => {
                        setAddingId(p.id);
                        try {
                          await addToCart(p.id, 1);
                        } finally {
                          setAddingId(null);
                        }
                      }}
                      className="flex-1 min-h-[44px] py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold disabled:opacity-60"
                    >
                      {addingId === p.id ? 'Proses...' : 'Tambah Keranjang'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCompare(p)}
                      className="min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] font-semibold hover:bg-[var(--bg-subtle)]"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </ModalDialog>
    </>
  );
}
