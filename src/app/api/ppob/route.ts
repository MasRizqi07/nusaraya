import { NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';

export const runtime = 'nodejs';

function generate20DigitPlnToken(): string {
  const groups: string[] = [];
  for (let i = 0; i < 5; i++) {
    groups.push(String(Math.floor(1000 + Math.random() * 9000)));
  }
  return groups.join('-');
}

export async function GET() {
  const db = getDb();
  const userId = await getSessionUserId();
  const history = db
    .prepare(`SELECT * FROM ppob_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 20`)
    .all(userId);
  return NextResponse.json({ history });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  const body = await req.json();

  const serviceType = body.service_type || 'TOKEN_PLN';
  const customerNumber = (body.customer_number || '').trim();
  const productLabel = body.product_label || 'Token Listrik PLN Rp 50.000';
  const amount = Math.max(5000, Number(body.amount || 51500));

  if (!customerNumber || customerNumber.length < 5) {
    return NextResponse.json(
      { error: 'Masukkan Nomor HP / ID Pelanggan PLN / Nomor Meter yang valid.' },
      { status: 400 }
    );
  }

  try {
    const result = withTransaction((db) => {
      const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
      if (!user || user.nusapay_balance < amount) {
        throw new Error('Saldo NusaPay tidak mencukupi. Silakan Top-Up terlebih dahulu.');
      }

      const isMitra = user.role === 'mitra' || Boolean(body.as_mitra);
      const commission = isMitra ? 2500 : 0;
      const netDebit = amount - commission;

      const tokenOrRef =
        serviceType === 'TOKEN_PLN'
          ? generate20DigitPlnToken()
          : `REF-${serviceType.slice(0, 4)}-${Date.now().toString().slice(-7)}`;

      db.prepare(
        `UPDATE users SET nusapay_balance = nusapay_balance - ?, nusa_coins = nusa_coins + 150 WHERE id = ?`
      ).run(netDebit, userId);

      db.prepare(
        `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
         VALUES (?, 'DEBIT', ?, ?, ?)`
      ).run(
        userId,
        netDebit,
        `PPOB ${productLabel} (${customerNumber})${isMitra ? ' [Harga Modal Mitra]' : ''}`,
        tokenOrRef
      );

      const ins = db
        .prepare(
          `INSERT INTO ppob_transactions (user_id, service_type, customer_number, product_label, amount, agent_commission, token_or_ref, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'BERHASIL')`
        )
        .run(userId, serviceType, customerNumber, productLabel, amount, commission, tokenOrRef);

      return {
        id: Number(ins.lastInsertRowid),
        serviceType,
        customerNumber,
        productLabel,
        amount,
        commission,
        tokenOrRef,
      };
    });

    return NextResponse.json({ ok: true, receipt: result });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Gagal memproses PPOB' }, { status: 400 });
  }
}
