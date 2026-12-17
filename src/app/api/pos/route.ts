import { NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { resolveUnitPrice } from '@/lib/pricing';

export const runtime = 'nodejs';

function resolveSellerStore(db: any, userId: number) {
  return (
    db.prepare(`SELECT * FROM stores WHERE owner_id = ?`).get(userId) ||
    db.prepare(`SELECT * FROM stores WHERE id = 1`).get()
  );
}

export async function GET() {
  const db = getDb();
  const userId = await getSessionUserId();
  const store = resolveSellerStore(db, userId);

  const products = db
    .prepare(`SELECT * FROM products WHERE store_id = ? ORDER BY id DESC`)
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

  return NextResponse.json({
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
  const userId = await getSessionUserId();
  const body = await req.json();

  if (body.action === 'checkout_pos') {
    const items: { product_id: number; qty: number }[] = body.items || [];
    if (!items.length) {
      return NextResponse.json({ error: 'Keranjang Kasir POS masih kosong.' }, { status: 400 });
    }

    try {
      const receipt = withTransaction((db) => {
        const store = resolveSellerStore(db, userId);
        let totalAmount = 0;
        const resolvedItems: any[] = [];

        for (const it of items) {
          const prod = db
            .prepare(`SELECT * FROM products WHERE id = ? AND store_id = ?`)
            .get(Number(it.product_id), store.id);
          if (!prod) throw new Error(`Produk #${it.product_id} tidak ditemukan di toko ini.`);
          const qty = Math.max(1, Number(it.qty || 1));
          if (prod.stock < qty) {
            throw new Error(`Stok "${prod.title}" tersisa ${prod.stock}, tidak cukup untuk ${qty}.`);
          }
          const pricing = resolveUnitPrice(prod.price, prod.wholesale_tiers_json, qty);
          totalAmount += pricing.unitPrice * qty;

          // Real-time Offline -> Online Stock Synchronization!
          db.prepare(
            `UPDATE products SET stock = stock - ?, sold_count = sold_count + ? WHERE id = ?`
          ).run(qty, qty, prod.id);

          resolvedItems.push({
            product_id: prod.id,
            title: prod.title,
            qty,
            price: pricing.unitPrice,
            tier: pricing.appliedTier,
          });
        }

        const paymentMethod = body.payment_method || 'TUNAI';
        const cashReceived = Math.max(totalAmount, Number(body.cash_received || totalAmount));
        const changeAmount = cashReceived - totalAmount;
        const receiptCode = `POS-${store.id}-${Date.now().toString().slice(-6)}`;
        const customerName = (body.customer_name || 'Pelanggan Toko Fisik (Walk-in)').trim();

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
        ).run(store.id, totalAmount, `Struk ${receiptCode} — ${customerName} (${paymentMethod})`);

        // Boost internal UMKM credit score metrics from real offline POS discipline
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

      return NextResponse.json({ ok: true, receipt });
    } catch (err: any) {
      return NextResponse.json({ error: err.message || 'Transaksi POS gagal' }, { status: 400 });
    }
  }

  if (body.action === 'record_cashflow') {
    const db = getDb();
    const store = resolveSellerStore(db, userId);
    const amount = Math.max(1000, Number(body.amount || 0));
    const entryType = body.entry_type === 'IN' ? 'IN' : 'OUT';
    db.prepare(
      `INSERT INTO cashflow_ledger (store_id, entry_type, category, amount, note)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      store.id,
      entryType,
      body.category || (entryType === 'IN' ? 'Pemasukan Lain' : 'Operasional UMKM'),
      amount,
      body.note || 'Catatan kas harian UMKM'
    );
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Action POS tidak valid' }, { status: 400 });
}
