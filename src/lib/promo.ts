export type PromoDiscountType = 'percent' | 'fixed_irr' | 'free_shipping';
export type PromoScope = 'all' | 'selected';

export interface PromoCodeRule {
  id?: number;
  code: string;
  titleFa?: string;
  titleEn?: string;
  discountType: PromoDiscountType | string;
  discountPercent: number;
  discountAmountIrr: number;
  maxDiscountIrr: number | null;
  freeShipping: boolean;
  scope: PromoScope | string;
  productIds: number[];
  minOrderIrr: number;
  maxOrderIrr: number | null;
  usageLimit: number | null;
  usedCount: number;
  perUserLimit: number | null;
  firstOrderOnly: boolean;
  startsAt: Date | string | null;
  expiresAt: Date | string | null;
  isActive: boolean;
}

export interface PromoCartItemInput {
  productId: number;
  unitPriceUsd: number;
  unitPriceIrr: number;
  quantity: number;
}

export interface PromoEvaluationResult {
  valid: boolean;
  code: string;
  discountType: PromoDiscountType;
  discountPercent: number;
  discountAmountIrr: number;
  discountIrr: number;
  discountUsd: number;
  freeShipping: boolean;
  baseShippingFeeIrr: number;
  finalShippingFeeIrr: number;
  shippingSavedIrr: number;
  subtotalIrr: number;
  subtotalUsd: number;
  eligibleSubtotalIrr: number;
  eligibleProductIds: number[];
  totalIrr: number;
  totalUsd: number;
  labelFa: string;
  labelEn: string;
  errorFa?: string;
  errorEn?: string;
}

export function computeBaseShippingFeeIrr(
  subtotalIrr: number,
  shippingFeeIrr: number,
  freeShippingThresholdIrr = 0
): number {
  if (subtotalIrr <= 0) return 0;
  const base = Math.max(0, Math.round(Number(shippingFeeIrr) || 0));
  if (base === 0) return 0;
  const threshold = Math.max(0, Math.round(Number(freeShippingThresholdIrr) || 0));
  if (threshold > 0 && subtotalIrr >= threshold) return 0;
  return base;
}

function toTimestamp(val: Date | string | null | undefined): number | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  const ts = d.getTime();
  return Number.isFinite(ts) ? ts : null;
}

