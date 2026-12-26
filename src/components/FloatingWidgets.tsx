'use client';

import React, { useEffect, useState } from 'react';
import { MessageCircle, Scale, Send, X, Trash2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatRating, formatRupiah } from '@/lib/format';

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
  const [messages, setMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!activeChatStore) return;
    const controller = new AbortController();
    setMessages([]);
    fetch(`/api/chat?store_id=${activeChatStore.id}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((d) => setMessages(d.messages || []))
      .catch(() => { if (!controller.signal.aborted) showToast('Gagal memuat pesan.', 'error'); });
    return () => controller.abort();
  }, [activeChatStore, showToast]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChatStore || !chatInput.trim()) return;
    setSending(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ store_id: activeChatStore.id, message: chatInput }),
      });
      if (res.ok) {
        setChatInput('');
        const updated = await fetch(`/api/chat?store_id=${activeChatStore.id}`).then((r) =>
          r.json()
        );
        setMessages(updated.messages || []);
      }
      if (!res.ok) showToast((await res.json()).error, 'error');
    } catch { showToast('Pesan gagal dikirim.', 'error'); }
    finally { setSending(false); }
  };

  return (
    <>
      {/* Floating Bottom-Right Buttons */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
        {compareList.length > 0 && (
          <button
            onClick={() => setShowCompareModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs shadow-xl transition"
          >
            <Scale className="w-4 h-4" />
            <span>Bandingkan Produk ({compareList.length}/3)</span>
          </button>
        )}

        <button
          onClick={() =>
            activeChatStore
              ? closeStoreChat()
              : openStoreChat(1, 'Koperasi Petani Kopi & Rempah Gayo')
          }
          className="flex items-center gap-2 p-3.5 rounded-full bg-[#007458] hover:bg-emerald-700 text-white font-extrabold text-xs shadow-xl transition"
        >
          <MessageCircle className="w-6 h-6" />
          <span className="sr-only">Chat langsung UMKM</span>
        </button>
      </div>

      {/* Live Store Chat Drawer */}
      {activeChatStore && (
        <div className="fixed bottom-20 right-3 z-50 w-[min(24rem,92vw)] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[460px]">
          <div className="bg-emerald-700 text-white px-4 py-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-extrabold">{activeChatStore.name}</div>
              <div className="text-[10px] text-emerald-200">
                Terhubung ke Dashboard & WhatsApp Penjual
              </div>
            </div>
            <button aria-label="Tutup chat" onClick={closeStoreChat} className="text-emerald-100 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 p-3 overflow-y-auto space-y-2 text-xs bg-slate-50 dark:bg-slate-950 min-h-[230px]">
            {messages.length === 0 && (
              <div className="text-center text-slate-400 py-6">
                Tanyakan stok grosir, jadwal PO panen, sertifikat asli daerah, atau pengiriman Hub BUMDes!
              </div>
            )}
            {messages.map((m) => (
              <div
                key={m.id}
                className={`p-2.5 rounded-xl max-w-[85%] ${
                  m.sender_role === 'buyer'
                    ? 'ml-auto bg-emerald-600 text-white'
                    : 'mr-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="text-[10px] opacity-75 font-bold mb-0.5">{m.sender_name}</div>
                <div>{m.message}</div>
              </div>
            ))}
          </div>

          <div className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-900 flex gap-1 overflow-x-auto no-scrollbar text-[10px]">
            {['Bisa harga grosir warung?', 'Ongkir Hub BUMDes?', 'Ada sertifikat asli daerah?'].map(
              (q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setChatInput(q)}
                  className="px-2 py-1 rounded-full bg-white dark:bg-slate-800 border shrink-0 hover:border-emerald-500"
                >
                  {q}
                </button>
              )
            )}
          </div>

          <form onSubmit={sendMessage} className="p-2.5 border-t dark:border-slate-800 flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ketik pesan ke penjual..."
              className="flex-1 px-3 py-2 text-xs rounded-xl border dark:bg-slate-800 dark:border-slate-700"
            />
            <button
              type="submit"
              disabled={sending}
              className="px-3 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Side-by-Side Product Comparison Modal */}
      {showCompareModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full p-6 shadow-2xl border dark:border-slate-800 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-extrabold text-lg flex items-center gap-2">
                <Scale className="w-5 h-5 text-amber-500" />
                <span>Perbandingan Produk UMKM Daerah</span>
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    clearCompare();
                    setShowCompareModal(false);
                  }}
                  className="text-xs text-red-600 font-bold flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Kosongkan
                </button>
                <button onClick={() => setShowCompareModal(false)}>
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {compareList.map((p) => (
                <div
                  key={p.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="text-3xl">{p.image_emoji}</div>
                    <div className="font-extrabold text-sm line-clamp-2">{p.title}</div>
                    <div className="text-emerald-600 font-black text-base">
                      {formatRupiah(p.price)}
                    </div>
                    {p.lowest_wholesale_price && (
                      <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-bold">
                        Termurah Grosir: {formatRupiah(p.lowest_wholesale_price)} / pcs
                      </div>
                    )}
                    <div className="space-y-1 pt-2 border-t dark:border-slate-800 text-slate-600 dark:text-slate-300">
                      <div>
                        <strong>Asal Daerah:</strong> {p.kabupaten}, {p.province}
                      </div>
                      <div>
                        <strong>Toko:</strong> {p.store_name} ({p.store_badge})
                      </div>
                      <div>
                        <strong>Sertifikasi:</strong> {p.cert_number || 'UMKM Lokal'}
                      </div>
                      <div>
                        <strong>Berat / Status:</strong> {p.weight_gram}g •{' '}
                        {p.is_preorder ? `PO (${p.harvest_date || p.preorder_days + ' hr'})` : 'Ready Stock'}
                      </div>
                      <div>
                        <strong>Rating:</strong> ⭐ {formatRating(p.rating)} ({p.sold_count} terjual)
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 flex gap-2">
                    <button
                      onClick={() => addToCart(p.id, 1)}
                      className="flex-1 py-2 rounded-lg bg-emerald-600 text-white font-bold"
                    >
                      + Keranjang
                    </button>
                    <button
                      onClick={() => toggleCompare(p)}
                      className="px-3 py-2 rounded-lg border text-slate-500"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
