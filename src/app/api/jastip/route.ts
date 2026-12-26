import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { getSessionUserId } from '@/lib/auth';
import { getDb, withTransaction } from '@/lib/db';
import {
  AppError,
  asInt,
  asOptionalString,
  asRequiredString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const db = getDb();
  const userId = await getSessionUserId();
  const { searchParams } = new URL(req.url);
  const origin = (searchParams.get('origin') || '').trim().toLowerCase();
  const dest = (searchParams.get('destination') || '').trim().toLowerCase();

  let trips = db
    .prepare(`SELECT * FROM jastip_trips ORDER BY id DESC LIMIT 60`)
    .all() as Array<Record<string, unknown>>;

  if (origin) {
    trips = trips.filter(
      (t) =>
        String(t.origin_city || '').toLowerCase().includes(origin) ||
        String(t.origin_province || '').toLowerCase().includes(origin)
    );
  }
  if (dest) {
    trips = trips.filter((t) =>
      String(t.destination_city || '').toLowerCase().includes(dest)
    );
  }

  const myRequests = userId
    ? db
        .prepare(
          `SELECT jr.*, jt.traveler_name, jt.traveler_user_id, jt.origin_city, jt.destination_city, jt.departure_date
           FROM jastip_requests jr
           JOIN jastip_trips jt ON jt.id = jr.trip_id
           WHERE jr.requester_user_id = ? OR jt.traveler_user_id = ?
           ORDER BY jr.id DESC LIMIT 40`
        )
        .all(userId, userId)
    : [];

  return privateJson({ trips, myRequests });
}

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    if (body.action === 'create_trip') {
      const db = getDb();
      const user = db.prepare(`SELECT name FROM users WHERE id = ?`).get(userId);
      const capacity = asInt(body.capacity_kg, 'Kapasitas bagasi', { min: 1, max: 100 });
      const fee = asInt(body.fee_per_kg, 'Tarif jasa per kg', { min: 5000, max: 500000 });
      const originCity = asRequiredString(body.origin_city, 'Kota asal', { max: 100 });
      const originProvince = asOptionalString(body.origin_province, 'Provinsi asal', {
        max: 100,
        fallback: 'Indonesia',
      });
      const destinationCity = asRequiredString(body.destination_city, 'Kota tujuan', {
        max: 100,
      });
      const departureDate = asRequiredString(body.departure_date, 'Jadwal keberangkatan', {
        max: 80,
      });
      const specialtyItems = asRequiredString(body.specialty_items, 'Daftar oleh-oleh', {
        max: 300,
      });
      const notes = asOptionalString(body.notes, 'Catatan pelancong', {
        max: 500,
        fallback: 'Siap membawa titipan kuliner segar dengan kemasan rapi sampai kota tujuan.',
      });

      const ins = db
        .prepare(
          `INSERT INTO jastip_trips (
            traveler_user_id, traveler_name, traveler_rating, origin_city, origin_province,
            destination_city, departure_date, capacity_kg, remaining_kg, fee_per_kg,
            specialty_items, notes, avatar_emoji, status
          ) VALUES (?, ?, 5.0, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'OPEN')`
        )
        .run(
          userId,
          user?.name || 'Pelancong Nusantara',
          originCity,
          originProvince,
          destinationCity,
          departureDate,
          capacity,
          capacity,
          fee,
          specialtyItems,
          notes
        );

      return privateJson({ ok: true, tripId: Number(ins.lastInsertRowid) });
    }

    if (body.action === 'request_jastip') {
      const tripId = asInt(body.trip_id, 'Rute pelancong', { min: 1 });
      const weightKg = asInt(body.weight_kg, 'Berat titipan (kg)', { min: 1, max: 50 });
      const itemBudget = asInt(body.estimated_item_budget, 'Anggaran barang', {
        min: 15000,
        max: 20000000,
      });
      const itemDescription = asOptionalString(body.item_description, 'Deskripsi barang', {
        max: 300,
      });
      const deliveryNotes = asOptionalString(body.delivery_notes, 'Catatan pengantaran', {
        max: 400,
      });

      const booking = withTransaction((db) => {
        const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
        const trip = db
          .prepare(`SELECT * FROM jastip_trips WHERE id = ?`)
          .get(tripId);
        if (!trip) throw new AppError('Rute pelancong tidak ditemukan.', 404);
        if (trip.status !== 'OPEN') {
          throw new AppError('Rute pelancong ini sudah penuh atau ditutup.', 400);
        }
        if (trip.traveler_user_id === userId) {
          throw new AppError('Anda tidak dapat menitip pada rute perjalanan sendiri.', 400);
        }
        if (trip.remaining_kg < weightKg) {
          throw new AppError(`Sisa kuota bagasi pelancong hanya ${trip.remaining_kg} kg.`, 409);
        }

        const jastipFee = trip.fee_per_kg * weightKg;
        const totalEscrow = itemBudget + jastipFee;
        if (!Number.isSafeInteger(totalEscrow) || totalEscrow <= 0) {
          throw new AppError('Perhitungan total escrow tidak valid.', 400);
        }
        if (!user || user.nusapay_balance < totalEscrow) {
          throw new AppError(
            `Saldo NusaPay tidak cukup untuk Rekening Bersama Jastip (Rp ${totalEscrow.toLocaleString('id-ID')}).`,
            400
          );
        }

        db.prepare(`UPDATE users SET nusapay_balance = nusapay_balance - ? WHERE id = ?`).run(
          totalEscrow,
          userId
        );
        const ref = `JASTIP-${randomBytes(4).toString('hex').toUpperCase()}`;
        db.prepare(
          `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
           VALUES (?, 'DEBIT', ?, ?, ?)`
        ).run(
          userId,
          totalEscrow,
          `Escrow NusaJastip (${trip.origin_city} -> ${trip.destination_city})`,
          ref
        );

        const nextRemaining = trip.remaining_kg - weightKg;
        db.prepare(
          `UPDATE jastip_trips
           SET remaining_kg = ?,
               status = CASE WHEN ? <= 0 THEN 'FULL' ELSE status END
           WHERE id = ? AND remaining_kg >= ?`
        ).run(nextRemaining, nextRemaining, trip.id, weightKg);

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
            itemDescription || trip.specialty_items,
            weightKg,
            itemBudget,
            jastipFee,
            totalEscrow,
            deliveryNotes || `Titip antar ke ${user.address}`
          );

        return {
          id: Number(ins.lastInsertRowid),
          totalEscrow,
          jastipFee,
          reference: ref,
        };
      });

      return privateJson({ ok: true, booking });
    }

    if (body.action === 'complete_request') {
      const requestId = asInt(body.request_id, 'ID permintaan jastip', { min: 1 });
      const settled = withTransaction((db) => {
        const reqRow = db
          .prepare(
            `SELECT jr.*, jt.traveler_user_id, jt.origin_city, jt.destination_city
             FROM jastip_requests jr
             JOIN jastip_trips jt ON jt.id = jr.trip_id
             WHERE jr.id = ?`
          )
          .get(requestId);
        if (!reqRow) throw new AppError('Permintaan jastip tidak ditemukan.', 404);
        if (reqRow.requester_user_id !== userId) {
          throw new AppError('Hanya pemesan jastip yang dapat mengonfirmasi penerimaan.', 403);
        }
        const updated = db
          .prepare(
            `UPDATE jastip_requests SET status = 'SELESAI' WHERE id = ? AND status = 'ESCROW_AKTIF'`
          )
          .run(requestId);
        if (!updated.changes) {
          throw new AppError('Permintaan jastip ini sudah diproses sebelumnya.', 400);
        }

        const ref = `JASTIP-CAIR-${randomBytes(3).toString('hex').toUpperCase()}`;
        db.prepare(`UPDATE users SET nusapay_balance = nusapay_balance + ? WHERE id = ?`).run(
          reqRow.total_escrow,
          reqRow.traveler_user_id
        );
        db.prepare(
          `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
           VALUES (?, 'CREDIT', ?, ?, ?)`
        ).run(
          reqRow.traveler_user_id,
          reqRow.total_escrow,
          `Pencairan Escrow NusaJastip (${reqRow.origin_city} -> ${reqRow.destination_city})`,
          ref
        );
        return { requestId, amountReleased: reqRow.total_escrow, reference: ref };
      });
      return privateJson({ ok: true, settled });
    }

    if (body.action === 'cancel_request') {
      const requestId = asInt(body.request_id, 'ID permintaan jastip', { min: 1 });
      const refunded = withTransaction((db) => {
        const reqRow = db
          .prepare(
            `SELECT jr.*, jt.traveler_user_id, jt.origin_city, jt.destination_city
             FROM jastip_requests jr
             JOIN jastip_trips jt ON jt.id = jr.trip_id
             WHERE jr.id = ?`
          )
          .get(requestId);
        if (!reqRow) throw new AppError('Permintaan jastip tidak ditemukan.', 404);
        if (reqRow.requester_user_id !== userId && reqRow.traveler_user_id !== userId) {
          throw new AppError('Anda tidak berwenang membatalkan permintaan ini.', 403);
        }
        const updated = db
          .prepare(
            `UPDATE jastip_requests SET status = 'DIBATALKAN' WHERE id = ? AND status = 'ESCROW_AKTIF'`
          )
          .run(requestId);
        if (!updated.changes) {
          throw new AppError('Permintaan jastip tidak dalam status aktif.', 400);
        }

        const ref = `JASTIP-RFND-${randomBytes(3).toString('hex').toUpperCase()}`;
        db.prepare(`UPDATE users SET nusapay_balance = nusapay_balance + ? WHERE id = ?`).run(
          reqRow.total_escrow,
          reqRow.requester_user_id
        );
        db.prepare(
          `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
           VALUES (?, 'CREDIT', ?, ?, ?)`
        ).run(
          reqRow.requester_user_id,
          reqRow.total_escrow,
          `Pengembalian Escrow NusaJastip (${reqRow.origin_city} -> ${reqRow.destination_city})`,
          ref
        );
        db.prepare(
          `UPDATE jastip_trips
           SET remaining_kg = MIN(capacity_kg, remaining_kg + ?),
               status = 'OPEN'
           WHERE id = ?`
        ).run(reqRow.weight_kg, reqRow.trip_id);
        return { requestId, amountRefunded: reqRow.total_escrow, reference: ref };
      });
      return privateJson({ ok: true, refunded });
    }

    return failure('Aksi jastip tidak dikenali.', 400);
  } catch (err) {
    return handleRouteError(err, 'Permintaan jastip gagal diproses.', 'jastip_post_failed');
  }
}
