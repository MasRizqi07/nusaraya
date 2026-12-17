import { authorize, failure, validBody } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const db = getDb();
  const userId = await getSessionUserId();
  const { searchParams } = new URL(req.url);
  const origin = (searchParams.get('origin') || '').trim().toLowerCase();
  const dest = (searchParams.get('destination') || '').trim().toLowerCase();

  let trips = db.prepare(`SELECT * FROM jastip_trips ORDER BY id DESC`).all();
  if (origin) {
    trips = trips.filter(
      (t: any) =>
        t.origin_city.toLowerCase().includes(origin) ||
        t.origin_province.toLowerCase().includes(origin)
    );
  }
  if (dest) {
    trips = trips.filter((t: any) => t.destination_city.toLowerCase().includes(dest));
  }

  const myRequests = db
    .prepare(
      `SELECT jr.*, jt.traveler_name, jt.origin_city, jt.destination_city, jt.departure_date
       FROM jastip_requests jr
       JOIN jastip_trips jt ON jt.id = jr.trip_id
       WHERE jr.requester_user_id = ?
       ORDER BY jr.id DESC`
    )
    .all(userId);

  return NextResponse.json({ trips, myRequests });
}

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  if (body.action === 'create_trip') {
    const db = getDb();
    const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
    const capacity = body.capacity_kg;
    const fee = body.fee_per_kg;
    if (!Number.isSafeInteger(capacity) || capacity < 1 || !Number.isSafeInteger(fee) || fee < 5000) {
      return failure('Kapasitas atau tarif tidak valid.');
    }

    const ins = db
      .prepare(
        `INSERT INTO jastip_trips (
          traveler_user_id, traveler_name, traveler_rating, origin_city, origin_province,
          destination_city, departure_date, capacity_kg, remaining_kg, fee_per_kg,
          specialty_items, notes, avatar_emoji, status
        ) VALUES (?, ?, 5.0, ?, ?, ?, ?, ?, ?, ?, ?, ?, '🧳', 'OPEN')`
      )
      .run(
        userId,
        user?.name || 'Pelancong Nusantara',
        body.origin_city || 'Kota Yogyakarta',
        body.origin_province || 'DI Yogyakarta',
        body.destination_city || 'DKI Jakarta',
        body.departure_date || 'Minggu Ini',
        capacity,
        capacity,
        fee,
        body.specialty_items || 'Kuliner Basah & Oleh-Oleh Segar Daerah',
        body.notes || 'Siap bawa titipan kuliner segar dengan aman sampai kota tujuan.'
      );

    return NextResponse.json({ ok: true, tripId: Number(ins.lastInsertRowid) });
  }

  if (body.action === 'request_jastip') {
    if (!Number.isSafeInteger(body.weight_kg) || body.weight_kg < 1 ||
        !Number.isSafeInteger(body.estimated_item_budget) || body.estimated_item_budget < 15000) {
      return failure('Berat atau anggaran tidak valid.');
    }
    try {
      const booking = withTransaction((db) => {
        const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
        const trip = db
          .prepare(`SELECT * FROM jastip_trips WHERE id = ?`)
          .get(Number(body.trip_id));
        if (!trip) throw new Error('Rute pelancong tidak ditemukan.');

        const weightKg = body.weight_kg;
        if (trip.remaining_kg < weightKg) {
          throw new Error(`Sisa kuota bagasi pelancong hanya ${trip.remaining_kg} kg.`);
        }

        const itemBudget = body.estimated_item_budget;
        const jastipFee = trip.fee_per_kg * weightKg;
        const totalEscrow = itemBudget + jastipFee;

        if (!user || user.nusapay_balance < totalEscrow) {
          throw new Error(
            `Saldo NusaPay tidak cukup untuk Rekening Bersama Jastip (Rp ${totalEscrow.toLocaleString('id-ID')}).`
          );
        }

        db.prepare(`UPDATE users SET nusapay_balance = nusapay_balance - ? WHERE id = ?`).run(
          totalEscrow,
          userId
        );
        const ref = `JASTIP-${Date.now().toString().slice(-6)}`;
        db.prepare(
          `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
           VALUES (?, 'DEBIT', ?, ?, ?)`
        ).run(
          userId,
          totalEscrow,
          `Escrow NusaJastip (${trip.origin_city} -> ${trip.destination_city})`,
          ref
        );

        db.prepare(`UPDATE jastip_trips SET remaining_kg = remaining_kg - ? WHERE id = ?`).run(
          weightKg,
          trip.id
        );

        const ins = db
          .prepare(
            `INSERT INTO jastip_requests (
              trip_id, requester_user_id, requester_name, item_description,
              weight_kg, estimated_item_budget, jastip_fee, total_escrow, delivery_notes, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ESCROW_AKTIF')`
          )
          .run(
            trip.id,
            userId,
            user.name,
            body.item_description || trip.specialty_items,
            weightKg,
            itemBudget,
            jastipFee,
            totalEscrow,
            body.delivery_notes || `Titip antar ke ${user.address}`
          );

        return {
          id: Number(ins.lastInsertRowid),
          totalEscrow,
          jastipFee,
          reference: ref,
        };
      });

      return NextResponse.json({ ok: true, booking });
    } catch (err: any) {
      return NextResponse.json({ error: err.message || 'Gagal booking Jastip' }, { status: 400 });
    }
  }

  return NextResponse.json({ error: 'Action Jastip tidak valid' }, { status: 400 });
}
