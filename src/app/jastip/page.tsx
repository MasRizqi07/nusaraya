'use client';

import React, { useEffect, useState } from 'react';
import { Plane, ShieldCheck, PlusCircle, Luggage, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatRupiah } from '@/lib/format';

export default function JastipPage() {
  const { user, refreshAuth, showToast } = useApp();
  const [trips, setTrips] = useState<any[]>([]);
  const [myRequests, setMyRequests] = useState<any[]>([]);
  const [originFilter, setOriginFilter] = useState('');
  const [selectedTrip, setSelectedTrip] = useState<any | null>(null);
  const [showCreateTrip, setShowCreateTrip] = useState(false);

  const [reqForm, setReqForm] = useState({
    item_description: '',
    weight_kg: 2,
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
    notes: 'Bawa cooler bag bersih, tiba malam hari langsung kirim kurir instan.',
  });

  const [revision, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch('/api/jastip?origin=' + encodeURIComponent(originFilter), { signal: controller.signal });
        if (!res.ok) throw new Error('jastip');
        const data = await res.json();
        setTrips(data.trips);
        setMyRequests(data.myRequests);
      } catch {
        if (!controller.signal.aborted) showToast('Rute titipan tidak tersedia.', 'error');
      }
    }
    const timer = setTimeout(load, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [originFilter, revision, user?.id, showToast]);

  const handleBookJastip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrip) return;
    const res = await fetch('/api/jastip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'request_jastip',
        trip_id: selectedTrip.id,
        ...reqForm,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Gagal membuat titipan', 'error');
      return;
    }
    await refreshAuth();
    setSelectedTrip(null);
    reload(n => n + 1);
    showToast('Titipan Kuliner berhasil diamankan dengan Rekening Bersama (Escrow NusaPay)!');
  };

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/jastip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create_trip', ...tripForm }),
    });
    if (res.ok) {
      setShowCreateTrip(false);
      reload(n => n + 1);
      showToast('Rute perjalanan Jastip kamu berhasil dibuka!');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-indigo-800 via-purple-800 to-emerald-800 text-white p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black">
            PILAR 4 — EKONOMI BERBAGI & KULINER SEGAR DAERAH
          </span>
          <h1 className="text-2xl sm:text-3xl font-black flex items-center gap-2">
            <Plane className="w-7 h-7 text-amber-300" />
            <span>NusaJastip Pelancong Antarkota</span>
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100">
            Menghubungkan wisatawan yang sedang berada di daerah dengan pembeli luar kota untuk menitipkan kuliner basah/tidak tahan lama (Gudeg Basah, Sate Padang, Otak-Otak Segar, Pie Susu Oven) dengan jaminan Escrow NusaPay!
          </p>
        </div>

        <button
          onClick={() => setShowCreateTrip(true)}
          className="px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-2 shadow-lg"
        >
          <PlusCircle className="w-4 h-4" /> Buka Rute Pelancong (Dapat Penghasilan)
        </button>
      </div>

      {/* Filter Origin */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={originFilter}
          onChange={(e) => setOriginFilter(e.target.value)}
          placeholder="Filter kota asal kuliner (contoh: Yogyakarta, Padang, Makassar, Denpasar)..."
          className="flex-1 min-w-[240px] px-4 py-2.5 rounded-xl border text-xs font-semibold bg-white dark:bg-slate-900 dark:border-slate-800"
        />
        {['', 'Yogyakarta', 'Padang', 'Makassar', 'Denpasar'].map((c) => (
          <button
            key={c || 'all'}
            onClick={() => setOriginFilter(c)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
              originFilter === c
                ? 'bg-indigo-600 text-white'
                : 'bg-white dark:bg-slate-900 border dark:border-slate-800'
            }`}
          >
            {c || 'Semua Rute'}
          </button>
        ))}
      </div>

      {/* Active Trips Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {trips.map((trip) => (
          <div
            key={trip.id}
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-sm"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-sm sm:text-base text-indigo-700 dark:text-indigo-300">
                  {trip.avatar_emoji} {trip.origin_city} → {trip.destination_city}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold">
                  Sisa Bagasi: {trip.remaining_kg} / {trip.capacity_kg} kg
                </span>
              </div>

              <div className="text-xs font-bold flex items-center gap-2">
                <span>Traveler: {trip.traveler_name}</span>
                <span className="text-amber-500">⭐ {trip.traveler_rating}</span>
                <span className="text-emerald-600 flex items-center gap-0.5 text-[11px]">
                  <ShieldCheck className="w-3.5 h-3.5" /> KTP & Tiket Terverifikasi
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs space-y-1">
                <div>
                  🍱 <strong>Rekomendasi Titipan Kuliner Basah:</strong> {trip.specialty_items}
                </div>
                <div>🕒 <strong>Jadwal Pulang:</strong> {trip.departure_date}</div>
                <div className="text-slate-500">📝 {trip.notes}</div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t dark:border-slate-800">
              <div>
                <div className="text-[11px] text-slate-500">Tarif Jasa Bawa</div>
                <div className="font-black text-base text-emerald-700 dark:text-emerald-400">
                  {formatRupiah(trip.fee_per_kg)} / kg
                </div>
              </div>
              <button
                onClick={() => {
                  setSelectedTrip(trip);
                  setReqForm({
                    ...reqForm,
                    item_description: trip.specialty_items.split(',')[0],
                  });
                }}
                disabled={trip.remaining_kg <= 0}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 text-white font-black text-xs shadow"
              >
                Titip Kuliner via Escrow
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* User's Active Jastip Requests */}
      {myRequests.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border p-5 space-y-3">
          <h2 className="font-extrabold text-sm flex items-center gap-2">
            <Luggage className="w-4 h-4 text-emerald-600" />
            <span>Titipan Kuliner Aktif Saya ({myRequests.length})</span>
          </h2>
          <div className="space-y-2">
            {myRequests.map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-black">
                    {r.item_description} ({r.weight_kg} kg) — dibawa oleh {r.traveler_name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Rute: {r.origin_city} → {r.destination_city} ({r.departure_date})
                  </div>
                </div>
                <div className="text-right">
                  <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black">
                    {r.status}
                  </span>
                  <div className="font-black mt-0.5">{formatRupiah(r.total_escrow)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Book Jastip Modal */}
      {selectedTrip && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">
                Titip Kuliner: {selectedTrip.origin_city} → {selectedTrip.destination_city}
              </h3>
              <button onClick={() => setSelectedTrip(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleBookJastip} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Kuliner / Oleh-Oleh yang Dititip</label>
                <input
                  type="text"
                  required
                  value={reqForm.item_description}
                  onChange={(e) => setReqForm({ ...reqForm, item_description: e.target.value })}
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Estimasi Berat (kg)</label>
                  <input
                    type="number"
                    min={1}
                    max={selectedTrip.remaining_kg}
                    value={reqForm.weight_kg}
                    onChange={(e) => setReqForm({ ...reqForm, weight_kg: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Harga Makanan (Rp)</label>
                  <input
                    type="number"
                    min={15000}
                    step={5000}
                    value={reqForm.estimated_item_budget}
                    onChange={(e) =>
                      setReqForm({ ...reqForm, estimated_item_budget: Number(e.target.value) })
                    }
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                  />
                </div>
              </div>
              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 space-y-1">
                <div className="flex justify-between">
                  <span>Jasa Bawa ({reqForm.weight_kg} kg):</span>
                  <strong>{formatRupiah(selectedTrip.fee_per_kg * reqForm.weight_kg)}</strong>
                </div>
                <div className="flex justify-between text-sm font-black text-emerald-700 dark:text-emerald-400">
                  <span>Total Dana Escrow NusaPay:</span>
                  <span>
                    {formatRupiah(
                      reqForm.estimated_item_budget + selectedTrip.fee_per_kg * reqForm.weight_kg
                    )}
                  </span>
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-indigo-600 text-white font-black"
              >
                Bayar ke Rekening Bersama NusaPay
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create New Traveler Route Modal */}
      {showCreateTrip && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Buka Rute Trip Pelancong Baru</h3>
              <button onClick={() => setShowCreateTrip(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTrip} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Kota Asal Kuliner"
                  value={tripForm.origin_city}
                  onChange={(e) => setTripForm({ ...tripForm, origin_city: e.target.value })}
                  className="p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                />
                <input
                  type="text"
                  required
                  placeholder="Kota Tujuan Pulang"
                  value={tripForm.destination_city}
                  onChange={(e) => setTripForm({ ...tripForm, destination_city: e.target.value })}
                  className="p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Jadwal Kepulangan"
                value={tripForm.departure_date}
                onChange={(e) => setTripForm({ ...tripForm, departure_date: e.target.value })}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="Kuota Bagasi (kg)"
                  value={tripForm.capacity_kg}
                  onChange={(e) => setTripForm({ ...tripForm, capacity_kg: Number(e.target.value) })}
                  className="p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                />
                <input
                  type="number"
                  placeholder="Fee Jasa / kg (Rp)"
                  value={tripForm.fee_per_kg}
                  onChange={(e) => setTripForm({ ...tripForm, fee_per_kg: Number(e.target.value) })}
                  className="p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Kuliner Khas yang Bisa Dititip"
                value={tripForm.specialty_items}
                onChange={(e) => setTripForm({ ...tripForm, specialty_items: e.target.value })}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700"
              />
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-600 text-white font-black"
              >
                Terbitkan Rute Jastip Sekarang
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
