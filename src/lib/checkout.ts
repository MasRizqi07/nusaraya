import type { SmartShippingAnalysis } from './shipping';

export interface CartItem {
  cart_id: number;
  product_id: number;
  title: string;
  variant: string;
  qty: number;
  selected: boolean;
  stock: number;
  base_price: number;
  unit_price: number;
  applied_tier: string;
  is_wholesale: boolean;
  savings_total: number;
  line_total: number;
  weight_gram: number;
  volumetric_gram: number;
  is_preorder: boolean;
  harvest_date: string | null;
  is_cod_supported: boolean;
  image_emoji: string;
  image_gradient: string;
  image_url: string | null;
}

export interface CartGroup {
  store_id: number;
  store_name: string;
  store_badge: string;
  store_kabupaten: string;
  store_province: string;
  store_island: string;
  store_hub_name: string;
  items: CartItem[];
  subtotal: number;
  wholesaleSavings: number;
  shippingAnalysis: SmartShippingAnalysis;
}

export interface CheckoutResult {
  orders: {
    orderCode: string;
    storeName: string;
    grandTotal: number;
    paymentStatus: string;
    courierName: string;
    cashAgentCode: string | null;
  }[];
  whatsappNotifications: { orderCode: string; storeName: string; waUrl: string }[];
}

export interface Voucher {
  discount_type: string;
  discount_value: number;
  max_discount: number;
  min_purchase: number;
  quota: number;
  is_used: number;
}

export function calculateDiscount(
  voucher: Voucher | undefined,
  subtotal: number,
  shipping: number
) {
  if (!voucher || voucher.is_used || voucher.quota < 1 || subtotal < voucher.min_purchase) return 0;
  if (voucher.discount_type === 'SHIPPING') return Math.min(shipping, voucher.max_discount);
  const amount =
    voucher.discount_type === 'PERCENT'
      ? Math.round((subtotal * voucher.discount_value) / 100)
      : voucher.discount_value;
  return Math.min(subtotal, amount, voucher.max_discount);
}

// Allocate only from the balance still available, with exact integer totals.
export function allocateRupiah(total: number, weights: number[]) {
  let remaining = weights.reduce((sum, value) => sum + value, 0);
  if (!Number.isSafeInteger(remaining) || total < 0 || total > remaining)
    throw new Error('Total tidak valid.');
  return weights.map((weight) => {
    const share = remaining === 0 ? 0 : Math.round(total * (weight / remaining));
    remaining -= weight;
    total -= share;
    return share;
  });
}
