import { NextResponse } from 'next/server';
import { getDb } from './db';
import { getSessionUserId } from './auth';

type Role = 'buyer' | 'seller' | 'mitra' | 'admin';

export function failure(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function authorize(required?: Role) {
  const userId = await getSessionUserId();
  const account =
    userId &&
    getDb()
      .prepare(
        'SELECT u.role, s.id AS store_id FROM users u LEFT JOIN stores s ON s.owner_id = u.id WHERE u.id = ?'
      )
      .get(userId);
  if (!account) return failure('Masuk dahulu untuk melanjutkan.', 401);
  if ((required && account.role !== required) || (required === 'seller' && !account.store_id)) {
    return failure('Akses akun tidak sesuai.', 403);
  }
  return { userId, role: String(account.role), storeId: Number(account.store_id) };
}

export function validBody(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(([key, field]) => {
    if (
      [
        'name',
        'email',
        'role',
        'password',
        'phone_wa',
        'message',
        'title',
        'customer_name',
        'service_type',
        'voucher_code',
        'payment_method',
        'payment_channel_detail',
        'shipping_address',
        'code',
        'keywords',
        'origin',
        'question',
        'comment',
        'customer_number',
        'cash_agent_code',
        'storeName',
        'kabupaten',
        'province',
        'island',
        'scheme_name',
        'buyerKabupaten',
        'buyerProvince',
        'buyerIsland',
        'storeKabupaten',
        'storeProvince',
        'storeIsland',
      ].includes(key)
    )
      return typeof field === 'string' && field.length <= 5000;
    if (key === 'items')
      return (
        Array.isArray(field) &&
        field.length <= 500 &&
        field.every(
          (item) => item && Number.isSafeInteger(item.product_id) && Number.isSafeInteger(item.qty)
        )
      );
    if (key === 'courier_selections') {
      return (
        field &&
        typeof field === 'object' &&
        !Array.isArray(field) &&
        Object.entries(field).every(
          ([id, option]) => /^\d+$/.test(id) && typeof option === 'string'
        )
      );
    }
    if (['variants', 'wholesale_tiers'].includes(key)) return Array.isArray(field);
    if (typeof field === 'string') return field.length <= (key === 'image_url' ? 4_000_000 : 10000);
    if (typeof field === 'number') return Number.isSafeInteger(field);
    return typeof field === 'boolean' || field === null;
  });
}
