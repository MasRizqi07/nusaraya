import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { demoMode } from '@/lib/auth';
import { getDb, withTransaction } from '@/lib/db';
import {
  asInt,
  asOptionalString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

export async function GET() {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const user = db
    .prepare(
      `SELECT id, name, nusapay_balance, nusa_coins, last_checkin_date FROM users WHERE id = ?`
    )
    .get(userId);
  const transactions = db
    .prepare(
      `SELECT id, tx_type, amount, title, reference_code, created_at
       FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 20`
    )
    .all(userId);
  return privateJson({ user, transactions, demoMode });
}

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    if (body.action === 'topup') {
      if (!demoMode) {
        return failure(
          'Isi saldo instan hanya aktif pada mode demo lokal. Gunakan gerbang pembayaran terverifikasi di produksi.',
          403
        );
      }
      const amount = asInt(body.amount, 'Nominal isi saldo', {
        min: 10000,
        max: 10000000,
      });
      const method = asOptionalString(body.method, 'Metode isi saldo', {
        max: 120,
        fallback: 'Simulasi QRIS / Virtual Account BRI',
      });
      const ref = `TOPUP-${randomBytes(4).toString('hex').toUpperCase()}`;

      const updated = withTransaction((db) => {
        db.prepare(
          `UPDATE users SET nusapay_balance = nusapay_balance + ? WHERE id = ?`
        ).run(amount, userId);
        db.prepare(
          `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
           VALUES (?, 'CREDIT', ?, ?, ?)`
        ).run(userId, amount, `Isi Saldo NusaPay via ${method}`, ref);
        return db
          .prepare(`SELECT nusapay_balance, nusa_coins FROM users WHERE id = ?`)
          .get(userId);
      });

      return privateJson({ ok: true, reference: ref, ...updated });
    }

    if (body.action === 'checkin') {
      const today = new Date().toISOString().slice(0, 10);
      const db = getDb();
      const reward = 750;
      const updated = db
        .prepare(
          'UPDATE users SET nusa_coins = nusa_coins + ?, last_checkin_date = ? WHERE id = ? AND last_checkin_date IS NOT ?'
        )
        .run(reward, today, userId, today);
      if (!updated.changes) {
        return privateJson({
          ok: false,
          alreadyCheckedIn: true,
          message: 'Anda sudah klaim Koin Nusa hari ini. Kembali lagi besok.',
        });
      }

      return privateJson({
        ok: true,
        reward,
        message: `+${reward} Koin Nusa berhasil masuk ke akun Anda.`,
      });
    }

    return failure('Aksi dompet tidak dikenali.', 400);
  } catch (error) {
    return handleRouteError(error, 'Permintaan dompet gagal diproses.', 'wallet_post_failed');
  }
}
