export type OrderStatus =
  | 'awaiting_payment'
  | 'confirmed'
  | 'preparing'
  | 'handed_to_carrier'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'returned';

export interface OrderStatusMeta {
  value: OrderStatus;
  fa: string;
  en: string;
  shortFa: string;
  shortEn: string;
  stepOrder: number;
  smsImportant: boolean;
}

export const ORDER_STATUS_META: Record<OrderStatus, OrderStatusMeta> = {
  awaiting_payment: {
    value: 'awaiting_payment',
    fa: 'ثبت سفارش (در انتظار پرداخت)',
    en: 'Order Placed (Awaiting Payment)',
    shortFa: 'ثبت سفارش',
    shortEn: 'Placed',
    stepOrder: 0,
    smsImportant: false,
  },
  confirmed: {
    value: 'confirmed',
    fa: 'تأیید پرداخت',
    en: 'Payment Confirmed',
    shortFa: 'تأیید پرداخت',
    shortEn: 'Confirmed',
    stepOrder: 1,
    smsImportant: true,
  },
  preparing: {
    value: 'preparing',
    fa: 'آماده‌سازی سفارش',
    en: 'Preparing Order',
    shortFa: 'آماده‌سازی',
    shortEn: 'Preparing',
    stepOrder: 2,
    smsImportant: true,
  },
  handed_to_carrier: {
    value: 'handed_to_carrier',
    fa: 'تحویل به شرکت حمل‌ونقل',
    en: 'Handed to Carrier',
    shortFa: 'تحویل به پست',
    shortEn: 'With Carrier',
    stepOrder: 3,
    smsImportant: true,
  },
  shipped: {
    value: 'shipped',
    fa: 'ارسال شده',
    en: 'Shipped',
    shortFa: 'ارسال شده',
    shortEn: 'Shipped',
    stepOrder: 4,
    smsImportant: true,
  },
  out_for_delivery: {
    value: 'out_for_delivery',
    fa: 'در حال توزیع',
    en: 'Out for Delivery',
    shortFa: 'در حال توزیع',
    shortEn: 'Out for Delivery',
    stepOrder: 5,
    smsImportant: true,
  },
  delivered: {
    value: 'delivered',
    fa: 'تحویل مشتری',
    en: 'Delivered to Customer',
    shortFa: 'تحویل مشتری',
    shortEn: 'Delivered',
    stepOrder: 6,
    smsImportant: true,
  },
  cancelled: {
    value: 'cancelled',
    fa: 'لغو شده',
    en: 'Cancelled',
    shortFa: 'لغو شده',
    shortEn: 'Cancelled',
    stepOrder: -1,
    smsImportant: true,
  },
  returned: {
    value: 'returned',
    fa: 'مرجوع شده',
    en: 'Returned',
    shortFa: 'مرجوع شده',
    shortEn: 'Returned',
    stepOrder: -2,
    smsImportant: true,
  },
};

export const ORDER_STATUS_LIST: OrderStatusMeta[] = [
  ORDER_STATUS_META.awaiting_payment,
  ORDER_STATUS_META.confirmed,
  ORDER_STATUS_META.preparing,
  ORDER_STATUS_META.handed_to_carrier,
  ORDER_STATUS_META.shipped,
  ORDER_STATUS_META.out_for_delivery,
  ORDER_STATUS_META.delivered,
  ORDER_STATUS_META.cancelled,
  ORDER_STATUS_META.returned,
];

/**
 * Deterministic finite-state transition rules preventing illegal order state jumps.
 */
export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  awaiting_payment: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'handed_to_carrier', 'shipped', 'cancelled'],
  preparing: ['handed_to_carrier', 'shipped', 'cancelled'],
  handed_to_carrier: ['shipped', 'out_for_delivery', 'delivered', 'returned'],
  shipped: ['out_for_delivery', 'delivered', 'returned'],
  out_for_delivery: ['delivered', 'returned'],
  delivered: ['returned'],
  cancelled: [],
  returned: [],
};

export function isValidOrderStatus(value: string): value is OrderStatus {
  return Object.prototype.hasOwnProperty.call(ORDER_STATUS_META, value);
}

export function canTransitionOrderStatus(from: string, to: string): boolean {
  if (!isValidOrderStatus(to)) return false;
  if (from === to) return true;
  if (!isValidOrderStatus(from)) return false;
  return ALLOWED_ORDER_TRANSITIONS[from].includes(to);
}

export function getOrderStatusLabelFa(status: string): string {
  return isValidOrderStatus(status) ? ORDER_STATUS_META[status].fa : status;
}

export function getOrderStatusLabelEn(status: string): string {
  return isValidOrderStatus(status) ? ORDER_STATUS_META[status].en : status;
}

export const SHIPPING_METHODS = [
  {
    code: 'pishtaz',
    labelFa: 'پست پیشتاز',
    labelEn: 'Pishtaz Post',
    estimatedDaysFa: '۲ تا ۴ روز کاری',
    estimatedDaysEn: '2-4 business days',
  },
  {
    code: 'special',
    labelFa: 'پست ویژه',
    labelEn: 'Special Express Post',
    estimatedDaysFa: '۱ تا ۲ روز کاری',
    estimatedDaysEn: '1-2 business days',
  },
  {
    code: 'tipax',
    labelFa: 'تیپاکس',
    labelEn: 'Tipax Courier',
    estimatedDaysFa: '۱ تا ۳ روز کاری',
    estimatedDaysEn: '1-3 business days',
  },
  {
    code: 'express_city',
    labelFa: 'پیک شهری',
    labelEn: 'Same-Day City Courier',
    estimatedDaysFa: 'همان روز (شهر مبدا)',
    estimatedDaysEn: 'Same day (origin city)',
  },
] as const;

