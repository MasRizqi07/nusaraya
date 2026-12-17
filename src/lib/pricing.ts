export interface WholesaleTier {
  minQty: number;
  price: number;
  label: string;
}

export function parseWholesaleTiers(tiersJson?: string | null): WholesaleTier[] {
  if (!tiersJson) return [];
  try {
    const parsed = JSON.parse(tiersJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t) => typeof t.minQty === 'number' && typeof t.price === 'number')
      .sort((a, b) => a.minQty - b.minQty);
  } catch {
    return [];
  }
}

export function resolveUnitPrice(
  basePrice: number,
  tiersJson: string | null | undefined,
  qty: number
): {
  unitPrice: number;
  appliedTier: string;
  savingsPerUnit: number;
  isWholesale: boolean;
  tiers: WholesaleTier[];
} {
  const tiers = parseWholesaleTiers(tiersJson);
  const desc = [...tiers].sort((a, b) => b.minQty - a.minQty);
  const matched = desc.find((t) => qty >= t.minQty);
  if (matched && matched.price < basePrice) {
    return {
      unitPrice: matched.price,
      appliedTier: matched.label || `Grosir (>= ${matched.minQty} pcs)`,
      savingsPerUnit: basePrice - matched.price,
      isWholesale: true,
      tiers,
    };
  }
  return {
    unitPrice: basePrice,
    appliedTier: 'Harga Eceran Satuan',
    savingsPerUnit: 0,
    isWholesale: false,
    tiers,
  };
}
