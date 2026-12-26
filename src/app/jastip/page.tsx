'use client';

import React, { useEffect, useState } from 'react';
import {
  Plane,
  PlusCircle,
  Luggage,
  Star,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { ModalDialog } from '@/components/ModalDialog';
import { formatJastipStatus, formatRating, formatRupiah } from '@/lib/format';

export default function JastipPage() {
  const { user, refreshAuth, showToast } = useApp();
  const [trips, setTrips] = useState<any[]>([]);
  const [myRequests, setMyRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [originFilter, setOriginFilter] = useState('');
  const [selectedTrip, setSelectedTrip] = useState<any | null>(null);
  const [showCreateTrip, setShowCreateTrip] = useState(false);

  const [booking, setBooking] = useState(false);
  const [creatingTrip, setCreatingTrip] = useState(false);
  const [updatingReqId, setUpdatingReqId] = useState<number | null>(null);

  const [reqForm, setReqForm] = useState({
    item_description: '',
    weight_kg: 1,
    estimated_item_budget: 95000,
    delivery_notes: '',
  });

  const [tripForm, setTripForm] = useState({
    origin_city: 'Kota Yogyakarta',
    origin_province: 'DI Yogyakarta',
    destination_city: 'DKI Jakarta',
    departure_date: 'Minggu Sore, 17:00 WIB',
    capacity_kg: 6,
    fee_per_kg: 20000,
    specialty_items: 'Gudeg Basah Kendil, Bakpia Kukus Hangat, Geplak Bantul',
    notes: 'Membawa cooler bag bersih, tiba malam hari siap diteruskan kurir instan.',
  });

  const [revision, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const res = await fetch('/api/jastip?origin=' + encodeURIComponent(originFilter), {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Rute perjalanan jastip gagal dimuat.');
        const data = await res.json();
        setTrips(data.trips || []);
        setMyRequests(data.myRequests || []);
      } catch (err) {
        if (!controller.signal.aborted) {
          setLoadError(
            err instanceof Error ? err.message : 'Periksa koneksi untuk memuat rute jastip.'
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    const timer = setTimeout(load, 160);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [originFilter, revision, user?.id]);

  const handleBookJastip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrip || booking) return;
    setBooking(true);
    try {
      const res = await fetch('/api/jastip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_jastip',
          trip_id: selectedTrip.id,
          ...reqForm,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Gagal membuat titipan jastip.', 'error');
        return;
      }
      await refreshAuth();
      setSelectedTrip(null);
      reload((n) => n + 1);
      showToast('Titipan kuliner diamankan di rekening bersama NusaPay.');
    } catch {
      showToast('Koneksi terputus saat mengirim permintaan titipan.', 'error');
    } finally {
      setBooking(false);
    }
  };

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingTrip) return;
    setCreatingTrip(true);
    try {
      const res = await fetch('/api/jastip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create_trip', ...tripForm }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Gagal menerbitkan rute pelancong.', 'error');
        return;
      }
      setShowCreateTrip(false);
      reload((n) => n + 1);
      showToast('Rute perjalanan jastip berhasil diterbitkan.');
    } catch {
      showToast('Koneksi terputus saat membuat rute perjalanan.', 'error');
    } finally {
      setCreatingTrip(false);
    }
  };

  const handleRequestAction = async (
    requestId: number,
    action: 'complete_request' | 'cancel_request'
  ) => {
    if (updatingReqId !== null) return;
    setUpdatingReqId(requestId);
    try {
      const res = await fetch('/api/jastip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, request_id: requestId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Gagal memperbarui status jastip.', 'error');
        return;
      }
      await refreshAuth();
      reload((n) => n + 1);
      showToast(
        action === 'complete_request'
          ? 'Penerimaan dikonfirmasi. Dana escrow cair ke pelancong.'
          : 'Permintaan dibatalkan. Dana escrow dikembalikan ke saldo Anda.'
      );
    } catch {
      showToast('Koneksi terputus saat memperbarui status jastip.', 'error');
    } finally {
      setUpdatingReqId(null);
    }
  };

  return (
    <div className="market-width py-6 space-y-6">
      <section className="surface-card rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--brand-strong)]">
            <Plane size={15} aria-hidden="true" />
            <span>NusaJastip Antarkota</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold">
            Titip Kuliner Segar Daerah Bersama Pelancong
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Hubungkan pembeli dengan pelancong antarkota untuk menitip kuliner basah yang tidak
            tahan ekspedisi reguler. Dana ditahan pada rekening bersama NusaPay hingga barang diterima.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateTrip(true)}
          className="min-h-[48px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm inline-flex items-center gap-2"
        >
          <PlusCircle size={17} aria-hidden="true" />
          <span>Buka Rute Pelancong</span>
        </button>
      </section>

      {/* Origin Filter */}
      <div className="flex flex-wrap items-end gap-2.5">
        <div className="flex-1 min-w-[220px]">
          <label htmlFor="jastip-origin-filter" className="block text-xs font-bold mb-1">
            Cari kota asal kuliner
          </label>
          <input
            id="jastip-origin-filter"
            type="text"
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value)}
            placeholder="Contoh: Yogyakarta, Padang, Makassar, Denpasar..."
            className="w-full min-h-[44px] px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['', 'Yogyakarta', 'Padang', 'Makassar', 'Denpasar'].map((c) => (
            <button
              key={c || 'all'}
              type="button"
              onClick={() => setOriginFilter(c)}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border transition-colors ${
                originFilter === c
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'surface-card hover:border-emerald-700'
              }`}
            >
              {c || 'Semua Rute'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div role="status" className="surface-card rounded-2xl p-10 text-center text-sm font-semibold text-[var(--text-secondary)]">
          Memuat rute perjalanan jastip...
        </div>
      ) : loadError ? (
        <div role="alert" className="surface-card rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-red-700 dark:text-red-300">{loadError}</p>
          <button
            type="button"
            onClick={() => reload((n) => n + 1)}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold"
          >
            Muat ulang rute
          </button>
        </div>
      ) : trips.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center space-y-3">
          <h2 className="text-lg font-bold">Belum ada rute pelancong untuk kota ini</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Coba reset filter kota atau buka rute pelancong baru.
          </p>
          <button
            type="button"
            onClick={() => setOriginFilter('')}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold"
          >
            Tampilkan semua rute
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {trips.map((trip) => {
            const isOwnTrip = user?.id === trip.traveler_user_id;
            const closed = trip.status !== 'OPEN' || trip.remaining_kg <= 0;
            return (
              <article
                key={trip.id}
                className="surface-card rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-base sm:text-lg text-[var(--brand-strong)]">
                      {trip.origin_city} ke {trip.destination_city}
                    </h2>
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--brand-soft)] text-[var(--brand-strong)] text-xs font-bold num-tabular">
                      Sisa: {trip.remaining_kg} / {trip.capacity_kg} kg
                    </span>
                  </div>

                  <div className="text-xs font-semibold flex flex-wrap items-center gap-2 text-[var(--text-secondary)]">
                    <span className="text-[var(--text-primary)] font-bold">
                      Pelancong: {trip.traveler_name}
                    </span>
                    <span className="inline-flex items-center gap-1 num-tabular">
                      <Star size={13} aria-hidden="true" className="fill-amber-500 text-amber-500" />
                      {formatRating(trip.traveler_rating)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-[11px] font-bold">
                      Rekening Bersama NusaPay
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs space-y-1.5">
                    <div>
                      <strong>Rekomendasi kuliner:</strong> {trip.specialty_items}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock size={13} aria-hidden="true" className="shrink-0" />
                      <span>
                        <strong>Jadwal berangkat:</strong> {trip.departure_date}
                      </span>
                    </div>
                    <p className="text-[var(--text-secondary)]">{trip.notes}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)]">
                  <div>
                    <div className="text-xs text-[var(--text-secondary)]">Tarif jasa bawa</div>
                    <div className="font-extrabold text-base text-[var(--brand-strong)] num-tabular">
                      {formatRupiah(trip.fee_per_kg)} / kg
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTrip(trip);
                      setReqForm({
                        item_description: String(trip.specialty_items || '').split(',')[0] || '',
                        weight_kg: 1,
                        estimated_item_budget: 95000,
                        delivery_notes: '',
                      });
                    }}
                    disabled={closed || isOwnTrip}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-600 dark:disabled:text-slate-400 text-white font-bold text-xs"
                  >
                    {isOwnTrip ? 'Rute Anda' : closed ? 'Kuota Penuh' : 'Titip via Escrow'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* User's Jastip Requests with Complete & Cancel Escrow Lifecycle */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-3.5">
        <h2 className="font-display font-bold text-lg flex items-center gap-2">
          <Luggage size={19} aria-hidden="true" className="text-[var(--brand-strong)]" />
          <span>Daftar Titipan Jastip Saya ({myRequests.length})</span>
        </h2>

        {myRequests.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            Anda belum memiliki permintaan titipan aktif. Pilih salah satu rute pelancong di atas untuk menitip kuliner daerah.
          </p>
        ) : (
          <div className="space-y-3">
            {myRequests.map((r) => {
              const isRequester = user?.id === r.requester_user_id;
              const isActive = r.status === 'ESCROW_AKTIF';
              return (
                <div
                  key={r.id}
                  className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="font-bold text-sm">
                      {r.item_description} ({r.weight_kg} kg) · pelancong: {r.traveler_name}
                    </div>
                    <div className="text-[var(--text-secondary)]">
                      Rute: {r.origin_city} ke {r.destination_city} ({r.departure_date})
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="px-2.5 py-0.5 rounded-md bg-[var(--brand-soft)] text-[var(--brand-strong)] font-bold">
                        {formatJastipStatus(r.status)}
                      </span>
                      <span className="font-extrabold text-sm num-tabular">
                        {formatRupiah(r.total_escrow)}
                      </span>
                    </div>
                  </div>

                  {isActive && (
                    <div className="flex flex-wrap gap-2">
                      {isRequester && (
                        <button
                          type="button"
                          disabled={updatingReqId !== null}
                          onClick={() => void handleRequestAction(r.id, 'complete_request')}
                          className="min-h-[44px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                        >
                          <CheckCircle2 size={15} aria-hidden="true" />
                          <span>
                            {updatingReqId === r.id ? 'Memproses...' : 'Konfirmasi Terima'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={updatingReqId !== null}
                        onClick={() => void handleRequestAction(r.id, 'cancel_request')}
                        className="min-h-[44px] px-3.5 rounded-xl border border-red-700/40 text-red-700 dark:text-red-300 font-bold inline-flex items-center gap-1.5 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-60"
                      >
                        <XCircle size={15} aria-hidden="true" />
                        <span>Batalkan & Refund</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Book Jastip Accessible Modal */}
      <ModalDialog
        open={Boolean(selectedTrip)}
        title={
          selectedTrip
            ? `Titip Kuliner: ${selectedTrip.origin_city} ke ${selectedTrip.destination_city}`
            : 'Titip Kuliner'
        }
        onClose={() => setSelectedTrip(null)}
        busy={booking}
      >
        {selectedTrip && (
          <form onSubmit={handleBookJastip} className="space-y-3.5 text-xs">
            <div>
              <label htmlFor="jastip-item" className="block font-bold mb-1">
                Kuliner atau oleh-oleh yang dititip
              </label>
              <input
                id="jastip-item"
                type="text"
                required
                value={reqForm.item_description}
                onChange={(e) => setReqForm({ ...reqForm, item_description: e.target.value })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="jastip-weight" className="block font-bold mb-1">
                  Estimasi berat (kg)
                </label>
                <input
                  id="jastip-weight"
                  type="number"
                  min={1}
                  max={selectedTrip.remaining_kg}
                  required
                  value={reqForm.weight_kg}
                  onChange={(e) => setReqForm({ ...reqForm, weight_kg: Number(e.target.value) })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm num-tabular"
                />
              </div>
              <div>
                <label htmlFor="jastip-budget" className="block font-bold mb-1">
                  Anggaran barang (Rp)
                </label>
                <input
                  id="jastip-budget"
                  type="number"
                  min={15000}
                  max={20000000}
                  step={5000}
                  required
                  value={reqForm.estimated_item_budget}
                  onChange={(e) =>
                    setReqForm({ ...reqForm, estimated_item_budget: Number(e.target.value) })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm num-tabular"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--brand-soft)] space-y-1.5 num-tabular">
              <div className="flex justify-between">
                <span>Jasa bawa ({reqForm.weight_kg} kg)</span>
                <strong>{formatRupiah(selectedTrip.fee_per_kg * reqForm.weight_kg)}</strong>
              </div>
              <div className="flex justify-between text-sm font-extrabold text-[var(--brand-strong)]">
                <span>Total dana rekening bersama</span>
                <span>
                  {formatRupiah(
                    reqForm.estimated_item_budget + selectedTrip.fee_per_kg * reqForm.weight_kg
                  )}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={booking}
              className="w-full min-h-[48px] py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm disabled:opacity-60"
            >
              {booking ? 'Mengamankan dana...' : 'Bayar ke Rekening Bersama NusaPay'}
            </button>
          </form>
        )}
      </ModalDialog>

      {/* Create Traveler Route Accessible Modal */}
      <ModalDialog
        open={showCreateTrip}
        title="Buka Rute Pelancong Baru"
        onClose={() => setShowCreateTrip(false)}
        busy={creatingTrip}
      >
        <form onSubmit={handleCreateTrip} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="trip-origin" className="block font-bold mb-1">
                Kota asal kuliner
              </label>
              <input
                id="trip-origin"
                type="text"
                required
                value={tripForm.origin_city}
                onChange={(e) => setTripForm({ ...tripForm, origin_city: e.target.value })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
              />
            </div>
            <div>
              <label htmlFor="trip-dest" className="block font-bold mb-1">
                Kota tujuan pulang
              </label>
              <input
                id="trip-dest"
                type="text"
                required
                value={tripForm.destination_city}
                onChange={(e) => setTripForm({ ...tripForm, destination_city: e.target.value })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="trip-date" className="block font-bold mb-1">
              Jadwal kepulangan
            </label>
            <input
              id="trip-date"
              type="text"
              required
              value={tripForm.departure_date}
              onChange={(e) => setTripForm({ ...tripForm, departure_date: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="trip-cap" className="block font-bold mb-1">
                Kuota bagasi (kg)
              </label>
              <input
                id="trip-cap"
                type="number"
                min={1}
                max={100}
                required
                value={tripForm.capacity_kg}
                onChange={(e) => setTripForm({ ...tripForm, capacity_kg: Number(e.target.value) })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] num-tabular"
              />
            </div>
            <div>
              <label htmlFor="trip-fee" className="block font-bold mb-1">
                Tarif jasa per kg (Rp)
              </label>
              <input
                id="trip-fee"
                type="number"
                min={5000}
                max={500000}
                required
                value={tripForm.fee_per_kg}
                onChange={(e) => setTripForm({ ...tripForm, fee_per_kg: Number(e.target.value) })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] num-tabular"
              />
            </div>
          </div>

          <div>
            <label htmlFor="trip-items" className="block font-bold mb-1">
              Kuliner khas yang dapat dititip
            </label>
            <input
              id="trip-items"
              type="text"
              required
              value={tripForm.specialty_items}
              onChange={(e) => setTripForm({ ...tripForm, specialty_items: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)]"
            />
          </div>

          <button
            type="submit"
            disabled={creatingTrip}
            className="w-full min-h-[48px] py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm disabled:opacity-60"
          >
            {creatingTrip ? 'Menerbitkan rute...' : 'Terbitkan Rute Jastip'}
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
