import { randomBytes, randomInt } from 'node:crypto';
import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { PPOB_CATALOG, resolvePpobCatalogItem } from '@/lib/commerce-catalog';
import { getDb, withTransaction } from '@/lib/db';
import {
  AppError,
  asOptionalInt,
  asOptionalString,
  asRequiredString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

function generate20DigitPlnToken(): string {
  const groups: string[] = [];
  for (let i = 0; i < 5; i++) {
    groups.push(String(randomInt(1000, 10000)));
  }
  return groups.join('-');
}

export async function GET() {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const history = db
    .prepare(
      `SELECT * FROM ppob_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 20`
    )
    .all(actor.userId);
  return privateJson({ history, catalog: PPOB_CATALOG });
}

export async function POST(req: Request) {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const sku = asOptionalString(body.sku, 'Kode produk PPOB', { max: 40 });
    const serviceType = asOptionalString(body.service_type, 'Jenis layanan PPOB', {
      max: 40,
    });
    const amount =
      body.amount !== undefined
        ? asOptionalInt(body.amount, 'Nominal PPOB', 0, { min: 1000, max: 5000000 })
        : undefined;
    const customerNumber = asRequiredString(body.customer_number, 'Nomor pelanggan', {
      min: 6,
      max: 24,
    }).replace(/[\s-]/g, '');

    if (!/^[0-9A-Za-z.]{6,24}$/.test(customerNumber)) {
      throw new AppError(
        'Masukkan nomor HP, ID pelanggan PLN, atau nomor tagihan yang valid.',
        400
      );
    }

    const item = resolvePpobCatalogItem({
      sku: sku || undefined,
      serviceType: serviceType || undefined,
      amount,
    });
    if (!item) {
      throw new AppError(
        'Produk PPOB tidak ditemukan pada katalog resmi. Pilih nominal yang tersedia.',
        400
      );
    }

    const result = withTransaction((db) => {
      const user = db.prepare(`SELECT id, role, nusapay_balance FROM users WHERE id = ?`).get(userId);
      if (!user) throw new AppError('Akun tidak ditemukan.', 404);

      const isMitra = user.role === 'mitra';
      const commission = isMitra ? item.mitraCommission : 0;
      const netDebit = Math.max(0, item.price - commission);

      if (user.nusapay_balance < netDebit) {
        throw new AppError(
          'Saldo NusaPay tidak mencukupi. Isi saldo atau pilih nominal lain.',
          400
        );
      }

      const tokenOrRef =
        item.serviceType === 'TOKEN_PLN'
          ? generate20DigitPlnToken()
          : `REF-${item.serviceType.slice(0, 4)}-${randomBytes(4).toString('hex').toUpperCase()}`;

      // Proportional coin reward (capped at 150) prevents small-ticket coin farming.
      const coinBonus = Math.min(150, Math.max(25, Math.floor(item.price / 500)));

      db.prepare(
        `UPDATE users SET nusapay_balance = nusapay_balance - ?, nusa_coins = nusa_coins + ? WHERE id = ?`
      ).run(netDebit, coinBonus, userId);

      db.prepare(
        `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
         VALUES (?, 'DEBIT', ?, ?, ?)`
      ).run(
        userId,
        netDebit,
        `PPOB ${item.label} (${customerNumber})${isMitra ? ' [Harga Modal Mitra]' : ''}`,
        tokenOrRef
      );

      const ins = db
        .prepare(
          `INSERT INTO ppob_transactions (user_id, service_type, customer_number, product_label, amount, agent_commission, token_or_ref, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'BERHASIL')`
        )
        .run(
          userId,
          item.serviceType,
          customerNumber,
          item.label,
          item.price,
          commission,
          tokenOrRef
        );

      return {
        id: Number(ins.lastInsertRowid),
        sku: item.sku,
        serviceType: item.serviceType,
        customerNumber,
        productLabel: item.label,
        amount: item.price,
        commission,
        coinBonus,
        tokenOrRef,
      };
    });

    return privateJson({ ok: true, receipt: result });
  } catch (err) {
    return handleRouteError(err, 'Transaksi PPOB gagal diproses.', 'ppob_post_failed');
  }
}
