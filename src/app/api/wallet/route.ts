import { NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  const db = getDb();
  const userId = await getSessionUserId();
  const user = db
    .prepare(`SELECT id, name, nusapay_balance, nusa_coins, last_checkin_date FROM users WHERE id = ?`)
    .get(userId);
  const transactions = db
    .prepare(`SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 15`)
    .all(userId);
  return NextResponse.json({ user, transactions });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  const body = await req.json();

  if (body.action === 'topup') {
    const amount = Math.max(10000, Number(body.amount || 100000));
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
    const user = db
      .prepare(`SELECT last_checkin_date, nusa_coins FROM users WHERE id = ?`)
      .get(userId);
    if (user?.last_checkin_date === today) {
      return NextResponse.json({
        ok: false,
        alreadyCheckedIn: true,
        message: 'Kamu sudah klaim Koin Nusa hari ini! Kembali lagi besok ya.',
      });
    }
    const reward = 750;
    db.prepare(
      `UPDATE users SET nusa_coins = nusa_coins + ?, last_checkin_date = ? WHERE id = ?`
    ).run(reward, today, userId);

    return NextResponse.json({
      ok: true,
      reward,
      message: `Selamat! +${reward} Koin Nusa berhasil masuk ke akunmu!`,
    });
  }

  return NextResponse.json({ error: 'Action wallet tidak valid' }, { status: 400 });
}
