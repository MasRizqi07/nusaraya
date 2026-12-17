import { authorize, failure, validBody } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';

export const runtime = 'nodejs';

function computeDynamicScore(store: any) {
  const salesPoints = Math.min(220, Math.floor((store.total_sales_amount || 0) / 350000));
  const posPoints = Math.min(130, (store.pos_sales_count || 0) * 1);
  const ratingPoints = Math.round(((store.rating || 4.5) - 4.0) * 120);
  const certPoints = store.cert_number ? 75 : 25;
  const computed = Math.min(850, Math.max(480, 350 + salesPoints + posPoints + ratingPoints + certPoints));

  const tierLabel =
    computed >= 780
      ? 'A+ (Sangat Layak — Prioritas KUR Daerah & Talangan 0%)'
      : computed >= 700
      ? 'B+ (Layak — Akses Modal Produktif UMKM)'
      : 'C (Berkembang — Tingkatkan Transaksi POS & Online)';

  const maxLimit =
    computed >= 800
      ? 45000000
      : computed >= 750
      ? 30000000
      : computed >= 700
      ? 18000000
      : 8000000;

  return {
    score: Math.max(store.credit_score || 0, computed),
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
  const userId = actor.userId;
  const store =
    db.prepare(`SELECT * FROM stores WHERE owner_id = ?`).get(userId);

  const scoring = computeDynamicScore(store);
  const loans = db
    .prepare(`SELECT * FROM umkm_loans WHERE store_id = ? ORDER BY id DESC`)
    .all(store.id);

  return NextResponse.json({ store, scoring, loans });
}

export async function POST(req: Request) {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');

  const amount = body.amount;
  const tenorMonths = body.tenor_months;
  if (!Number.isSafeInteger(amount) || amount < 500000 || !Number.isSafeInteger(tenorMonths) || tenorMonths < 1 || tenorMonths > 60) {
    return failure('Nominal atau tenor tidak valid.');
  }
  const schemeName =
    body.scheme_name || 'Talangan Modal Panen & Produksi UMKM (Bunga Mikro 0.5%/bln)';

  try {
    const loan = withTransaction((db) => {
      const store =
        db.prepare(`SELECT * FROM stores WHERE owner_id = ?`).get(userId);
      const scoring = computeDynamicScore(store);

      if (amount > scoring.availableLimit) {
        throw new Error(
          `Pengajuan melebihi sisa limit aktif Rp ${scoring.availableLimit.toLocaleString('id-ID')}.`
        );
      }

      const marginRate = schemeName.includes('0%') ? 0 : 0.005 * tenorMonths;
      const totalRepay = Math.round(amount * (1 + marginRate));
      const monthlyInstallment = Math.round(totalRepay / tenorMonths);

      const ins = db
        .prepare(
          `INSERT INTO umkm_loans (store_id, user_id, scheme_name, principal_amount, tenor_months, monthly_installment, credit_score_snapshot, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'CAIR_AKTIF')`
        )
        .run(
          store.id,
          userId,
          schemeName,
          amount,
          tenorMonths,
          monthlyInstallment,
          scoring.score
        );

      db.prepare(
        `UPDATE stores SET used_credit = used_credit + ?, credit_score = ?, credit_limit = ? WHERE id = ?`
      ).run(amount, scoring.score, scoring.maxLimit, store.id);

      db.prepare(`UPDATE users SET nusapay_balance = nusapay_balance + ? WHERE id = ?`).run(
        amount,
        userId
      );

      const ref = `MODAL-${Date.now().toString().slice(-6)}`;
      db.prepare(
        `INSERT INTO wallet_transactions (user_id, tx_type, amount, title, reference_code)
         VALUES (?, 'CREDIT', ?, ?, ?)`
      ).run(userId, amount, `Pencairan ${schemeName} (${store.name})`, ref);

      db.prepare(
        `INSERT INTO cashflow_ledger (store_id, entry_type, category, amount, note)
         VALUES (?, 'IN', 'Pencairan Modal Kerja / KUR Daerah', ?, ?)`
      ).run(store.id, amount, `${schemeName} — Tenor ${tenorMonths} Bulan`);

      return {
        id: Number(ins.lastInsertRowid),
        schemeName,
        amount,
        tenorMonths,
        monthlyInstallment,
        reference: ref,
      };
    });

    return NextResponse.json({ ok: true, loan });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Gagal mengajukan modal' }, { status: 400 });
  }
}
