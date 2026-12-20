export function getDiscountPercent(discountPercent?: number | null): number {
  const n = Number(discountPercent ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(95, Math.max(0, Math.round(n)));
}

export function applyProductDiscount(
  priceUsd: number,
  priceIrr: number,
  discountPercent?: number | null
): {
  discountPercent: number;
  hasDiscount: boolean;
  finalUsd: number;
  finalIrr: number;
  originalUsd: number;
  originalIrr: number;
} {
  const pct = getDiscountPercent(discountPercent);
  const originalUsd = Math.max(0, Math.round(priceUsd || 0));
  const originalIrr = Math.max(0, Math.round(priceIrr || 0));
  if (pct <= 0) {
    return {
      discountPercent: 0,
      hasDiscount: false,
      finalUsd: originalUsd,
      finalIrr: originalIrr,
      originalUsd,
      originalIrr,
    };
  }
  const factor = (100 - pct) / 100;
  return {
    discountPercent: pct,
    hasDiscount: true,
    finalUsd: Math.max(0, Math.round(originalUsd * factor)),
    finalIrr: Math.max(0, Math.round(originalIrr * factor)),
    originalUsd,
    originalIrr,
  };
}