function formatTomanEn(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function formatTomanFa(n: number): string {
  return Math.round(n).toLocaleString('fa-IR');
}

export function buildPromoSummaryLabels(promo: Pick<
  PromoCodeRule,
  'titleFa' | 'titleEn' | 'discountType' | 'discountPercent' | 'discountAmountIrr' | 'maxDiscountIrr' | 'freeShipping' | 'scope'
>): { labelFa: string; labelEn: string } {
  if (promo.titleFa?.trim() && promo.titleEn?.trim()) {
    return { labelFa: promo.titleFa.trim(), labelEn: promo.titleEn.trim() };
  }

  const partsFa: string[] = [];
  const partsEn: string[] = [];

  if (promo.discountType === 'percent' && promo.discountPercent > 0) {
    let fa = `${formatTomanFa(promo.discountPercent)}٪ تخفیف`;
    let en = `${promo.discountPercent}% off`;
    if (promo.maxDiscountIrr && promo.maxDiscountIrr > 0) {
      fa += ` (تا سقف ${formatTomanFa(promo.maxDiscountIrr)} تومان)`;
      en += ` (up to ${formatTomanEn(promo.maxDiscountIrr)} Toman)`;
    }
    partsFa.push(fa);
    partsEn.push(en);
  } else if (promo.discountType === 'fixed_irr' && promo.discountAmountIrr > 0) {
    const capped =
      promo.maxDiscountIrr && promo.maxDiscountIrr > 0
        ? Math.min(promo.discountAmountIrr, promo.maxDiscountIrr)
        : promo.discountAmountIrr;
    partsFa.push(`${formatTomanFa(capped)} تومان تخفیف`);
    partsEn.push(`${formatTomanEn(capped)} Toman off`);
  }

  if (promo.freeShipping || promo.discountType === 'free_shipping') {
    partsFa.push('ارسال رایگان');
    partsEn.push('Free Shipping');
  }

  if (promo.scope === 'selected') {
    partsFa.push('روی محصولات منتخب');
    partsEn.push('on selected items');
  }

  return {
    labelFa: promo.titleFa?.trim() || partsFa.join(' + ') || 'کد تخفیف فعال شد',
    labelEn: promo.titleEn?.trim() || partsEn.join(' + ') || 'Promo code applied',
  };
}

export function evaluatePromoForCart(params: {
  promo: PromoCodeRule;
  items: PromoCartItemInput[];
  shippingFeeIrr?: number;
  freeShippingThresholdIrr?: number;
  userCompletedOrdersCount?: number;
  userPromoUsedCount?: number;
  now?: Date;
  tomanPerUsdCent?: number;
}): PromoEvaluationResult {
  const {
    promo,
    items,
    shippingFeeIrr = 0,
    freeShippingThresholdIrr = 0,
    userCompletedOrdersCount = 0,
    userPromoUsedCount = 0,
    now = new Date(),
    tomanPerUsdCent = 680,
  } = params;

  const subtotalIrr = items.reduce(
    (sum, i) => sum + Math.max(0, Math.round(i.unitPriceIrr)) * Math.max(1, Math.round(i.quantity)),
    0
  );
  const subtotalUsd = items.reduce(
    (sum, i) => sum + Math.max(0, Math.round(i.unitPriceUsd)) * Math.max(1, Math.round(i.quantity)),
    0
  );
  const baseShippingFeeIrr = computeBaseShippingFeeIrr(
    subtotalIrr,
    shippingFeeIrr,
    freeShippingThresholdIrr
  );
  const baseTotalIrr = subtotalIrr + baseShippingFeeIrr;
  const baseShippingUsd = Math.round(baseShippingFeeIrr / tomanPerUsdCent);
  const baseTotalUsd = subtotalUsd + baseShippingUsd;

  const discountType: PromoDiscountType =
    promo.discountType === 'fixed_irr' || promo.discountType === 'free_shipping'
      ? promo.discountType
      : 'percent';
  const grantsFreeShipping = Boolean(promo.freeShipping || discountType === 'free_shipping');
  const labels = buildPromoSummaryLabels(promo);

  const fail = (errorFa: string, errorEn: string): PromoEvaluationResult => ({
    valid: false,
    code: promo.code.toUpperCase(),
    discountType,
    discountPercent: 0,
    discountAmountIrr: 0,
    discountIrr: 0,
    discountUsd: 0,
    freeShipping: false,
    baseShippingFeeIrr,
    finalShippingFeeIrr: baseShippingFeeIrr,
    shippingSavedIrr: 0,
    subtotalIrr,
    subtotalUsd,
    eligibleSubtotalIrr: 0,
    eligibleProductIds: [],
    totalIrr: baseTotalIrr,
    totalUsd: baseTotalUsd,
    labelFa: labels.labelFa,
    labelEn: labels.labelEn,
    errorFa,
    errorEn,
  });

  if (!promo.isActive) {
    return fail('این کد تخفیف در حال حاضر غیرفعال است.', 'This promo code is currently inactive.');
  }

  const nowTs = now.getTime();
  const startsTs = toTimestamp(promo.startsAt);
  if (startsTs !== null && nowTs < startsTs) {
    return fail('زمان شروع استفاده از این کد تخفیف هنوز فرا نرسیده است.', 'This promo code is not active yet.');
  }

  const expiresTs = toTimestamp(promo.expiresAt);
  if (expiresTs !== null && nowTs > expiresTs) {
    return fail('مهلت استفاده از این کد تخفیف به پایان رسیده است.', 'This promo code has expired.');
  }

  if (promo.usageLimit !== null && promo.usageLimit > 0 && promo.usedCount >= promo.usageLimit) {
    return fail(
      'ظرفیت کل استفاده از این کد تخفیف به اتمام رسیده است.',
      'This promo code has reached its total usage limit.'
    );
  }

  if (promo.firstOrderOnly && userCompletedOrdersCount > 0) {
    return fail(
      'این کد تخفیف فقط مخصوص اولین سفارش کاربران جدید است.',
      'This promo code is valid for your first order only.'
    );
  }

  if (promo.perUserLimit !== null && promo.perUserLimit > 0 && userPromoUsedCount >= promo.perUserLimit) {
    return fail(
      'سقف مجاز استفاده از این کد تخفیف برای حساب کاربری شما تکمیل شده است.',
      'You have already reached the usage limit for this promo code.'
    );
  }

  if (items.length === 0 || subtotalIrr <= 0) {
    return fail('سبد خرید شما خالی است.', 'Your cart is empty.');
  }

  const scope: PromoScope = promo.scope === 'selected' ? 'selected' : 'all';
  const selectedSet = new Set(
    Array.isArray(promo.productIds) ? promo.productIds.map((id) => Number(id)).filter((id) => id > 0) : []
  );

  const eligibleItems =
    scope === 'selected' ? items.filter((item) => selectedSet.has(item.productId)) : items;

  if (scope === 'selected' && eligibleItems.length === 0) {
    return fail(
      'این کد تخفیف فقط روی محصولات انتخابی تعریف‌شده اعمال می‌شود و در سبد شما وجود ندارد.',
      'This promo code only applies to selected products not currently in your cart.'
    );
  }

  if (promo.minOrderIrr > 0 && subtotalIrr < promo.minOrderIrr) {
    return fail(
      `حداقل مبلغ سبد خرید برای این کد ${formatTomanFa(promo.minOrderIrr)} تومان است.`,
      `Minimum cart subtotal of ${formatTomanEn(promo.minOrderIrr)} Toman is required.`
    );
  }

  if (promo.maxOrderIrr !== null && promo.maxOrderIrr > 0 && subtotalIrr > promo.maxOrderIrr) {
    return fail(
      `این کد تخفیف فقط برای سبدهای خرید تا سقف ${formatTomanFa(promo.maxOrderIrr)} تومان معتبر است.`,
      `This promo code is only valid for orders up to ${formatTomanEn(promo.maxOrderIrr)} Toman.`
    );
  }

  const eligibleSubtotalIrr = eligibleItems.reduce(
    (sum, i) => sum + Math.max(0, Math.round(i.unitPriceIrr)) * Math.max(1, Math.round(i.quantity)),
    0
  );

  let rawDiscountIrr = 0;
  let effectivePercent = 0;

  if (discountType === 'percent') {
    effectivePercent = Math.min(95, Math.max(0, Math.round(promo.discountPercent)));
    rawDiscountIrr = Math.round(eligibleSubtotalIrr * (effectivePercent / 100));
  } else if (discountType === 'fixed_irr') {
    rawDiscountIrr = Math.max(0, Math.round(promo.discountAmountIrr));
  }

  if (promo.maxDiscountIrr !== null && promo.maxDiscountIrr > 0) {
    rawDiscountIrr = Math.min(rawDiscountIrr, promo.maxDiscountIrr);
  }

  const discountIrr = Math.min(eligibleSubtotalIrr, Math.max(0, rawDiscountIrr));
  const discountUsd =
    subtotalIrr > 0 ? Math.min(subtotalUsd, Math.round(discountIrr / tomanPerUsdCent)) : 0;

  const finalShippingFeeIrr = grantsFreeShipping ? 0 : baseShippingFeeIrr;
  const shippingSavedIrr = Math.max(0, baseShippingFeeIrr - finalShippingFeeIrr);
  const finalShippingUsd = Math.round(finalShippingFeeIrr / tomanPerUsdCent);

  const totalIrr = Math.max(0, subtotalIrr - discountIrr) + finalShippingFeeIrr;
  const totalUsd = Math.max(0, subtotalUsd - discountUsd) + finalShippingUsd;

  return {
    valid: true,
    code: promo.code.toUpperCase(),
    discountType,
    discountPercent: effectivePercent,
    discountAmountIrr: promo.discountAmountIrr,
    discountIrr,
    discountUsd,
    freeShipping: grantsFreeShipping,
    baseShippingFeeIrr,
    finalShippingFeeIrr,
    shippingSavedIrr,
    subtotalIrr,
    subtotalUsd,
    eligibleSubtotalIrr,
    eligibleProductIds: Array.from(new Set(eligibleItems.map((i) => i.productId))),
    totalIrr,
    totalUsd,
    labelFa: labels.labelFa,
    labelEn: labels.labelEn,
  };
}
