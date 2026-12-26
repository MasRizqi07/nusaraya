import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { seedNusaRayaDatabase } from './seed';

const require = createRequire(import.meta.url);

declare global {
  var __nusarayaDb: any | undefined;
}

function initSchema(db: any) {
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'buyer',
      phone_wa TEXT NOT NULL DEFAULT '081234567890',
      kabupaten TEXT NOT NULL DEFAULT 'Kab. Sleman',
      province TEXT NOT NULL DEFAULT 'DI Yogyakarta',
      island TEXT NOT NULL DEFAULT 'Jawa',
      address TEXT NOT NULL DEFAULT 'Jl. Kaliurang Km 9, Kec. Ngaglik, Kab. Sleman, DI Yogyakarta',
      nusapay_balance INTEGER NOT NULL DEFAULT 1500000,
      nusa_coins INTEGER NOT NULL DEFAULT 5000,
      last_checkin_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      badge TEXT NOT NULL DEFAULT 'UMKM',
      cert_number TEXT,
      cert_authority TEXT,
      island TEXT NOT NULL,
      province TEXT NOT NULL,
      kabupaten TEXT NOT NULL,
      hub_name TEXT NOT NULL,
      phone_wa TEXT NOT NULL,
      description TEXT NOT NULL,
      avatar_emoji TEXT NOT NULL DEFAULT '🏪',
      rating REAL NOT NULL DEFAULT 4.9,
      total_sales_amount INTEGER NOT NULL DEFAULT 0,
      pos_sales_count INTEGER NOT NULL DEFAULT 0,
      credit_score INTEGER NOT NULL DEFAULT 720,
      credit_limit INTEGER NOT NULL DEFAULT 15000000,
      used_credit INTEGER NOT NULL DEFAULT 0,
      is_verified INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL,
      sku TEXT NOT NULL,
      title TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL,
      cultural_tag TEXT NOT NULL,
      price INTEGER NOT NULL,
      original_price INTEGER NOT NULL,
      wholesale_tiers_json TEXT NOT NULL DEFAULT '[]',
      stock INTEGER NOT NULL DEFAULT 50,
      sold_count INTEGER NOT NULL DEFAULT 0,
      rating REAL NOT NULL DEFAULT 4.9,
      review_count INTEGER NOT NULL DEFAULT 10,
      weight_gram INTEGER NOT NULL DEFAULT 500,
      length_cm INTEGER NOT NULL DEFAULT 20,
      width_cm INTEGER NOT NULL DEFAULT 15,
      height_cm INTEGER NOT NULL DEFAULT 10,
      is_flash_sale INTEGER NOT NULL DEFAULT 0,
      is_preorder INTEGER NOT NULL DEFAULT 0,
      preorder_days INTEGER NOT NULL DEFAULT 0,
      harvest_date TEXT,
      preorder_quota INTEGER NOT NULL DEFAULT 0,
      is_cod_supported INTEGER NOT NULL DEFAULT 1,
      is_free_shipping INTEGER NOT NULL DEFAULT 1,
      authenticity_claim TEXT,
      variants_json TEXT NOT NULL DEFAULT '["Standar"]',
      image_url TEXT,
      image_gradient TEXT NOT NULL DEFAULT 'from-emerald-600 to-teal-800',
      image_emoji TEXT NOT NULL DEFAULT '📦',
      description TEXT NOT NULL,
      story_origin TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (store_id) REFERENCES stores(id)
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      variant TEXT NOT NULL DEFAULT 'Standar',
      qty INTEGER NOT NULL DEFAULT 1,
      selected INTEGER NOT NULL DEFAULT 1,
      UNIQUE(user_id, product_id, variant),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS wishlist_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      UNIQUE(user_id, product_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      discount_type TEXT NOT NULL,
      discount_value INTEGER NOT NULL,
      max_discount INTEGER NOT NULL,
      min_purchase INTEGER NOT NULL DEFAULT 0,
      quota INTEGER NOT NULL DEFAULT 200,
      badge_text TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      voucher_id INTEGER NOT NULL,
      is_used INTEGER NOT NULL DEFAULT 0,
      UNIQUE(user_id, voucher_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (voucher_id) REFERENCES vouchers(id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT UNIQUE NOT NULL,
      buyer_id INTEGER NOT NULL,
      store_id INTEGER NOT NULL,
      subtotal_amount INTEGER NOT NULL,
      shipping_cost INTEGER NOT NULL,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      coins_used INTEGER NOT NULL DEFAULT 0,
      grand_total INTEGER NOT NULL,
      courier_category TEXT NOT NULL,
      courier_name TEXT NOT NULL,
      local_driver_name TEXT,
      hub_drop_point TEXT,
      is_cargo_recommended INTEGER NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL,
      payment_channel_detail TEXT,
      payment_status TEXT NOT NULL DEFAULT 'PAID',
      cash_agent_code TEXT,
      paid_via_mitra_id INTEGER,
      order_status TEXT NOT NULL DEFAULT 'DIPROSES',
      tracking_number TEXT,
      shipping_address TEXT NOT NULL,
      is_reviewed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (buyer_id) REFERENCES users(id),
      FOREIGN KEY (store_id) REFERENCES stores(id)
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_title TEXT NOT NULL,
      product_emoji TEXT NOT NULL,
      variant TEXT NOT NULL,
      qty INTEGER NOT NULL,
      unit_price INTEGER NOT NULL,
      applied_tier TEXT NOT NULL,
      is_preorder INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );

    CREATE TABLE IF NOT EXISTS order_timelines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      status_label TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );

    CREATE TABLE IF NOT EXISTS pos_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_code TEXT UNIQUE NOT NULL,
      store_id INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      items_json TEXT NOT NULL,
      total_amount INTEGER NOT NULL,
      cash_received INTEGER NOT NULL,
      change_amount INTEGER NOT NULL,
      payment_method TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (store_id) REFERENCES stores(id)
    );

    CREATE TABLE IF NOT EXISTS cashflow_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL,
      entry_type TEXT NOT NULL,
      category TEXT NOT NULL,
      amount INTEGER NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (store_id) REFERENCES stores(id)
    );

    CREATE TABLE IF NOT EXISTS umkm_loans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      scheme_name TEXT NOT NULL,
      principal_amount INTEGER NOT NULL,
      tenor_months INTEGER NOT NULL,
      monthly_installment INTEGER NOT NULL,
      credit_score_snapshot INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'CAIR_AKTIF',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (store_id) REFERENCES stores(id)
    );

    CREATE TABLE IF NOT EXISTS jastip_trips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      traveler_user_id INTEGER NOT NULL,
      traveler_name TEXT NOT NULL,
      traveler_rating REAL NOT NULL DEFAULT 4.9,
      origin_city TEXT NOT NULL,
      origin_province TEXT NOT NULL,
      destination_city TEXT NOT NULL,
      departure_date TEXT NOT NULL,
      capacity_kg INTEGER NOT NULL,
      remaining_kg INTEGER NOT NULL,
      fee_per_kg INTEGER NOT NULL,
      specialty_items TEXT NOT NULL,
      notes TEXT NOT NULL,
      avatar_emoji TEXT NOT NULL DEFAULT '🧳',
      status TEXT NOT NULL DEFAULT 'OPEN'
    );

    CREATE TABLE IF NOT EXISTS jastip_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trip_id INTEGER NOT NULL,
      requester_user_id INTEGER NOT NULL,
      requester_name TEXT NOT NULL,
      item_description TEXT NOT NULL,
      weight_kg INTEGER NOT NULL,
      estimated_item_budget INTEGER NOT NULL,
      jastip_fee INTEGER NOT NULL,
      total_escrow INTEGER NOT NULL,
      delivery_notes TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ESCROW_AKTIF',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (trip_id) REFERENCES jastip_trips(id)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      user_city TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS discussions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL DEFAULT 'buyer',
      question TEXT NOT NULL,
      answer TEXT,
      answered_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      store_id INTEGER NOT NULL,
      sender_role TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      tx_type TEXT NOT NULL,
      amount INTEGER NOT NULL,
      title TEXT NOT NULL,
      reference_code TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ppob_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      service_type TEXT NOT NULL,
      customer_number TEXT NOT NULL,
      product_label TEXT NOT NULL,
      amount INTEGER NOT NULL,
      agent_commission INTEGER NOT NULL DEFAULT 0,
      token_or_ref TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'BERHASIL',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS warung_kasbon (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mitra_user_id INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      items_note TEXT NOT NULL,
      amount INTEGER NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'BELUM_LUNAS',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS whatsapp_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER,
      order_code TEXT,
      recipient_phone TEXT NOT NULL,
      recipient_name TEXT NOT NULL,
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      wa_me_url TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_digest TEXT PRIMARY KEY NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);

    CREATE INDEX IF NOT EXISTS orders_buyer ON orders(buyer_id, id);
    CREATE INDEX IF NOT EXISTS orders_store ON orders(store_id, id);
    CREATE INDEX IF NOT EXISTS orders_payment_status ON orders(payment_status, id);
    CREATE INDEX IF NOT EXISTS items_order ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS timeline_order ON order_timelines(order_id, id);
    CREATE INDEX IF NOT EXISTS cash_reference ON orders(cash_agent_code);
    CREATE INDEX IF NOT EXISTS products_store ON products(store_id);
    CREATE INDEX IF NOT EXISTS stores_owner ON stores(owner_id);
    CREATE INDEX IF NOT EXISTS pos_store ON pos_transactions(store_id, id);
    CREATE INDEX IF NOT EXISTS cashflow_store ON cashflow_ledger(store_id, id);
    CREATE INDEX IF NOT EXISTS loans_store ON umkm_loans(store_id, id);
    CREATE INDEX IF NOT EXISTS jastip_req_user ON jastip_requests(requester_user_id, id);
    CREATE INDEX IF NOT EXISTS jastip_req_trip ON jastip_requests(trip_id, id);
    CREATE INDEX IF NOT EXISTS reviews_product ON reviews(product_id, id);
    CREATE INDEX IF NOT EXISTS discussions_product ON discussions(product_id, id);
    CREATE INDEX IF NOT EXISTS chat_user_store ON chat_messages(user_id, store_id, id);
    CREATE INDEX IF NOT EXISTS wallet_tx_user ON wallet_transactions(user_id, id);
    CREATE INDEX IF NOT EXISTS ppob_user ON ppob_transactions(user_id, id);
    CREATE INDEX IF NOT EXISTS kasbon_mitra ON warung_kasbon(mitra_user_id, id);
    CREATE INDEX IF NOT EXISTS wa_logs_store ON whatsapp_logs(store_id, id);
  `);
}

export function getDb() {
  if (!globalThis.__nusarayaDb) {
    const { DatabaseSync } = require('node:sqlite');
    const dataDir = process.env.NUSARAYA_DATA_DIR || path.join(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbPath = path.join(dataDir, 'nusaraya.db');
    const db = new DatabaseSync(dbPath);
    try {
      initSchema(db);
      db.exec('BEGIN IMMEDIATE');
      seedNusaRayaDatabase(db);
      db.exec('COMMIT');
    } catch (error) {
      db.close();
      throw error;
    }
    globalThis.__nusarayaDb = db;
  }
  return globalThis.__nusarayaDb;
}

export function withTransaction<T>(fn: (db: any) => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const res = fn(db);
    db.exec('COMMIT');
    return res;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback errors if SQLite already ended the transaction.
    }
    throw err;
  }
}
