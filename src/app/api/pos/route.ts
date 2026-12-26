import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import { getDb, withTransaction } from '@/lib/db';
import { resolveUnitPrice } from '@/lib/pricing';
import {
  AppError,
  asEnum,
  asInt,
  asOptionalInt,
  asOptionalString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

const POS_PAYMENT_METHODS = ['TUNAI', 'QRIS', 'TRANSFER', 'KASBON'] as const;

function resolveSellerStore(db: ReturnType<typeof getDb>, userId: number) {
  return db.prepare(`SELECT * FROM stores WHERE owner_id = ?`).get(userId);
}

export async function GET() {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  const db = getDb();
  const store = resolveSellerStore(db, actor.userId);
  if (!store) return failure('Toko tidak ditemukan.', 404);

  const products = db
    .prepare(`SELECT * FROM products WHERE store_id = ? ORDER BY id DESC LIMIT 100`)
    .all(store.id);
  const receipts = db
    .prepare(`SELECT * FROM pos_transactions WHERE store_id = ? ORDER BY id DESC LIMIT 15`)
    .all(store.id);
  const ledger = db
    .prepare(`SELECT * FROM cashflow_ledger WHERE store_id = ? ORDER BY id DESC LIMIT 25`)
    .all(store.id);

  const summaryRow = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'IN' THEN amount ELSE 0 END), 0) as total_in,
        COALESCE(SUM(CASE WHEN entry_type = 'OUT' THEN amount ELSE 0 END), 0) as total_out
       FROM cashflow_ledger WHERE store_id = ?`
    )
    .get(store.id);

  return privateJson({
    store,
    products,
    receipts,
    ledger,
    summary: {
      totalIn: Number(summaryRow?.total_in || 0),
      totalOut: Number(summaryRow?.total_out || 0),
      netProfit: Number(summaryRow?.total_in || 0) - Number(summaryRow?.total_out || 0),
    },
  });
}

export async function POST(req: Request) {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  const userId = actor.userId;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    if (body.action === 'checkout_pos') {
      if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
        return failure('Keranjang Kasir POS masih kosong atau terlalu banyak item.');
      }
      const parsedItems = body.items.map((raw) => {
        if (!isPlainObject(raw)) {
          throw new AppError('Item keranjang POS tidak valid.', 400);
        }
        return {
          product_id: asInt(raw.product_id, 'ID produk POS', { min: 1 }),
          qty: asInt(raw.qty, 'Jumlah produk POS', { min: 1, max: 10000 }),
        };
      });

      const paymentMethod = asEnum(
        body.payment_method,
        POS_PAYMENT_METHODS,
        'Metode pembayaran POS',
        'TUNAI'
      );
      const customerName = asOptionalString(body.customer_name, 'Nama pelanggan', {
        max: 120,
        fallback: 'Pelanggan Toko Fisik',
      });
      const expectedTotal =
        body.expected_total !== undefined
          ? asOptionalInt(body.expected_total, 'Perkiraan total POS', 0, {
              min: 0,
              max: 1_000_000_000,
            })
          : undefined;
      const cashReceivedInput =
        body.cash_received !== undefined
          ? asInt(body.cash_received, 'Uang diterima', { min: 0, max: 1_000_000_000 })
          : undefined;

      const receipt = withTransaction((db) => {
        const store = resolveSellerStore(db, userId);
        if (!store) throw new AppError('Toko tidak ditemukan.', 404);
        let totalAmount = 0;
        const resolvedItems: Array<{
          product_id: number;
          title: string;
          qty: number;
          price: number;
          tier: string;
        }> = [];

        for (const it of parsedItems) {
          const prod = db
            .prepare(`SELECT * FROM products WHERE id = ? AND store_id = ?`)
            .get(it.product_id, store.id);
          if (!prod) {
            throw new AppError(`Produk #${it.product_id} tidak ditemukan di toko ini.`, 404);
          }
          if (prod.is_preorder && prod.preorder_quota < it.qty) {
            throw new AppError('Kuota pre-order tidak cukup.', 409);
          }
          if (prod.stock < it.qty) {
            throw new AppError(
              `Stok "${prod.title}" tersisa ${prod.stock}, tidak cukup untuk ${it.qty}.`,
              409
            );
          }
          const pricing = resolveUnitPrice(prod.price, prod.wholesale_tiers_json, it.qty);
          totalAmount += pricing.unitPrice * it.qty;

          db.prepare(
            `UPDATE products SET stock = stock - ?, sold_count = sold_count + ?,
              preorder_quota = preorder_quota - is_preorder * ? WHERE id = ?`
          ).run(it.qty, it.qty, it.qty, prod.id);

          resolvedItems.push({
            product_id: prod.id,
            title: prod.title,
            qty: it.qty,
            price: pricing.unitPrice,
            tier: pricing.appliedTier,
          });
        }

        if (expectedTotal !== undefined && totalAmount !== expectedTotal) {
          throw new AppError('Harga berubah. Muat ulang layar kasir.', 400);
        }
        const cashReceived = cashReceivedInput ?? totalAmount;
        if (cashReceived < totalAmount) {
          throw new AppError('Uang diterima tidak cukup.', 400);
        }
        const changeAmount = cashReceived - totalAmount;
        const receiptCode = `POS-${store.id}-${randomBytes(4).toString('hex').toUpperCase()}`;

        db.prepare(
          `INSERT INTO pos_transactions (receipt_code, store_id, customer_name, items_json, total_amount, cash_received, change_amount, payment_method)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          receiptCode,
          store.id,
          customerName,
          JSON.stringify(resolvedItems),
          totalAmount,
          cashReceived,
          changeAmount,
          paymentMethod
        );

        db.prepare(
          `INSERT INTO cashflow_ledger (store_id, entry_type, category, amount, note)
           VALUES (?, 'IN', 'Penjualan Kasir POS Fisik', ?, ?)`
        ).run(store.id, totalAmount, `Struk ${receiptCode} (${customerName}, ${paymentMethod})`);

        db.prepare(
          `UPDATE stores
           SET pos_sales_count = pos_sales_count + 1,
               total_sales_amount = total_sales_amount + ?,
               credit_score = MIN(850, credit_score + 2)
           WHERE id = ?`
        ).run(totalAmount, store.id);

        return {
          receiptCode,
          customerName,
          items: resolvedItems,
          totalAmount,
          cashReceived,
          changeAmount,
          paymentMethod,
        };
      });

      return privateJson({ ok: true, receipt });
    }

    if (body.action === 'record_cashflow') {
      const db = getDb();
      const store = resolveSellerStore(db, userId);
      if (!store) return failure('Toko tidak ditemukan.', 404);
      const amount = asInt(body.amount, 'Nominal kas', { min: 1000, max: 1_000_000_000 });
      const entryType = asEnum(body.entry_type, ['IN', 'OUT'] as const, 'Jenis kas', 'OUT');
      const category = asOptionalString(body.category, 'Kategori kas', {
        max: 120,
        fallback: entryType === 'IN' ? 'Pemasukan Lain' : 'Operasional UMKM',
      });
      const note = asOptionalString(body.note, 'Catatan kas', {
        max: 300,
        fallback: 'Catatan kas harian UMKM',
      });

      db.prepare(
        `INSERT INTO cashflow_ledger (store_id, entry_type, category, amount, note)
         VALUES (?, ?, ?, ?, ?)`
      ).run(store.id, entryType, category, amount, note);
      return privateJson({ ok: true });
    }

    return failure('Aksi POS tidak dikenali.', 400);
  } catch (err) {
    return handleRouteError(err, 'Transaksi POS gagal diproses.', 'pos_post_failed');
  }
}