export type ShippingMethodCode = (typeof SHIPPING_METHODS)[number]['code'];

export const IRAN_PROVINCES: string[] = [
  'آذربایجان شرقی',
  'آذربایجان غربی',
  'اردبیل',
  'اصفهان',
  'البرز',
  'ایلام',
  'بوشهر',
  'تهران',
  'چهارمحال و بختیاری',
  'خراسان جنوبی',
  'خراسان رضوی',
  'خراسان شمالی',
  'خوزستان',
  'زنجان',
  'سمنان',
  'سیستان و بلوچستان',
  'فارس',
  'قزوین',
  'قم',
  'کردستان',
  'کرمان',
  'کرمانشاه',
  'کهگیلویه و بویراحمد',
  'گلستان',
  'گیلان',
  'لرستان',
  'مازندران',
  'مرکزی',
  'هرمزگان',
  'همدان',
  'یزد',
];

export interface ShippingRuleLike {
  id?: number;
  nameFa: string;
  nameEn: string;
  methodCode: string;
  province: string;
  city: string;
  baseFeeIrr: number;
  perKgFeeIrr: number;
  freeThresholdIrr: number;
  estimatedDaysFa: string;
  estimatedDaysEn: string;
  isActive: boolean;
  isDefault: boolean;
}

export interface ShippingQuoteResult {
  methodCode: string;
  ruleNameFa: string;
  ruleNameEn: string;
  estimatedDaysFa: string;
  estimatedDaysEn: string;
  totalWeightGrams: number;
  billableKg: number;
  baseFeeIrr: number;
  weightFeeIrr: number;
  rawShippingIrr: number;
  finalShippingIrr: number;
  freeShippingApplied: boolean;
  freeThresholdIrr: number;
  matchedRuleScope: 'city' | 'province' | 'default' | 'storefront_fallback';
}

function normLoc(val?: string | null): string {
  return String(val || '')
    .trim()
    .replace(/\u200c/g, ' ')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function calculateShippingQuote(params: {
  rules: ShippingRuleLike[];
  province?: string;
  city?: string;
  methodCode?: string;
  subtotalIrr: number;
  totalWeightGrams: number;
  fallbackFeeIrr?: number;
  fallbackFreeThresholdIrr?: number;
}): ShippingQuoteResult {
  const targetMethod = (params.methodCode || 'pishtaz').trim().toLowerCase();
  const normProvince = normLoc(params.province);
  const normCity = normLoc(params.city);
  const subtotal = Math.max(0, Math.round(params.subtotalIrr || 0));
  const totalWeightGrams = Math.max(0, Math.round(params.totalWeightGrams || 0));
  const billableKg = totalWeightGrams > 0 ? Math.max(0.5, Math.ceil((totalWeightGrams / 500)) * 0.5) : 0.5;

  const activeRules = params.rules.filter(
    (r) => r.isActive && (!r.methodCode || r.methodCode.toLowerCase() === targetMethod)
  );

  // Precedence: exact city+province -> city -> province -> default rule -> storefront fallback
  const cityMatch = normCity
    ? activeRules.find(
        (r) => normLoc(r.city) === normCity && (!r.province || !normProvince || normLoc(r.province) === normProvince)
      )
    : undefined;
  const provinceMatch =
    !cityMatch && normProvince
      ? activeRules.find((r) => !normLoc(r.city) && normLoc(r.province) === normProvince)
      : undefined;
  const defaultMatch =
    !cityMatch && !provinceMatch
      ? activeRules.find((r) => r.isDefault || (!normLoc(r.province) && !normLoc(r.city)))
      : undefined;

  const matched = cityMatch || provinceMatch || defaultMatch;
  const matchedRuleScope: ShippingQuoteResult['matchedRuleScope'] = cityMatch
    ? 'city'
    : provinceMatch
    ? 'province'
    : defaultMatch
    ? 'default'
    : 'storefront_fallback';

  const methodMeta = SHIPPING_METHODS.find((m) => m.code === targetMethod) || SHIPPING_METHODS[0];

  const baseFeeIrr = matched
    ? Math.max(0, Math.round(matched.baseFeeIrr || 0))
    : Math.max(0, Math.round(params.fallbackFeeIrr ?? 65000));
  const perKgFeeIrr = matched ? Math.max(0, Math.round(matched.perKgFeeIrr || 0)) : 0;
  const freeThresholdIrr = matched
    ? Math.max(0, Math.round(matched.freeThresholdIrr || 0))
    : Math.max(0, Math.round(params.fallbackFreeThresholdIrr ?? 0));

  const extraKg = Math.max(0, billableKg - 0.5);
  const weightFeeIrr = perKgFeeIrr > 0 ? Math.round(extraKg * perKgFeeIrr) : 0;
  const rawShippingIrr = baseFeeIrr + weightFeeIrr;
  const freeShippingApplied = freeThresholdIrr > 0 && subtotal >= freeThresholdIrr;
  const finalShippingIrr = freeShippingApplied ? 0 : rawShippingIrr;

  return {
    methodCode: targetMethod,
    ruleNameFa: matched?.nameFa || methodMeta.labelFa,
    ruleNameEn: matched?.nameEn || methodMeta.labelEn,
    estimatedDaysFa: matched?.estimatedDaysFa || methodMeta.estimatedDaysFa,
    estimatedDaysEn: matched?.estimatedDaysEn || methodMeta.estimatedDaysEn,
    totalWeightGrams,
    billableKg,
    baseFeeIrr,
    weightFeeIrr,
    rawShippingIrr,
    finalShippingIrr,
    freeShippingApplied,
    freeThresholdIrr,
    matchedRuleScope,
  };
}
