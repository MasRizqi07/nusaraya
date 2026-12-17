import { authorize, failure, validBody } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET() {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const userId = actor.userId;
  const user = db
    .prepare(`SELECT id, name, nusapay_balance, nusa_coins, last_checkin_date FROM users WHERE id = ?`)
    .get(userId);
  const transactions = db
    .prepare(`SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 15`)
    .all(userId);
  return NextResponse.json({ user, transactions });
}

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  if (body.action === 'topup') {
    const amount = body.amount;
    if (!Number.isSafeInteger(amount) || amount < 10000 || amount > 10000000) return failure('Nominal tidak valid.');
    const method = body.method || 'QRIS / Virtual Account BRI';
    const ref = 'TOPUP-' + Date.now().toString().slice(-6);

    const updated = withTransaction((db) => {
      db.prepare(`UPDATE users SET nusapay_balance = nusapay_balance + ? WHERE id = ?`).run(
        amount,
        userId
      );
      db.prepare(
        `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
         VALUES (?, 'CREDIT', ?, ?, ?)`
      ).run(userId, amount, `Isi Saldo NusaPay via ${method}`, ref);
      return db
        .prepare(`SELECT nusapay_balance, nusa_coins FROM users WHERE id = ?`)
        .get(userId);
    });

    return NextResponse.json({ ok: true, reference: ref, ...updated });
  }

  if (body.action === 'checkin') {
    const today = new Date().toISOString().slice(0, 10);
    const db = getDb();
    const reward = 750;
    const updated = db.prepare(
      'UPDATE users SET nusa_coins = nusa_coins + ?, last_checkin_date = ? WHERE id = ? AND last_checkin_date IS NOT ?'
    ).run(reward, today, userId, today);
    if (!updated.changes) {
      return NextResponse.json({
        ok: false,
        alreadyCheckedIn: true,
        message: 'Kamu sudah klaim Koin Nusa hari ini! Kembali lagi besok ya.',
      });
    }


    return NextResponse.json({
      ok: true,
      reward,
      message: `Selamat! +${reward} Koin Nusa berhasil masuk ke akunmu!`,
    });
  }

  return NextResponse.json({ error: 'Action wallet tidak valid' }, { status: 400 });
}
