export type PpobServiceType =
  | 'TOKEN_PLN'
  | 'PULSA'
  | 'PDAM'
  | 'BPJS'
  | 'PBB_DAERAH';

export interface PpobCatalogItem {
  sku: string;
  serviceType: PpobServiceType;
  label: string;
  price: number;
  mitraCommission: number;
}

export const PPOB_CATALOG: readonly PpobCatalogItem[] = [
  { sku: 'pln-20', serviceType: 'TOKEN_PLN', label: 'Token PLN 20.000', price: 21500, mitraCommission: 1000 },
  { sku: 'pln-50', serviceType: 'TOKEN_PLN', label: 'Token PLN 50.000', price: 51500, mitraCommission: 2000 },
  { sku: 'pln-100', serviceType: 'TOKEN_PLN', label: 'Token PLN 100.000', price: 101500, mitraCommission: 2500 },
  { sku: 'pln-200', serviceType: 'TOKEN_PLN', label: 'Token PLN 200.000', price: 201500, mitraCommission: 2500 },
  { sku: 'pulsa-15', serviceType: 'PULSA', label: 'Pulsa 15.000', price: 16500, mitraCommission: 750 },
  { sku: 'pulsa-25', serviceType: 'PULSA', label: 'Pulsa 25.000', price: 26500, mitraCommission: 1200 },
  { sku: 'pulsa-50', serviceType: 'PULSA', label: 'Pulsa 50.000 / Paket 10GB', price: 51000, mitraCommission: 2000 },
  { sku: 'pulsa-100', serviceType: 'PULSA', label: 'Paket Data 30GB Nusantara', price: 99000, mitraCommission: 2500 },
  { sku: 'pdam-reg', serviceType: 'PDAM', label: 'Tagihan PDAM Kabupaten (Standar)', price: 68500, mitraCommission: 2000 },
  { sku: 'pdam-kota', serviceType: 'PDAM', label: 'Tagihan PDAM Kota (Menengah)', price: 112000, mitraCommission: 2500 },
  { sku: 'bpjs-k3', serviceType: 'BPJS', label: 'Iuran BPJS Kelas 3 (1 Bulan)', price: 37500, mitraCommission: 1500 },
  { sku: 'bpjs-k2', serviceType: 'BPJS', label: 'Iuran BPJS Kelas 2 (1 Bulan)', price: 102500, mitraCommission: 2500 },
  { sku: 'pbb-desa', serviceType: 'PBB_DAERAH', label: 'PBB Pedesaan & Pertanian', price: 85000, mitraCommission: 2500 },
  { sku: 'pbb-umkm', serviceType: 'PBB_DAERAH', label: 'PBB Bangunan Usaha UMKM', price: 215000, mitraCommission: 2500 },
] as const;

export function getPpobByService(serviceType: PpobServiceType): PpobCatalogItem[] {
  return PPOB_CATALOG.filter((item) => item.serviceType === serviceType);
}

export function resolvePpobCatalogItem(input: {
  sku?: string;
  serviceType?: string;
  amount?: number;
}): PpobCatalogItem | null {
  if (input.sku) {
    return PPOB_CATALOG.find((item) => item.sku === input.sku) ?? null;
  }
  if (input.serviceType && typeof input.amount === 'number') {
    return (
      PPOB_CATALOG.find(
        (item) => item.serviceType === input.serviceType && item.price === input.amount
      ) ?? null
    );
  }
  return null;
}

export interface FinancingScheme {
  id: 'talangan_0' | 'kur_daerah' | 'modal_panen';
  label: string;
  monthlyRate: number;
  minScore: number;
  maxTenorMonths: number;
}

export const FINANCING_SCHEMES: readonly FinancingScheme[] = [
  {
    id: 'talangan_0',
    label: 'Talangan Dana Panen & Kemasan (Bunga 0% Khusus Tier A+)',
    monthlyRate: 0,
    minScore: 780,
    maxTenorMonths: 6,
  },
  {
    id: 'kur_daerah',
    label: 'Rujukan KUR Mikro Bank Daerah / BPD (0,25% per bulan)',
    monthlyRate: 0.0025,
    minScore: 700,
    maxTenorMonths: 24,
  },
  {
    id: 'modal_panen',
    label: 'Modal Kerja UMKM Produktif (0,5% per bulan)',
    monthlyRate: 0.005,
    minScore: 480,
    maxTenorMonths: 12,
  },
] as const;

export function resolveFinancingScheme(
  schemeId?: string,
  legacySchemeName?: string
): FinancingScheme | null {
  if (schemeId) {
    return FINANCING_SCHEMES.find((s) => s.id === schemeId) ?? null;
  }
  if (legacySchemeName) {
    const lower = legacySchemeName.toLowerCase();
    if (lower.includes('kur')) return FINANCING_SCHEMES[1];
    if (lower.includes('talangan')) return FINANCING_SCHEMES[0];
    return FINANCING_SCHEMES[2];
  }
  return FINANCING_SCHEMES[2];
}
