import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { demoMode } from '@/lib/auth';
import {
  FINANCING_SCHEMES,
  resolveFinancingScheme,
} from '@/lib/commerce-catalog';
import { getDb, withTransaction } from '@/lib/db';
import {
  AppError,
  asInt,
  asOptionalString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

interface StoreRow {
  id: number;
  name: string;
  total_sales_amount: number;
  pos_sales_count: number;
  rating: number;
  cert_number: string | null;
  credit_score: number;
  used_credit: number;
}

function computeDynamicScore(store: StoreRow) {
  const salesPoints = Math.min(220, Math.floor((store.total_sales_amount || 0) / 350000));
  const posPoints = Math.min(130, (store.pos_sales_count || 0) * 1);
  const ratingPoints = Math.round(((store.rating || 4.5) - 4.0) * 120);
  const certPoints = store.cert_number ? 75 : 25;
  const computed = Math.min(
    850,
    Math.max(480, 350 + salesPoints + posPoints + ratingPoints + certPoints)
  );
  const score = Math.max(store.credit_score || 0, computed);

  const tierLabel =
    score >= 780
      ? 'A+ (Sangat Layak: Prioritas KUR Daerah dan Talangan 0%)'
      : score >= 700
      ? 'B+ (Layak: Akses Modal Produktif UMKM)'
      : 'C (Berkembang: Tingkatkan Transaksi POS dan Online)';

  const maxLimit =
    score >= 800
      ? 45000000
      : score >= 750
      ? 30000000
      : score >= 700
      ? 18000000
      : 8000000;

  return {
    score,
    tierLabel,
    maxLimit,
    availableLimit: Math.max(0, maxLimit - (store.used_credit || 0)),
    breakdown: [
      { label: 'Riwayat Penjualan Marketplace', points: salesPoints, max: 220 },
      { label: 'Kedisiplinan Kasir POS Fisik', points: posPoints, max: 130 },
      { label: 'Kepuasan & Rating Pembeli', points: ratingPoints, max: 120 },
      { label: 'Sertifikasi Keaslian Daerah / BUMDes', points: certPoints, max: 75 },
    ],
  };
}

export async function GET() {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const store = db
    .prepare(`SELECT * FROM stores WHERE owner_id = ?`)
    .get(actor.userId) as StoreRow | undefined;
  if (!store) return failure('Toko tidak ditemukan.', 404);

  const scoring = computeDynamicScore(store);
  const loans = db
    .prepare(`SELECT * FROM umkm_loans WHERE store_id = ? ORDER BY id DESC LIMIT 50`)
    .all(store.id);

  return privateJson({ store, scoring, loans, schemes: FINANCING_SCHEMES, demoMode });
}

export async function POST(req: Request) {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const amount = asInt(body.amount, 'Nominal pengajuan', {
      min: 500000,
      max: 45000000,
    });
    const tenorMonths = asInt(body.tenor_months, 'Tenor bulan', { min: 1, max: 60 });
    const schemeId = asOptionalString(body.scheme_id, 'Skema pembiayaan', { max: 40 });
    const legacyName = asOptionalString(body.scheme_name, 'Nama skema', { max: 160 });

    const scheme = resolveFinancingScheme(schemeId || undefined, legacyName || undefined);
    if (!scheme) {
      throw new AppError('Skema pembiayaan tidak tersedia.', 400);
    }

    const loan = withTransaction((db) => {
      const store = db
        .prepare(`SELECT * FROM stores WHERE owner_id = ?`)
        .get(userId) as StoreRow | undefined;
      if (!store) throw new AppError('Toko tidak ditemukan.', 404);

      const scoring = computeDynamicScore(store);
      if (scoring.score < scheme.minScore) {
        throw new AppError(
          `Skema "${scheme.label}" memerlukan skor kredit minimal ${scheme.minScore} (skor toko Anda: ${scoring.score}).`,
          403
        );
      }
      if (tenorMonths > scheme.maxTenorMonths) {
        throw new AppError(
          `Tenor maksimal untuk skema ini adalah ${scheme.maxTenorMonths} bulan.`,
          400
        );
      }
      if (amount > scoring.availableLimit) {
        throw new AppError(
          `Pengajuan melebihi sisa limit aktif Rp ${scoring.availableLimit.toLocaleString('id-ID')}.`,
          400
        );
      }

      const marginRate = scheme.monthlyRate * tenorMonths;
      const totalRepay = Math.round(amount * (1 + marginRate));
      const monthlyInstallment = Math.round(totalRepay / tenorMonths);
      const loanStatus = demoMode ? 'CAIR_AKTIF' : 'MENUNGGU_VERIFIKASI';

      const ins = db
        .prepare(
          `INSERT INTO umkm_loans (store_id, user_id, scheme_name, principal_amount, tenor_months, monthly_installment, credit_score_snapshot, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          store.id,
          userId,
          scheme.label,
          amount,
          tenorMonths,
          monthlyInstallment,
          scoring.score,
          loanStatus
        );

      db.prepare(
        `UPDATE stores SET used_credit = used_credit + ?, credit_score = ?, credit_limit = ? WHERE id = ?`
      ).run(amount, scoring.score, scoring.maxLimit, store.id);

      const ref = `MODAL-${randomBytes(4).toString('hex').toUpperCase()}`;

      // Instant balance disbursement only occurs in local demo simulation mode.
      if (demoMode) {
        db.prepare(
          `UPDATE users SET nusapay_balance = nusapay_balance + ? WHERE id = ?`
        ).run(amount, userId);

        db.prepare(
          `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
           VALUES (?, 'CREDIT', ?, ?, ?)`
        ).run(userId, amount, `Pencairan ${scheme.label} (${store.name})`, ref);

        db.prepare(
          `INSERT INTO cashflow_ledger (store_id, entry_type, category, amount, note)
           VALUES (?, 'IN', 'Pencairan Modal Kerja / KUR Daerah', ?, ?)`
        ).run(store.id, amount, `${scheme.label}, Tenor ${tenorMonths} Bulan`);
      }

      return {
        id: Number(ins.lastInsertRowid),
        schemeId: scheme.id,
        schemeName: scheme.label,
        amount,
        tenorMonths,
        monthlyInstallment,
        status: loanStatus,
        reference: ref,
      };
    });

    return privateJson({ ok: true, loan });
  } catch (err) {
    return handleRouteError(err, 'Pengajuan modal gagal diproses.', 'financing_post_failed');
  }
}
