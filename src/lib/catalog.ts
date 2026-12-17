import type { WholesaleTier } from './pricing';

const photos = new Set([
  'GYO-ARB-250',
  'GYO-GRN-10KG',
  'GYO-PO-CASCARA',
  'KLM-MDU-350',
  'KLM-RTN-SET',
  'MLK-CKL-400',
  'MLK-PLA-250',
  'PDG-KRP-250',
  'PDG-RND-500',
  'PKL-BTK-TLS01',
  'PKL-KMJ-CAP02',
  'SLM-BRS-10KG',
  'SLM-GLA-500',
  'SLM-SMB-PAKET',
  'SMB-SYL-002',
  'SMB-TNN-001',
  'SUL-PO-DRN',
  'SUL-TRJ-250',
]);

export function productPhoto(sku: string, uploaded?: string | null) {
  if (uploaded) return uploaded;
  const key = sku === 'PAP-WMN-250' ? 'GYO-ARB-250' : sku;
  return photos.has(key) ? '/catalog/' + key + '.webp' : null;
}

export interface Product {
  id: number;
  sku: string;
  title: string;
  description: string;
  store_name: string;
  store_id: number;
  store_badge: string;
  cert_number: string | null;
  island: string;
  province: string;
  kabupaten: string;
  cultural_tag: string;
  price: number;
  original_price: number;
  wholesale_tiers: WholesaleTier[];
  lowest_wholesale_price: number | null;
  is_flash_sale: number;
  is_preorder: number;
  is_cod_supported: number;
  preorder_quota: number;
  harvest_date: string | null;
  stock: number;
  weight_gram: number;
  preorder_days: number;
  image_url: string | null;
  image_emoji: string;
  rating: number;
  sold_count: number;
}
