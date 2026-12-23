import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { acquireScrollLock } from '../lib/scrollLock';
import {
  ArrowDown,
  ArrowUp,
  Archive,
  Calendar,
  CheckCircle2,
  Coins,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FlaskConical,
  ImagePlus,
  KeyRound,
  Layers,
  Lock,
  MapPin,
  MessageSquare,
  Package,
  Percent,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Tag,
  Trash2,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ApiError, apiFetch, getAdminSessionToken, setAdminSessionToken } from '../lib/api';
import { formatNumber } from '../i18n/translations';
import { parseEnglishInt, toDigitsOnly, toEnglishDigits, toTelValue } from '../lib/digits';
import { applyProductDiscount } from '../lib/pricing';
import { AuthGateCard } from '../components/Layout';
import { CountryFlag, normalizeCountryCode, PRODUCT_COUNTRIES } from '../lib/countries';
import { BrandLogo } from '../components/BrandLogo';
import { PostalLabelModal } from '../components/PostalLabelModal';
import { AdminCommercePanels } from '../components/AdminCommercePanels';
import { AdminAccountingPanel } from '../components/AdminAccountingPanel';
import {
  DEFAULT_ADMIN_SENDER_INFO,
  DEFAULT_STOREFRONT_FILTER_CONFIG,
  DEFAULT_STOREFRONT_HIGHLIGHTS,
  normalizeAdminSenderInfo,
  normalizeStorefrontFilterConfig,
  STOREFRONT_CATEGORY_OPTIONS,
  type AdminSenderInfo,
  type HighlightFilterKind,
  type SkinTypeIconKey,
  type StorefrontCategoryOption,
  type StorefrontConfigPayload,
  type StorefrontFilterConfig,
  type StorefrontHighlightItem,
} from '../lib/storefrontDefaults';

const DEFAULT_PRODUCT_IMAGE = '/src/assets/images/product_serum_niacinamide_1796660038446.jpg';
const TOMAN_PER_USD_CENT = 680;

interface ProductActiveIngredient {
  name: string;
  concentration: string;
  slug: string;
}

interface AdminProductRow {
  id: number;
  sku: string;
  nameEn: string;
  nameFa: string;
  shortDescEn: string;
  shortDescFa: string;
  longDescEn: string;
  longDescFa: string;
  originCountry: string;
  brand: string;
  category: string;
  imageUrl: string;
  fullIngredients?: string[];
  activeIngredients?: ProductActiveIngredient[];
  skinSuitability?: string[];
  intendedConcerns?: string[];
  applicationMethodEn?: string;
  applicationMethodFa?: string;
  quantityEn?: string;
  quantityFa?: string;
  frequency?: string;
  waitingSeconds?: number;
  warningsEn?: string;
  warningsFa?: string;
  contraindicatedFlags?: string[];
  variants?: Array<{ label?: string; sizeMl?: number }>;
  priceUsd: number;
  priceIrr: number;
  discountPercent?: number;
  stock: number;
  isAvailable: boolean;
  status: string;
}

interface AdminOrderRow {
  id: number;
  orderNumber: string;
  totalUsd: number;
  totalIrr?: number;
  subtotalIrr?: number;
  discountIrr?: number;
  shippingFeeIrr?: number;
  promoCode?: string | null;
  freeShippingApplied?: boolean;
  currency?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  zarinpalRefId?: string | null;
  status: string;
  items?: Array<{
    productId: number;
    nameEn?: string;
    nameFa?: string;
    variantLabel?: string;
    quantity: number;
    unitPriceIrr?: number;
    unitIrr?: number;
    unitPriceUsd?: number;
    unitUsd?: number;
  }>;
  shippingDetails?: {
    fullName?: string;
    phone?: string;
    address?: string;
    city?: string;
    postalCode?: string;
    trackingCode?: string;
  };
  createdAt: string;
}

interface AdminPromoRow {
  id: number;
  code: string;
  titleFa: string;
  titleEn: string;
  discountType: 'percent' | 'fixed_irr' | 'free_shipping' | string;
  discountPercent: number;
  discountAmountIrr: number;
  maxDiscountIrr: number | null;
  freeShipping: boolean;
  scope: 'all' | 'selected' | string;
  productIds: number[];
  minOrderIrr: number;
  maxOrderIrr: number | null;
  usageLimit: number | null;
  usedCount: number;
  perUserLimit: number | null;
  firstOrderOnly: boolean;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

interface AdminScienceRow {
  id: number;
  slug: string;
  nameEn: string;
  nameFa: string;
  category: string;
  evidenceLevel: 'strong' | 'moderate' | 'emerging' | string;
  knownConcentrations: string;
  suitableConcerns: string[];
  contraindications: string[];
  interactions: string[];
  safetyNotesEn: string;
  safetyNotesFa: string;
  pregnancySafe: boolean;
  lastVerifiedDate: string;
}

interface AdminUserRow {
  id: number;
  uid: string;
  email: string | null;
  phone: string | null;
  displayName: string | null;
  role: 'user' | 'admin' | string;
  walletBalanceUsd: number;
  walletBalanceIrr: number;
  preferredLanguage: string;
  createdAt: string;
}

interface AdminReviewRow {
  id: number;
  productId: number;
  userId: number;
  authorName: string;
  skinTypeSnapshot: string | null;
  rating: number;
  comment: string;
  createdAt: string;
  productNameFa: string | null;
  productNameEn: string | null;
}

interface AdminTopicRow {
  id: number;
  userId: number;
  authorName: string;
  title: string;
  body: string;
  category: string;
  skinTypeTag: string | null;
  createdAt: string;
}

interface AdminConfigFlags {
  openaiConfigured: boolean;
  geminiConfigured: boolean;
  zarinpalConfigured: boolean;
  zarinpalSandbox: boolean;
  kavenegarConfigured: boolean;
  kavenegarHasOtpTemplate: boolean;
  kavenegarHasOrderTemplate: boolean;
  appUrlConfigured: boolean;
  frontendUrlConfigured?: boolean;
  allowedOriginsConfigured?: boolean;
  databaseConfigured?: boolean;
  firebaseConfigured?: boolean;
}

interface AdminLiveIntegrationsResult {
  checkedAt: string;
  database: { ok: boolean; latencyMs: number; error?: string };
  ai: {
    configured: boolean;
    ok: boolean;
    provider: 'openai' | 'gemini' | 'none';
    model?: string;
    latencyMs?: number;
    error?: string;
  };
  kavenegar: {
    configured: boolean;
    ok: boolean;
    remainCredit?: number;
    expireDate?: number;
    type?: string;
    error?: string;
  };
  zarinpal: {
    configured: boolean;
    validUuid: boolean;
    sandbox: boolean;
    ok: boolean;
    gatewayReachable: boolean;
    error?: string;
  };
  firebase: { ok: boolean; projectId: string };
  host: {
    ok: boolean;
    appOrigin: string;
    frontendBase: string;
    allowedOriginsCount: number;
  };
}

interface AdminOverview {
  metrics: {
    totalUsers: number;
    totalAssessments: number;
    totalRoutines: number;
    totalOrders: number;
    completedSteps: number;
    totalTokens: number;
  };
  products: AdminProductRow[];
  orders: AdminOrderRow[];
  science: AdminScienceRow[];
  users: AdminUserRow[];
  reviews: AdminReviewRow[];
  topics: AdminTopicRow[];
  promoCodes?: AdminPromoRow[];
  senderInfo?: AdminSenderInfo;
  configFlags: AdminConfigFlags;
}

interface BulkImportProductItem {
  sku: string;
  nameEn: string;
  nameFa: string;
  shortDescEn: string;
  shortDescFa: string;
  longDescEn: string;
  longDescFa: string;
  originCountry: string;
  applicationMethodEn: string;
  applicationMethodFa: string;
  brand: string;
  category: string;
  imageUrl: string;
  priceUsd: number;
  priceIrr: number;
  discountPercent?: number;
  stock: number;
  isAvailable: boolean;
  status: string;
  skinSuitability?: string[];
  intendedConcerns?: string[];
  quantityEn?: string;
  quantityFa?: string;
  frequency?: string;
  waitingSeconds?: number;
  sizeMl?: number;
  warningsEn?: string;
  warningsFa?: string;
  contraindicatedFlags?: string[];
  fullIngredients?: string[];
  activeIngredients?: ProductActiveIngredient[];
  hasPriceUsd?: boolean;
  hasPriceIrr?: boolean;
  hasDiscountPercent?: boolean;
  hasStock?: boolean;
  hasIsAvailable?: boolean;
  hasSkinSuitability?: boolean;
  hasIntendedConcerns?: boolean;
  hasFrequency?: boolean;
  hasQuantity?: boolean;
  hasWarnings?: boolean;
  hasContraindications?: boolean;
  hasWaitingSeconds?: boolean;
  hasFullIngredients?: boolean;
  hasActiveIngredients?: boolean;
  hasSizeMl?: boolean;
}

interface AdminAccessStatus {
  configured: boolean;
  source: 'env' | 'db' | 'unconfigured';
  unlocked: boolean;
}

type AdminTab = 'orders' | 'products' | 'promos' | 'storefront' | 'accounting' | 'content' | 'users' | 'settings';

const VALID_CATEGORIES = new Set([
  'cleansers',
  'toners',
  'serums',
  'moisturizers',
  'sunscreens',
  'exfoliants',
  'eye_creams',
  'treatments',
  'masks',
  'hair_shampoos',
  'hair_serums',
  'hair_masks',
  'scalp_care',
]);

const ORDER_STATUS_OPTIONS: Array<{ value: string; fa: string; en: string }> = [
  { value: 'awaiting_payment', fa: 'ثبت سفارش (در انتظار پرداخت)', en: 'Awaiting Payment' },
  { value: 'confirmed', fa: 'تأیید پرداخت', en: 'Payment Confirmed' },
  { value: 'preparing', fa: 'آماده‌سازی سفارش', en: 'Preparing Order' },
  { value: 'handed_to_carrier', fa: 'تحویل به شرکت حمل‌ونقل', en: 'Handed to Carrier' },
  { value: 'shipped', fa: 'ارسال شده', en: 'Shipped' },
  { value: 'out_for_delivery', fa: 'در حال توزیع', en: 'Out for Delivery' },
  { value: 'delivered', fa: 'تحویل مشتری', en: 'Delivered' },
  { value: 'cancelled', fa: 'لغو شده', en: 'Cancelled' },
  { value: 'returned', fa: 'مرجوع شده', en: 'Returned' },
];

const PAYMENT_STATUS_OPTIONS: Array<{ value: string; fa: string; en: string }> = [
  { value: 'pending', fa: 'در انتظار تایید', en: 'Pending' },
  { value: 'paid', fa: 'پرداخت موفق', en: 'Paid' },
  { value: 'failed', fa: 'ناموفق', en: 'Failed' },
];

const CONTRAINDICATION_OPTIONS: Array<{ id: string; fa: string; en: string }> = [
  { id: 'pregnancy', fa: 'ممنوع در بارداری', en: 'Unsafe in Pregnancy' },
  { id: 'breastfeeding', fa: 'ممنوع در شیردهی', en: 'Unsafe in Breastfeeding' },
  { id: 'high_sensitivity', fa: 'نامناسب برای پوست خیلی حساس', en: 'Not for Very Sensitive Skin' },
];

function parseActiveIngredientsText(input: string): ProductActiveIngredient[] {
  const parts = input
    .split(/[,\n،]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return [];
  return parts.map((item) => {
    const match = item.match(/^(.+?)\s+([0-9]+(?:\.[0-9]+)?\s*%.*)$/);
    const name = match ? match[1].trim() : item;
    const concentration = match ? match[2].trim() : '';
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return { name, concentration, slug: slug || 'active' };
  });
}

function formatActiveIngredientsText(list?: ProductActiveIngredient[]): string {
  if (!list || list.length === 0) return '';
  return list
    .map((a) => (a.concentration ? `${a.name} ${a.concentration}` : a.name))
    .join(', ');
}

function parseCommaList(input: string): string[] {
  return input
    .split(/[,\n،]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function pickField(record: Record<string, unknown>, keys: string[]): string {
  const normalizedMap = new Map<string, string>();
  for (const [k, v] of Object.entries(record)) {
    normalizedMap.set(k.trim().toLowerCase().replace(/[\s_-]+/g, ''), String(v ?? '').trim());
  }
  for (const key of keys) {
    const val = normalizedMap.get(key.toLowerCase().replace(/[\s_-]+/g, ''));
    if (val !== undefined && val !== '') return val;
  }
  return '';
}

function parseCsvNumber(raw: string): number | null {
  const cleaned = toEnglishDigits(raw)
    .replace(/[,٬\s_]+/g, '')
    .replace(/(تومان|ریال|toman|irr|usd|\$)/gi, '')
    .trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function sanitizeImportedImageUrl(raw: string): string {
  let trimmed = raw.trim();
  if (!trimmed) return DEFAULT_PRODUCT_IMAGE;
  if (trimmed.startsWith('www.')) trimmed = `https://${trimmed}`;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/')) {
    return trimmed.slice(0, 1500);
  }
  try {
    const parsed = new URL(trimmed);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && trimmed.length <= 1500) {
      return trimmed;
    }
  } catch {
    // fallback below
  }
  return DEFAULT_PRODUCT_IMAGE;
}

function normalizeImportedRow(rawRecord: Record<string, unknown>, idx: number): BulkImportProductItem | null {
  const sku = pickField(rawRecord, ['sku', 'code', 'کدمحصول', 'کدکالا', 'کد', 'شناسه']);
  const nameEn = pickField(rawRecord, ['nameEn', 'name_en', 'name', 'englishname', 'title', 'productname', 'نامانگلیسی']);
  const nameFa = pickField(rawRecord, ['nameFa', 'name_fa', 'persianname', 'نامفارسی', 'ناممحصول', 'نام']);

  if (!sku && !nameEn && !nameFa) return null;

  const finalSku = (sku || `CB-IMP-${idx + 1}`).slice(0, 64);
  const finalNameEn = (nameEn || nameFa || `Product ${idx + 1}`).slice(0, 240);
  const finalNameFa = (nameFa || finalNameEn).slice(0, 240);

  const shortDescEn = pickField(rawRecord, [
    'shortDescEn',
    'short_desc_en',
    'shortDescriptionEn',
    'توضیحاتکوتاهانگلیسی',
    'توضیحکوتاهانگلیسی',
  ]);
  const shortDescFa = pickField(rawRecord, [
    'shortDescFa',
    'short_desc_fa',
    'shortDescriptionFa',
    'توضیحاتکوتاه',
    'توضیحاتکوتاهفارسی',
    'توضیحکوتاه',
  ]);
  const longDescEn = pickField(rawRecord, [
    'longDescEn',
    'long_desc_en',
    'longDescriptionEn',
    'descriptionEn',
    'توضیحاتبلندانگلیسی',
    'توضیحاتکاملانگلیسی',
  ]);
  const longDescFa = pickField(rawRecord, [
    'longDescFa',
    'long_desc_fa',
    'longDescriptionFa',
    'descriptionFa',
    'description',
    'توضیحاتبلند',
    'توضیحاتبلندفارسی',
    'توضیحاتکامل',
    'توضیحات',
  ]);
  const applicationMethodEn =
    pickField(rawRecord, [
      'applicationMethodEn',
      'application_method_en',
      'howToUseEn',
      'how_to_use_en',
      'طریقهمصرفانگلیسی',
    ]) || 'Apply gently as directed on clean skin or scalp.';
  const applicationMethodFa =
    pickField(rawRecord, [
      'applicationMethodFa',
      'application_method_fa',
      'howToUseFa',
      'how_to_use_fa',
      'howToUse',
      'طریقهمصرف',
      'طریقهمصرففارسی',
      'نحوهمصرف',
    ]) || 'طبق دستور روی پوست یا کف سر تمیز استفاده شود.';

  const originCountry = normalizeCountryCode(
    pickField(rawRecord, ['originCountry', 'origin_country', 'country', 'madeIn', 'کشورسازنده', 'کشور']) || 'KR'
  );
  const rawCat = pickField(rawRecord, ['category', 'دسته', 'دسته‌بندی', 'دستهبندی', 'گروه']).toLowerCase();
  const category =
    VALID_CATEGORIES.has(rawCat) || /^[a-z0-9_]{2,64}$/.test(rawCat) ? rawCat : 'serums';

  const rawPriceIrrStr = pickField(rawRecord, ['priceIrr', 'price_irr', 'toman', 'قیمتتومان', 'قیمت']);
  const rawPriceUsdStr = pickField(rawRecord, ['priceUsd', 'price_usd', 'usd', 'قیمتدلار']);
  const parsedPriceIrr = parseCsvNumber(rawPriceIrrStr);
  const parsedPriceUsd = parseCsvNumber(rawPriceUsdStr);
  const hasPriceIrr = parsedPriceIrr !== null && parsedPriceIrr >= 0;
  const hasPriceUsd = (parsedPriceUsd !== null && parsedPriceUsd >= 0) || hasPriceIrr;

  const priceIrr = Math.max(0, hasPriceIrr ? Math.round(parsedPriceIrr!) : 1650000);
  const priceUsd = Math.max(
    0,
    parsedPriceUsd !== null && parsedPriceUsd >= 0
      ? Math.round(parsedPriceUsd)
      : Math.round(priceIrr / TOMAN_PER_USD_CENT)
  );

  const rawDiscountStr = pickField(rawRecord, [
    'discountPercent',
    'discount_percent',
    'discount',
    'تخفیف',
    'درصدتخفیف',
  ]).replace(/[%٪]/g, '');
  const parsedDiscount = parseCsvNumber(rawDiscountStr);
  const hasDiscountPercent = parsedDiscount !== null && parsedDiscount >= 0;
  const discountPercent = hasDiscountPercent
    ? Math.min(95, Math.max(0, Math.round(parsedDiscount!)))
    : 0;

  const rawStockStr = pickField(rawRecord, ['stock', 'موجودی', 'تعداد']);
  const parsedStock = parseCsvNumber(rawStockStr);
  const hasStock = parsedStock !== null && parsedStock >= 0;
  const stock = hasStock ? Math.round(parsedStock!) : 20;

  const availStr = pickField(rawRecord, ['isAvailable', 'is_available', 'available', 'موجود', 'فعال']).toLowerCase();
  const hasIsAvailable = availStr.length > 0;
  const statusStr = pickField(rawRecord, ['status', 'وضعیت']).toLowerCase();

  // Product Features & clinical specifications columns
  const rawSkinSuitability = pickField(rawRecord, [
    'skinSuitability',
    'skin_suitability',
    'skinTypes',
    'suitableFor',
    'نوعپوست',
    'پوستمناسب',
    'مناسبپوست',
  ]);
  const parsedSkinSuitability = parseCommaList(rawSkinSuitability).map((s) => s.toLowerCase());
  const hasSkinSuitability = parsedSkinSuitability.length > 0;

  const rawIntendedConcerns = pickField(rawRecord, [
    'intendedConcerns',
    'intended_concerns',
    'benefits',
    'features',
    'keyBenefits',
    'ویژگیها',
    'ویژگیهایمحصول',
    'عملکرد',
    'مزایا',
    'کاربرد',
  ]);
  const parsedIntendedConcerns = parseCommaList(rawIntendedConcerns).map((s) => s.toLowerCase());
  const hasIntendedConcerns = parsedIntendedConcerns.length > 0;

  const quantityFa = pickField(rawRecord, [
    'quantityFa',
    'quantity_fa',
    'doseFa',
    'مقدارمصرف',
    'مقدارمصرففارسی',
    'دوزمصرف',
  ]);
  const quantityEn = pickField(rawRecord, [
    'quantityEn',
    'quantity_en',
    'doseEn',
    'dosage',
    'مقدارمصرفانگلیسی',
  ]);
  const hasQuantity = Boolean(quantityFa || quantityEn);

  const frequency = pickField(rawRecord, [
    'frequency',
    'usageSchedule',
    'schedule',
    'تناوبمصرف',
    'زمانمصرف',
    'تکرارمصرف',
  ]).toLowerCase();
  const hasFrequency = Boolean(frequency);

  const rawWaitStr = pickField(rawRecord, [
    'waitingSeconds',
    'waiting_seconds',
    'waitSeconds',
    'زمانمکث',
    'مکثجذب',
  ]);
  const parsedWait = parseCsvNumber(rawWaitStr);
  const hasWaitingSeconds = parsedWait !== null && parsedWait >= 0;

  const rawSizeMlStr = pickField(rawRecord, [
    'sizeMl',
    'size_ml',
    'volume',
    'size',
    'حجم',
    'اندازه',
  ]);
  const parsedSizeMl = parseCsvNumber(rawSizeMlStr);
  const hasSizeMl = parsedSizeMl !== null && parsedSizeMl > 0;

  const warningsFa = pickField(rawRecord, ['warningsFa', 'warnings_fa', 'warnings', 'هشدار', 'هشدارها']);
  const warningsEn = pickField(rawRecord, ['warningsEn', 'warnings_en', 'هشدارانگلیسی']);
  const hasWarnings = Boolean(warningsFa || warningsEn);

  const rawContraindications = pickField(rawRecord, [
    'contraindicatedFlags',
    'contraindicated_flags',
    'safetyFlags',
    'contraindications',
    'محدودیتایمنی',
    'ممنوعیت',
  ]);
  const parsedContraindications = parseCommaList(rawContraindications).map((s) => {
    const lower = s.toLowerCase();
    if (lower === 'pregnancy_unsafe') return 'pregnancy';
    if (lower === 'breastfeeding_unsafe') return 'breastfeeding';
    return lower;
  });
  const hasContraindications = rawContraindications.length > 0;

  const rawFullInci = pickField(rawRecord, [
    'fullIngredients',
    'full_ingredients',
    'ingredients',
    'inci',
    'ترکیبات',
    'ترکیباتکامل',
  ]);
  const parsedFullIngredients = parseCommaList(rawFullInci);
  const hasFullIngredients = parsedFullIngredients.length > 0;

  const rawActives = pickField(rawRecord, [
    'activeIngredients',
    'active_ingredients',
    'actives',
    'ترکیباتموثر',
    'موادموثر',
  ]);
  const parsedActiveIngredients = parseActiveIngredientsText(rawActives);
  const hasActiveIngredients = parsedActiveIngredients.length > 0;

  return {
    sku: finalSku,
    nameEn: finalNameEn,
    nameFa: finalNameFa,
    shortDescEn: (shortDescEn || finalNameEn).slice(0, 1000),
    shortDescFa: (shortDescFa || finalNameFa).slice(0, 1000),
    longDescEn: (longDescEn || shortDescEn || applicationMethodEn).slice(0, 6000),
    longDescFa: (longDescFa || shortDescFa || applicationMethodFa).slice(0, 6000),
    originCountry,
    applicationMethodEn,
    applicationMethodFa,
    brand: (pickField(rawRecord, ['brand', 'برند']) || 'cafebioty Lab').slice(0, 120),
    category,
    imageUrl: sanitizeImportedImageUrl(
      pickField(rawRecord, ['imageUrl', 'image_url', 'imagelink', 'image', 'تصویر', 'لینکعکس', 'عکس'])
    ),
    priceUsd,
    priceIrr,
    discountPercent,
    stock,
    isAvailable: stock > 0 && availStr !== 'false' && availStr !== '0' && availStr !== 'خیر' && availStr !== 'no',
    status: statusStr === 'draft' || statusStr === 'archived' ? statusStr : 'active',
    skinSuitability: hasSkinSuitability ? parsedSkinSuitability : ['normal', 'combination'],
    intendedConcerns: hasIntendedConcerns ? parsedIntendedConcerns : ['dryness'],
    quantityFa: quantityFa || 'به اندازه یک نخود',
    quantityEn: quantityEn || 'Pea size',
    frequency: frequency || 'daily_am_pm',
    waitingSeconds: hasWaitingSeconds ? Math.min(1800, Math.round(parsedWait!)) : 0,
    ...(hasSizeMl ? { sizeMl: Math.min(10000, Math.round(parsedSizeMl!)) } : {}),
    warningsFa: warningsFa || 'فقط برای مصرف خارجی.',
    warningsEn: warningsEn || 'For external cosmetic use only.',
    contraindicatedFlags: parsedContraindications,
    ...(hasFullIngredients ? { fullIngredients: parsedFullIngredients } : {}),
    ...(hasActiveIngredients ? { activeIngredients: parsedActiveIngredients } : {}),
    hasPriceUsd,
    hasPriceIrr,
    hasDiscountPercent,
    hasStock,
    hasIsAvailable,
    hasSkinSuitability,
    hasIntendedConcerns,
    hasFrequency,
    hasQuantity,
    hasWarnings,
    hasContraindications,
    hasWaitingSeconds,
    hasFullIngredients,
    hasActiveIngredients,
    hasSizeMl,
  };
}

async function parseSpreadsheetFile(file: File): Promise<BulkImportProductItem[]> {
  const XLSX = await import('xlsx');
  const isCsv = file.name.toLowerCase().endsWith('.csv') || file.type.includes('csv');
  let workbook: import('xlsx').WorkBook;
  if (isCsv) {
    const text = (await file.text()).replace(/^\uFEFF/, '');
    workbook = XLSX.read(text, { type: 'string', codepage: 65001 });
  } else {
    const buf = await file.arrayBuffer();
    workbook = XLSX.read(buf, { type: 'array' });
  }
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) return [];
  const worksheet = workbook.Sheets[firstSheet];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });
  const normalized = jsonRows
    .map((row, idx) => normalizeImportedRow(row, idx))
    .filter((r): r is BulkImportProductItem => Boolean(r));

  const deduped = new Map<string, BulkImportProductItem>();
  for (const row of normalized) {
    deduped.set(row.sku, row);
  }
  return Array.from(deduped.values());
}

const TEMPLATE_SAMPLE_ROWS: Array<Record<string, unknown>> = [
  {
    sku: 'CB-IMP-101',
    nameFa: 'اسنس آرامش‌بخش سیکا',
    nameEn: 'Cica Soothing Essence',
    shortDescFa: 'اسنس سبک سنتلا برای کاهش قرمزی و آبرسانی فوری پوست حساس.',
    shortDescEn: 'Lightweight Centella essence calming redness and restoring bounce.',
    longDescFa: 'حاوی مادکاسوزاید خالص و پانتنول برای بازسازی سد دفاعی پوست، کاهش التهاب و افزایش جذب سرم‌های بعدی.',
    longDescEn: 'Formulated with high-purity Madecassoside and Panthenol to strengthen weakened barriers and prepare skin for serums.',
    originCountry: 'KR',
    applicationMethodFa: 'صبح و شب ۳ تا ۴ قطره را پس از شستشو با کف دست روی پوست ضربه بزنید.',
    applicationMethodEn: 'Pat 3–4 drops onto clean skin morning and evening before serum.',
    brand: 'cafebioty Lab',
    category: 'toners',
    imageUrl: '/src/assets/images/product_cleanser_silk_1796660037992.jpg',
    priceIrr: 1650000,
    discountPercent: 0,
    stock: 30,
    isAvailable: true,
    status: 'active',
    skinSuitability: 'sensitive, dry, normal, combination',
    intendedConcerns: 'redness, hydration, barrier, sensitivity',
    sizeMl: 150,
    quantityFa: '۳ تا ۴ قطره',
    quantityEn: '3-4 drops',
    frequency: 'daily_am_pm',
    waitingSeconds: 30,
    contraindicatedFlags: '',
    warningsFa: 'فقط برای مصرف خارجی.',
    warningsEn: 'For external cosmetic use only.',
    fullIngredients: 'Aqua, Centella Asiatica Extract, Panthenol, Madecassoside, Glycerin',
  },
  {
    sku: 'CB-IMP-102',
    nameFa: 'تونیک تراکم مو پپتید',
    nameEn: 'Peptide Hair Density Tonic',
    shortDescFa: 'تونیک تقویت ریشه و افزایش ضخامت تار مو با پپتید و بیوتین بدون چربی.',
    shortDescEn: 'Follicle-energizing peptide & biotin scalp spray without grease.',
    longDescFa: 'کمپلکس تخصصی پپتید و کافئین برای تغذیه فولیکول‌های مو، کاهش ریزش و تقویت تراکم کف سر بدون ایجاد سنگینی.',
    longDescEn: 'Concentrated peptide scalp care complex formulated to nourish roots, lower shedding, and boost volume.',
    originCountry: 'FR',
    applicationMethodFa: 'شب‌ها روی کف سر تمیز اسپری کرده و به‌آرامی ماساژ دهید؛ نیاز به آبکشی ندارد.',
    applicationMethodEn: 'Part clean scalp and spray nightly; massage gently without rinsing.',
    brand: 'cafebioty Hair Lab',
    category: 'hair_serums',
    imageUrl: '/src/assets/images/product_hair_serum_1796666246205.jpg',
    priceIrr: 2180000,
    discountPercent: 10,
    stock: 18,
    isAvailable: true,
    status: 'active',
    skinSuitability: 'all',
    intendedConcerns: 'hair_thinning, scalp_dryness, hair_damage',
    sizeMl: 60,
    quantityFa: '۱ قطره چکان کامل روی کف سر',
    quantityEn: '1 full dropper along scalp',
    frequency: 'daily_pm',
    waitingSeconds: 0,
    contraindicatedFlags: '',
    warningsFa: 'از تماس مستقیم با چشم خودداری کنید.',
    warningsEn: 'Avoid direct eye contact.',
    fullIngredients: 'Aqua, Biotinoyl Tripeptide-1, Caffeine, Panthenol, Niacinamide',
  },
];

function sanitizeStorefrontPayload(
  rawHighlights: StorefrontHighlightItem[],
  rawConfig: StorefrontFilterConfig
): StorefrontConfigPayload {
  const safeHighlights = (rawHighlights.length > 0 ? rawHighlights : DEFAULT_STOREFRONT_HIGHLIGHTS).map(
    (h, idx) => ({
      id: (h.id || `hl-${idx + 1}`).trim(),
      filterKind: h.filterKind || 'category',
      filterValue: (h.filterValue || h.id || 'all').trim(),
      labelEn: (h.labelEn || h.labelFa || `Highlight ${idx + 1}`).trim(),
      labelFa: (h.labelFa || h.labelEn || `هایلایت ${idx + 1}`).trim(),
      imageUrl: (h.imageUrl || DEFAULT_PRODUCT_IMAGE).trim(),
      enabled: Boolean(h.enabled),
    })
  );

  const normalized = normalizeStorefrontFilterConfig(rawConfig);

  const cleanSkinTypeOptions = (normalized.skinTypeOptions || []).map((s) => ({
    id: s.id.trim(),
    labelEn: (s.labelEn || s.labelFa || s.id).trim(),
    labelFa: (s.labelFa || s.labelEn || s.id).trim(),
    iconKey: s.iconKey || 'sparkles',
    enabled: Boolean(s.enabled),
  }));

  const cleanConcernOptions = (normalized.concernOptions || []).map((c) => ({
    id: c.id.trim(),
    matchKeys: (c.matchKeys || []).map((k) => k.trim()).filter(Boolean).length
      ? (c.matchKeys || []).map((k) => k.trim()).filter(Boolean)
      : [c.id.trim()],
    labelEn: (c.labelEn || c.labelFa || c.id).trim(),
    labelFa: (c.labelFa || c.labelEn || c.id).trim(),
    enabled: Boolean(c.enabled),
  }));

  const cleanActiveOptions = (normalized.activeOptions || []).map((a) => ({
    id: a.id.trim(),
    keywords: (a.keywords || []).map((k) => k.trim()).filter(Boolean).length
      ? (a.keywords || []).map((k) => k.trim()).filter(Boolean)
      : [a.id.trim()],
    labelEn: (a.labelEn || a.labelFa || a.id).trim(),
    labelFa: (a.labelFa || a.labelEn || a.id).trim(),
    enabled: Boolean(a.enabled),
  }));

  const cleanBrandOptions = (normalized.brandOptions || [])
    .filter((b) => b.id.trim().length > 0)
    .map((b) => ({
      id: b.id.trim(),
      labelEn: (b.labelEn || b.labelFa || b.id).trim(),
      labelFa: (b.labelFa || b.labelEn || b.id).trim(),
      enabled: Boolean(b.enabled),
    }));

  const cleanCategoryOptions = (normalized.categoryOptions || [])
    .filter((c) => c.id.trim().length > 0)
    .map((c) => ({
      id: c.id.trim(),
      labelEn: (c.labelEn || c.labelFa || c.id).trim(),
      labelFa: (c.labelFa || c.labelEn || c.id).trim(),
    }));

  return {
    highlights: safeHighlights,
    filterConfig: {
      ...normalized,
      skinTypeOptions: cleanSkinTypeOptions,
      concernOptions: cleanConcernOptions,
      activeOptions: cleanActiveOptions,
      brandOptions: cleanBrandOptions,
      categoryOptions: cleanCategoryOptions,
      enabledSkinTypes: cleanSkinTypeOptions.filter((s) => s.enabled).map((s) => s.id),
      enabledConcerns: cleanConcernOptions.filter((c) => c.enabled).map((c) => c.id),
      enabledActives: cleanActiveOptions.filter((a) => a.enabled).map((a) => a.id),
      hiddenBrands: Array.from(new Set((normalized.hiddenBrands || []).map((s) => s.trim()).filter(Boolean))),
      hiddenCountries: Array.from(
        new Set((normalized.hiddenCountries || []).map((s) => s.trim()).filter(Boolean))
      ),
    },
  };
}

function localizeGateError(msg: string, lang: string): string {
  if (lang !== 'fa') return msg;
  const lower = msg.toLowerCase();
  if (
    lower.includes('invalid phone number') ||
    lower.includes('at least 7 digits') ||
    lower.includes('valid username') ||
    lower.includes('min 3 chars') ||
    lower.includes('min 4 characters')
  ) {
    return 'نام کاربری یا شماره تماس (حداقل ۳ کاراکتر) و رمز عبور (حداقل ۴ کاراکتر) معتبر وارد کنید.';
  }
  if (lower.includes('incorrect')) {
    return 'نام کاربری / شماره تماس یا رمز مدیریت نادرست است.';
  }
  if (lower.includes('too many login attempts')) {
    return 'تعداد تلاش‌های ناموفق زیاد است. لطفاً چند دقیقه صبر کنید.';
  }
  if (lower.includes('already configured')) {
    return 'نام کاربری و رمز مدیریت قبلاً ثبت شده‌اند؛ از بخش ورود استفاده کنید.';
  }
  if (lower.includes('not been configured')) {
    return 'هنوز نام کاربری و رمز مدیریت تنظیم نشده است.';
  }
  if (lower.includes('environment')) {
    return 'نام کاربری و رمز مدیریت از طریق تنظیمات سرور قفل شده‌اند.';
  }
  return msg;
}

export const AdminConsole: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { isAuthenticated, authUid, dbUser, language, showToast } = useApp();
  const queryClient = useQueryClient();

  const [hasAdminToken, setHasAdminToken] = useState<boolean>(() => Boolean(getAdminSessionToken()));
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [gateError, setGateError] = useState<string | null>(null);
  const [activeTab, setActiveTabState] = useState<AdminTab>(() => {
    try {
      const saved = sessionStorage.getItem('beautyt_admin_tab') as AdminTab | null;
      if (saved && ['orders', 'products', 'promos', 'storefront', 'content', 'users', 'settings'].includes(saved)) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'orders';
  });
  const setActiveTab = (tab: AdminTab) => {
    setActiveTabState(tab);
    try {
      sessionStorage.setItem('beautyt_admin_tab', tab);
    } catch {
      // ignore
    }
  };

  const spreadsheetInputRef = useRef<HTMLInputElement | null>(null);
  const newProdImageInputRef = useRef<HTMLInputElement | null>(null);
  const editProdImageInputRef = useRef<HTMLInputElement | null>(null);

  // Orders filter & postal label state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [paidOnlyFilter, setPaidOnlyFilter] = useState(false);
  const [printableOrder, setPrintableOrder] = useState<AdminOrderRow | null>(null);
  const [senderDraft, setSenderDraft] = useState<AdminSenderInfo>(DEFAULT_ADMIN_SENDER_INFO);
  const [senderPanelOpen, setSenderPanelOpen] = useState(false);

  // Products filters & form
  const [productSearch, setProductSearch] = useState('');
  const [productStatusFilter, setProductStatusFilter] = useState<'all' | 'active' | 'draft' | 'archived'>('all');
  const [productCategoryFilter, setProductCategoryFilter] = useState('all');
  const [priceSyncAuto, setPriceSyncAuto] = useState(true);
  const [showAddProductAdvanced, setShowAddProductAdvanced] = useState(false);

  const [newProd, setNewProd] = useState({
    sku: '',
    nameEn: '',
    nameFa: '',
    shortDescEn: '',
    shortDescFa: '',
    longDescEn: '',
    longDescFa: '',
    applicationMethodEn: '',
    applicationMethodFa: '',
    quantityEn: 'Pea size',
    quantityFa: 'به اندازه یک نخود',
    warningsEn: 'For external cosmetic use only.',
    warningsFa: 'فقط برای مصرف خارجی.',
    waitingSeconds: 0,
    originCountry: 'KR',
    brand: 'cafebioty Lab',
    category: 'serums',
    imageUrl: DEFAULT_PRODUCT_IMAGE,
    priceUsd: 2900,
    priceIrr: 1980000,
    discountPercent: 0,
    stock: 20,
    isAvailable: true,
    skinSuitability: ['normal', 'combination'] as string[],
    intendedConcerns: ['dryness'] as string[],
    contraindicatedFlags: [] as string[],
    activeIngredientsText: 'Panthenol 2%',
    fullIngredientsText: 'Aqua, Glycerin, Panthenol',
  });

  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [bulkTargetScope, setBulkTargetScope] = useState<'selected' | 'filtered'>('selected');
  const [bulkEditTab, setBulkEditTab] = useState<'stock' | 'price' | 'discount' | 'meta'>('stock');
  const [bulkStockMode, setBulkStockMode] = useState<'add' | 'subtract' | 'set'>('add');
  const [bulkStockAmount, setBulkStockAmount] = useState<number>(10);
  const [bulkAutoEnableStock, setBulkAutoEnableStock] = useState<boolean>(true);
  const [bulkPriceMode, setBulkPriceMode] = useState<
    'percent_increase' | 'percent_decrease' | 'add_irr' | 'subtract_irr' | 'set_irr'
  >('percent_increase');
  const [bulkPriceValue, setBulkPriceValue] = useState<number>(10);
  const [bulkRoundThousand, setBulkRoundThousand] = useState<boolean>(true);
  const [bulkDiscountInput, setBulkDiscountInput] = useState<number>(20);
  const [bulkCategoryDraft, setBulkCategoryDraft] = useState<string>('serum');
  const [bulkBrandDraft, setBulkBrandDraft] = useState<string>('');
  const [bulkCountryDraft, setBulkCountryDraft] = useState<string>('KR');
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState<null | { mode: 'selected' | 'all' }>(
    null
  );
  const [confirmDeleteSingleId, setConfirmDeleteSingleId] = useState<number | null>(null);
  const [rowDiscountDraft, setRowDiscountDraft] = useState<Record<number, number>>({});

  const [editingProd, setEditingProd] = useState<AdminProductRow | null>(null);
  const [editingActivesText, setEditingActivesText] = useState('');
  const [editingFullInciText, setEditingFullInciText] = useState('');
  const [importPreviewRows, setImportPreviewRows] = useState<BulkImportProductItem[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Storefront config editor state
  const [highlightsDraft, setHighlightsDraft] = useState<StorefrontHighlightItem[]>(
    DEFAULT_STOREFRONT_HIGHLIGHTS
  );
  const [filterConfigDraft, setFilterConfigDraft] = useState<StorefrontFilterConfig>(
    normalizeStorefrontFilterConfig(DEFAULT_STOREFRONT_FILTER_CONFIG)
  );
  const [varEditorTab, setVarEditorTab] = useState<
    'brands' | 'skinTypes' | 'concerns' | 'actives' | 'countries_cats'
  >('brands');
  const [newBrandForm, setNewBrandForm] = useState({ id: '', labelFa: '', labelEn: '' });
  const [newSkinTypeForm, setNewSkinTypeForm] = useState<{
    id: string;
    labelFa: string;
    labelEn: string;
    iconKey: SkinTypeIconKey;
  }>({ id: '', labelFa: '', labelEn: '', iconKey: 'sparkles' });
  const [newConcernForm, setNewConcernForm] = useState({
    id: '',
    labelFa: '',
    labelEn: '',
    matchKeys: '',
  });
  const [newActiveForm, setNewActiveForm] = useState({
    id: '',
    labelFa: '',
    labelEn: '',
    keywords: '',
  });
  const [newCategoryForm, setNewCategoryForm] = useState({
    id: '',
    labelFa: '',
    labelEn: '',
    addHighlight: true,
    imageUrl: DEFAULT_PRODUCT_IMAGE,
  });
  const [inlineQuickCategoryOpen, setInlineQuickCategoryOpen] = useState(false);
  const [inlineQuickCatFa, setInlineQuickCatFa] = useState('');
  const [inlineQuickCatEn, setInlineQuickCatEn] = useState('');
  const [newHighlightForm, setNewHighlightForm] = useState<{
    filterKind: HighlightFilterKind;
    filterValue: string;
    labelFa: string;
    labelEn: string;
    imageUrl: string;
  }>({
    filterKind: 'category',
    filterValue: 'serums',
    labelFa: '',
    labelEn: '',
    imageUrl: DEFAULT_PRODUCT_IMAGE,
  });

  // Content & Science state
  const [contentSubTab, setContentSubTab] = useState<'science' | 'reviews' | 'topics'>('science');
  const [editingScience, setEditingScience] = useState<AdminScienceRow | null>(null);
  const [newScience, setNewScience] = useState({
    slug: '',
    nameFa: '',
    nameEn: '',
    category: 'Barrier & Soothing',
    evidenceLevel: 'strong' as 'strong' | 'moderate' | 'emerging',
    knownConcentrations: '2% – 5%',
    suitableConcernsText: 'dryness, redness',
    contraindicationsText: '',
    interactionsText: '',
    safetyNotesFa: '',
    safetyNotesEn: '',
    pregnancySafe: true,
  });

  // Users search & wallet adjust modal/inline
  const [userSearch, setUserSearch] = useState('');
  const [walletDraftByUser, setWalletDraftByUser] = useState<Record<number, string>>({});
  const [walletReasonByUser, setWalletReasonByUser] = useState<Record<number, string>>({});

  // Promo Codes & Shipping Manager state
  const emptyPromoForm = {
    code: '',
    titleFa: '',
    titleEn: '',
    discountType: 'percent' as 'percent' | 'fixed_irr' | 'free_shipping',
    discountPercent: 15,
    discountAmountIrr: 200000,
    maxDiscountIrr: '',
    freeShipping: false,
    scope: 'all' as 'all' | 'selected',
    productIds: [] as number[],
    minOrderIrr: 0,
    maxOrderIrr: '',
    usageLimit: '',
    perUserLimit: '1',
    firstOrderOnly: false,
    startsAt: '',
    expiresAt: '',
    isActive: true,
  };
  const [promoForm, setPromoForm] = useState(emptyPromoForm);
  const [editingPromoId, setEditingPromoId] = useState<number | null>(null);
  const [promoProductSearch, setPromoProductSearch] = useState('');
  const [promoListFilter, setPromoListFilter] = useState<'all' | 'active' | 'inactive' | 'expired'>('all');
  const [promoListSearch, setPromoListSearch] = useState('');
  const [confirmDeletePromoId, setConfirmDeletePromoId] = useState<number | null>(null);

  const {
    data: accessStatus,
    isLoading: accessStatusLoading,
    refetch: refetchAccessStatus,
  } = useQuery<AdminAccessStatus>({
    queryKey: ['admin-access-status', authUid],
    queryFn: () => apiFetch<AdminAccessStatus>('/api/admin/access/status'),
    enabled: Boolean(isAuthenticated),
  });

  const isUnlocked = Boolean(accessStatus?.unlocked || hasAdminToken);

  const { data: serverStorefrontConfig } = useQuery<StorefrontConfigPayload>({
    queryKey: ['storefront-config'],
    queryFn: () => apiFetch<StorefrontConfigPayload>('/api/storefront-config'),
    enabled: Boolean(isAuthenticated && isUnlocked),
  });

  useEffect(() => {
    if (serverStorefrontConfig) {
      setHighlightsDraft(serverStorefrontConfig.highlights || DEFAULT_STOREFRONT_HIGHLIGHTS);
      setFilterConfigDraft(normalizeStorefrontFilterConfig(serverStorefrontConfig.filterConfig));
    }
  }, [serverStorefrontConfig]);

  const {
    data,
    isLoading,
    error,
    refetch: refetchOverview,
  } = useQuery<AdminOverview>({
    queryKey: ['admin-overview', authUid, isUnlocked],
    queryFn: () => apiFetch<AdminOverview>('/api/admin/overview'),
    enabled: Boolean(isAuthenticated && isUnlocked),
    retry: false,
  });

  useEffect(() => {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      setAdminSessionToken(null);
      setHasAdminToken(false);
      queryClient.setQueryData<AdminAccessStatus | undefined>(
        ['admin-access-status', authUid],
        (prev) => (prev ? { ...prev, unlocked: false } : prev)
      );
    }
  }, [error, authUid, queryClient]);

  useEffect(() => {
    if (data?.senderInfo) {
      setSenderDraft(normalizeAdminSenderInfo(data.senderInfo));
    }
  }, [data?.senderInfo]);

  useEffect(() => {
    if (!editingProd && !editingScience) return;
    return acquireScrollLock();
  }, [editingProd, editingScience]);

  const verifyAdminMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ adminToken: string; source: 'env' | 'db' }>('/api/admin/access/verify', {
        method: 'POST',
        body: JSON.stringify({
          phone: toEnglishDigits(adminPhone).trim(),
          passcode: toEnglishDigits(adminPasscode).trim(),
        }),
      }),
    onSuccess: (res) => {
      setGateError(null);
      setAdminPasscode('');
      setAdminSessionToken(res.adminToken);
      setHasAdminToken(true);
      queryClient.setQueryData<AdminAccessStatus>(['admin-access-status', authUid], {
        configured: true,
        source: res.source,
        unlocked: true,
      });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      showToast(language === 'fa' ? 'به پنل مدیریت خوش آمدید' : 'Admin console unlocked');
    },
    onError: (err: Error) => {
      if (err instanceof ApiError && err.status === 404) {
        void refetchAccessStatus();
      }
      setGateError(localizeGateError(err.message, language));
    },
  });

  const claimAdminMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ adminToken: string; source: 'db' }>('/api/admin/access/claim', {
        method: 'POST',
        body: JSON.stringify({
          phone: toEnglishDigits(adminPhone).trim(),
          passcode: toEnglishDigits(adminPasscode).trim(),
        }),
      }),
    onSuccess: (res) => {
      setGateError(null);
      setAdminPasscode('');
      setConfirmPasscode('');
      setAdminSessionToken(res.adminToken);
      setHasAdminToken(true);
      queryClient.setQueryData<AdminAccessStatus>(['admin-access-status', authUid], {
        configured: true,
        source: res.source,
        unlocked: true,
      });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      showToast(
        language === 'fa'
          ? 'نام کاربری و رمز مدیریت ثبت و پنل فعال شد'
          : 'Admin username & passcode configured'
      );
    },
    onError: (err: Error) => {
      if (err instanceof ApiError && err.status === 409) {
        void refetchAccessStatus();
      }
      setGateError(localizeGateError(err.message, language));
    },
  });

  const rotateCredentialsMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ updated: boolean; adminToken: string }>('/api/admin/access/credentials', {
        method: 'PATCH',
        body: JSON.stringify({
          phone: toEnglishDigits(adminPhone).trim(),
          passcode: toEnglishDigits(adminPasscode).trim(),
        }),
      }),
    onSuccess: (res) => {
      setAdminSessionToken(res.adminToken);
      setAdminPasscode('');
      showToast(
        language === 'fa'
          ? 'نام کاربری و رمز مدیریت به‌روزرسانی شد'
          : 'Admin username & passcode updated'
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const [liveIntegrations, setLiveIntegrations] =
    useState<AdminLiveIntegrationsResult | null>(null);

  const testIntegrationsMutation = useMutation({
    mutationFn: () =>
      apiFetch<AdminLiveIntegrationsResult>('/api/admin/integrations/test', {
        method: 'POST',
      }),
    onSuccess: (res) => {
      setLiveIntegrations(res);
      showToast(
        language === 'fa'
          ? 'بررسی زنده تمام اتصالات خارجی انجام شد'
          : 'Live external integrations check completed'
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const saveCategoriesMutation = useMutation({
    mutationFn: (vars: {
      categoryOptions: StorefrontCategoryOption[];
      highlights?: StorefrontHighlightItem[];
      showCategoryPills?: boolean;
      toastFa: string;
      toastEn: string;
    }) => {
      const mergedConfig = normalizeStorefrontFilterConfig({
        ...filterConfigDraft,
        categoryOptions: vars.categoryOptions,
        showCategoryPills:
          vars.showCategoryPills !== undefined
            ? vars.showCategoryPills
            : filterConfigDraft.showCategoryPills,
      });
      const sanitized = sanitizeStorefrontPayload(vars.highlights ?? highlightsDraft, mergedConfig);
      return apiFetch<StorefrontConfigPayload>('/api/admin/storefront-config', {
        method: 'PUT',
        body: JSON.stringify(sanitized),
      });
    },
    onSuccess: (saved, vars) => {
      setHighlightsDraft(saved.highlights);
      setFilterConfigDraft(normalizeStorefrontFilterConfig(saved.filterConfig));
      queryClient.invalidateQueries({ queryKey: ['storefront-config'] });
      showToast(language === 'fa' ? vars.toastFa : vars.toastEn);
    },
    onError: (err: Error) => showToast(err.message),
  });

  const lockAdminPanel = () => {
    setAdminSessionToken(null);
    setHasAdminToken(false);
    setAdminPasscode('');
    queryClient.setQueryData<AdminAccessStatus | undefined>(
      ['admin-access-status', authUid],
      (prev) => (prev ? { ...prev, unlocked: false } : prev)
    );
    queryClient.removeQueries({ queryKey: ['admin-overview'] });
    void apiFetch('/api/admin/access/logout', { method: 'POST' }).catch(() => {});
    showToast(language === 'fa' ? 'پنل مدیریت قفل شد' : 'Admin panel locked');
  };

  const readAndPrepareImage = async (
    file: File
  ): Promise<{ base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }> => {
    const allowedDirect =
      file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp';
    if (allowedDirect && file.size <= 1.2 * 1024 * 1024) {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Failed to read image file'));
        reader.readAsDataURL(file);
      });
      return {
        base64,
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
      };
    }

    // Resize/compress large or exotic phone photos cleanly in-browser
    try {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Image decode failed'));
          el.src = objectUrl;
        });
        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('No 2d canvas context');
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outMime, 0.86);
        const commaIdx = dataUrl.indexOf(',');
        return {
          base64: commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl,
          mimeType: outMime,
        };
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Failed to read image file'));
        reader.readAsDataURL(file);
      });
      const mimeType: 'image/jpeg' | 'image/png' | 'image/webp' =
        file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';
      return { base64, mimeType };
    }
  };

  const uploadProductImageFile = async (
    file: File,
    onDone: (url: string) => void,
    customToast?: { fa: string; en: string }
  ) => {
    setUploadingImage(true);
    try {
      const { base64, mimeType } = await readAndPrepareImage(file);
      const res = await apiFetch<{ imageUrl: string }>('/api/admin/upload-image', {
        method: 'POST',
        body: JSON.stringify({ base64Data: base64, mimeType }),
      });
      onDone(res.imageUrl);
      if (customToast) {
        showToast(language === 'fa' ? customToast.fa : customToast.en);
      } else {
        showToast(language === 'fa' ? 'تصویر محصول آپلود شد' : 'Product image uploaded');
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        showToast(
          language === 'fa'
            ? 'نشست مدیریت منقضی شده؛ لطفاً دوباره رمز مدیریت را وارد کنید.'
            : 'Admin session expired; please re-enter passcode.'
        );
      } else {
        showToast(err instanceof Error ? err.message : 'Image upload failed');
      }
    } finally {
      setUploadingImage(false);
    }
  };

  const persistHighlightImage = (highlightId: string, imageUrl: string) => {
    const nextHighlights = highlightsDraft.map((h) =>
      h.id === highlightId ? { ...h, imageUrl } : h
    );
    setHighlightsDraft(nextHighlights);
    saveCategoriesMutation.mutate({
      categoryOptions: allCategoryOptions,
      highlights: nextHighlights,
      toastFa: 'عکس هایلایت دسته‌بندی ذخیره شد',
      toastEn: 'Highlight image saved',
    });
  };

  const persistCategoryHighlightImage = (cat: StorefrontCategoryOption, imageUrl: string) => {
    const existingIdx = highlightsDraft.findIndex(
      (h) => h.filterKind === 'category' && h.filterValue === cat.id
    );
    const nextHighlights =
      existingIdx >= 0
        ? highlightsDraft.map((h, i) => (i === existingIdx ? { ...h, imageUrl } : h))
        : [
            ...highlightsDraft,
            {
              id: `hl-cat-${cat.id}`,
              filterKind: 'category' as HighlightFilterKind,
              filterValue: cat.id,
              labelFa: cat.labelFa || cat.id,
              labelEn: cat.labelEn || cat.labelFa || cat.id,
              imageUrl,
              enabled: true,
            },
          ];
    setHighlightsDraft(nextHighlights);
    saveCategoriesMutation.mutate({
      categoryOptions: allCategoryOptions,
      highlights: nextHighlights,
      toastFa: 'عکس هایلایت دسته‌بندی ذخیره شد',
      toastEn: 'Category highlight image saved',
    });
  };

  const createProd = useMutation({
    mutationFn: () => {
      const safeNameEn = (newProd.nameEn || newProd.nameFa).trim();
      const safeNameFa = (newProd.nameFa || newProd.nameEn).trim();
      const autoSku =
        newProd.sku.trim() ||
        `CB-${Date.now().toString(36).slice(-4).toUpperCase()}${Math.floor(10 + Math.random() * 89)}`;
      const parsedActives = parseActiveIngredientsText(newProd.activeIngredientsText);
      const parsedFull = parseCommaList(newProd.fullIngredientsText);
      const cleanStock = Math.max(0, Math.round(newProd.stock || 0));
      const cleanPriceIrr = Math.max(0, Math.round(newProd.priceIrr || 0));
      const cleanPriceUsd = Math.max(0, Math.round(newProd.priceUsd || 0));
      return apiFetch('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          sku: autoSku,
          nameEn: safeNameEn,
          nameFa: safeNameFa,
          shortDescEn: newProd.shortDescEn.trim(),
          shortDescFa: newProd.shortDescFa.trim(),
          longDescEn: newProd.longDescEn.trim(),
          longDescFa: newProd.longDescFa.trim(),
          originCountry: normalizeCountryCode(newProd.originCountry),
          brand: newProd.brand.trim() || 'cafebioty Lab',
          category: newProd.category,
          imageUrl: newProd.imageUrl.trim() || DEFAULT_PRODUCT_IMAGE,
          priceUsd: cleanPriceUsd,
          priceIrr: cleanPriceIrr,
          discountPercent: Math.min(95, Math.max(0, Math.round(newProd.discountPercent || 0))),
          stock: cleanStock,
          isAvailable: cleanStock > 0 && newProd.isAvailable,
          status: 'active',
          skinSuitability: newProd.skinSuitability.length ? newProd.skinSuitability : ['normal'],
          intendedConcerns: newProd.intendedConcerns.length ? newProd.intendedConcerns : ['dryness'],
          contraindicatedFlags: newProd.contraindicatedFlags,
          activeIngredients: parsedActives.length ? parsedActives : undefined,
          fullIngredients: parsedFull.length ? parsedFull : undefined,
          waitingSeconds: Math.max(0, Math.round(newProd.waitingSeconds || 0)),
          applicationMethodEn: newProd.applicationMethodEn.trim() || 'Apply gently as directed.',
          applicationMethodFa:
            newProd.applicationMethodFa.trim() || 'طبق دستور روی پوست یا موی تمیز استفاده شود.',
          quantityEn: newProd.quantityEn.trim() || 'Pea size',
          quantityFa: newProd.quantityFa.trim() || 'به اندازه یک نخود',
          warningsEn: newProd.warningsEn.trim() || 'For external cosmetic use only.',
          warningsFa: newProd.warningsFa.trim() || 'فقط برای مصرف خارجی.',
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['home-ai-insights'] });
      setNewProd((prev) => ({
        ...prev,
        sku: '',
        nameEn: '',
        nameFa: '',
        shortDescEn: '',
        shortDescFa: '',
        longDescEn: '',
        longDescFa: '',
        applicationMethodEn: '',
        applicationMethodFa: '',
        discountPercent: 0,
        imageUrl: DEFAULT_PRODUCT_IMAGE,
      }));
      showToast(language === 'fa' ? 'محصول با موفقیت اضافه شد' : 'Product added to catalog');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const bulkImportMutation = useMutation({
    mutationFn: async (items: BulkImportProductItem[]) => {
      let totalImported = 0;
      const chunkSize = 200;
      for (let i = 0; i < items.length; i += chunkSize) {
        const chunk = items.slice(i, i + chunkSize);
        const res = await apiFetch<{ importedCount: number }>('/api/admin/products/import-csv', {
          method: 'POST',
          body: JSON.stringify({ items: chunk }),
        });
        totalImported += res.importedCount;
      }
      return { importedCount: totalImported };
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['home-ai-insights'] });
      setImportPreviewRows([]);
      showToast(
        language === 'fa'
          ? `${formatNumber(res.importedCount, language)} محصول از فایل اکسل/CSV با موفقیت ثبت شد`
          : `Imported ${res.importedCount} products from Excel/CSV`
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const openEditProduct = (prod: AdminProductRow) => {
    setEditingProd({ ...prod });
    setEditingActivesText(formatActiveIngredientsText(prod.activeIngredients));
    setEditingFullInciText((prod.fullIngredients || []).join(', '));
  };

  const saveEditProd = useMutation({
    mutationFn: (prod: AdminProductRow) => {
      const parsedActives = parseActiveIngredientsText(editingActivesText);
      const parsedFull = parseCommaList(editingFullInciText);
      return apiFetch(`/api/admin/products/${prod.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          sku: prod.sku,
          nameEn: (prod.nameEn || prod.nameFa).trim(),
          nameFa: (prod.nameFa || prod.nameEn).trim(),
          shortDescEn: prod.shortDescEn || '',
          shortDescFa: prod.shortDescFa || '',
          longDescEn: prod.longDescEn || '',
          longDescFa: prod.longDescFa || '',
          originCountry: normalizeCountryCode(prod.originCountry),
          brand: prod.brand,
          category: prod.category,
          imageUrl: prod.imageUrl,
          priceUsd: Math.max(0, prod.priceUsd),
          priceIrr: Math.max(0, prod.priceIrr),
          discountPercent: Math.min(95, Math.max(0, Math.round(prod.discountPercent || 0))),
          stock: Math.max(0, prod.stock),
          isAvailable: prod.isAvailable,
          status: prod.status,
          skinSuitability: prod.skinSuitability || ['normal'],
          intendedConcerns: prod.intendedConcerns || ['dryness'],
          contraindicatedFlags: prod.contraindicatedFlags || [],
          ...(parsedActives.length ? { activeIngredients: parsedActives } : {}),
          ...(parsedFull.length ? { fullIngredients: parsedFull } : {}),
          waitingSeconds: Math.max(0, prod.waitingSeconds || 0),
          applicationMethodEn: prod.applicationMethodEn || '',
          applicationMethodFa: prod.applicationMethodFa || '',
          quantityEn: prod.quantityEn || 'Pea size',
          quantityFa: prod.quantityFa || 'به اندازه یک نخود',
          warningsEn: prod.warningsEn || 'For external cosmetic use only.',
          warningsFa: prod.warningsFa || 'فقط برای مصرف خارجی.',
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setEditingProd(null);
      showToast(language === 'fa' ? 'تغییرات محصول ذخیره شد' : 'Product updated');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const updateProductQuick = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: Record<string, unknown> }) =>
      apiFetch(`/api/admin/products/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['home-ai-insights'] });
      showToast(language === 'fa' ? 'به‌روزرسانی انجام شد' : 'Product updated');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const bulkEditMutation = useMutation({
    mutationFn: ({
      targetScope,
      ids,
      action,
    }: {
      targetScope: 'selected' | 'filtered';
      ids: number[];
      action:
        | { type: 'make_available'; defaultStockIfZero?: number; activateStatus?: boolean }
        | { type: 'make_unavailable' }
        | { type: 'set_status'; status: 'active' | 'draft' | 'archived' }
        | {
            type: 'adjust_stock';
            mode: 'add' | 'subtract' | 'set';
            amount: number;
            autoEnableWhenInStock: boolean;
          }
        | {
            type: 'adjust_price';
            mode: 'percent_increase' | 'percent_decrease' | 'add_irr' | 'subtract_irr' | 'set_irr';
            value: number;
            roundToThousand: boolean;
          }
        | { type: 'set_discount'; discountPercent: number }
        | { type: 'set_category'; category: string }
        | { type: 'set_brand'; brand: string }
        | { type: 'set_country'; originCountry: string }
        | { type: 'set_pregnancy_safe'; pregnancySafe: boolean };
    }) =>
      apiFetch<{ updatedCount: number; actionType: string }>('/api/admin/products/bulk-edit', {
        method: 'POST',
        body: JSON.stringify({
          ids,
          applyToAll: targetScope === 'filtered' && ids.length === 0,
          category: targetScope === 'filtered' ? productCategoryFilter : undefined,
          status: targetScope === 'filtered' ? productStatusFilter : undefined,
          action,
        }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['home-ai-insights'] });
      const countText = formatNumber(res.updatedCount, language);
      const messagesFa: Record<string, string> = {
        make_available: `${countText} محصول به صورت گروهی موجود و فعال شد`,
        make_unavailable: `${countText} محصول به صورت گروهی ناموجود شد`,
        set_status: `وضعیت انتشار ${countText} محصول به صورت گروهی تغییر کرد`,
        adjust_stock: `موجودی ${countText} محصول به صورت گروهی به‌روزرسانی شد`,
        adjust_price: `قیمت ${countText} محصول به صورت گروهی ویرایش شد`,
        set_discount: `تخفیف ${countText} محصول به صورت گروهی اعمال شد`,
        set_category: `دسته‌بندی ${countText} محصول تغییر یافت`,
        set_brand: `برند ${countText} محصول تغییر یافت`,
        set_country: `کشور سازنده ${countText} محصول تغییر یافت`,
        set_pregnancy_safe: `وضعیت ایمنی بارداری ${countText} محصول به‌روزرسانی شد`,
      };
      showToast(
        language === 'fa'
          ? messagesFa[res.actionType] || `${countText} محصول ویرایش شد`
          : `Bulk updated ${res.updatedCount} products`
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: ({
      ids,
      deleteAll,
      permanent,
    }: {
      ids?: number[];
      deleteAll?: boolean;
      permanent: boolean;
    }) =>
      apiFetch<{ deletedCount: number; archivedCount: number }>(
        '/api/admin/products/bulk-delete',
        {
          method: 'POST',
          body: JSON.stringify({
            ids,
            deleteAll: Boolean(deleteAll),
            permanent,
            category: deleteAll ? productCategoryFilter : undefined,
            status: deleteAll ? productStatusFilter : undefined,
          }),
        }
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['home-ai-insights'] });
      setSelectedProductIds([]);
      setBulkDeleteConfirm(null);
      showToast(
        language === 'fa'
          ? `${formatNumber(res.deletedCount, language)} محصول حذف و ${formatNumber(res.archivedCount, language)} محصول بایگانی شد`
          : `${res.deletedCount} deleted, ${res.archivedCount} archived`
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const archiveOrDeleteProduct = useMutation({
    mutationFn: ({ id, permanent }: { id: number; permanent: boolean }) =>
      apiFetch<{ deleted?: boolean; archived?: boolean; message?: string }>(
        `/api/admin/products/${id}${permanent ? '?permanent=true' : ''}`,
        { method: 'DELETE' }
      ),
    onSuccess: (res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['home-ai-insights'] });
      setConfirmDeleteSingleId(null);
      setSelectedProductIds((prev) => prev.filter((itemId) => itemId !== vars.id));
      if (editingProd) setEditingProd(null);
      if (res.deleted) {
        showToast(language === 'fa' ? 'محصول برای همیشه حذف شد' : 'Product permanently deleted');
      } else {
        showToast(
          language === 'fa'
            ? 'محصول بایگانی شد (از فروشگاه مخفی گردید)'
            : res.message || 'Product archived from storefront'
        );
      }
    },
    onError: (err: Error) => showToast(err.message),
  });

  const [trackingDrafts, setTrackingDrafts] = useState<Record<number, string>>({});

  const updateOrderMutation = useMutation({
    mutationFn: ({
      id,
      status,
      paymentStatus,
      trackingCode,
    }: {
      id: number;
      status?: string;
      paymentStatus?: string;
      trackingCode?: string;
    }) =>
      apiFetch(`/api/admin/orders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, paymentStatus, trackingCode }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      showToast(language === 'fa' ? 'وضعیت سفارش به‌روزرسانی شد' : 'Order updated');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const saveSenderInfoMutation = useMutation({
    mutationFn: async (nextSender: AdminSenderInfo) => {
      const res = await apiFetch<{ senderInfo: AdminSenderInfo }>('/api/admin/sender-info', {
        method: 'PUT',
        body: JSON.stringify(normalizeAdminSenderInfo(nextSender)),
      });
      return res.senderInfo;
    },
    onSuccess: (saved) => {
      const normalized = normalizeAdminSenderInfo(saved);
      setSenderDraft(normalized);
      setSenderPanelOpen(false);
      queryClient.setQueryData<AdminOverview | undefined>(
        ['admin-overview', authUid, isUnlocked],
        (prev) => (prev ? { ...prev, senderInfo: normalized } : prev)
      );
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      showToast(
        language === 'fa'
          ? 'آدرس و شماره تماس فرستنده ذخیره شد'
          : 'Sender address & phone saved'
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const saveStorefrontConfig = useMutation({
    mutationFn: () => {
      const sanitized = sanitizeStorefrontPayload(highlightsDraft, filterConfigDraft);
      return apiFetch<StorefrontConfigPayload>('/api/admin/storefront-config', {
        method: 'PUT',
        body: JSON.stringify(sanitized),
      });
    },
    onSuccess: (saved) => {
      setHighlightsDraft(saved.highlights);
      setFilterConfigDraft(normalizeStorefrontFilterConfig(saved.filterConfig));
      queryClient.invalidateQueries({ queryKey: ['storefront-config'] });
      showToast(
        language === 'fa'
          ? 'تمام تنظیمات و کلیدهای ویترین با موفقیت ذخیره شد'
          : 'Storefront settings & visibility toggles saved'
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const toDateTimeLocal = (iso: string | null | undefined): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const fromDateTimeLocal = (val: string): string | null => {
    if (!val.trim()) return null;
    const d = new Date(val);
    return Number.isFinite(d.getTime()) ? d.toISOString() : null;
  };

  const generatePromoCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    setPromoForm((prev) => ({ ...prev, code: `CB-${suffix}` }));
  };

  const savePromoMutation = useMutation({
    mutationFn: () => {
      const payload = {
        code: toEnglishDigits(promoForm.code).trim().toUpperCase(),
        titleFa: promoForm.titleFa.trim(),
        titleEn: promoForm.titleEn.trim(),
        discountType: promoForm.discountType,
        discountPercent:
          promoForm.discountType === 'percent'
            ? Math.min(95, Math.max(0, Math.round(promoForm.discountPercent || 0)))
            : 0,
        discountAmountIrr:
          promoForm.discountType === 'fixed_irr'
            ? Math.max(0, Math.round(promoForm.discountAmountIrr || 0))
            : 0,
        maxDiscountIrr: promoForm.maxDiscountIrr.trim()
          ? Math.max(1, parseEnglishInt(promoForm.maxDiscountIrr, 0))
          : null,
        freeShipping:
          promoForm.discountType === 'free_shipping' ? true : Boolean(promoForm.freeShipping),
        scope: promoForm.scope,
        productIds: promoForm.scope === 'selected' ? promoForm.productIds : [],
        minOrderIrr: Math.max(0, Math.round(promoForm.minOrderIrr || 0)),
        maxOrderIrr: promoForm.maxOrderIrr.trim()
          ? Math.max(1, parseEnglishInt(promoForm.maxOrderIrr, 0))
          : null,
        usageLimit: promoForm.usageLimit.trim()
          ? Math.max(1, parseEnglishInt(promoForm.usageLimit, 0))
          : null,
        perUserLimit: promoForm.perUserLimit.trim()
          ? Math.max(0, parseEnglishInt(promoForm.perUserLimit, 0))
          : 0,
        firstOrderOnly: Boolean(promoForm.firstOrderOnly),
        startsAt: fromDateTimeLocal(promoForm.startsAt),
        expiresAt: fromDateTimeLocal(promoForm.expiresAt),
        isActive: Boolean(promoForm.isActive),
      };

      if (editingPromoId) {
        return apiFetch<AdminPromoRow>(`/api/admin/promos/${editingPromoId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<AdminPromoRow>('/api/admin/promos', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      const wasEdit = Boolean(editingPromoId);
      setEditingPromoId(null);
      setPromoForm(emptyPromoForm);
      showToast(
        language === 'fa'
          ? wasEdit
            ? `کد تخفیف ${saved.code} ویرایش شد`
            : `کد تخفیف ${saved.code} ساخته شد`
          : wasEdit
          ? `Promo code ${saved.code} updated`
          : `Promo code ${saved.code} created`
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const togglePromoActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) =>
      apiFetch<AdminPromoRow>(`/api/admin/promos/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      showToast(language === 'fa' ? 'وضعیت کد تخفیف تغییر کرد' : 'Promo status updated');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deletePromoMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/admin/promos/${id}`, { method: 'DELETE' }),
    onSuccess: (_res, deletedId) => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      setConfirmDeletePromoId(null);
      if (editingPromoId === deletedId) {
        setEditingPromoId(null);
        setPromoForm(emptyPromoForm);
      }
      showToast(language === 'fa' ? 'کد تخفیف حذف شد' : 'Promo code deleted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const createScienceMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/admin/science', {
        method: 'POST',
        body: JSON.stringify({
          slug: newScience.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
          nameEn: (newScience.nameEn || newScience.nameFa).trim(),
          nameFa: (newScience.nameFa || newScience.nameEn).trim(),
          category: newScience.category.trim() || 'Clinical Active',
          evidenceLevel: newScience.evidenceLevel,
          knownConcentrations: newScience.knownConcentrations.trim() || '1% - 5%',
          suitableConcerns: parseCommaList(newScience.suitableConcernsText),
          contraindications: parseCommaList(newScience.contraindicationsText),
          interactions: parseCommaList(newScience.interactionsText),
          safetyNotesEn: newScience.safetyNotesEn.trim() || 'Use as directed and patch test first.',
          safetyNotesFa: newScience.safetyNotesFa.trim() || 'طبق دستور استفاده کرده و ابتدا تست حساسیت انجام دهید.',
          pregnancySafe: newScience.pregnancySafe,
          lastVerifiedDate: new Date().toISOString().slice(0, 10),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['science'] });
      setNewScience({
        slug: '',
        nameFa: '',
        nameEn: '',
        category: 'Barrier & Soothing',
        evidenceLevel: 'strong',
        knownConcentrations: '2% – 5%',
        suitableConcernsText: 'dryness, redness',
        contraindicationsText: '',
        interactionsText: '',
        safetyNotesFa: '',
        safetyNotesEn: '',
        pregnancySafe: true,
      });
      showToast(language === 'fa' ? 'ماده علمی اضافه شد' : 'Scientific ingredient added');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const updateScienceMutation = useMutation({
    mutationFn: (item: AdminScienceRow) =>
      apiFetch(`/api/admin/science/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          nameEn: item.nameEn,
          nameFa: item.nameFa,
          category: item.category,
          evidenceLevel: item.evidenceLevel,
          knownConcentrations: item.knownConcentrations,
          safetyNotesEn: item.safetyNotesEn,
          safetyNotesFa: item.safetyNotesFa,
          pregnancySafe: item.pregnancySafe,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['science'] });
      setEditingScience(null);
      showToast(language === 'fa' ? 'مقاله علمی ویرایش شد' : 'Ingredient updated');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteScienceMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/admin/science/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['science'] });
      showToast(language === 'fa' ? 'ماده علمی حذف شد' : 'Ingredient removed');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteReviewMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/admin/reviews/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      showToast(language === 'fa' ? 'دیدگاه حذف شد' : 'Review deleted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteTopicMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/admin/topics/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['community-topics'] });
      showToast(language === 'fa' ? 'پرسش انجمن حذف شد' : 'Topic deleted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const updateUserMutation = useMutation({
    mutationFn: ({
      id,
      role,
      walletDeltaIrr,
      reason,
    }: {
      id: number;
      role?: 'user' | 'admin';
      walletDeltaIrr?: number;
      reason?: string;
    }) =>
      apiFetch(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role, walletDeltaIrr, reason }),
      }),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      if (vars.walletDeltaIrr) {
        setWalletDraftByUser((prev) => ({ ...prev, [vars.id]: '' }));
        setWalletReasonByUser((prev) => ({ ...prev, [vars.id]: '' }));
      }
      showToast(language === 'fa' ? 'حساب کاربر به‌روزرسانی شد' : 'User updated');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const moveHighlight = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= highlightsDraft.length) return;
    const copy = [...highlightsDraft];
    const [item] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, item);
    setHighlightsDraft(copy);
  };

  const toggleArrayValue = (arr: string[], val: string): string[] =>
    arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val];

  const exportRowsToExcel = async (rows: object[], filename: string) => {
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Products');
    XLSX.writeFile(wb, filename);
  };

  const downloadCsvTemplate = async () => {
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.json_to_sheet(TEMPLATE_SAMPLE_ROWS);
    const csvContent = '\uFEFF' + XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cafebioty-products-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadExcelTemplate = () => {
    void exportRowsToExcel(TEMPLATE_SAMPLE_ROWS, 'cafebioty-products-template.xlsx');
  };

  const exportCatalogExcel = () => {
    if (!data?.products.length) return;
    const rows = data.products.map((p) => ({
      sku: p.sku,
      nameFa: p.nameFa,
      nameEn: p.nameEn,
      shortDescFa: p.shortDescFa || '',
      shortDescEn: p.shortDescEn || '',
      longDescFa: p.longDescFa || '',
      longDescEn: p.longDescEn || '',
      applicationMethodFa: p.applicationMethodFa || '',
      applicationMethodEn: p.applicationMethodEn || '',
      originCountry: p.originCountry || 'KR',
      brand: p.brand,
      category: p.category,
      imageUrl: p.imageUrl,
      priceIrr: p.priceIrr,
      discountPercent: p.discountPercent ?? 0,
      stock: p.stock,
      isAvailable: p.isAvailable,
      status: p.status,
      skinSuitability: (p.skinSuitability || []).join(', '),
      intendedConcerns: (p.intendedConcerns || []).join(', '),
      sizeMl: p.variants?.[0]?.sizeMl ?? 50,
      quantityFa: p.quantityFa || '',
      quantityEn: p.quantityEn || '',
      frequency: p.frequency || 'daily_am_pm',
      waitingSeconds: p.waitingSeconds ?? 0,
      contraindicatedFlags: (p.contraindicatedFlags || []).join(', '),
      warningsFa: p.warningsFa || '',
      warningsEn: p.warningsEn || '',
      fullIngredients: (p.fullIngredients || []).join(', '),
      activeIngredients: formatActiveIngredientsText(p.activeIngredients),
    }));
    void exportRowsToExcel(rows, 'cafebioty-catalog-export.xlsx');
    showToast(language === 'fa' ? 'فایل اکسل کاتالوگ دانلود شد' : 'Catalog Excel exported');
  };

  const filteredOrders = useMemo(() => {
    if (!data?.orders) return [];
    const q = toEnglishDigits(orderSearch).trim().toLowerCase();
    return data.orders.filter((o) => {
      if (paidOnlyFilter && o.paymentStatus !== 'paid') return false;
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        (o.shippingDetails?.fullName || '').toLowerCase().includes(q) ||
        toEnglishDigits(o.shippingDetails?.phone || '').toLowerCase().includes(q) ||
        (o.shippingDetails?.city || '').toLowerCase().includes(q) ||
        toEnglishDigits(o.shippingDetails?.postalCode || '').toLowerCase().includes(q)
      );
    });
  }, [data?.orders, orderSearch, orderStatusFilter, paidOnlyFilter]);

  const filteredProducts = useMemo(() => {
    if (!data?.products) return [];
    const q = toEnglishDigits(productSearch).trim().toLowerCase();
    return data.products.filter((p) => {
      if (productStatusFilter !== 'all' && p.status !== productStatusFilter) return false;
      if (productCategoryFilter !== 'all' && p.category !== productCategoryFilter) return false;
      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        p.nameFa.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q)
      );
    });
  }, [data?.products, productSearch, productStatusFilter, productCategoryFilter]);

  const filteredUsers = useMemo(() => {
    if (!data?.users) return [];
    const q = toEnglishDigits(userSearch).trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter(
      (u) =>
        (u.displayName || '').toLowerCase().includes(q) ||
        toEnglishDigits(u.phone || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
    );
  }, [data?.users, userSearch]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of data?.products || []) {
      const key = (p.category || '').trim();
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [data?.products]);

  const allCategoryOptions = useMemo(() => {
    const base =
      filterConfigDraft.categoryOptions && filterConfigDraft.categoryOptions.length > 0
        ? [...filterConfigDraft.categoryOptions]
        : [...STOREFRONT_CATEGORY_OPTIONS];
    const seen = new Set(base.map((c) => c.id));
    for (const p of data?.products || []) {
      const catId = (p.category || '').trim();
      if (catId && !seen.has(catId)) {
        seen.add(catId);
        base.push({
          id: catId,
          labelFa: catId.replace(/_/g, ' '),
          labelEn: catId.replace(/_/g, ' '),
        });
      }
    }
    return base;
  }, [filterConfigDraft.categoryOptions, data?.products]);

  const categoryLabelMap = useMemo(() => {
    const map = new Map<string, StorefrontCategoryOption>();
    for (const cat of allCategoryOptions) {
      map.set(cat.id, cat);
    }
    return map;
  }, [allCategoryOptions]);

  const buildUniqueCategorySlug = (rawSlug: string, labelEn: string): string => {
    const source = (rawSlug.trim() || labelEn.trim())
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const base = source.length >= 2 ? source.slice(0, 50) : `cat_${Date.now().toString(36).slice(-5)}`;
    const existing = new Set(allCategoryOptions.map((c) => c.id));
    if (!existing.has(base)) return base;
    let idx = 2;
    while (existing.has(`${base}_${idx}`)) idx += 1;
    return `${base}_${idx}`;
  };

  const addManualCategory = (params?: {
    labelFa?: string;
    labelEn?: string;
    slug?: string;
    addHighlight?: boolean;
    imageUrl?: string;
    selectInNewProd?: boolean;
  }) => {
    const cleanFa = (params?.labelFa ?? newCategoryForm.labelFa).trim();
    const cleanEnInput = (params?.labelEn ?? newCategoryForm.labelEn).trim();
    if (!cleanFa && !cleanEnInput) {
      showToast(language === 'fa' ? 'نام دسته‌بندی را وارد کنید' : 'Enter category name');
      return null;
    }
    const slug = buildUniqueCategorySlug(params?.slug ?? newCategoryForm.id, cleanEnInput);
    const labelFa = cleanFa || cleanEnInput;
    const labelEn = cleanEnInput || cleanFa;
    const nextCategories: StorefrontCategoryOption[] = [
      ...allCategoryOptions,
      { id: slug, labelFa, labelEn },
    ];
    const shouldAddHighlight = params?.addHighlight ?? newCategoryForm.addHighlight;
    let nextHighlights = highlightsDraft;
    if (
      shouldAddHighlight &&
      !highlightsDraft.some((h) => h.filterKind === 'category' && h.filterValue === slug)
    ) {
      nextHighlights = [
        ...highlightsDraft,
        {
          id: `cat_${slug}`,
          filterKind: 'category',
          filterValue: slug,
          labelFa,
          labelEn,
          imageUrl: (params?.imageUrl ?? newCategoryForm.imageUrl).trim() || DEFAULT_PRODUCT_IMAGE,
          enabled: true,
        },
      ];
    }

    setHighlightsDraft(nextHighlights);
    setFilterConfigDraft((prev) => ({
      ...prev,
      categoryOptions: nextCategories,
      showCategoryPills: shouldAddHighlight ? true : prev.showCategoryPills,
    }));

    if (params?.selectInNewProd) {
      setNewProd((prev) => ({ ...prev, category: slug }));
    } else {
      setNewCategoryForm({
        id: '',
        labelFa: '',
        labelEn: '',
        addHighlight: newCategoryForm.addHighlight,
        imageUrl: DEFAULT_PRODUCT_IMAGE,
      });
    }

    saveCategoriesMutation.mutate({
      categoryOptions: nextCategories,
      highlights: nextHighlights,
      showCategoryPills: shouldAddHighlight ? true : filterConfigDraft.showCategoryPills,
      toastFa: `دسته‌بندی «${labelFa}» اضافه و ذخیره شد`,
      toastEn: `Category "${labelEn}" added & saved`,
    });
    return slug;
  };

  const deleteManualCategory = (catId: string) => {
    if (allCategoryOptions.length <= 1) {
      showToast(language === 'fa' ? 'حداقل یک دسته‌بندی باید باقی بماند' : 'Keep at least 1 category');
      return;
    }
    const nextCategories = allCategoryOptions.filter((c) => c.id !== catId);
    const nextHighlights = highlightsDraft.filter(
      (h) => !(h.filterKind === 'category' && h.filterValue === catId)
    );
    setFilterConfigDraft((prev) => ({ ...prev, categoryOptions: nextCategories }));
    setHighlightsDraft(nextHighlights);
    if (newProd.category === catId && nextCategories[0]) {
      setNewProd((prev) => ({ ...prev, category: nextCategories[0].id }));
    }
    if (productCategoryFilter === catId) {
      setProductCategoryFilter('all');
    }
    saveCategoriesMutation.mutate({
      categoryOptions: nextCategories,
      highlights: nextHighlights,
      toastFa: 'دسته‌بندی حذف و تغییرات ذخیره شد',
      toastEn: 'Category removed & saved',
    });
  };

  if (!isAuthenticated) {
    return (
      <div className="space-y-4">
        <div className="max-w-lg mx-auto rounded-2xl glass-sub px-4 py-3 text-center text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA]">
          {language === 'fa'
            ? 'برای باز کردن پنل مدیریت، ابتدا وارد حساب کاربری خود (موبایل یا گوگل) شوید.'
            : 'Please sign in to your account first to access the admin login gate.'}
        </div>
        <AuthGateCard />
      </div>
    );
  }

  if (accessStatusLoading) {
    return <div className="h-48 rounded-3xl glass-sub animate-pulse" />;
  }

  if (!isUnlocked) {
    const isClaimMode = accessStatus?.configured === false;
    return (
      <div
        className={`mx-auto rounded-3xl glass-panel p-6 sm:p-8 space-y-5 ${
          embedded ? 'max-w-lg' : 'max-w-lg my-10'
        }`}
      >
        <div className="flex items-center gap-3">
          <BrandLogo size="md" layout="icon" shape="circle" />
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold">
              {isClaimMode
                ? language === 'fa'
                  ? 'تنظیم نام کاربری / شماره و رمز مدیریت'
                  : 'Set Admin Username / Phone & Passcode'
                : language === 'fa'
                ? 'ورود به پنل مدیریت'
                : 'Administrator Login'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {isClaimMode
                ? language === 'fa'
                  ? 'برای اولین بار یک نام کاربری (یا شماره تماس) و رمز عبور اختصاصی برای پنل مدیریت تعیین کنید.'
                  : 'First-time setup: choose an admin username (or phone) and passcode.'
                : language === 'fa'
                ? 'نام کاربری (یا شماره تماس) و رمز ورود مدیریت را وارد کنید.'
                : 'Enter your admin username (or phone) and passcode to unlock.'}
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setGateError(null);
            const cleanIdent = toEnglishDigits(adminPhone).trim();
            const cleanPass = toEnglishDigits(adminPasscode).trim();
            const cleanConfirm = toEnglishDigits(confirmPasscode).trim();
            if (isClaimMode) {
              if (cleanIdent.length < 3) {
                setGateError(
                  language === 'fa'
                    ? 'نام کاربری یا شماره تماس باید حداقل ۳ کاراکتر باشد.'
                    : 'Username or phone must be at least 3 characters.'
                );
                return;
              }
              if (cleanPass.length < 4) {
                setGateError(
                  language === 'fa'
                    ? 'رمز عبور باید حداقل ۴ کاراکتر باشد.'
                    : 'Passcode must be at least 4 characters.'
                );
                return;
              }
              if (cleanPass !== cleanConfirm) {
                setGateError(
                  language === 'fa'
                    ? 'تکرار رمز عبور مطابقت ندارد.'
                    : 'Passcodes do not match.'
                );
                return;
              }
              claimAdminMutation.mutate();
            } else {
              if (!cleanIdent || !cleanPass) {
                setGateError(
                  language === 'fa'
                    ? 'لطفاً نام کاربری / شماره تماس و رمز عبور را وارد کنید.'
                    : 'Enter both username/phone and passcode.'
                );
                return;
              }
              verifyAdminMutation.mutate();
            }
          }}
          className="space-y-3.5"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-bold">
                {language === 'fa' ? 'نام کاربری یا شماره تماس مدیریت' : 'Admin Username or Phone'}
              </label>
              <div className="flex items-center gap-2">
                {dbUser?.phone && (
                  <button
                    type="button"
                    onClick={() => setAdminPhone(dbUser.phone || '')}
                    className="text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA] hover:underline cursor-pointer"
                  >
                    {language === 'fa' ? 'شماره من' : 'My phone'}
                  </button>
                )}
                {dbUser?.email && !dbUser.email.endsWith('@phone.beautyt.local') && (
                  <button
                    type="button"
                    onClick={() => setAdminPhone(dbUser.email || '')}
                    className="text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA] hover:underline cursor-pointer"
                  >
                    {language === 'fa' ? 'ایمیل من' : 'My email'}
                  </button>
                )}
              </div>
            </div>
            <div className="relative">
              <Phone className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                type="text"
                autoComplete="username"
                required
                dir="ltr"
                value={adminPhone}
                onChange={(e) => setAdminPhone(toEnglishDigits(e.target.value))}
                placeholder="admin یا 09123456789"
                className="w-full rounded-full glass-sub ps-10 pe-4 py-2.5 text-sm font-medium outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5">
              {language === 'fa' ? 'رمز ورود مدیریت (حداقل ۴ کاراکتر)' : 'Admin Passcode (min 4 chars)'}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                type="password"
                autoComplete={isClaimMode ? 'new-password' : 'current-password'}
                required
                dir="ltr"
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-full glass-sub ps-10 pe-4 py-2.5 text-sm font-medium outline-none"
              />
            </div>
          </div>

          {isClaimMode && (
            <div>
              <label className="block text-xs font-bold mb-1.5">
                {language === 'fa' ? 'تکرار رمز ورود مدیریت' : 'Confirm Admin Passcode'}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                required
                dir="ltr"
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-full glass-sub px-4 py-2.5 text-sm font-medium outline-none"
              />
            </div>
          )}

          {gateError && (
            <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-200">
              {gateError}
            </div>
          )}

          <button
            type="submit"
            disabled={verifyAdminMutation.isPending || claimAdminMutation.isPending}
            className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold text-sm shadow-md shadow-[#E27396]/25 cursor-pointer disabled:opacity-50"
          >
            {isClaimMode
              ? claimAdminMutation.isPending
                ? language === 'fa'
                  ? 'در حال ثبت...'
                  : 'Configuring...'
                : language === 'fa'
                ? 'ثبت نام کاربری و رمز مدیریت و ورود'
                : 'Save & Unlock Admin Panel'
              : verifyAdminMutation.isPending
              ? language === 'fa'
                ? 'در حال بررسی...'
                : 'Verifying...'
              : language === 'fa'
              ? 'ورود به پنل مدیریت'
              : 'Unlock Admin Panel'}
          </button>
        </form>
      </div>
    );
  }

  if (isLoading) {
    return <div className="h-48 rounded-3xl glass-sub animate-pulse" />;
  }

  if (error || !data) {
    return (
      <div className="rounded-3xl glass-panel p-6 sm:p-8 text-center space-y-4">
        <p className="text-sm font-bold text-rose-600 dark:text-rose-300">
          {language === 'fa'
            ? 'خطا در دریافت اطلاعات پنل مدیریت رخ داد.'
            : 'Failed to load admin overview data.'}
        </p>
        <p className="text-xs text-[var(--text-muted)]">
          {error instanceof Error ? error.message : ''}
        </p>
        <div className="flex justify-center gap-2">
          <button
            type="button"
            onClick={() => void refetchOverview()}
            className="inline-flex items-center gap-2 min-h-[40px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {language === 'fa' ? 'تلاش مجدد' : 'Retry'}
          </button>
          <button
            type="button"
            onClick={lockAdminPanel}
            className="inline-flex items-center gap-2 min-h-[40px] px-5 rounded-full glass-sub text-xs font-bold cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            {language === 'fa' ? 'قفل و خروج' : 'Lock'}
          </button>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; fa: string; en: string; icon: React.ReactNode }> = [
    { id: 'orders', fa: 'سفارش‌ها', en: 'Orders', icon: <Package className="w-4 h-4" /> },
    { id: 'products', fa: 'محصولات و اکسل', en: 'Catalog & Excel', icon: <FileSpreadsheet className="w-4 h-4" /> },
    { id: 'promos', fa: 'کدهای تخفیف و ارسال', en: 'Promos & Shipping', icon: <Tag className="w-4 h-4" /> },
    { id: 'storefront', fa: 'ویترین و کلیدها', en: 'Storefront Keys', icon: <Store className="w-4 h-4" /> },
    { id: 'accounting', fa: 'حسابداری و درآمد', en: 'Accounting', icon: <Coins className="w-4 h-4" /> },
    { id: 'content', fa: 'دانش و نظرات', en: 'Science & Community', icon: <FlaskConical className="w-4 h-4" /> },
    { id: 'users', fa: 'کاربران و کیف پول', en: 'Users & Wallet', icon: <Users className="w-4 h-4" /> },
    { id: 'settings', fa: 'تنظیمات و اتصال', en: 'Settings & Keys', icon: <KeyRound className="w-4 h-4" /> },
  ];

  const hostKeysChecklist: Array<{
    keyName: string;
    configured: boolean;
    group: string;
    descFa: string;
    descEn: string;
  }> = [
    {
      keyName: 'DATABASE_URL / SQL_HOST',
      configured: Boolean(data.configFlags.databaseConfigured),
      group: 'Database',
      descFa: 'اتصال دائمی PostgreSQL / Cloud SQL برای ذخیره کاربران، سفارش‌ها و روتین‌ها',
      descEn: 'PostgreSQL / Cloud SQL database connection for persistent app data',
    },
    {
      keyName: 'APP_URL',
      configured: data.configFlags.appUrlConfigured,
      group: 'Domain',
      descFa: 'آدرس دامنه اصلی سرور (مثال: https://cafebioty.ir) برای بازگشت درگاه زرین‌پال',
      descEn: 'Live HTTPS backend domain for Zarinpal payment callbacks',
    },
    {
      keyName: 'FRONTEND_URL / ALLOWED_ORIGINS',
      configured: Boolean(
        data.configFlags.frontendUrlConfigured || data.configFlags.allowedOriginsConfigured
      ),
      group: 'CORS & Mobile',
      descFa: 'دامنه PWA/سایت یا دامنه‌های مجاز CORS برای اتصال اپلیکیشن اندروید و iOS (Capacitor)',
      descEn: 'Frontend PWA origin & CORS allowlist for Android / iOS apps & external hosts',
    },
    {
      keyName: 'FIREBASE_AUTH',
      configured: Boolean(data.configFlags.firebaseConfigured),
      group: 'Auth',
      descFa: 'اتصال احراز هویت ابری Firebase Admin SDK برای ورود گوگل و ایمیل',
      descEn: 'Firebase Admin SDK for Google and email account authentication',
    },
    {
      keyName: 'OPENAI_API_KEY / GEMINI_API_KEY',
      configured: data.configFlags.openaiConfigured || data.configFlags.geminiConfigured,
      group: 'AI',
      descFa: 'کلید هوش مصنوعی برای اسکن پوست، مشاور چت و مقایسه هوشمند محصولات',
      descEn: 'AI provider key for visual skin analysis, chat, and product comparison',
    },
    {
      keyName: 'ZARINPAL_MERCHANT_ID',
      configured: data.configFlags.zarinpalConfigured,
      group: 'Payment',
      descFa: 'کد ۳۶ کاراکتری پذیرنده زرین‌پال (همراه با ZARINPAL_SANDBOX=false در هاست)',
      descEn: '36-char Zarinpal merchant UUID (set ZARINPAL_SANDBOX=false in production)',
    },
    {
      keyName: 'KAVENEGAR_API_KEY',
      configured: data.configFlags.kavenegarConfigured,
      group: 'SMS',
      descFa: 'کلید وب‌سرویس کاوه‌نگار برای ارسال پیامک کد تایید و وضعیت سفارش',
      descEn: 'Kavenegar REST API key for OTP login and order notifications',
    },
    {
      keyName: 'KAVENEGAR_OTP_TEMPLATE',
      configured: data.configFlags.kavenegarHasOtpTemplate,
      group: 'SMS',
      descFa: 'نام الگوی اعتبارسنجی (Lookup) تعریف‌شده در پنل کاوه‌نگار برای کد ۶ رقمی',
      descEn: 'Approved Kavenegar Verify/Lookup template name for 6-digit OTP',
    },
    {
      keyName: 'KAVENEGAR_ORDER_TEMPLATE',
      configured: data.configFlags.kavenegarHasOrderTemplate,
      group: 'SMS',
      descFa: 'نام الگوی پیامک تایید سفارش و ارسال کد رهگیری (اختیاری یا همراه با KAVENEGAR_SENDER)',
      descEn: 'Optional approved template for order confirmation & shipping SMS',
    },
  ];

  const envSnippet = `APP_URL=https://your-domain.ir
FRONTEND_URL=https://your-domain.ir
ALLOWED_ORIGINS=https://your-domain.ir,capacitor://localhost
DATABASE_URL=
SQL_HOST=
SQL_USER=
SQL_PASSWORD=
SQL_DB_NAME=
SESSION_SECRET=
OPENAI_API_KEY=
GEMINI_API_KEY=
ZARINPAL_MERCHANT_ID=
ZARINPAL_SANDBOX=false
KAVENEGAR_API_KEY=
KAVENEGAR_OTP_TEMPLATE=cafebioty-otp
KAVENEGAR_SENDER=
KAVENEGAR_ORDER_TEMPLATE=
KAVENEGAR_STATUS_TEMPLATE=`;

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BrandLogo size="md" layout="icon" shape="circle" />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
              {language === 'fa' ? 'پنل مدیریت جامع cafebioty' : 'cafebioty Operations Admin'}
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {language === 'fa'
                ? 'مدیریت کامل سفارش‌ها، محصولات، ویترین فروشگاه، کاربران، دانش علمی و کلیدهای اتصال'
                : 'Full operations control across orders, catalog, storefront variables, users, and integration status'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refetchOverview()}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full glass-panel text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {language === 'fa' ? 'بروزرسانی' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={lockAdminPanel}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full glass-panel text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            {language === 'fa' ? 'قفل پنل' : 'Lock'}
          </button>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: language === 'fa' ? 'کاربران' : 'Users', val: data.metrics.totalUsers },
          { label: language === 'fa' ? 'سفارش‌ها' : 'Orders', val: data.metrics.totalOrders },
          { label: language === 'fa' ? 'محصولات' : 'Products', val: data.products.length },
          { label: language === 'fa' ? 'تحلیل‌های AI' : 'AI Scans', val: data.metrics.totalAssessments },
          { label: language === 'fa' ? 'مراحل روتین' : 'Completed Steps', val: data.metrics.completedSteps },
        ].map((m) => (
          <div key={m.label} className="rounded-3xl glass-panel p-4">
            <p className="text-[11px] font-bold text-[var(--text-muted)]">{m.label}</p>
            <p className="text-2xl font-extrabold mt-1">{formatNumber(m.val, language)}</p>
          </div>
        ))}
      </div>

      {/* Equal-size Glass Navigation Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[46px] px-3 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-md shadow-[#E27396]/25'
                  : 'glass-panel text-[var(--text-primary)] hover:opacity-90'
              }`}
            >
              {tab.icon}
              <span className="truncate">{language === 'fa' ? tab.fa : tab.en}</span>
            </button>
          );
        })}
      </div>

      {/* ================= TAB 1: ORDERS ================= */}
      {activeTab === 'orders' && (
        <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
          {/* Editable Sender (Admin / Store) Address & Phone Card for Postal Labels */}
          {(() => {
            const activeSender = normalizeAdminSenderInfo(data?.senderInfo ?? senderDraft);
            const senderIncomplete =
              !activeSender.senderAddress.trim() || !activeSender.senderPhone.trim();
            const showSenderEditor = senderPanelOpen || senderIncomplete;
            return (
              <div
                className={`rounded-2xl p-4 space-y-3 border ${
                  senderIncomplete
                    ? 'bg-amber-500/10 border-amber-500/35'
                    : 'glass-sub border-[var(--border-hairline)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#E27396]/15 text-[#C8537A] dark:text-[#F2A0BA] flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="text-xs">
                      <p className="font-extrabold">
                        {language === 'fa'
                          ? 'مشخصات فرستنده مرسوله پستی (آدرس و شماره تماس من)'
                          : 'Postal Sender Address & Phone (Printed on Labels)'}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-relaxed">
                        {senderIncomplete
                          ? language === 'fa'
                            ? 'برای چاپ خودکار روی برگه اداره پست، آدرس و شماره تماس خود را یک‌بار ثبت کنید (همیشه قابل ویرایش است).'
                            : 'Save your store dispatch address & phone once to auto-fill postal shipping labels.'
                          : `${activeSender.senderName} · ${
                              activeSender.senderCity ? `${activeSender.senderCity} — ` : ''
                            }${activeSender.senderAddress} · ${activeSender.senderPhone}${
                              activeSender.senderPostalCode
                                ? ` · ${
                                    language === 'fa' ? 'کد پستی:' : 'Postal:'
                                  } ${activeSender.senderPostalCode}`
                                : ''
                            }`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSenderPanelOpen((v) => !v)}
                    className="min-h-[34px] px-3.5 rounded-full glass-panel text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#D45D83]" />
                    <span>
                      {showSenderEditor && !senderIncomplete
                        ? language === 'fa'
                          ? 'بستن ویرایش'
                          : 'Hide Editor'
                        : language === 'fa'
                        ? 'ویرایش آدرس و شماره من'
                        : 'Edit My Address & Phone'}
                    </span>
                  </button>
                </div>

                {showSenderEditor && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveSenderInfoMutation.mutate(senderDraft);
                    }}
                    className="pt-2 border-t border-[var(--border-hairline)] space-y-2.5 text-xs"
                  >
                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold mb-1 text-[var(--text-muted)]">
                          {language === 'fa' ? 'نام فرستنده / فروشگاه' : 'Sender / Store Name'}
                        </label>
                        <input
                          required
                          value={senderDraft.senderName}
                          onChange={(e) =>
                            setSenderDraft({ ...senderDraft, senderName: e.target.value })
                          }
                          placeholder="cafebioty"
                          className="w-full rounded-xl glass-panel px-3 py-2 text-xs outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold mb-1 text-[var(--text-muted)]">
                          {language === 'fa' ? 'شماره تماس من (فرستنده)' : 'My Phone'}
                        </label>
                        <input
                          required
                          type="tel"
                          inputMode="tel"
                          dir="ltr"
                          value={senderDraft.senderPhone}
                          onChange={(e) =>
                            setSenderDraft({
                              ...senderDraft,
                              senderPhone: toTelValue(e.target.value),
                            })
                          }
                          placeholder="09120000000"
                          className="w-full rounded-xl glass-panel px-3 py-2 text-xs font-mono outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold mb-1 text-[var(--text-muted)]">
                          {language === 'fa' ? 'شهر مبدا ارسال' : 'Origin City'}
                        </label>
                        <input
                          value={senderDraft.senderCity}
                          onChange={(e) =>
                            setSenderDraft({ ...senderDraft, senderCity: e.target.value })
                          }
                          placeholder={language === 'fa' ? 'مثلاً تهران' : 'e.g. Tehran'}
                          className="w-full rounded-xl glass-panel px-3 py-2 text-xs outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold mb-1 text-[var(--text-muted)]">
                          {language === 'fa' ? 'کد پستی من (اختیاری)' : 'My Postal Code (Optional)'}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={senderDraft.senderPostalCode}
                          onChange={(e) =>
                            setSenderDraft({
                              ...senderDraft,
                              senderPostalCode: toDigitsOnly(e.target.value, 20),
                            })
                          }
                          placeholder="1234567890"
                          className="w-full rounded-xl glass-panel px-3 py-2 text-xs font-mono outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
                      <div className="flex-1">
                        <label className="block text-[11px] font-bold mb-1 text-[var(--text-muted)]">
                          {language === 'fa' ? 'آدرس کامل من (فرستنده)' : 'My Full Address'}
                        </label>
                        <input
                          required
                          value={senderDraft.senderAddress}
                          onChange={(e) =>
                            setSenderDraft({ ...senderDraft, senderAddress: e.target.value })
                          }
                          placeholder={
                            language === 'fa'
                              ? 'استان، شهر، خیابان، کوچه، پلاک، واحد…'
                              : 'Full street address for return/dispatch…'
                          }
                          className="w-full rounded-xl glass-panel px-3 py-2 text-xs outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={saveSenderInfoMutation.isPending}
                        className="min-h-[38px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm shadow-[#E27396]/25 cursor-pointer disabled:opacity-60 shrink-0"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>
                          {saveSenderInfoMutation.isPending
                            ? '...'
                            : language === 'fa'
                            ? 'ذخیره آدرس و شماره من'
                            : 'Save Sender Info'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })()}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-extrabold">
              {language === 'fa' ? 'مدیریت سفارش‌های ثبت‌شده' : 'Customer Orders'}
              <span className="ms-2 text-xs text-[var(--text-muted)]">
                ({formatNumber(filteredOrders.length, language)})
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder={language === 'fa' ? 'جستجوی شماره سفارش، نام، موبایل یا کد پستی…' : 'Search order #, name, phone, postal…'}
                  className="w-full rounded-full glass-sub ps-9 pe-3 py-2 text-xs outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setPaidOnlyFilter((v) => !v)}
                className={`min-h-[34px] rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer transition-all ${
                  paidOnlyFilter
                    ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                    : 'glass-sub text-[var(--text-primary)]'
                }`}
              >
                {language === 'fa' ? 'فقط پرداخت‌شده (آماده چاپ)' : 'Paid Only (Ready to Print)'}
              </button>
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="rounded-full glass-sub px-3 py-2 text-xs font-bold outline-none"
              >
                <option value="all">{language === 'fa' ? 'همه وضعیت‌ها' : 'All Statuses'}</option>
                {ORDER_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {language === 'fa' ? opt.fa : opt.en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="rounded-2xl glass-sub p-8 text-center text-xs text-[var(--text-muted)]">
              {language === 'fa' ? 'سفارشی با این مشخصات یافت نشد.' : 'No orders match the current filter.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((o) => {
                const isPaid = o.paymentStatus === 'paid';
                return (
                  <div key={o.id} className="rounded-2xl glass-sub p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-extrabold text-sm" dir="ltr">
                          {o.orderNumber}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isPaid
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {isPaid
                            ? language === 'fa'
                              ? 'پرداخت موفق'
                              : 'Paid'
                            : o.paymentStatus === 'failed'
                            ? language === 'fa'
                              ? 'پرداخت ناموفق'
                              : 'Failed'
                            : language === 'fa'
                            ? 'در انتظار پرداخت'
                            : 'Pending'}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full glass-panel text-[10px] font-bold">
                          {o.paymentMethod === 'wallet'
                            ? language === 'fa'
                              ? 'کیف پول'
                              : 'Wallet'
                            : 'Zarinpal'}
                        </span>
                        {o.promoCode && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#E27396]/15 text-[#B83D68] text-[10px] font-mono font-bold">
                            {o.promoCode}
                            {o.discountIrr && o.discountIrr > 0
                              ? ` (-${formatNumber(o.discountIrr, language)})`
                              : ''}
                          </span>
                        )}
                        {o.freeShippingApplied && (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 text-[10px] font-bold">
                            {language === 'fa' ? 'ارسال رایگان' : 'Free Shipping'}
                          </span>
                        )}
                        {!o.freeShippingApplied && typeof o.shippingFeeIrr === 'number' && o.shippingFeeIrr > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full glass-panel text-[10px] font-semibold text-[var(--text-muted)]">
                            {language === 'fa'
                              ? `پست: ${formatNumber(o.shippingFeeIrr, language)} ت`
                              : `Ship: ${formatNumber(o.shippingFeeIrr, language)} T`}
                          </span>
                        )}
                        {o.zarinpalRefId && (
                          <span className="text-[10px] font-mono text-[var(--text-muted)]" dir="ltr">
                            Ref: {o.zarinpalRefId}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-extrabold text-sm tabular-nums">
                          {`${formatNumber(
                            o.totalIrr && o.totalIrr > 0 ? o.totalIrr : o.totalUsd * TOMAN_PER_USD_CENT,
                            language
                          )} ${language === 'fa' ? 'تومان' : 'Toman'}`}
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {new Date(o.createdAt).toLocaleDateString(language === 'fa' ? 'fa-IR' : 'en-US')}
                        </span>
                      </div>
                    </div>

                    {o.shippingDetails && (
                      <div className="rounded-xl glass-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div>
                          <span className="font-bold">{o.shippingDetails.fullName || '—'}</span>
                          <span className="mx-2 text-[var(--text-muted)]">·</span>
                          <span dir="ltr" className="font-mono">
                            {o.shippingDetails.phone || '—'}
                          </span>
                        </div>
                        <div className="text-[var(--text-muted)]">
                          {o.shippingDetails.city ? `${o.shippingDetails.city} — ` : ''}
                          {o.shippingDetails.address || ''}
                          {o.shippingDetails.postalCode ? ` (${o.shippingDetails.postalCode})` : ''}
                        </div>
                      </div>
                    )}

                    {o.items && o.items.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {o.items.map((item, idx) => (
                          <span key={idx} className="rounded-full glass-panel px-3 py-1 text-[11px]">
                            {language === 'fa' ? item.nameFa || item.nameEn : item.nameEn || item.nameFa} ×{' '}
                            {formatNumber(item.quantity, language)}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-hairline)]">
                      <label className="text-[11px] font-bold text-[var(--text-muted)]">
                        {language === 'fa' ? 'وضعیت ارسال:' : 'Fulfillment:'}
                      </label>
                      <select
                        value={o.status}
                        onChange={(e) => updateOrderMutation.mutate({ id: o.id, status: e.target.value })}
                        className="rounded-full glass-panel px-3 py-1.5 text-xs font-bold outline-none"
                      >
                        {ORDER_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {language === 'fa' ? opt.fa : opt.en}
                          </option>
                        ))}
                      </select>

                      <label className="text-[11px] font-bold text-[var(--text-muted)] ms-2">
                        {language === 'fa' ? 'وضعیت پرداخت:' : 'Payment:'}
                      </label>
                      <select
                        value={o.paymentStatus || 'pending'}
                        onChange={(e) =>
                          updateOrderMutation.mutate({ id: o.id, paymentStatus: e.target.value })
                        }
                        className="rounded-full glass-panel px-3 py-1.5 text-xs font-bold outline-none"
                      >
                        {PAYMENT_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {language === 'fa' ? opt.fa : opt.en}
                          </option>
                        ))}
                      </select>

                      <div className="flex flex-wrap items-center gap-1.5 ms-auto">
                        <input
                          type="text"
                          dir="ltr"
                          value={
                            trackingDrafts[o.id] !== undefined
                              ? trackingDrafts[o.id]
                              : o.shippingDetails?.trackingCode || ''
                          }
                          onChange={(e) =>
                            setTrackingDrafts((prev) => ({ ...prev, [o.id]: e.target.value }))
                          }
                          placeholder={language === 'fa' ? 'کد رهگیری پستی…' : 'Postal tracking…'}
                          className="w-40 rounded-full glass-panel px-3 py-1 text-[11px] font-mono outline-none"
                        />
                        <button
                          type="button"
                          disabled={updateOrderMutation.isPending}
                          onClick={() =>
                            updateOrderMutation.mutate({
                              id: o.id,
                              trackingCode:
                                trackingDrafts[o.id] !== undefined
                                  ? trackingDrafts[o.id]
                                  : o.shippingDetails?.trackingCode || '',
                            })
                          }
                          className="rounded-full bg-[#E27396]/15 hover:bg-[#E27396]/25 text-[#B83D68] px-3 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                        >
                          {language === 'fa' ? 'ثبت کد پست' : 'Save Code'}
                        </button>
                        {isPaid ? (
                          <button
                            type="button"
                            onClick={() => setPrintableOrder(o)}
                            className="min-h-[30px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white px-3.5 py-1 text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-sm shadow-[#E27396]/25 cursor-pointer active:scale-95 transition-all whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>
                              {language === 'fa' ? 'چاپ برچسب پست و فاکتور' : 'Print Postal Label'}
                            </span>
                          </button>
                        ) : (
                          <span
                            title={
                              language === 'fa'
                                ? 'پس از پرداخت موفق مشتری، چاپ برچسب پستی فعال می‌شود'
                                : 'Postal label unlocks once payment completes'
                            }
                            className="rounded-full glass-panel px-3 py-1 text-[10px] font-semibold text-[var(--text-muted)] inline-flex items-center gap-1 opacity-75 whitespace-nowrap"
                          >
                            <Printer className="w-3 h-3" />
                            <span>
                              {language === 'fa' ? 'چاپ پس از پرداخت' : 'Print after payment'}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ================= TAB 2: PRODUCTS & EXCEL ================= */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          {/* Bulk Excel/CSV Import & Export */}
          <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-[#C8537A] dark:text-[#F2A0BA]" />
                <div>
                  <h2 className="font-display text-lg font-extrabold">
                    {language === 'fa'
                      ? 'ورود و خروجی گروهی اکسل / CSV'
                      : 'Bulk Excel / CSV Catalog Import & Export'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {language === 'fa'
                      ? 'افزودن یا بروزرسانی صدها محصول با هم از طریق فایل Excel (.xlsx / .csv)'
                      : 'Add or update hundreds of products at once via spreadsheet.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={downloadExcelTemplate}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full glass-sub text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {language === 'fa' ? 'نمونه Excel' : 'Excel Template'}
                </button>
                <button
                  type="button"
                  onClick={downloadCsvTemplate}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full glass-sub text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {language === 'fa' ? 'نمونه CSV' : 'CSV Template'}
                </button>
                <button
                  type="button"
                  onClick={exportCatalogExcel}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full glass-sub text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {language === 'fa' ? 'خروجی اکسل کاتالوگ' : 'Export Catalog'}
                </button>
              </div>
            </div>

            <input
              ref={spreadsheetInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              tabIndex={-1}
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const parsedRows = await parseSpreadsheetFile(file);
                  if (parsedRows.length === 0) {
                    showToast(
                      language === 'fa'
                        ? 'ردیف معتبری در فایل پیدا نشد.'
                        : 'No valid product rows found.'
                    );
                    return;
                  }
                  setImportPreviewRows(parsedRows);
                } catch {
                  showToast(
                    language === 'fa' ? 'خطا در خواندن فایل' : 'Failed to parse spreadsheet'
                  );
                } finally {
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              onClick={() => spreadsheetInputRef.current?.click()}
              className="w-full flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--border-hairline)] glass-sub p-4 cursor-pointer hover:border-[#E27396] transition-colors"
            >
              <Upload className="w-5 h-5 text-[#C8537A] dark:text-[#F2A0BA] mb-1" />
              <span className="text-xs font-bold">
                {language === 'fa'
                  ? 'انتخاب فایل اکسل (.xlsx, .xls) یا CSV'
                  : 'Select Excel (.xlsx / .xls) or CSV file'}
              </span>
            </button>

            {importPreviewRows.length > 0 && (
              <div className="space-y-3 rounded-2xl glass-sub p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold">
                    {language === 'fa'
                      ? `${formatNumber(importPreviewRows.length, language)} محصول آماده ثبت است`
                      : `${importPreviewRows.length} products ready to import`}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setImportPreviewRows([])}
                      className="min-h-[34px] px-3 rounded-full glass-panel text-xs font-bold cursor-pointer"
                    >
                      {language === 'fa' ? 'انصراف' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      disabled={bulkImportMutation.isPending}
                      onClick={() => bulkImportMutation.mutate(importPreviewRows)}
                      className="min-h-[34px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer"
                    >
                      {bulkImportMutation.isPending
                        ? language === 'fa'
                          ? 'در حال ثبت...'
                          : 'Importing...'
                        : language === 'fa'
                        ? 'ثبت نهایی در فروشگاه'
                        : 'Confirm Bulk Import'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Add Single Product */}
          <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-extrabold flex items-center gap-2">
                <Plus className="w-5 h-5 text-[#C8537A] dark:text-[#F2A0BA]" />
                {language === 'fa' ? 'افزودن محصول جدید به ویترین' : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddProductAdvanced((v) => !v)}
                className="min-h-[32px] px-3.5 rounded-full glass-sub text-[11px] font-bold cursor-pointer"
              >
                {showAddProductAdvanced
                  ? language === 'fa'
                    ? 'بستن جزئیات تخصصی'
                    : 'Hide Clinical Fields'
                  : language === 'fa'
                  ? 'جزئیات ترکیبات و هشدارها'
                  : 'Clinical & INCI Fields'}
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="flex gap-1.5">
                <input
                  value={newProd.sku}
                  onChange={(e) => setNewProd({ ...newProd, sku: e.target.value.toUpperCase() })}
                  placeholder="SKU (e.g. CB-NEW-01)"
                  dir="ltr"
                  className="flex-1 rounded-full glass-sub px-4 py-2.5 outline-none font-mono"
                />
                <button
                  type="button"
                  onClick={() =>
                    setNewProd((prev) => ({
                      ...prev,
                      sku: `CB-${Math.floor(1000 + Math.random() * 9000)}`,
                    }))
                  }
                  className="px-3 rounded-full glass-sub text-[10px] font-bold cursor-pointer"
                  title="Auto SKU"
                >
                  Auto
                </button>
              </div>
              <input
                value={newProd.nameFa}
                onChange={(e) => setNewProd({ ...newProd, nameFa: e.target.value })}
                placeholder={language === 'fa' ? 'نام فارسی محصول *' : 'Persian Name *'}
                className="rounded-full glass-sub px-4 py-2.5 outline-none"
              />
              <input
                value={newProd.nameEn}
                onChange={(e) => setNewProd({ ...newProd, nameEn: e.target.value })}
                placeholder={language === 'fa' ? 'نام انگلیسی (اختیاری)' : 'English Name'}
                dir="ltr"
                className="rounded-full glass-sub px-4 py-2.5 outline-none"
              />
              <input
                value={newProd.brand}
                onChange={(e) => setNewProd({ ...newProd, brand: e.target.value })}
                placeholder={language === 'fa' ? 'نام برند' : 'Brand'}
                className="rounded-full glass-sub px-4 py-2.5 outline-none"
              />

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5">
                  <select
                    value={newProd.category}
                    onChange={(e) => setNewProd({ ...newProd, category: e.target.value })}
                    className="flex-1 min-w-0 rounded-full glass-sub px-4 py-2.5 outline-none font-bold"
                  >
                    {allCategoryOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {language === 'fa' ? c.labelFa : c.labelEn}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setInlineQuickCategoryOpen((v) => !v)}
                    title={language === 'fa' ? 'افزودن دسته جدید' : 'Add new category'}
                    className="min-h-[38px] px-3 rounded-full glass-sub text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{language === 'fa' ? 'دسته جدید' : 'New'}</span>
                  </button>
                </div>
                {inlineQuickCategoryOpen && (
                  <div className="rounded-2xl glass-sub p-2.5 flex flex-wrap items-center gap-1.5 border border-[#E27396]/35">
                    <input
                      value={inlineQuickCatFa}
                      onChange={(e) => setInlineQuickCatFa(e.target.value)}
                      placeholder={language === 'fa' ? 'نام فارسی دسته *' : 'Persian Name *'}
                      className="flex-1 min-w-[110px] rounded-full glass-panel px-3 py-1.5 text-[11px] outline-none"
                    />
                    <input
                      value={inlineQuickCatEn}
                      onChange={(e) => setInlineQuickCatEn(e.target.value)}
                      placeholder={language === 'fa' ? 'نام انگلیسی (اختیاری)' : 'English Name'}
                      dir="ltr"
                      className="flex-1 min-w-[100px] rounded-full glass-panel px-3 py-1.5 text-[11px] outline-none"
                    />
                    <button
                      type="button"
                      disabled={saveCategoriesMutation.isPending}
                      onClick={() => {
                        const createdSlug = addManualCategory({
                          labelFa: inlineQuickCatFa,
                          labelEn: inlineQuickCatEn,
                          addHighlight: true,
                          selectInNewProd: true,
                        });
                        if (createdSlug) {
                          setInlineQuickCatFa('');
                          setInlineQuickCatEn('');
                          setInlineQuickCategoryOpen(false);
                        }
                      }}
                      className="min-h-[30px] px-3 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {language === 'fa' ? 'ثبت و انتخاب' : 'Add & Select'}
                    </button>
                  </div>
                )}
              </div>

              <select
                value={newProd.originCountry}
                onChange={(e) => setNewProd({ ...newProd, originCountry: e.target.value })}
                className="rounded-full glass-sub px-4 py-2.5 outline-none font-bold"
              >
                {PRODUCT_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {language === 'fa' ? `ساخت ${c.nameFa}` : `Made in ${c.nameEn}`}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2 rounded-full glass-sub px-4 py-2">
                <span className="text-[11px] font-bold text-[var(--text-muted)] shrink-0">
                  {language === 'fa' ? 'تومان:' : 'Toman:'}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={newProd.priceIrr}
                  onChange={(e) => {
                    const irr = parseEnglishInt(e.target.value, 0);
                    setNewProd((prev) => ({
                      ...prev,
                      priceIrr: irr,
                      priceUsd: priceSyncAuto ? Math.max(100, Math.round(irr / TOMAN_PER_USD_CENT)) : prev.priceUsd,
                    }));
                  }}
                  className="w-full bg-transparent outline-none font-bold"
                />
              </div>

              <div className="flex items-center gap-2 rounded-full glass-sub px-4 py-2">
                <span className="text-[11px] font-bold text-[var(--text-muted)] shrink-0">
                  {language === 'fa' ? 'تخفیف (٪):' : 'Discount (%):'}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={newProd.discountPercent}
                  onChange={(e) => {
                    const pct = Math.min(95, Math.max(0, parseEnglishInt(e.target.value, 0)));
                    setNewProd((prev) => ({ ...prev, discountPercent: pct }));
                  }}
                  className="w-full bg-transparent outline-none font-bold"
                />
              </div>

              <div className="flex items-center gap-2 rounded-full glass-sub px-4 py-2">
                <span className="text-[11px] font-bold text-[var(--text-muted)] shrink-0">
                  {language === 'fa' ? 'موجودی:' : 'Stock:'}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={newProd.stock}
                  onChange={(e) => {
                    const nextStock = parseEnglishInt(e.target.value, 0);
                    setNewProd((prev) => ({
                      ...prev,
                      stock: nextStock,
                      isAvailable: nextStock > 0,
                    }));
                  }}
                  className="w-full bg-transparent outline-none font-bold"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-2">
                <img
                  src={newProd.imageUrl || DEFAULT_PRODUCT_IMAGE}
                  alt="Preview"
                  className="w-11 h-11 rounded-2xl object-cover object-center border border-[var(--border-hairline)] shrink-0"
                />
                <input
                  value={newProd.imageUrl}
                  onChange={(e) => setNewProd({ ...newProd, imageUrl: e.target.value })}
                  placeholder={language === 'fa' ? 'لینک تصویر محصول' : 'Image URL (/uploads/...)'}
                  dir="ltr"
                  className="flex-1 min-w-0 w-full sm:w-auto rounded-full glass-sub px-4 py-2.5 outline-none"
                />
                <input
                  ref={newProdImageInputRef}
                  type="file"
                  accept="image/*"
                  tabIndex={-1}
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      void uploadProductImageFile(f, (url) =>
                        setNewProd((p) => ({ ...p, imageUrl: url }))
                      );
                    }
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => newProdImageInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full glass-sub px-4 py-2.5 cursor-pointer font-bold shrink-0 disabled:opacity-60"
                >
                  <ImagePlus className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />
                  <span>
                    {uploadingImage
                      ? language === 'fa'
                        ? 'آپلود...'
                        : 'Uploading...'
                      : language === 'fa'
                      ? 'آپلود عکس'
                      : 'Upload Image'}
                  </span>
                </button>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newProd.isAvailable}
                    onChange={(e) => setNewProd({ ...newProd, isAvailable: e.target.checked })}
                    className="accent-[#DF6B92]"
                  />
                  {language === 'fa' ? 'موجود در فروشگاه' : 'Available'}
                </label>
              </div>

              <input
                value={newProd.shortDescFa}
                onChange={(e) => setNewProd({ ...newProd, shortDescFa: e.target.value })}
                placeholder={language === 'fa' ? 'توضیح کوتاه فارسی' : 'Short Description (FA)'}
                className="sm:col-span-2 rounded-full glass-sub px-4 py-2.5 outline-none"
              />
              <input
                value={newProd.shortDescEn}
                onChange={(e) => setNewProd({ ...newProd, shortDescEn: e.target.value })}
                placeholder={language === 'fa' ? 'توضیح کوتاه انگلیسی' : 'Short Description (EN)'}
                dir="ltr"
                className="sm:col-span-2 rounded-full glass-sub px-4 py-2.5 outline-none"
              />

              <textarea
                rows={2}
                value={newProd.longDescFa}
                onChange={(e) => setNewProd({ ...newProd, longDescFa: e.target.value })}
                placeholder={language === 'fa' ? 'توضیحات کامل فارسی محصول' : 'Full Description (FA)'}
                className="sm:col-span-2 rounded-2xl glass-sub px-4 py-2.5 outline-none"
              />
              <textarea
                rows={2}
                value={newProd.applicationMethodFa}
                onChange={(e) => setNewProd({ ...newProd, applicationMethodFa: e.target.value })}
                placeholder={language === 'fa' ? 'روش و زمان مصرف فارسی' : 'How to Use (FA)'}
                className="sm:col-span-2 rounded-2xl glass-sub px-4 py-2.5 outline-none"
              />
            </div>

            {showAddProductAdvanced && (
              <div className="rounded-2xl glass-sub p-4 space-y-3 text-xs">
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    value={newProd.activeIngredientsText}
                    onChange={(e) => setNewProd({ ...newProd, activeIngredientsText: e.target.value })}
                    placeholder="Active ingredients (e.g. Niacinamide 5%, Panthenol 2%)"
                    dir="ltr"
                    className="rounded-full glass-panel px-4 py-2 outline-none"
                  />
                  <input
                    value={newProd.fullIngredientsText}
                    onChange={(e) => setNewProd({ ...newProd, fullIngredientsText: e.target.value })}
                    placeholder="Full INCI list (comma separated)"
                    dir="ltr"
                    className="rounded-full glass-panel px-4 py-2 outline-none"
                  />
                  <input
                    value={newProd.warningsFa}
                    onChange={(e) => setNewProd({ ...newProd, warningsFa: e.target.value })}
                    placeholder={language === 'fa' ? 'هشدارهای مصرف (فارسی)' : 'Warnings (FA)'}
                    className="rounded-full glass-panel px-4 py-2 outline-none"
                  />
                  <input
                    value={newProd.quantityFa}
                    onChange={(e) => setNewProd({ ...newProd, quantityFa: e.target.value })}
                    placeholder={language === 'fa' ? 'مقدار مصرف (مثال: ۲ قطره)' : 'Dose / Quantity (FA)'}
                    className="rounded-full glass-panel px-4 py-2 outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="font-bold text-[var(--text-muted)] self-center">
                    {language === 'fa' ? 'محدودیت ایمنی:' : 'Safety Flags:'}
                  </span>
                  {CONTRAINDICATION_OPTIONS.map((flag) => {
                    const active = newProd.contraindicatedFlags.includes(flag.id);
                    return (
                      <button
                        key={flag.id}
                        type="button"
                        onClick={() =>
                          setNewProd((prev) => ({
                            ...prev,
                            contraindicatedFlags: toggleArrayValue(prev.contraindicatedFlags, flag.id),
                          }))
                        }
                        className={`min-h-[30px] px-3 rounded-full text-[11px] font-bold cursor-pointer ${
                          active
                            ? 'bg-rose-500/20 text-rose-700 dark:text-rose-200 border border-rose-500/30'
                            : 'glass-panel text-[var(--text-muted)]'
                        }`}
                      >
                        {language === 'fa' ? flag.fa : flag.en}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => createProd.mutate()}
              disabled={
                (!newProd.nameFa.trim() && !newProd.nameEn.trim()) ||
                createProd.isPending ||
                uploadingImage
              }
              className="min-h-[44px] px-7 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold text-sm cursor-pointer disabled:opacity-50"
            >
              {createProd.isPending
                ? language === 'fa'
                  ? 'در حال ثبت...'
                  : 'Adding...'
                : language === 'fa'
                ? 'ثبت محصول در فروشگاه'
                : 'Add Product'}
            </button>
          </section>

          {/* Manual Category Management */}
          <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-extrabold flex items-center gap-2">
                  <Plus className="w-5 h-5 text-[#C8537A] dark:text-[#F2A0BA]" />
                  {language === 'fa'
                    ? 'افزودن و مدیریت دستی دسته‌بندی‌ها'
                    : 'Manual Category Management'}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {language === 'fa'
                    ? 'دسته‌بندی دلخواه بسازید تا در فرم ثبت محصول، فیلتر فروشگاه و هایلایت‌های بالای صفحه نمایش داده شود.'
                    : 'Create custom categories for product forms, catalog filters, and storefront highlights.'}
                </p>
              </div>
              <button
                type="button"
                disabled={saveCategoriesMutation.isPending}
                onClick={() =>
                  saveCategoriesMutation.mutate({
                    categoryOptions: allCategoryOptions,
                    toastFa: 'تغییرات نام دسته‌بندی‌ها ذخیره شد',
                    toastEn: 'Category labels saved',
                  })
                }
                className="min-h-[36px] px-4 rounded-full glass-sub text-xs font-extrabold text-[#C8537A] dark:text-[#F2A0BA] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{language === 'fa' ? 'ذخیره نام دسته‌ها' : 'Save Labels'}</span>
              </button>
            </div>

            <div className="rounded-2xl glass-sub p-3.5 space-y-3 text-xs">
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input
                  value={newCategoryForm.labelFa}
                  onChange={(e) => setNewCategoryForm((p) => ({ ...p, labelFa: e.target.value }))}
                  placeholder={language === 'fa' ? 'نام فارسی دسته‌بندی * (مثال: بادی اسپلش)' : 'Persian Name *'}
                  className="rounded-full glass-panel px-4 py-2.5 outline-none"
                />
                <input
                  value={newCategoryForm.labelEn}
                  onChange={(e) => setNewCategoryForm((p) => ({ ...p, labelEn: e.target.value }))}
                  placeholder={language === 'fa' ? 'نام انگلیسی (اختیاری)' : 'English Name (optional)'}
                  dir="ltr"
                  className="rounded-full glass-panel px-4 py-2.5 outline-none"
                />
                <input
                  value={newCategoryForm.id}
                  onChange={(e) => setNewCategoryForm((p) => ({ ...p, id: e.target.value }))}
                  placeholder={language === 'fa' ? 'شناسه انگلیسی (اختیاری - خودکار)' : 'Slug ID (optional)'}
                  dir="ltr"
                  className="rounded-full glass-panel px-4 py-2.5 outline-none font-mono"
                />
                <button
                  type="button"
                  disabled={
                    saveCategoriesMutation.isPending ||
                    (!newCategoryForm.labelFa.trim() && !newCategoryForm.labelEn.trim())
                  }
                  onClick={() => addManualCategory()}
                  className="min-h-[40px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {language === 'fa' ? 'افزودن دستی دسته‌بندی' : 'Add Category'}
                  </span>
                </button>
              </div>
              <label className="inline-flex items-center gap-2 text-[11px] font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={newCategoryForm.addHighlight}
                  onChange={(e) =>
                    setNewCategoryForm((p) => ({ ...p, addHighlight: e.target.checked }))
                  }
                  className="accent-[#DF6B92]"
                />
                <span>
                  {language === 'fa'
                    ? 'افزودن خودکار به نوار فیلتر دسته‌ها و دایره هایلایت فروشگاه'
                    : 'Automatically show in storefront category filter bar & highlights'}
                </span>
              </label>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-80 overflow-y-auto pe-1 text-xs">
              {allCategoryOptions.map((cat) => {
                const prodCount = categoryCounts.get(cat.id) || 0;
                const linkedHighlight = highlightsDraft.find(
                  (h) => h.filterKind === 'category' && h.filterValue === cat.id
                );
                return (
                  <div
                    key={cat.id}
                    className="rounded-2xl glass-sub p-2.5 space-y-2 border border-[var(--border-hairline)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <label
                          className="relative group w-9 h-9 rounded-full overflow-hidden border border-[#E27396]/40 shrink-0 cursor-pointer block"
                          title={language === 'fa' ? 'تغییر عکس هایلایت دسته' : 'Change category highlight image'}
                        >
                          <img
                            src={linkedHighlight?.imageUrl || DEFAULT_PRODUCT_IMAGE}
                            alt={cat.labelEn}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <ImagePlus className="w-3.5 h-3.5" />
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={uploadingImage || saveCategoriesMutation.isPending}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.currentTarget.value = '';
                              if (!file) return;
                              void uploadProductImageFile(
                                file,
                                (url) => persistCategoryHighlightImage(cat, url),
                                {
                                  fa: 'عکس آپلود شد و در حال ذخیره است...',
                                  en: 'Image uploaded, saving highlight...',
                                }
                              );
                            }}
                          />
                        </label>
                        <div className="min-w-0">
                          <span className="font-mono text-[10px] text-[var(--text-muted)] block truncate" dir="ltr">
                            {cat.id}
                          </span>
                          <label className="text-[10px] font-bold text-[#C8537A] dark:text-[#F2A0BA] cursor-pointer hover:underline inline-flex items-center gap-1">
                            <ImagePlus className="w-3 h-3" />
                            {language === 'fa' ? 'تغییر عکس' : 'Change photo'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={uploadingImage || saveCategoriesMutation.isPending}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.currentTarget.value = '';
                                if (!file) return;
                                void uploadProductImageFile(
                                  file,
                                  (url) => persistCategoryHighlightImage(cat, url),
                                  {
                                    fa: 'عکس آپلود شد و در حال ذخیره است...',
                                    en: 'Image uploaded, saving highlight...',
                                  }
                                );
                              }}
                            />
                          </label>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-bold text-[var(--text-muted)] tabular-nums">
                          {language === 'fa'
                            ? `${formatNumber(prodCount, language)} محصول`
                            : `${prodCount} items`}
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteManualCategory(cat.id)}
                          disabled={allCategoryOptions.length <= 1 || saveCategoriesMutation.isPending}
                          title={language === 'fa' ? 'حذف دسته‌بندی' : 'Delete category'}
                          className="w-7 h-7 rounded-full glass-panel text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        value={cat.labelFa}
                        onChange={(e) =>
                          setFilterConfigDraft((prev) => ({
                            ...prev,
                            categoryOptions: allCategoryOptions.map((x) =>
                              x.id === cat.id ? { ...x, labelFa: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder="نام فارسی"
                        className="rounded-full glass-panel px-2.5 py-1 text-[11px] outline-none"
                      />
                      <input
                        value={cat.labelEn}
                        dir="ltr"
                        onChange={(e) =>
                          setFilterConfigDraft((prev) => ({
                            ...prev,
                            categoryOptions: allCategoryOptions.map((x) =>
                              x.id === cat.id ? { ...x, labelEn: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder="English"
                        className="rounded-full glass-panel px-2.5 py-1 text-[11px] outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Inventory & Product List */}
          <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-extrabold">
                {language === 'fa' ? 'مدیریت کاتالوگ و موجودی' : 'Catalog & Inventory'}
                <span className="ms-2 text-xs text-[var(--text-muted)]">
                  ({formatNumber(filteredProducts.length, language)})
                </span>
              </h2>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3" />
                  <input
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder={language === 'fa' ? 'جستجوی نام، برند یا SKU…' : 'Search name, brand, SKU…'}
                    className="w-full rounded-full glass-sub ps-9 pe-3 py-2 text-xs outline-none"
                  />
                </div>
                <select
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="rounded-full glass-sub px-3 py-2 text-xs font-bold outline-none"
                >
                  <option value="all">{language === 'fa' ? 'همه دسته‌ها' : 'All Categories'}</option>
                  {allCategoryOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {language === 'fa' ? c.labelFa : c.labelEn}
                    </option>
                  ))}
                </select>
                <select
                  value={productStatusFilter}
                  onChange={(e) =>
                    setProductStatusFilter(
                      e.target.value as 'all' | 'active' | 'draft' | 'archived'
                    )
                  }
                  className="rounded-full glass-sub px-3 py-2 text-xs font-bold outline-none"
                >
                  <option value="all">{language === 'fa' ? 'همه وضعیت‌ها' : 'All Status'}</option>
                  <option value="active">{language === 'fa' ? 'فعال' : 'Active'}</option>
                  <option value="draft">{language === 'fa' ? 'پیش‌نویس' : 'Draft'}</option>
                  <option value="archived">{language === 'fa' ? 'بایگانی‌شده' : 'Archived'}</option>
                </select>
              </div>
            </div>

            {/* Comprehensive Bulk Edit Hub: Selection + Quick Status/Availability + Stock/Price/Discount/Metadata */}
            {(() => {
              const targetIds =
                bulkTargetScope === 'selected'
                  ? selectedProductIds
                  : filteredProducts.map((p) => p.id);
              const targetCount = targetIds.length;
              const bulkBusy = bulkEditMutation.isPending || bulkDeleteMutation.isPending;
              const knownBrands = Array.from(
                new Set((data?.products || []).map((p) => p.brand).filter(Boolean))
              );

              return (
                <div className="rounded-3xl glass-sub p-3.5 sm:p-4 space-y-3.5 text-xs border border-[var(--border-hairline)]">
                  {/* Top Row: Select All, Scope Switcher, Quick Delete */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex items-center gap-2 font-extrabold cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={
                            filteredProducts.length > 0 &&
                            filteredProducts.every((p) => selectedProductIds.includes(p.id))
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedProductIds(filteredProducts.map((p) => p.id));
                              setBulkTargetScope('selected');
                            } else {
                              setSelectedProductIds([]);
                            }
                          }}
                          className="w-4 h-4 accent-[#DF6B92] cursor-pointer"
                        />
                        <span>
                          {language === 'fa'
                            ? `انتخاب همه (${formatNumber(filteredProducts.length, language)})`
                            : `Select All (${filteredProducts.length})`}
                        </span>
                      </label>

                      {selectedProductIds.length > 0 && (
                        <>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#DF6B92]/15 text-[#B83D68] font-extrabold tabular-nums">
                            {language === 'fa'
                              ? `${formatNumber(selectedProductIds.length, language)} انتخاب‌شده`
                              : `${selectedProductIds.length} selected`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedProductIds([])}
                            className="text-[11px] font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {language === 'fa' ? 'پاک کردن انتخاب' : 'Clear'}
                          </button>
                        </>
                      )}
                    </div>

                    {/* Target Scope Toggle */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-[var(--text-muted)]">
                        {language === 'fa' ? 'محدوده ویرایش گروهی:' : 'Target scope:'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setBulkTargetScope('selected')}
                        className={`min-h-[30px] px-3 rounded-full text-[11px] font-bold transition-all cursor-pointer tabular-nums ${
                          bulkTargetScope === 'selected'
                            ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                            : 'glass-panel text-[var(--text-muted)]'
                        }`}
                      >
                        {language === 'fa'
                          ? `انتخابی‌ها (${formatNumber(selectedProductIds.length, language)})`
                          : `Selected (${selectedProductIds.length})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkTargetScope('filtered')}
                        className={`min-h-[30px] px-3 rounded-full text-[11px] font-bold transition-all cursor-pointer tabular-nums ${
                          bulkTargetScope === 'filtered'
                            ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                            : 'glass-panel text-[var(--text-muted)]'
                        }`}
                      >
                        {language === 'fa'
                          ? `کل لیست فعلی (${formatNumber(filteredProducts.length, language)})`
                          : `All Filtered (${filteredProducts.length})`}
                      </button>
                    </div>
                  </div>

                  {/* Row 2: One-Click Bulk Availability, Deactivate, Archive & Delete */}
                  <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[var(--border-hairline)]">
                    <span className="inline-flex items-center gap-1 font-extrabold text-[#B83D68] me-1">
                      <Layers className="w-3.5 h-3.5" />
                      <span>{language === 'fa' ? 'عملیات فوری گروهی:' : 'Quick Bulk:'}</span>
                    </span>

                    <button
                      type="button"
                      disabled={targetCount === 0 || bulkBusy}
                      onClick={() =>
                        bulkEditMutation.mutate({
                          targetScope: bulkTargetScope,
                          ids: targetIds,
                          action: {
                            type: 'make_available',
                            defaultStockIfZero: 10,
                            activateStatus: true,
                          },
                        })
                      }
                      className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {language === 'fa'
                          ? `موجود و فعال کن (${formatNumber(targetCount, language)})`
                          : `Make Available (${targetCount})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={targetCount === 0 || bulkBusy}
                      onClick={() =>
                        bulkEditMutation.mutate({
                          targetScope: bulkTargetScope,
                          ids: targetIds,
                          action: { type: 'make_unavailable' },
                        })
                      }
                      className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full glass-panel text-amber-700 border border-amber-500/35 font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>
                        {language === 'fa'
                          ? `ناموجود کن (${formatNumber(targetCount, language)})`
                          : `Mark Out of Stock (${targetCount})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={targetCount === 0 || bulkBusy}
                      onClick={() =>
                        bulkEditMutation.mutate({
                          targetScope: bulkTargetScope,
                          ids: targetIds,
                          action: { type: 'set_status', status: 'draft' },
                        })
                      }
                      className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full glass-panel text-[var(--text-primary)] font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                    >
                      <EyeOff className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      <span>
                        {language === 'fa'
                          ? `غیرفعال (پیش‌نویس)`
                          : 'Deactivate (Draft)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={targetCount === 0 || bulkBusy}
                      onClick={() =>
                        bulkEditMutation.mutate({
                          targetScope: bulkTargetScope,
                          ids: targetIds,
                          action: { type: 'set_status', status: 'archived' },
                        })
                      }
                      className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full glass-panel text-[var(--text-muted)] font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>{language === 'fa' ? 'بایگانی گروهی' : 'Archive'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={targetCount === 0 || bulkBusy}
                      onClick={() =>
                        setBulkDeleteConfirm({
                          mode: bulkTargetScope === 'filtered' ? 'all' : 'selected',
                        })
                      }
                      className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full bg-rose-600/12 text-rose-700 border border-rose-500/30 font-extrabold cursor-pointer disabled:opacity-45 ms-auto whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {language === 'fa'
                          ? `حذف گروهی (${formatNumber(targetCount, language)})`
                          : `Delete (${targetCount})`}
                      </span>
                    </button>
                  </div>

                  {/* Row 3: Tabbed Bulk Editors (Stock / Price / Discount / Category & Brand & Flags) */}
                  <div className="pt-2.5 border-t border-[var(--border-hairline)] space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'stock', fa: 'موجودی گروهی', en: 'Bulk Stock', icon: Package },
                          { id: 'price', fa: 'قیمت گروهی', en: 'Bulk Price', icon: Coins },
                          { id: 'discount', fa: 'تخفیف گروهی', en: 'Bulk Discount', icon: Percent },
                          {
                            id: 'meta',
                            fa: 'دسته‌بندی، برند و برچسب',
                            en: 'Category, Brand & Flags',
                            icon: SlidersHorizontal,
                          },
                        ] as const
                      ).map((tab) => {
                        const Icon = tab.icon;
                        const active = bulkEditTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setBulkEditTab(tab.id)}
                            className={`inline-flex items-center gap-1.5 min-h-[32px] px-3.5 rounded-full text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                                : 'glass-panel text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{language === 'fa' ? tab.fa : tab.en}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Tab Panel: Bulk Stock */}
                    {bulkEditTab === 'stock' && (
                      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl glass-panel p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex rounded-full glass-sub p-0.5 gap-1">
                            {(
                              [
                                { id: 'add', fa: 'افزایش (+)', en: 'Add (+)' },
                                { id: 'subtract', fa: 'کاهش (-)', en: 'Subtract (-)' },
                                { id: 'set', fa: 'تنظیم ثابت (=)', en: 'Set Exact (=)' },
                              ] as const
                            ).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setBulkStockMode(m.id)}
                                className={`min-h-[28px] px-3 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
                                  bulkStockMode === m.id
                                    ? 'bg-[#C8537A] text-white'
                                    : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {language === 'fa' ? m.fa : m.en}
                              </button>
                            ))}
                          </div>

                          <div className="inline-flex items-center gap-1.5 rounded-full glass-sub px-3 py-1">
                            <input
                              type="text"
                              inputMode="numeric"
                              dir="ltr"
                              value={bulkStockAmount}
                              onChange={(e) =>
                                setBulkStockAmount(Math.max(0, parseEnglishInt(e.target.value, 0)))
                              }
                              className="w-12 bg-transparent outline-none font-extrabold text-center tabular-nums"
                            />
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {language === 'fa' ? 'عدد' : 'pcs'}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            {[5, 10, 20, 50].map((amt) => (
                              <button
                                key={amt}
                                type="button"
                                onClick={() => setBulkStockAmount(amt)}
                                className={`min-h-[28px] px-2.5 rounded-full text-[11px] font-bold cursor-pointer tabular-nums ${
                                  bulkStockAmount === amt
                                    ? 'bg-[#DF6B92]/20 text-[#B83D68]'
                                    : 'glass-sub text-[var(--text-muted)]'
                                }`}
                              >
                                {bulkStockMode === 'add' ? `+${formatNumber(amt, language)}` : formatNumber(amt, language)}
                              </button>
                            ))}
                          </div>

                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={bulkAutoEnableStock}
                              onChange={(e) => setBulkAutoEnableStock(e.target.checked)}
                              className="w-3.5 h-3.5 accent-[#DF6B92]"
                            />
                            <span>
                              {language === 'fa'
                                ? 'موجود و فعال‌سازی خودکار در صورت > ۰'
                                : 'Auto-enable when stock > 0'}
                            </span>
                          </label>
                        </div>

                        <button
                          type="button"
                          disabled={targetCount === 0 || bulkBusy}
                          onClick={() =>
                            bulkEditMutation.mutate({
                              targetScope: bulkTargetScope,
                              ids: targetIds,
                              action: {
                                type: 'adjust_stock',
                                mode: bulkStockMode,
                                amount: bulkStockAmount,
                                autoEnableWhenInStock: bulkAutoEnableStock,
                              },
                            })
                          }
                          className="min-h-[34px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                        >
                          {language === 'fa'
                            ? `اعمال موجودی (${formatNumber(targetCount, language)})`
                            : `Apply Stock (${targetCount})`}
                        </button>
                      </div>
                    )}

                    {/* Tab Panel: Bulk Price */}
                    {bulkEditTab === 'price' && (
                      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl glass-panel p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={bulkPriceMode}
                            onChange={(e) =>
                              setBulkPriceMode(e.target.value as typeof bulkPriceMode)
                            }
                            className="rounded-full glass-sub px-3 py-1.5 text-xs font-bold outline-none"
                          >
                            <option value="percent_increase">
                              {language === 'fa' ? 'افزایش درصدی قیمت (+٪)' : 'Increase by %'}
                            </option>
                            <option value="percent_decrease">
                              {language === 'fa' ? 'کاهش درصدی قیمت (-٪)' : 'Decrease by %'}
                            </option>
                            <option value="add_irr">
                              {language === 'fa' ? 'افزایش مبلغ ثابت (تومان)' : 'Add Toman'}
                            </option>
                            <option value="subtract_irr">
                              {language === 'fa' ? 'کاهش مبلغ ثابت (تومان)' : 'Subtract Toman'}
                            </option>
                            <option value="set_irr">
                              {language === 'fa' ? 'تنظیم قیمت ثابت (تومان)' : 'Set Exact Toman'}
                            </option>
                          </select>

                          <div className="inline-flex items-center gap-1.5 rounded-full glass-sub px-3 py-1">
                            <input
                              type="text"
                              inputMode="numeric"
                              dir="ltr"
                              value={bulkPriceValue}
                              onChange={(e) =>
                                setBulkPriceValue(Math.max(0, parseEnglishInt(e.target.value, 0)))
                              }
                              className="w-24 bg-transparent outline-none font-extrabold text-center tabular-nums"
                            />
                            <span className="text-[11px] font-bold text-[var(--text-muted)]">
                              {bulkPriceMode.startsWith('percent')
                                ? '%'
                                : language === 'fa'
                                ? 'تومان'
                                : 'Toman'}
                            </span>
                          </div>

                          {bulkPriceMode.startsWith('percent') && (
                            <div className="flex items-center gap-1">
                              {[5, 10, 15, 25].map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() => setBulkPriceValue(pct)}
                                  className={`min-h-[28px] px-2.5 rounded-full text-[11px] font-bold cursor-pointer tabular-nums ${
                                    bulkPriceValue === pct
                                      ? 'bg-[#DF6B92]/20 text-[#B83D68]'
                                      : 'glass-sub text-[var(--text-muted)]'
                                  }`}
                                >
                                  {formatNumber(pct, language)}٪
                                </button>
                              ))}
                            </div>
                          )}

                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={bulkRoundThousand}
                              onChange={(e) => setBulkRoundThousand(e.target.checked)}
                              className="w-3.5 h-3.5 accent-[#DF6B92]"
                            />
                            <span>
                              {language === 'fa' ? 'رُند به ۱٬۰۰۰ تومان' : 'Round to 1,000'}
                            </span>
                          </label>
                        </div>

                        <button
                          type="button"
                          disabled={targetCount === 0 || bulkBusy}
                          onClick={() =>
                            bulkEditMutation.mutate({
                              targetScope: bulkTargetScope,
                              ids: targetIds,
                              action: {
                                type: 'adjust_price',
                                mode: bulkPriceMode,
                                value: bulkPriceValue,
                                roundToThousand: bulkRoundThousand,
                              },
                            })
                          }
                          className="min-h-[34px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                        >
                          {language === 'fa'
                            ? `اعمال قیمت (${formatNumber(targetCount, language)})`
                            : `Apply Price (${targetCount})`}
                        </button>
                      </div>
                    )}

                    {/* Tab Panel: Bulk Discount */}
                    {bulkEditTab === 'discount' && (
                      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl glass-panel p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 rounded-full glass-sub px-3 py-1">
                            <input
                              type="text"
                              inputMode="numeric"
                              dir="ltr"
                              value={bulkDiscountInput}
                              onChange={(e) =>
                                setBulkDiscountInput(
                                  Math.min(95, Math.max(0, parseEnglishInt(e.target.value, 0)))
                                )
                              }
                              className="w-10 bg-transparent outline-none font-extrabold text-center tabular-nums"
                            />
                            <span className="text-[11px] font-bold text-[var(--text-muted)]">%</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {[0, 10, 20, 30, 50].map((pct) => (
                              <button
                                key={pct}
                                type="button"
                                onClick={() => setBulkDiscountInput(pct)}
                                className={`min-h-[28px] px-2.5 rounded-full text-[11px] font-bold cursor-pointer tabular-nums ${
                                  bulkDiscountInput === pct
                                    ? 'bg-[#C8537A] text-white'
                                    : 'glass-sub text-[var(--text-muted)]'
                                }`}
                              >
                                {pct === 0
                                  ? language === 'fa'
                                    ? '۰٪ (حذف)'
                                    : '0% (Clear)'
                                  : `${formatNumber(pct, language)}٪`}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={targetCount === 0 || bulkBusy}
                          onClick={() =>
                            bulkEditMutation.mutate({
                              targetScope: bulkTargetScope,
                              ids: targetIds,
                              action: {
                                type: 'set_discount',
                                discountPercent: bulkDiscountInput,
                              },
                            })
                          }
                          className="min-h-[34px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                        >
                          {language === 'fa'
                            ? `اعمال تخفیف (${formatNumber(targetCount, language)})`
                            : `Apply Discount (${targetCount})`}
                        </button>
                      </div>
                    )}

                    {/* Tab Panel: Bulk Category, Brand & Flags */}
                    {bulkEditTab === 'meta' && (
                      <div className="rounded-2xl glass-panel p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <div className="flex items-center gap-1.5">
                            <select
                              value={bulkCategoryDraft}
                              onChange={(e) => setBulkCategoryDraft(e.target.value)}
                              className="rounded-full glass-sub px-3 py-1.5 text-xs font-bold outline-none"
                            >
                              {allCategoryOptions.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {language === 'fa' ? c.labelFa : c.labelEn}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={targetCount === 0 || bulkBusy || !bulkCategoryDraft}
                              onClick={() =>
                                bulkEditMutation.mutate({
                                  targetScope: bulkTargetScope,
                                  ids: targetIds,
                                  action: { type: 'set_category', category: bulkCategoryDraft },
                                })
                              }
                              className="min-h-[32px] px-3.5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                            >
                              {language === 'fa' ? 'تغییر دسته' : 'Set Category'}
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              list="bulk-brand-datalist"
                              value={bulkBrandDraft}
                              onChange={(e) => setBulkBrandDraft(e.target.value)}
                              placeholder={language === 'fa' ? 'نام برند جدید…' : 'Brand name…'}
                              className="w-36 rounded-full glass-sub px-3 py-1.5 text-xs outline-none"
                            />
                            <datalist id="bulk-brand-datalist">
                              {knownBrands.map((b) => (
                                <option key={b} value={b} />
                              ))}
                            </datalist>
                            <button
                              type="button"
                              disabled={targetCount === 0 || bulkBusy || !bulkBrandDraft.trim()}
                              onClick={() =>
                                bulkEditMutation.mutate({
                                  targetScope: bulkTargetScope,
                                  ids: targetIds,
                                  action: { type: 'set_brand', brand: bulkBrandDraft.trim() },
                                })
                              }
                              className="min-h-[32px] px-3.5 rounded-full glass-sub text-[#B83D68] font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                            >
                              {language === 'fa' ? 'تغییر برند' : 'Set Brand'}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[var(--border-hairline)]">
                          <div className="flex items-center gap-1.5">
                            <select
                              value={bulkCountryDraft}
                              onChange={(e) => setBulkCountryDraft(e.target.value)}
                              className="rounded-full glass-sub px-3 py-1.5 text-xs font-bold outline-none"
                            >
                              {PRODUCT_COUNTRIES.map((c) => (
                                <option key={c.code} value={c.code}>
                                  {language === 'fa' ? c.nameFa : c.nameEn}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={targetCount === 0 || bulkBusy}
                              onClick={() =>
                                bulkEditMutation.mutate({
                                  targetScope: bulkTargetScope,
                                  ids: targetIds,
                                  action: { type: 'set_country', originCountry: bulkCountryDraft },
                                })
                              }
                              className="min-h-[32px] px-3.5 rounded-full glass-sub text-[#B83D68] font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                            >
                              {language === 'fa' ? 'تغییر کشور سازنده' : 'Set Country'}
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold text-[var(--text-muted)] me-1">
                              {language === 'fa' ? 'ایمنی بارداری:' : 'Pregnancy:'}
                            </span>
                            <button
                              type="button"
                              disabled={targetCount === 0 || bulkBusy}
                              onClick={() =>
                                bulkEditMutation.mutate({
                                  targetScope: bulkTargetScope,
                                  ids: targetIds,
                                  action: { type: 'set_pregnancy_safe', pregnancySafe: true },
                                })
                              }
                              className="min-h-[30px] px-3 rounded-full glass-sub text-[11px] font-bold text-emerald-700 cursor-pointer disabled:opacity-45"
                            >
                              {language === 'fa' ? 'ایمن در بارداری' : 'Pregnancy Safe'}
                            </button>
                            <button
                              type="button"
                              disabled={targetCount === 0 || bulkBusy}
                              onClick={() =>
                                bulkEditMutation.mutate({
                                  targetScope: bulkTargetScope,
                                  ids: targetIds,
                                  action: { type: 'set_pregnancy_safe', pregnancySafe: false },
                                })
                              }
                              className="min-h-[30px] px-3 rounded-full glass-sub text-[11px] font-bold text-amber-700 cursor-pointer disabled:opacity-45"
                            >
                              {language === 'fa' ? 'احتیاط در بارداری' : 'Pregnancy Caution'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Inline Confirmation Bar for Bulk / One-Click Delete */}
                  {bulkDeleteConfirm && (
                    <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-3 flex flex-wrap items-center justify-between gap-2.5">
                      <span className="font-extrabold text-rose-700">
                        {bulkDeleteConfirm.mode === 'all'
                          ? language === 'fa'
                            ? `آیا از حذف یکجای ${formatNumber(filteredProducts.length, language)} محصول (طبق فیلتر فعلی) مطمئن هستید؟`
                            : `Delete all ${filteredProducts.length} matching products?`
                          : language === 'fa'
                          ? `آیا از حذف گروهی ${formatNumber(selectedProductIds.length, language)} محصول انتخاب‌شده مطمئن هستید؟`
                          : `Delete ${selectedProductIds.length} selected products?`}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={bulkDeleteMutation.isPending}
                          onClick={() =>
                            bulkDeleteMutation.mutate(
                              bulkDeleteConfirm.mode === 'all'
                                ? {
                                    ids: filteredProducts.map((p) => p.id),
                                    deleteAll: false,
                                    permanent: true,
                                  }
                                : { ids: selectedProductIds, permanent: true }
                            )
                          }
                          className="min-h-[32px] px-3.5 rounded-full bg-rose-600 text-white font-bold cursor-pointer"
                        >
                          {language === 'fa' ? 'تایید حذف دائم' : 'Confirm Permanent Delete'}
                        </button>
                        <button
                          type="button"
                          disabled={bulkDeleteMutation.isPending}
                          onClick={() =>
                            bulkDeleteMutation.mutate(
                              bulkDeleteConfirm.mode === 'all'
                                ? {
                                    ids: filteredProducts.map((p) => p.id),
                                    deleteAll: false,
                                    permanent: false,
                                  }
                                : { ids: selectedProductIds, permanent: false }
                            )
                          }
                          className="min-h-[32px] px-3.5 rounded-full glass-panel font-bold cursor-pointer"
                        >
                          {language === 'fa' ? 'فقط بایگانی گروهی' : 'Archive Instead'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkDeleteConfirm(null)}
                          className="min-h-[32px] px-3 rounded-full glass-sub font-bold cursor-pointer"
                        >
                          {language === 'fa' ? 'انصراف' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="space-y-2.5 max-h-[640px] overflow-y-auto pe-1">
              {filteredProducts.map((p) => {
                const isSelected = selectedProductIds.includes(p.id);
                const prodPricing = applyProductDiscount(p.priceUsd, p.priceIrr, p.discountPercent);
                const draftPct = rowDiscountDraft[p.id] ?? (p.discountPercent ?? 0);
                return (
                <div
                  key={p.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl glass-sub px-3.5 py-2.5 text-xs ${
                    p.status === 'archived' ? 'opacity-65' : ''
                  } ${isSelected ? 'ring-2 ring-[#DF6B92]/60' : ''}`}
                >
                  <div className="flex items-center gap-3 min-w-0 w-full sm:w-auto sm:flex-1">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={(e) => {
                        setSelectedProductIds((prev) =>
                          e.target.checked
                            ? Array.from(new Set([...prev, p.id]))
                            : prev.filter((id) => id !== p.id)
                        );
                      }}
                      aria-label={`Select ${p.nameFa || p.nameEn}`}
                      className="w-4 h-4 accent-[#DF6B92] shrink-0 cursor-pointer"
                    />
                    <img
                      src={p.imageUrl}
                      alt={p.nameEn}
                      className="w-12 h-12 rounded-2xl object-cover object-center shrink-0 border border-[var(--border-hairline)]"
                    />
                    <div className="min-w-0">
                      <p className="font-extrabold flex items-center gap-1.5 flex-wrap">
                        <span className="truncate">{language === 'fa' ? p.nameFa : p.nameEn}</span>
                        <CountryFlag country={p.originCountry} />
                        {prodPricing.hasDiscount && (
                          <span className="px-2 py-0.5 rounded-full bg-[#DF6B92]/15 text-[#B83D68] dark:text-[#F7B3C9] text-[10px] font-extrabold tabular-nums">
                            {language === 'fa'
                              ? `${formatNumber(prodPricing.discountPercent, language)}٪ تخفیف`
                              : `${prodPricing.discountPercent}% OFF`}
                          </span>
                        )}
                        {p.status !== 'active' && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px]">
                            {p.status}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate tabular-nums">
                        {p.brand} ·{' '}
                        <span>
                          {categoryLabelMap.get(p.category)
                            ? language === 'fa'
                              ? categoryLabelMap.get(p.category)!.labelFa
                              : categoryLabelMap.get(p.category)!.labelEn
                            : p.category.replace(/_/g, ' ')}
                        </span>{' '}
                        · <span className="font-mono">{p.sku}</span> ·{' '}
                        {prodPricing.hasDiscount ? (
                          <>
                            <span className="font-bold text-[#B83D68] dark:text-[#F7B3C9]">
                              {formatNumber(prodPricing.finalIrr, language)}
                            </span>{' '}
                            <span className="line-through opacity-70">
                              {formatNumber(prodPricing.originalIrr, language)}
                            </span>{' '}
                            {language === 'fa' ? 'تومان' : 'Toman'}
                          </>
                        ) : (
                          <>
                            {formatNumber(p.priceIrr, language)}{' '}
                            {language === 'fa' ? 'تومان' : 'Toman'}
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* Single Product Quick Discount Control */}
                    <div className="inline-flex items-center gap-1 rounded-full glass-panel px-2 py-0.5">
                      <span className="text-[10px] font-bold text-[#B83D68] dark:text-[#F7B3C9]">
                        %
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        aria-label={language === 'fa' ? 'درصد تخفیف تکی' : 'Single discount %'}
                        value={draftPct}
                        onChange={(e) => {
                          const val = Math.min(95, Math.max(0, parseEnglishInt(e.target.value, 0)));
                          setRowDiscountDraft((prev) => ({ ...prev, [p.id]: val }));
                        }}
                        className="w-8 bg-transparent outline-none text-center font-bold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateProductQuick.mutate({
                            id: p.id,
                            patch: { discountPercent: draftPct },
                          })
                        }
                        className="px-2 py-0.5 rounded-full bg-[#DF6B92]/15 text-[#B83D68] dark:text-[#F7B3C9] text-[10px] font-extrabold cursor-pointer"
                      >
                        {language === 'fa' ? 'ثبت تخفیف' : 'Set'}
                      </button>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        p.isAvailable && p.stock > 0
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {language === 'fa'
                        ? `موجودی: ${formatNumber(p.stock, language)}`
                        : `Stock: ${p.stock}`}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        updateProductQuick.mutate({
                          id: p.id,
                          patch: { stock: p.stock + 5, isAvailable: true, status: 'active' },
                        })
                      }
                      className="min-h-[30px] px-2.5 rounded-full glass-panel font-bold cursor-pointer"
                    >
                      +5
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updateProductQuick.mutate({
                          id: p.id,
                          patch: { isAvailable: !p.isAvailable },
                        })
                      }
                      className="min-h-[30px] px-2.5 rounded-full glass-panel font-bold cursor-pointer"
                    >
                      {p.isAvailable
                        ? language === 'fa'
                          ? 'ناموجود کن'
                          : 'Disable'
                        : language === 'fa'
                        ? 'موجود کن'
                        : 'Enable'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditProduct(p)}
                      className="inline-flex items-center gap-1 min-h-[30px] px-3 rounded-full glass-panel font-bold text-[#C8537A] dark:text-[#F2A0BA] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {language === 'fa' ? 'ویرایش' : 'Edit'}
                    </button>

                    {p.status === 'archived' ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateProductQuick.mutate({
                            id: p.id,
                            patch: { status: 'active', isAvailable: p.stock > 0 },
                          })
                        }
                        className="inline-flex items-center gap-1 min-h-[30px] px-2.5 rounded-full glass-panel font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {language === 'fa' ? 'بازیابی' : 'Restore'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => archiveOrDeleteProduct.mutate({ id: p.id, permanent: false })}
                        className="inline-flex items-center gap-1 min-h-[30px] px-2.5 rounded-full glass-panel text-[var(--text-muted)] cursor-pointer"
                        title={language === 'fa' ? 'بایگانی' : 'Archive'}
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {confirmDeleteSingleId === p.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => archiveOrDeleteProduct.mutate({ id: p.id, permanent: true })}
                          className="min-h-[30px] px-2.5 rounded-full bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                        >
                          {language === 'fa' ? 'تایید حذف' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSingleId(null)}
                          className="min-h-[30px] px-2 rounded-full glass-panel text-[10px] font-bold cursor-pointer"
                        >
                          {language === 'fa' ? 'لغو' : 'No'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSingleId(p.id)}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-full glass-panel text-rose-600 dark:text-rose-300 cursor-pointer"
                        title={language === 'fa' ? 'حذف دائم' : 'Delete permanently'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ================= TAB 3: STOREFRONT KEYS & HIGHLIGHTS ================= */}
      {activeTab === 'storefront' && (
        <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="w-5 h-5 text-[#C8537A] dark:text-[#F2A0BA]" />
              <div>
                <h2 className="font-display text-lg font-extrabold">
                  {language === 'fa'
                    ? 'کلیدهای نمایش ویترین و هایلایت‌ها'
                    : 'Storefront Toggles, Highlights & Filter Variables'}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {language === 'fa'
                    ? 'تمام کلیدهای روشن/خاموش‌کردن بخش‌های فروشگاه، چیدمان کارت‌ها، هایلایت‌های دایره‌ای و متغیرهای فیلتر از این بخش کنترل می‌شوند.'
                    : 'Toggle any storefront section or card badge, edit circular highlights, and manage filter options.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setHighlightsDraft(DEFAULT_STOREFRONT_HIGHLIGHTS);
                  setFilterConfigDraft(normalizeStorefrontFilterConfig(DEFAULT_STOREFRONT_FILTER_CONFIG));
                }}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full glass-sub text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {language === 'fa' ? 'بازگشت پیش‌فرض' : 'Reset'}
              </button>
              <button
                type="button"
                disabled={saveStorefrontConfig.isPending}
                onClick={() => saveStorefrontConfig.mutate()}
                className="min-h-[38px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-md shadow-[#E27396]/25 cursor-pointer disabled:opacity-50"
              >
                {saveStorefrontConfig.isPending
                  ? language === 'fa'
                    ? 'در حال ذخیره...'
                    : 'Saving...'
                  : language === 'fa'
                  ? 'ذخیره تغییرات ویترین'
                  : 'Save Storefront'}
              </button>
            </div>
          </div>

          {/* All 16 Visibility Switches */}
          <div className="space-y-3 pt-2 border-t border-[var(--border-hairline)] text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold">
                {language === 'fa'
                  ? 'کلیدهای فعال‌سازی بخش‌های ویترین و کارت محصول:'
                  : 'Storefront & Product Card Switches:'}
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-1.5">
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {language === 'fa' ? 'ستون پیش‌فرض:' : 'Default Grid:'}
                  </span>
                  {([2, 3] as const).map((cols) => (
                    <button
                      key={cols}
                      type="button"
                      onClick={() =>
                        setFilterConfigDraft((prev) => ({ ...prev, defaultGridCols: cols }))
                      }
                      className={`min-h-[30px] px-3 rounded-full text-[11px] font-bold cursor-pointer ${
                        filterConfigDraft.defaultGridCols === cols
                          ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                          : 'glass-sub text-[var(--text-muted)]'
                      }`}
                    >
                      {language === 'fa' ? `${cols} لاین` : `${cols} Cols`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {(
                [
                  { key: 'showGridColsToggle', fa: 'دکمه ۲/۳ لاینی', en: '2/3 Cols Button' },
                  { key: 'showSearchBar', fa: 'نوار جستجو', en: 'Search Bar' },
                  { key: 'showHighlights', fa: 'هایلایت‌های دایره‌ای', en: 'Top Highlights' },
                  { key: 'showSkinTypeBar', fa: 'نوار نوع پوست', en: 'Skin Type Bar' },
                  { key: 'showBrandBar', fa: 'نوار فیلتر برند', en: 'Brand Filter Bar' },
                  { key: 'showCategoryPills', fa: 'کلیدهای دسته‌بندی', en: 'Category Filter Pills' },
                  { key: 'showAdvancedFilters', fa: 'پنل فیلترهای تخصصی', en: 'Advanced Filters' },
                  { key: 'showSortControl', fa: 'مرتب‌سازی قیمت', en: 'Sort Options' },
                  { key: 'showCountryFilter', fa: 'فیلتر کشور سازنده', en: 'Origin Country Filter' },
                  { key: 'showSafetyToggles', fa: 'کلید بارداری و موجودی', en: 'Safety & Stock Toggles' },
                  { key: 'showCardBrand', fa: 'برند روی کارت', en: 'Brand on Card' },
                  { key: 'showCardFlag', fa: 'پرچم کشور روی کارت', en: 'Flag on Card' },
                  { key: 'showCardShortDesc', fa: 'توضیح کوتاه کارت', en: 'Short Desc on Card' },
                  { key: 'showCardWishlist', fa: 'قلب علاقه‌مندی کارت', en: 'Wishlist Heart' },
                  { key: 'showCardStockBadge', fa: 'برچسب موجودی کارت', en: 'Stock Badge' },
                ] as const
              ).map((toggle) => {
                const active = Boolean(
                  toggle.key === 'showCategoryPills'
                    ? filterConfigDraft.showCategoryPills ?? false
                    : filterConfigDraft[toggle.key] ?? true
                );
                return (
                  <button
                    key={toggle.key}
                    type="button"
                    onClick={() =>
                      setFilterConfigDraft((prev) => ({
                        ...prev,
                        [toggle.key]:
                          toggle.key === 'showCategoryPills'
                            ? !(prev.showCategoryPills ?? false)
                            : !(prev[toggle.key] ?? true),
                      }))
                    }
                    className={`min-h-[38px] px-3 rounded-2xl text-[11px] font-bold flex items-center justify-between gap-2 cursor-pointer transition-all ${
                      active
                        ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                        : 'glass-sub text-[var(--text-muted)]'
                    }`}
                  >
                    <span className="truncate">{language === 'fa' ? toggle.fa : toggle.en}</span>
                    <span className="text-[10px] shrink-0">
                      {active ? (language === 'fa' ? 'روشن' : 'ON') : language === 'fa' ? 'خاموش' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Store Header, Promo Banner & Texts */}
          <div className="grid sm:grid-cols-2 gap-3 text-xs pt-3 border-t border-[var(--border-hairline)]">
            <div className="rounded-2xl glass-sub p-3.5 space-y-2">
              <p className="font-extrabold">
                {language === 'fa' ? 'عنوان و توضیح فروشگاه' : 'Storefront Title & Subtitle'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={filterConfigDraft.storeTitleFa ?? ''}
                  onChange={(e) =>
                    setFilterConfigDraft((prev) => ({ ...prev, storeTitleFa: e.target.value }))
                  }
                  placeholder="عنوان فارسی"
                  className="rounded-full glass-panel px-3 py-1.5"
                />
                <input
                  value={filterConfigDraft.storeTitleEn ?? ''}
                  onChange={(e) =>
                    setFilterConfigDraft((prev) => ({ ...prev, storeTitleEn: e.target.value }))
                  }
                  placeholder="Title (EN)"
                  dir="ltr"
                  className="rounded-full glass-panel px-3 py-1.5"
                />
                <input
                  value={filterConfigDraft.storeSubtitleFa ?? ''}
                  onChange={(e) =>
                    setFilterConfigDraft((prev) => ({ ...prev, storeSubtitleFa: e.target.value }))
                  }
                  placeholder="زیرعنوان فارسی"
                  className="rounded-full glass-panel px-3 py-1.5"
                />
                <input
                  value={filterConfigDraft.storeSubtitleEn ?? ''}
                  onChange={(e) =>
                    setFilterConfigDraft((prev) => ({ ...prev, storeSubtitleEn: e.target.value }))
                  }
                  placeholder="Subtitle (EN)"
                  dir="ltr"
                  className="rounded-full glass-panel px-3 py-1.5"
                />
              </div>
            </div>

            <div className="rounded-2xl glass-sub p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold">
                  {language === 'fa' ? 'بنر بالای فروشگاه و دکمه خرید' : 'Promo Banner & Buy Button'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setFilterConfigDraft((prev) => ({
                      ...prev,
                      showPromoBanner: !prev.showPromoBanner,
                    }))
                  }
                  className={`min-h-[26px] px-3 rounded-full text-[10px] font-bold cursor-pointer ${
                    filterConfigDraft.showPromoBanner
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'glass-panel text-[var(--text-muted)]'
                  }`}
                >
                  {filterConfigDraft.showPromoBanner
                    ? language === 'fa'
                      ? 'بنر فعال'
                      : 'Banner ON'
                    : language === 'fa'
                    ? 'بنر مخفی'
                    : 'Banner OFF'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={filterConfigDraft.promoBannerFa ?? ''}
                  onChange={(e) =>
                    setFilterConfigDraft((prev) => ({ ...prev, promoBannerFa: e.target.value }))
                  }
                  placeholder="متن بنر فارسی"
                  className="rounded-full glass-panel px-3 py-1.5"
                />
                <input
                  value={filterConfigDraft.promoBannerEn ?? ''}
                  onChange={(e) =>
                    setFilterConfigDraft((prev) => ({ ...prev, promoBannerEn: e.target.value }))
                  }
                  placeholder="Banner (EN)"
                  dir="ltr"
                  className="rounded-full glass-panel px-3 py-1.5"
                />
                <input
                  value={filterConfigDraft.buyButtonLabelFa ?? ''}
                  onChange={(e) =>
                    setFilterConfigDraft((prev) => ({ ...prev, buyButtonLabelFa: e.target.value }))
                  }
                  placeholder="متن دکمه خرید (فارسی)"
                  className="rounded-full glass-panel px-3 py-1.5"
                />
                <input
                  value={filterConfigDraft.buyButtonLabelEn ?? ''}
                  onChange={(e) =>
                    setFilterConfigDraft((prev) => ({ ...prev, buyButtonLabelEn: e.target.value }))
                  }
                  placeholder="Buy Button (EN)"
                  dir="ltr"
                  className="rounded-full glass-panel px-3 py-1.5"
                />
              </div>
            </div>
          </div>

          {/* Search Placeholder + Default Sort */}
          <div className="rounded-2xl glass-sub p-3.5 grid sm:grid-cols-3 gap-2 text-xs items-center">
            <input
              value={filterConfigDraft.searchPlaceholderFa ?? ''}
              onChange={(e) =>
                setFilterConfigDraft((prev) => ({ ...prev, searchPlaceholderFa: e.target.value }))
              }
              placeholder="متن راهنمای کادر جستجو (فارسی)"
              className="rounded-full glass-panel px-3 py-1.5"
            />
            <input
              value={filterConfigDraft.searchPlaceholderEn ?? ''}
              onChange={(e) =>
                setFilterConfigDraft((prev) => ({ ...prev, searchPlaceholderEn: e.target.value }))
              }
              placeholder="Search Placeholder (EN)"
              dir="ltr"
              className="rounded-full glass-panel px-3 py-1.5"
            />
            <select
              value={filterConfigDraft.defaultSortBy || 'recommended'}
              onChange={(e) =>
                setFilterConfigDraft((prev) => ({
                  ...prev,
                  defaultSortBy: e.target.value as 'recommended' | 'price_asc' | 'price_desc',
                }))
              }
              className="rounded-full glass-panel px-3 py-1.5 font-bold"
            >
              <option value="recommended">{language === 'fa' ? 'مرتب‌سازی پیش‌فرض: پیشنهادی' : 'Sort: Recommended'}</option>
              <option value="price_asc">{language === 'fa' ? 'ارزان‌ترین' : 'Price Low → High'}</option>
              <option value="price_desc">{language === 'fa' ? 'گران‌ترین' : 'Price High → Low'}</option>
            </select>
          </div>

          {/* Circular Highlights Manager */}
          <div className="space-y-3 pt-3 border-t border-[var(--border-hairline)] text-xs">
            <h3 className="font-extrabold">
              {language === 'fa' ? 'هایلایت‌های دایره‌ای بالای فروشگاه' : 'Circular Storefront Highlights'}
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[26rem] overflow-y-auto pe-1">
              {highlightsDraft.map((item, idx) => (
                <div key={item.id} className="rounded-2xl glass-sub p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <label
                        className="relative group w-11 h-11 rounded-full overflow-hidden border border-[#E27396]/40 shrink-0 cursor-pointer block"
                        title={language === 'fa' ? 'تغییر عکس هایلایت' : 'Change highlight photo'}
                      >
                        <img
                          src={item.imageUrl || DEFAULT_PRODUCT_IMAGE}
                          alt={item.labelEn}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <ImagePlus className="w-4 h-4" />
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={uploadingImage || saveCategoriesMutation.isPending}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.currentTarget.value = '';
                            if (!file) return;
                            void uploadProductImageFile(
                              file,
                              (url) => persistHighlightImage(item.id, url),
                              {
                                fa: 'عکس آپلود شد و در حال ذخیره است...',
                                en: 'Image uploaded, saving highlight...',
                              }
                            );
                          }}
                        />
                      </label>
                      <span className="font-bold truncate">
                        {language === 'fa' ? item.labelFa : item.labelEn}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveHighlight(idx, -1)}
                        disabled={idx === 0}
                        className="w-7 h-7 rounded-full glass-panel flex items-center justify-center cursor-pointer disabled:opacity-35"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveHighlight(idx, 1)}
                        disabled={idx === highlightsDraft.length - 1}
                        className="w-7 h-7 rounded-full glass-panel flex items-center justify-center cursor-pointer disabled:opacity-35"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setHighlightsDraft((prev) =>
                            prev.map((h) => (h.id === item.id ? { ...h, enabled: !h.enabled } : h))
                          )
                        }
                        className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                          item.enabled
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'glass-panel text-[var(--text-muted)]'
                        }`}
                      >
                        {item.enabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        disabled={highlightsDraft.length <= 1}
                        onClick={() =>
                          setHighlightsDraft((prev) => prev.filter((h) => h.id !== item.id))
                        }
                        className="w-7 h-7 rounded-full glass-panel text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer disabled:opacity-35"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={item.labelFa}
                      onChange={(e) =>
                        setHighlightsDraft((prev) =>
                          prev.map((h) => (h.id === item.id ? { ...h, labelFa: e.target.value } : h))
                        )
                      }
                      placeholder="نام فارسی"
                      className="rounded-full glass-panel px-2.5 py-1 text-[11px]"
                    />
                    <input
                      value={item.labelEn}
                      onChange={(e) =>
                        setHighlightsDraft((prev) =>
                          prev.map((h) => (h.id === item.id ? { ...h, labelEn: e.target.value } : h))
                        )
                      }
                      placeholder="EN Label"
                      dir="ltr"
                      className="rounded-full glass-panel px-2.5 py-1 text-[11px]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      value={item.imageUrl}
                      onChange={(e) =>
                        setHighlightsDraft((prev) =>
                          prev.map((h) => (h.id === item.id ? { ...h, imageUrl: e.target.value } : h))
                        )
                      }
                      placeholder={language === 'fa' ? 'لینک عکس (URL)' : 'Image URL'}
                      dir="ltr"
                      className="flex-1 min-w-0 rounded-full glass-panel px-2.5 py-1 text-[10px]"
                    />
                    <label className="shrink-0 min-h-[26px] px-2.5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer">
                      <ImagePlus className="w-3 h-3" />
                      {uploadingImage
                        ? language === 'fa'
                          ? '...'
                          : '...'
                        : language === 'fa'
                        ? 'تغییر عکس'
                        : 'Upload'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingImage || saveCategoriesMutation.isPending}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.currentTarget.value = '';
                          if (!file) return;
                          void uploadProductImageFile(
                            file,
                            (url) => persistHighlightImage(item.id, url),
                            {
                              fa: 'عکس آپلود شد و در حال ذخیره است...',
                              en: 'Image uploaded, saving highlight...',
                            }
                          );
                        }}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            {/* Add Highlight Mini-Form */}
            <div className="rounded-2xl glass-sub p-3 space-y-2">
              <div className="grid sm:grid-cols-5 gap-2 items-center">
                <select
                  value={newHighlightForm.filterKind}
                  onChange={(e) =>
                    setNewHighlightForm((p) => ({
                      ...p,
                      filterKind: e.target.value as HighlightFilterKind,
                    }))
                  }
                  className="rounded-full glass-panel px-3 py-1.5 font-bold"
                >
                  <option value="category">{language === 'fa' ? 'دسته محصول' : 'Category'}</option>
                  <option value="brand">{language === 'fa' ? 'برند' : 'Brand'}</option>
                  <option value="concern">{language === 'fa' ? 'نیاز پوستی' : 'Concern'}</option>
                  <option value="skinType">{language === 'fa' ? 'نوع پوست' : 'Skin Type'}</option>
                  <option value="all">{language === 'fa' ? 'همه محصولات' : 'All'}</option>
                </select>
                <input
                  value={newHighlightForm.filterValue}
                  onChange={(e) => setNewHighlightForm((p) => ({ ...p, filterValue: e.target.value }))}
                  placeholder="filterValue (e.g. serums)"
                  dir="ltr"
                  className="rounded-full glass-panel px-3 py-1.5"
                />
                <input
                  value={newHighlightForm.labelFa}
                  onChange={(e) => setNewHighlightForm((p) => ({ ...p, labelFa: e.target.value }))}
                  placeholder="عنوان فارسی"
                  className="rounded-full glass-panel px-3 py-1.5"
                />
                <input
                  value={newHighlightForm.labelEn}
                  onChange={(e) => setNewHighlightForm((p) => ({ ...p, labelEn: e.target.value }))}
                  placeholder="EN Title"
                  dir="ltr"
                  className="rounded-full glass-panel px-3 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => {
                    const id = `hl-${Date.now()}`;
                    const labelFa = newHighlightForm.labelFa.trim() || newHighlightForm.labelEn.trim();
                    const labelEn = newHighlightForm.labelEn.trim() || labelFa;
                    if (!labelFa) return;
                    setHighlightsDraft((prev) => [
                      ...prev,
                      {
                        id,
                        filterKind: newHighlightForm.filterKind,
                        filterValue: newHighlightForm.filterValue.trim() || 'all',
                        labelFa,
                        labelEn,
                        imageUrl: newHighlightForm.imageUrl || DEFAULT_PRODUCT_IMAGE,
                        enabled: true,
                      },
                    ]);
                    setNewHighlightForm((p) => ({ ...p, labelFa: '', labelEn: '', imageUrl: '' }));
                  }}
                  className="min-h-[34px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer"
                >
                  + {language === 'fa' ? 'افزودن هایلایت' : 'Add Highlight'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <img
                  src={newHighlightForm.imageUrl || DEFAULT_PRODUCT_IMAGE}
                  alt="Preview"
                  className="w-9 h-9 rounded-full object-cover border border-[#E27396]/40 shrink-0"
                />
                <input
                  value={newHighlightForm.imageUrl}
                  onChange={(e) => setNewHighlightForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder={
                    language === 'fa' ? 'لینک عکس هایلایت جدید (اختیاری)' : 'New highlight image URL (optional)'
                  }
                  dir="ltr"
                  className="flex-1 min-w-[180px] rounded-full glass-panel px-3 py-1.5 text-[11px]"
                />
                <label className="min-h-[30px] px-3 rounded-full glass-panel text-[11px] font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90">
                  <ImagePlus className="w-3.5 h-3.5 text-[#C8537A] dark:text-[#F2A0BA]" />
                  {language === 'fa' ? 'انتخاب / آپلود عکس' : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingImage}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.currentTarget.value = '';
                      if (!file) return;
                      void uploadProductImageFile(
                        file,
                        (url) => setNewHighlightForm((p) => ({ ...p, imageUrl: url })),
                        {
                          fa: 'عکس هایلایت جدید آپلود شد',
                          en: 'New highlight photo uploaded',
                        }
                      );
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Filter Variables Workbench */}
          <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold">
                {language === 'fa' ? 'متغیرهای فیلتر ویترین:' : 'Filter Variable Editors:'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'brands' as const, fa: 'برندها', en: 'Brands' },
                  { id: 'skinTypes' as const, fa: 'انواع پوست', en: 'Skin Types' },
                  { id: 'concerns' as const, fa: 'نیازهای پوستی', en: 'Concerns' },
                  { id: 'actives' as const, fa: 'ترکیبات موثر', en: 'Actives' },
                  { id: 'countries_cats' as const, fa: 'کشورها و دسته‌ها', en: 'Countries & Cats' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setVarEditorTab(tab.id)}
                    className={`min-h-[32px] px-3.5 rounded-full text-[11px] font-bold cursor-pointer ${
                      varEditorTab === tab.id
                        ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                        : 'glass-sub text-[var(--text-muted)]'
                    }`}
                  >
                    {language === 'fa' ? tab.fa : tab.en}
                  </button>
                ))}
              </div>
            </div>

            {varEditorTab === 'brands' && (
              <div className="rounded-2xl glass-sub p-3.5 space-y-3">
                <div className="grid sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pe-1">
                  {(() => {
                    const existingOpts = filterConfigDraft.brandOptions || [];
                    const optMap = new Map(existingOpts.map((b) => [b.id, b]));
                    const catalogBrands = Array.from(
                      new Set(data.products.map((p) => p.brand.trim()).filter(Boolean))
                    );
                    const allIds = Array.from(new Set([...catalogBrands, ...existingOpts.map((b) => b.id)]));
                    return allIds.map((brandId) => {
                      const custom = optMap.get(brandId);
                      const isHidden = filterConfigDraft.hiddenBrands.includes(brandId);
                      const enabled = custom ? custom.enabled && !isHidden : !isHidden;
                      return (
                        <div key={brandId} className="rounded-xl glass-panel p-2 flex items-center gap-2">
                          <input
                            value={custom?.labelFa || brandId}
                            onChange={(e) => {
                              const nextFa = e.target.value;
                              setFilterConfigDraft((prev) => {
                                const list = [...(prev.brandOptions || [])];
                                const idx = list.findIndex((b) => b.id === brandId);
                                const item = {
                                  id: brandId,
                                  labelFa: nextFa,
                                  labelEn: custom?.labelEn || brandId,
                                  enabled,
                                };
                                if (idx >= 0) list[idx] = item;
                                else list.push(item);
                                return { ...prev, brandOptions: list };
                              });
                            }}
                            className="flex-1 min-w-0 rounded-full glass-sub px-2.5 py-1 text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setFilterConfigDraft((prev) => {
                                const hiddenSet = new Set(prev.hiddenBrands);
                                if (enabled) hiddenSet.add(brandId);
                                else hiddenSet.delete(brandId);
                                const list = [...(prev.brandOptions || [])];
                                const idx = list.findIndex((b) => b.id === brandId);
                                const item = {
                                  id: brandId,
                                  labelFa: custom?.labelFa || brandId,
                                  labelEn: custom?.labelEn || brandId,
                                  enabled: !enabled,
                                };
                                if (idx >= 0) list[idx] = item;
                                else list.push(item);
                                return {
                                  ...prev,
                                  brandOptions: list,
                                  hiddenBrands: Array.from(hiddenSet),
                                };
                              })
                            }
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                              enabled
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : 'glass-sub text-[var(--text-muted)]'
                            }`}
                          >
                            {enabled ? (language === 'fa' ? 'فعال' : 'ON') : language === 'fa' ? 'مخفی' : 'OFF'}
                          </button>
                        </div>
                      );
                    });
                  })()}
                </div>
                <div className="grid sm:grid-cols-4 gap-2">
                  <input
                    value={newBrandForm.id}
                    onChange={(e) => setNewBrandForm((p) => ({ ...p, id: e.target.value }))}
                    placeholder="Brand Key"
                    dir="ltr"
                    className="rounded-full glass-panel px-3 py-1.5"
                  />
                  <input
                    value={newBrandForm.labelFa}
                    onChange={(e) => setNewBrandForm((p) => ({ ...p, labelFa: e.target.value }))}
                    placeholder="نام فارسی"
                    className="rounded-full glass-panel px-3 py-1.5"
                  />
                  <input
                    value={newBrandForm.labelEn}
                    onChange={(e) => setNewBrandForm((p) => ({ ...p, labelEn: e.target.value }))}
                    placeholder="EN Label"
                    dir="ltr"
                    className="rounded-full glass-panel px-3 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const id = (newBrandForm.id || newBrandForm.labelEn || newBrandForm.labelFa).trim();
                      if (!id) return;
                      setFilterConfigDraft((prev) => ({
                        ...prev,
                        brandOptions: [
                          ...(prev.brandOptions || []),
                          {
                            id,
                            labelFa: newBrandForm.labelFa.trim() || id,
                            labelEn: newBrandForm.labelEn.trim() || id,
                            enabled: true,
                          },
                        ],
                      }));
                      setNewBrandForm({ id: '', labelFa: '', labelEn: '' });
                    }}
                    className="min-h-[34px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer"
                  >
                    + {language === 'fa' ? 'افزودن برند' : 'Add Brand'}
                  </button>
                </div>
              </div>
            )}

            {varEditorTab === 'skinTypes' && (
              <div className="rounded-2xl glass-sub p-3.5 space-y-2.5">
                {(filterConfigDraft.skinTypeOptions || []).map((st) => (
                  <div key={st.id} className="flex flex-wrap items-center gap-2 rounded-xl glass-panel p-2">
                    <span className="font-mono text-[10px] w-20" dir="ltr">
                      {st.id}
                    </span>
                    <input
                      value={st.labelFa}
                      onChange={(e) =>
                        setFilterConfigDraft((prev) => ({
                          ...prev,
                          skinTypeOptions: (prev.skinTypeOptions || []).map((x) =>
                            x.id === st.id ? { ...x, labelFa: e.target.value } : x
                          ),
                        }))
                      }
                      className="flex-1 rounded-full glass-sub px-3 py-1 text-[11px]"
                    />
                    <input
                      value={st.labelEn}
                      dir="ltr"
                      onChange={(e) =>
                        setFilterConfigDraft((prev) => ({
                          ...prev,
                          skinTypeOptions: (prev.skinTypeOptions || []).map((x) =>
                            x.id === st.id ? { ...x, labelEn: e.target.value } : x
                          ),
                        }))
                      }
                      className="flex-1 rounded-full glass-sub px-3 py-1 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFilterConfigDraft((prev) => ({
                          ...prev,
                          skinTypeOptions: (prev.skinTypeOptions || []).map((x) =>
                            x.id === st.id ? { ...x, enabled: !x.enabled } : x
                          ),
                        }))
                      }
                      className={`px-3 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                        st.enabled
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'glass-sub text-[var(--text-muted)]'
                      }`}
                    >
                      {st.enabled ? (language === 'fa' ? 'فعال' : 'ON') : language === 'fa' ? 'مخفی' : 'OFF'}
                    </button>
                  </div>
                ))}
                <div className="grid sm:grid-cols-4 gap-2 pt-1">
                  <input
                    value={newSkinTypeForm.id}
                    onChange={(e) => setNewSkinTypeForm((p) => ({ ...p, id: e.target.value }))}
                    placeholder="slug (e.g. dehydrated)"
                    dir="ltr"
                    className="rounded-full glass-panel px-3 py-1.5"
                  />
                  <input
                    value={newSkinTypeForm.labelFa}
                    onChange={(e) => setNewSkinTypeForm((p) => ({ ...p, labelFa: e.target.value }))}
                    placeholder="نام فارسی"
                    className="rounded-full glass-panel px-3 py-1.5"
                  />
                  <input
                    value={newSkinTypeForm.labelEn}
                    onChange={(e) => setNewSkinTypeForm((p) => ({ ...p, labelEn: e.target.value }))}
                    placeholder="EN Label"
                    dir="ltr"
                    className="rounded-full glass-panel px-3 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const id = newSkinTypeForm.id.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
                      if (!id || !newSkinTypeForm.labelFa.trim()) return;
                      setFilterConfigDraft((prev) => ({
                        ...prev,
                        skinTypeOptions: [
                          ...(prev.skinTypeOptions || []),
                          {
                            id,
                            labelFa: newSkinTypeForm.labelFa.trim(),
                            labelEn: newSkinTypeForm.labelEn.trim() || id,
                            iconKey: newSkinTypeForm.iconKey,
                            enabled: true,
                          },
                        ],
                      }));
                      setNewSkinTypeForm({ id: '', labelFa: '', labelEn: '', iconKey: 'sparkles' });
                    }}
                    className="min-h-[34px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer"
                  >
                    + {language === 'fa' ? 'افزودن نوع پوست' : 'Add Skin Type'}
                  </button>
                </div>
              </div>
            )}

            {varEditorTab === 'concerns' && (
              <div className="rounded-2xl glass-sub p-3.5 space-y-2.5">
                {(filterConfigDraft.concernOptions || []).map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl glass-panel p-2">
                    <input
                      value={c.labelFa}
                      onChange={(e) =>
                        setFilterConfigDraft((prev) => ({
                          ...prev,
                          concernOptions: (prev.concernOptions || []).map((x) =>
                            x.id === c.id ? { ...x, labelFa: e.target.value } : x
                          ),
                        }))
                      }
                      className="flex-1 rounded-full glass-sub px-3 py-1 text-[11px]"
                    />
                    <input
                      value={c.labelEn}
                      dir="ltr"
                      onChange={(e) =>
                        setFilterConfigDraft((prev) => ({
                          ...prev,
                          concernOptions: (prev.concernOptions || []).map((x) =>
                            x.id === c.id ? { ...x, labelEn: e.target.value } : x
                          ),
                        }))
                      }
                      className="flex-1 rounded-full glass-sub px-3 py-1 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFilterConfigDraft((prev) => ({
                          ...prev,
                          concernOptions: (prev.concernOptions || []).map((x) =>
                            x.id === c.id ? { ...x, enabled: !x.enabled } : x
                          ),
                        }))
                      }
                      className={`px-3 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                        c.enabled
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'glass-sub text-[var(--text-muted)]'
                      }`}
                    >
                      {c.enabled ? (language === 'fa' ? 'فعال' : 'ON') : language === 'fa' ? 'مخفی' : 'OFF'}
                    </button>
                  </div>
                ))}
                <div className="grid sm:grid-cols-4 gap-2 pt-1">
                  <input
                    value={newConcernForm.id}
                    onChange={(e) => setNewConcernForm((p) => ({ ...p, id: e.target.value }))}
                    placeholder="slug (e.g. dullness)"
                    dir="ltr"
                    className="rounded-full glass-panel px-3 py-1.5"
                  />
                  <input
                    value={newConcernForm.labelFa}
                    onChange={(e) => setNewConcernForm((p) => ({ ...p, labelFa: e.target.value }))}
                    placeholder="نام فارسی"
                    className="rounded-full glass-panel px-3 py-1.5"
                  />
                  <input
                    value={newConcernForm.matchKeys}
                    onChange={(e) => setNewConcernForm((p) => ({ ...p, matchKeys: e.target.value }))}
                    placeholder="Keys (e.g. dullness, tone)"
                    dir="ltr"
                    className="rounded-full glass-panel px-3 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const id = newConcernForm.id.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
                      if (!id || !newConcernForm.labelFa.trim()) return;
                      const matchKeys = parseCommaList(newConcernForm.matchKeys);
                      setFilterConfigDraft((prev) => ({
                        ...prev,
                        concernOptions: [
                          ...(prev.concernOptions || []),
                          {
                            id,
                            labelFa: newConcernForm.labelFa.trim(),
                            labelEn: newConcernForm.labelEn.trim() || id,
                            matchKeys: matchKeys.length ? matchKeys : [id],
                            enabled: true,
                          },
                        ],
                      }));
                      setNewConcernForm({ id: '', labelFa: '', labelEn: '', matchKeys: '' });
                    }}
                    className="min-h-[34px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer"
                  >
                    + {language === 'fa' ? 'افزودن نیاز پوستی' : 'Add Concern'}
                  </button>
                </div>
              </div>
            )}

            {varEditorTab === 'actives' && (
              <div className="rounded-2xl glass-sub p-3.5 space-y-2.5">
                {(filterConfigDraft.activeOptions || []).map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-xl glass-panel p-2">
                    <input
                      value={a.labelFa}
                      onChange={(e) =>
                        setFilterConfigDraft((prev) => ({
                          ...prev,
                          activeOptions: (prev.activeOptions || []).map((x) =>
                            x.id === a.id ? { ...x, labelFa: e.target.value } : x
                          ),
                        }))
                      }
                      className="flex-1 rounded-full glass-sub px-3 py-1 text-[11px]"
                    />
                    <input
                      value={a.labelEn}
                      dir="ltr"
                      onChange={(e) =>
                        setFilterConfigDraft((prev) => ({
                          ...prev,
                          activeOptions: (prev.activeOptions || []).map((x) =>
                            x.id === a.id ? { ...x, labelEn: e.target.value } : x
                          ),
                        }))
                      }
                      className="flex-1 rounded-full glass-sub px-3 py-1 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFilterConfigDraft((prev) => ({
                          ...prev,
                          activeOptions: (prev.activeOptions || []).map((x) =>
                            x.id === a.id ? { ...x, enabled: !x.enabled } : x
                          ),
                        }))
                      }
                      className={`px-3 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                        a.enabled
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'glass-sub text-[var(--text-muted)]'
                      }`}
                    >
                      {a.enabled ? (language === 'fa' ? 'فعال' : 'ON') : language === 'fa' ? 'مخفی' : 'OFF'}
                    </button>
                  </div>
                ))}
                <div className="grid sm:grid-cols-4 gap-2 pt-1">
                  <input
                    value={newActiveForm.id}
                    onChange={(e) => setNewActiveForm((p) => ({ ...p, id: e.target.value }))}
                    placeholder="slug (e.g. vit_c)"
                    dir="ltr"
                    className="rounded-full glass-panel px-3 py-1.5"
                  />
                  <input
                    value={newActiveForm.labelFa}
                    onChange={(e) => setNewActiveForm((p) => ({ ...p, labelFa: e.target.value }))}
                    placeholder="نام فارسی"
                    className="rounded-full glass-panel px-3 py-1.5"
                  />
                  <input
                    value={newActiveForm.keywords}
                    onChange={(e) => setNewActiveForm((p) => ({ ...p, keywords: e.target.value }))}
                    placeholder="Keywords (e.g. ascorbic, vitamin c)"
                    dir="ltr"
                    className="rounded-full glass-panel px-3 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const id = newActiveForm.id.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
                      if (!id || !newActiveForm.labelFa.trim()) return;
                      const keywords = parseCommaList(newActiveForm.keywords);
                      setFilterConfigDraft((prev) => ({
                        ...prev,
                        activeOptions: [
                          ...(prev.activeOptions || []),
                          {
                            id,
                            labelFa: newActiveForm.labelFa.trim(),
                            labelEn: newActiveForm.labelEn.trim() || id,
                            keywords: keywords.length ? keywords : [id],
                            enabled: true,
                          },
                        ],
                      }));
                      setNewActiveForm({ id: '', labelFa: '', labelEn: '', keywords: '' });
                    }}
                    className="min-h-[34px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer"
                  >
                    + {language === 'fa' ? 'افزودن ترکیب' : 'Add Active'}
                  </button>
                </div>
              </div>
            )}

            {varEditorTab === 'countries_cats' && (
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="rounded-2xl glass-sub p-3.5 space-y-2">
                  <p className="font-extrabold">
                    {language === 'fa' ? 'کشورهای سازنده' : 'Origin Countries'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {PRODUCT_COUNTRIES.map((country) => {
                      const hidden = (filterConfigDraft.hiddenCountries || []).includes(country.code);
                      return (
                        <button
                          key={country.code}
                          type="button"
                          onClick={() =>
                            setFilterConfigDraft((prev) => ({
                              ...prev,
                              hiddenCountries: toggleArrayValue(prev.hiddenCountries || [], country.code),
                            }))
                          }
                          className={`inline-flex items-center gap-1.5 min-h-[30px] px-3 rounded-full text-[11px] font-bold cursor-pointer ${
                            !hidden
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'glass-panel text-[var(--text-muted)] line-through'
                          }`}
                        >
                          <CountryFlag country={country.code} />
                          <span>{language === 'fa' ? country.nameFa : country.nameEn}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl glass-sub p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-extrabold">
                      {language === 'fa' ? 'دسته‌بندی‌های فروشگاه' : 'Categories'}
                    </p>
                    <button
                      type="button"
                      disabled={saveCategoriesMutation.isPending}
                      onClick={() =>
                        saveCategoriesMutation.mutate({
                          categoryOptions: allCategoryOptions,
                          toastFa: 'دسته‌بندی‌ها ذخیره شدند',
                          toastEn: 'Categories saved',
                        })
                      }
                      className="min-h-[28px] px-3 rounded-full glass-panel text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA] cursor-pointer"
                    >
                      {language === 'fa' ? 'ذخیره' : 'Save'}
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pe-1">
                    {allCategoryOptions.map((cat) => (
                      <div key={cat.id} className="flex items-center gap-1.5">
                        <span className="w-24 shrink-0 rounded-full glass-panel px-2.5 py-1 text-[10px] font-mono truncate" dir="ltr">
                          {cat.id}
                        </span>
                        <input
                          value={cat.labelFa}
                          onChange={(e) =>
                            setFilterConfigDraft((prev) => ({
                              ...prev,
                              categoryOptions: allCategoryOptions.map((x) =>
                                x.id === cat.id ? { ...x, labelFa: e.target.value } : x
                              ),
                            }))
                          }
                          placeholder="نام فارسی"
                          className="flex-1 min-w-0 rounded-full glass-panel px-2.5 py-1 text-[11px]"
                        />
                        <input
                          value={cat.labelEn}
                          dir="ltr"
                          onChange={(e) =>
                            setFilterConfigDraft((prev) => ({
                              ...prev,
                              categoryOptions: allCategoryOptions.map((x) =>
                                x.id === cat.id ? { ...x, labelEn: e.target.value } : x
                              ),
                            }))
                          }
                          placeholder="English"
                          className="flex-1 min-w-0 rounded-full glass-panel px-2.5 py-1 text-[11px]"
                        />
                        <button
                          type="button"
                          disabled={allCategoryOptions.length <= 1 || saveCategoriesMutation.isPending}
                          onClick={() => deleteManualCategory(cat.id)}
                          className="w-7 h-7 shrink-0 rounded-full glass-panel text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                    <input
                      value={newCategoryForm.labelFa}
                      onChange={(e) => setNewCategoryForm((p) => ({ ...p, labelFa: e.target.value }))}
                      placeholder={language === 'fa' ? 'نام فارسی *' : 'Persian Name *'}
                      className="rounded-full glass-panel px-2.5 py-1.5"
                    />
                    <input
                      value={newCategoryForm.labelEn}
                      onChange={(e) => setNewCategoryForm((p) => ({ ...p, labelEn: e.target.value }))}
                      placeholder={language === 'fa' ? 'نام انگلیسی' : 'English Name'}
                      dir="ltr"
                      className="rounded-full glass-panel px-2.5 py-1.5"
                    />
                    <input
                      value={newCategoryForm.id}
                      onChange={(e) => setNewCategoryForm((p) => ({ ...p, id: e.target.value }))}
                      placeholder={language === 'fa' ? 'اسلاگ (اختیاری)' : 'Slug (optional)'}
                      dir="ltr"
                      className="rounded-full glass-panel px-2.5 py-1.5 font-mono"
                    />
                    <button
                      type="button"
                      disabled={saveCategoriesMutation.isPending}
                      onClick={() => addManualCategory()}
                      className="min-h-[34px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      + {language === 'fa' ? 'افزودن دسته' : 'Add'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ================= TAB 4: SCIENCE, REVIEWS & COMMUNITY ================= */}
      {/* ================= TAB: PROMO CODES & SHIPPING ================= */}
      {activeTab === 'promos' && (
        <div className="space-y-6">
          {/* 1. Store Shipping Settings */}
          <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Truck className="w-5 h-5 text-[#C8537A]" />
                <div>
                  <h2 className="font-display text-lg font-extrabold">
                    {language === 'fa' ? 'تنظیمات هزینه ارسال فروشگاه' : 'Storefront Shipping Rules'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {language === 'fa'
                      ? 'هزینه ارسال پایه و سقف خرید برای ارسال رایگان خودکار را تنظیم کنید؛ کدهای ارسال رایگان این هزینه را صفر می‌کنند.'
                      : 'Configure base shipping fee and optional free-shipping cart threshold.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={saveStorefrontConfig.isPending}
                onClick={() => saveStorefrontConfig.mutate()}
                className="min-h-[38px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-md shadow-[#E27396]/25 cursor-pointer disabled:opacity-50"
              >
                {saveStorefrontConfig.isPending
                  ? language === 'fa'
                    ? 'در حال ذخیره...'
                    : 'Saving...'
                  : language === 'fa'
                  ? 'ذخیره تنظیمات ارسال'
                  : 'Save Shipping Fee'}
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl glass-sub p-3.5 space-y-1.5">
                <label className="font-bold block">
                  {language === 'fa'
                    ? 'هزینه ارسال پایه (تومان · ۰ = ارسال همیشگی رایگان)'
                    : 'Base Shipping Fee (Toman · 0 = Free)'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={String(filterConfigDraft.shippingFeeIrr ?? 65000)}
                  onChange={(e) =>
                    setFilterConfigDraft((prev) => ({
                      ...prev,
                      shippingFeeIrr: Math.max(0, parseEnglishInt(e.target.value, 0)),
                    }))
                  }
                  className="w-full rounded-full glass-panel px-4 py-2 outline-none font-mono"
                />
              </div>
              <div className="rounded-2xl glass-sub p-3.5 space-y-1.5">
                <label className="font-bold block">
                  {language === 'fa'
                    ? 'حداقل مبلغ سبد برای ارسال رایگان خودکار (تومان · ۰ = غیرفعال)'
                    : 'Auto Free Shipping Above Cart Total (Toman · 0 = Off)'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={String(filterConfigDraft.freeShippingThresholdIrr ?? 0)}
                  onChange={(e) =>
                    setFilterConfigDraft((prev) => ({
                      ...prev,
                      freeShippingThresholdIrr: Math.max(0, parseEnglishInt(e.target.value, 0)),
                    }))
                  }
                  className="w-full rounded-full glass-panel px-4 py-2 outline-none font-mono"
                />
              </div>
            </div>
          </section>

          {/* 2. Create / Edit Promo Code Form */}
          <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Tag className="w-5 h-5 text-[#C8537A]" />
                <div>
                  <h2 className="font-display text-lg font-extrabold">
                    {editingPromoId
                      ? language === 'fa'
                        ? `ویرایش کد تخفیف ${promoForm.code}`
                        : `Edit Promo Code ${promoForm.code}`
                      : language === 'fa'
                      ? 'ساخت کد تخفیف جدید'
                      : 'Create New Promo Code'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {language === 'fa'
                      ? 'تخفیف درصدی، مبلغ ثابت یا ارسال رایگان با قابلیت محدودسازی روی محصولات منتخب، کف و سقف خرید، سقف تخفیف، تاریخ انقضا و محدودیت کاربر.'
                      : 'Create percentage, fixed Toman, or free-shipping codes with product scope and purchase rules.'}
                  </p>
                </div>
              </div>
              {editingPromoId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPromoId(null);
                    setPromoForm(emptyPromoForm);
                  }}
                  className="min-h-[36px] px-4 rounded-full glass-sub text-xs font-bold cursor-pointer"
                >
                  {language === 'fa' ? 'انصراف از ویرایش' : 'Cancel Edit'}
                </button>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                savePromoMutation.mutate();
              }}
              className="space-y-4 text-xs"
            >
              {/* Row 1: Code, Titles */}
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-bold block">
                    {language === 'fa' ? 'کد تخفیف (حروف انگلیسی و عدد) *' : 'Promo Code *'}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      required
                      dir="ltr"
                      value={promoForm.code}
                      onChange={(e) =>
                        setPromoForm((prev) => ({
                          ...prev,
                          code: toEnglishDigits(e.target.value)
                            .toUpperCase()
                            .replace(/[^A-Z0-9_-]/g, ''),
                        }))
                      }
                      placeholder="e.g. CAFEBIOTY20"
                      className="flex-1 min-w-0 rounded-full glass-sub px-4 py-2.5 outline-none font-mono font-bold uppercase"
                    />
                    <button
                      type="button"
                      onClick={generatePromoCode}
                      className="min-h-[38px] px-3 rounded-full glass-sub text-[11px] font-bold text-[#B83D68] cursor-pointer shrink-0"
                    >
                      {language === 'fa' ? 'ساخت خودکار' : 'Random'}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-bold block">
                    {language === 'fa' ? 'عنوان نمایشی فارسی (اختیاری)' : 'Persian Label (Optional)'}
                  </label>
                  <input
                    value={promoForm.titleFa}
                    onChange={(e) => setPromoForm((prev) => ({ ...prev, titleFa: e.target.value }))}
                    placeholder={language === 'fa' ? 'مثال: تخفیف ویژه فصل جدید' : 'Persian label'}
                    className="w-full rounded-full glass-sub px-4 py-2.5 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold block">
                    {language === 'fa' ? 'عنوان انگلیسی (اختیاری)' : 'English Label (Optional)'}
                  </label>
                  <input
                    dir="ltr"
                    value={promoForm.titleEn}
                    onChange={(e) => setPromoForm((prev) => ({ ...prev, titleEn: e.target.value }))}
                    placeholder="e.g. Seasonal Special Off"
                    className="w-full rounded-full glass-sub px-4 py-2.5 outline-none"
                  />
                </div>
              </div>

              {/* Row 2: Discount Type, Value & Free Shipping */}
              <div className="rounded-2xl glass-sub p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold">
                    {language === 'fa' ? 'نوع تخفیف و امتیاز ارسال:' : 'Discount Type & Shipping Benefit:'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'percent' as const, fa: 'تخفیف درصدی (٪)', en: 'Percentage (%)' },
                        { id: 'fixed_irr' as const, fa: 'مبلغ ثابت (تومان)', en: 'Fixed Toman' },
                        { id: 'free_shipping' as const, fa: 'فقط ارسال رایگان', en: 'Free Shipping Only' },
                      ] as const
                    ).map((dt) => (
                      <button
                        key={dt.id}
                        type="button"
                        onClick={() =>
                          setPromoForm((prev) => ({
                            ...prev,
                            discountType: dt.id,
                            freeShipping: dt.id === 'free_shipping' ? true : prev.freeShipping,
                          }))
                        }
                        className={`min-h-[34px] px-4 rounded-full text-[11px] font-bold cursor-pointer ${
                          promoForm.discountType === dt.id
                            ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                            : 'glass-panel text-[var(--text-muted)]'
                        }`}
                      >
                        {language === 'fa' ? dt.fa : dt.en}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3 items-end">
                  {promoForm.discountType === 'percent' && (
                    <div className="space-y-1">
                      <label className="font-bold block">
                        {language === 'fa' ? 'درصد تخفیف (۱ تا ۹۵٪)' : 'Discount Percent (1–95%)'}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={String(promoForm.discountPercent)}
                        onChange={(e) =>
                          setPromoForm((prev) => ({
                            ...prev,
                            discountPercent: Math.min(95, Math.max(0, parseEnglishInt(e.target.value, 0))),
                          }))
                        }
                        className="w-full rounded-full glass-panel px-4 py-2 outline-none font-mono"
                      />
                    </div>
                  )}

                  {promoForm.discountType === 'fixed_irr' && (
                    <div className="space-y-1">
                      <label className="font-bold block">
                        {language === 'fa' ? 'مبلغ تخفیف (تومان)' : 'Fixed Discount (Toman)'}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={String(promoForm.discountAmountIrr)}
                        onChange={(e) =>
                          setPromoForm((prev) => ({
                            ...prev,
                            discountAmountIrr: Math.max(0, parseEnglishInt(e.target.value, 0)),
                          }))
                        }
                        className="w-full rounded-full glass-panel px-4 py-2 outline-none font-mono"
                      />
                    </div>
                  )}

                  {promoForm.discountType !== 'free_shipping' && (
                    <div className="space-y-1">
                      <label className="font-bold block">
                        {language === 'fa'
                          ? 'سقف مبلغ تخفیف (تومان · خالی = بدون سقف)'
                          : 'Max Discount Cap (Toman · blank = none)'}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={promoForm.maxDiscountIrr}
                        onChange={(e) =>
                          setPromoForm((prev) => ({
                            ...prev,
                            maxDiscountIrr: toEnglishDigits(e.target.value).replace(/[^0-9]/g, ''),
                          }))
                        }
                        placeholder={language === 'fa' ? 'مثلاً 500000' : 'e.g. 500000'}
                        className="w-full rounded-full glass-panel px-4 py-2 outline-none font-mono"
                      />
                    </div>
                  )}

                  <label className="inline-flex items-center gap-2 rounded-2xl glass-panel px-3.5 py-2.5 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={promoForm.discountType === 'free_shipping' ? true : promoForm.freeShipping}
                      disabled={promoForm.discountType === 'free_shipping'}
                      onChange={(e) =>
                        setPromoForm((prev) => ({ ...prev, freeShipping: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#E27396]"
                    />
                    <Truck className="w-4 h-4 text-[#C8537A]" />
                    <span>
                      {language === 'fa' ? 'همراه با ارسال رایگان' : 'Includes Free Shipping'}
                    </span>
                  </label>
                </div>
              </div>

              {/* Row 3: Purchase Floor / Ceiling & Usage Limits */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="font-bold block">
                    {language === 'fa' ? 'کف مبلغ خرید (تومان · ۰ = بدون کف)' : 'Min Purchase (Toman)'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={String(promoForm.minOrderIrr)}
                    onChange={(e) =>
                      setPromoForm((prev) => ({
                        ...prev,
                        minOrderIrr: Math.max(0, parseEnglishInt(e.target.value, 0)),
                      }))
                    }
                    className="w-full rounded-full glass-sub px-4 py-2 outline-none font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold block">
                    {language === 'fa' ? 'سقف مبلغ خرید (تومان · خالی = نامحدود)' : 'Max Purchase (Toman)'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={promoForm.maxOrderIrr}
                    onChange={(e) =>
                      setPromoForm((prev) => ({
                        ...prev,
                        maxOrderIrr: toEnglishDigits(e.target.value).replace(/[^0-9]/g, ''),
                      }))
                    }
                    placeholder={language === 'fa' ? 'نامحدود' : 'Unlimited'}
                    className="w-full rounded-full glass-sub px-4 py-2 outline-none font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold block">
                    {language === 'fa' ? 'سقف کل دفعات استفاده (خالی = نامحدود)' : 'Total Usage Limit'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={promoForm.usageLimit}
                    onChange={(e) =>
                      setPromoForm((prev) => ({
                        ...prev,
                        usageLimit: toEnglishDigits(e.target.value).replace(/[^0-9]/g, ''),
                      }))
                    }
                    placeholder={language === 'fa' ? 'نامحدود' : 'Unlimited'}
                    className="w-full rounded-full glass-sub px-4 py-2 outline-none font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold block">
                    {language === 'fa' ? 'محدودیت هر کاربر (۰ = نامحدود)' : 'Per-User Limit (0 = Unlim.)'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={promoForm.perUserLimit}
                    onChange={(e) =>
                      setPromoForm((prev) => ({
                        ...prev,
                        perUserLimit: toEnglishDigits(e.target.value).replace(/[^0-9]/g, ''),
                      }))
                    }
                    className="w-full rounded-full glass-sub px-4 py-2 outline-none font-mono"
                  />
                </div>
              </div>

              {/* Row 4: Dates & User Conditions */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                <div className="space-y-1">
                  <label className="font-bold flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#C8537A]" />
                    {language === 'fa' ? 'تاریخ شروع (اختیاری)' : 'Starts At (Optional)'}
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={promoForm.startsAt}
                    onChange={(e) => setPromoForm((prev) => ({ ...prev, startsAt: e.target.value }))}
                    className="w-full rounded-full glass-sub px-3.5 py-2 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#C8537A]" />
                    {language === 'fa' ? 'تاریخ انقضا (اختیاری)' : 'Expires At (Optional)'}
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={promoForm.expiresAt}
                    onChange={(e) => setPromoForm((prev) => ({ ...prev, expiresAt: e.target.value }))}
                    className="w-full rounded-full glass-sub px-3.5 py-2 outline-none"
                  />
                </div>

                <label className="inline-flex items-center gap-2 rounded-2xl glass-sub px-3.5 py-2.5 cursor-pointer font-bold">
                  <input
                    type="checkbox"
                    checked={promoForm.firstOrderOnly}
                    onChange={(e) =>
                      setPromoForm((prev) => ({ ...prev, firstOrderOnly: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#E27396]"
                  />
                  <span>
                    {language === 'fa' ? 'فقط ویژه سفارش اول' : 'First Order Only'}
                  </span>
                </label>

                <label className="inline-flex items-center gap-2 rounded-2xl glass-sub px-3.5 py-2.5 cursor-pointer font-bold">
                  <input
                    type="checkbox"
                    checked={promoForm.isActive}
                    onChange={(e) =>
                      setPromoForm((prev) => ({ ...prev, isActive: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#E27396]"
                  />
                  <span>{language === 'fa' ? 'کد تخفیف فعال باشد' : 'Active Immediately'}</span>
                </label>
              </div>

              {/* Row 5: Product Scope ('all' vs 'selected') */}
              <div className="rounded-2xl glass-sub p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold">
                    {language === 'fa' ? 'دامنه اعمال کد تخفیف:' : 'Product Scope:'}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setPromoForm((prev) => ({ ...prev, scope: 'all' }))}
                      className={`min-h-[34px] px-4 rounded-full text-[11px] font-bold cursor-pointer ${
                        promoForm.scope === 'all'
                          ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                          : 'glass-panel text-[var(--text-muted)]'
                      }`}
                    >
                      {language === 'fa' ? 'روی تمام محصولات فروشگاه' : 'All Products'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromoForm((prev) => ({ ...prev, scope: 'selected' }))}
                      className={`min-h-[34px] px-4 rounded-full text-[11px] font-bold cursor-pointer ${
                        promoForm.scope === 'selected'
                          ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                          : 'glass-panel text-[var(--text-muted)]'
                      }`}
                    >
                      {language === 'fa'
                        ? `محصولات انتخابی (${formatNumber(promoForm.productIds.length, language)})`
                        : `Selected Products (${promoForm.productIds.length})`}
                    </button>
                  </div>
                </div>

                {promoForm.scope === 'selected' && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 min-w-[200px]">
                        <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3" />
                        <input
                          value={promoProductSearch}
                          onChange={(e) => setPromoProductSearch(e.target.value)}
                          placeholder={
                            language === 'fa' ? 'جستجوی محصول با نام یا کد SKU…' : 'Search products by name or SKU…'
                          }
                          className="w-full rounded-full glass-panel ps-9 pe-3 py-1.5 text-xs outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPromoForm((prev) => ({
                            ...prev,
                            productIds: data.products.map((p) => p.id),
                          }))
                        }
                        className="min-h-[32px] px-3 rounded-full glass-panel text-[11px] font-bold cursor-pointer"
                      >
                        {language === 'fa' ? 'انتخاب همه' : 'Select All'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPromoForm((prev) => ({ ...prev, productIds: [] }))}
                        className="min-h-[32px] px-3 rounded-full glass-panel text-[11px] font-bold text-rose-600 cursor-pointer"
                      >
                        {language === 'fa' ? 'پاک کردن انتخاب‌ها' : 'Clear'}
                      </button>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pe-1">
                      {data.products
                        .filter((p) => {
                          const q = toEnglishDigits(promoProductSearch).trim().toLowerCase();
                          if (!q) return true;
                          return (
                            p.nameFa.toLowerCase().includes(q) ||
                            p.nameEn.toLowerCase().includes(q) ||
                            p.sku.toLowerCase().includes(q) ||
                            p.brand.toLowerCase().includes(q)
                          );
                        })
                        .map((p) => {
                          const checked = promoForm.productIds.includes(p.id);
                          return (
                            <label
                              key={p.id}
                              className={`flex items-center gap-2.5 rounded-2xl p-2 cursor-pointer border transition-all ${
                                checked
                                  ? 'bg-[#E27396]/12 border-[#E27396]'
                                  : 'glass-panel border-transparent'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setPromoForm((prev) => ({
                                    ...prev,
                                    productIds: checked
                                      ? prev.productIds.filter((id) => id !== p.id)
                                      : [...prev.productIds, p.id],
                                  }))
                                }
                                className="w-4 h-4 accent-[#E27396] shrink-0"
                              />
                              <img
                                src={p.imageUrl}
                                alt={language === 'fa' ? p.nameFa : p.nameEn}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-xl object-cover shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[11px] font-bold truncate">
                                  {language === 'fa' ? p.nameFa : p.nameEn}
                                </p>
                                <p className="text-[10px] text-[var(--text-muted)] truncate">
                                  {p.sku} · {formatNumber(p.priceIrr, language)}{' '}
                                  {language === 'fa' ? 'تومان' : 'T'}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="submit"
                  disabled={!promoForm.code.trim() || savePromoMutation.isPending}
                  className="inline-flex items-center gap-2 min-h-[42px] px-6 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-extrabold shadow-md shadow-[#E27396]/25 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  {savePromoMutation.isPending
                    ? language === 'fa'
                      ? 'در حال ثبت...'
                      : 'Saving...'
                    : editingPromoId
                    ? language === 'fa'
                      ? 'ذخیره تغییرات کد تخفیف'
                      : 'Update Promo Code'
                    : language === 'fa'
                    ? 'ثبت و فعال‌سازی کد تخفیف'
                    : 'Create Promo Code'}
                </button>
              </div>
            </form>
          </section>

          {/* 3. Existing Promo Codes List */}
          <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-lg font-extrabold flex items-center gap-2">
                <Percent className="w-4 h-4 text-[#C8537A]" />
                {language === 'fa' ? 'فهرست کدهای تخفیف ثبت‌شده' : 'Saved Promo Codes'}
                <span className="text-xs text-[var(--text-muted)]">
                  ({formatNumber((data.promoCodes || []).length, language)})
                </span>
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-48 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3" />
                  <input
                    value={promoListSearch}
                    onChange={(e) => setPromoListSearch(e.target.value)}
                    placeholder={language === 'fa' ? 'جستجوی کد یا عنوان…' : 'Search code…'}
                    className="w-full rounded-full glass-sub ps-9 pe-3 py-1.5 text-xs outline-none"
                  />
                </div>
                <select
                  value={promoListFilter}
                  onChange={(e) =>
                    setPromoListFilter(e.target.value as 'all' | 'active' | 'inactive' | 'expired')
                  }
                  className="rounded-full glass-sub px-3 py-1.5 text-xs font-bold outline-none"
                >
                  <option value="all">{language === 'fa' ? 'همه کدها' : 'All'}</option>
                  <option value="active">{language === 'fa' ? 'فعال' : 'Active'}</option>
                  <option value="inactive">{language === 'fa' ? 'غیرفعال' : 'Inactive'}</option>
                  <option value="expired">{language === 'fa' ? 'منقضی / تکمیل ظرفیت' : 'Expired / Full'}</option>
                </select>
              </div>
            </div>

            {(() => {
              const nowMs = Date.now();
              const rows = (data.promoCodes || []).filter((p) => {
                const isExpired = Boolean(p.expiresAt && new Date(p.expiresAt).getTime() < nowMs);
                const isExhausted = Boolean(p.usageLimit && p.usageLimit > 0 && p.usedCount >= p.usageLimit);
                if (promoListFilter === 'active' && (!p.isActive || isExpired || isExhausted)) return false;
                if (promoListFilter === 'inactive' && p.isActive) return false;
                if (promoListFilter === 'expired' && !isExpired && !isExhausted) return false;
                const q = toEnglishDigits(promoListSearch).trim().toLowerCase();
                if (!q) return true;
                return (
                  p.code.toLowerCase().includes(q) ||
                  p.titleFa.toLowerCase().includes(q) ||
                  p.titleEn.toLowerCase().includes(q)
                );
              });

              if (rows.length === 0) {
                return (
                  <div className="rounded-2xl glass-sub p-8 text-center text-xs text-[var(--text-muted)]">
                    {language === 'fa' ? 'کد تخفیفی با این مشخصات یافت نشد.' : 'No promo codes match your filter.'}
                  </div>
                );
              }

              return (
                <div className="space-y-3">
                  {rows.map((p) => {
                    const isExpired = Boolean(p.expiresAt && new Date(p.expiresAt).getTime() < nowMs);
                    const isScheduled = Boolean(p.startsAt && new Date(p.startsAt).getTime() > nowMs);
                    const isExhausted = Boolean(p.usageLimit && p.usageLimit > 0 && p.usedCount >= p.usageLimit);
                    const statusLabel = !p.isActive
                      ? language === 'fa'
                        ? 'غیرفعال'
                        : 'Inactive'
                      : isExpired
                      ? language === 'fa'
                        ? 'منقضی شده'
                        : 'Expired'
                      : isExhausted
                      ? language === 'fa'
                        ? 'تکمیل ظرفیت'
                        : 'Limit Reached'
                      : isScheduled
                      ? language === 'fa'
                        ? 'زمان‌بندی شده'
                        : 'Scheduled'
                      : language === 'fa'
                      ? 'فعال'
                      : 'Active';

                    return (
                      <div key={p.id} className="rounded-2xl glass-sub p-4 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              dir="ltr"
                              className="px-3 py-1 rounded-full bg-white border border-[#E27396]/40 font-mono font-extrabold text-sm text-[#B83D68]"
                            >
                              {p.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(p.code);
                                showToast(language === 'fa' ? `کد ${p.code} کپی شد` : `Copied ${p.code}`);
                              }}
                              className="w-7 h-7 rounded-full glass-panel flex items-center justify-center cursor-pointer"
                              title={language === 'fa' ? 'کپی کد' : 'Copy Code'}
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                p.isActive && !isExpired && !isExhausted
                                  ? 'bg-emerald-500/15 text-emerald-700'
                                  : 'bg-amber-500/15 text-amber-700'
                              }`}
                            >
                              {statusLabel}
                            </span>
                            {(p.titleFa || p.titleEn) && (
                              <span className="font-semibold text-[var(--text-primary)]">
                                {language === 'fa' ? p.titleFa || p.titleEn : p.titleEn || p.titleFa}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2.5 py-1 rounded-full glass-panel text-[10px] font-bold tabular-nums">
                              {language === 'fa' ? 'مصرف:' : 'Used:'}{' '}
                              {formatNumber(p.usedCount, language)}
                              {p.usageLimit
                                ? ` / ${formatNumber(p.usageLimit, language)}`
                                : ` / ${language === 'fa' ? 'نامحدود' : '∞'}`}
                            </span>

                            <button
                              type="button"
                              onClick={() =>
                                togglePromoActiveMutation.mutate({ id: p.id, isActive: !p.isActive })
                              }
                              className="min-h-[30px] px-3 rounded-full glass-panel text-[11px] font-bold cursor-pointer"
                            >
                              {p.isActive
                                ? language === 'fa'
                                  ? 'غیرفعال کن'
                                  : 'Disable'
                                : language === 'fa'
                                ? 'فعال کن'
                                : 'Enable'}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingPromoId(p.id);
                                setPromoForm({
                                  code: p.code,
                                  titleFa: p.titleFa || '',
                                  titleEn: p.titleEn || '',
                                  discountType:
                                    p.discountType === 'fixed_irr' || p.discountType === 'free_shipping'
                                      ? p.discountType
                                      : 'percent',
                                  discountPercent: p.discountPercent || 0,
                                  discountAmountIrr: p.discountAmountIrr || 0,
                                  maxDiscountIrr: p.maxDiscountIrr ? String(p.maxDiscountIrr) : '',
                                  freeShipping: Boolean(p.freeShipping),
                                  scope: p.scope === 'selected' ? 'selected' : 'all',
                                  productIds: Array.isArray(p.productIds) ? p.productIds : [],
                                  minOrderIrr: p.minOrderIrr || 0,
                                  maxOrderIrr: p.maxOrderIrr ? String(p.maxOrderIrr) : '',
                                  usageLimit: p.usageLimit ? String(p.usageLimit) : '',
                                  perUserLimit:
                                    p.perUserLimit !== null && p.perUserLimit !== undefined
                                      ? String(p.perUserLimit)
                                      : '0',
                                  firstOrderOnly: Boolean(p.firstOrderOnly),
                                  startsAt: toDateTimeLocal(p.startsAt),
                                  expiresAt: toDateTimeLocal(p.expiresAt),
                                  isActive: Boolean(p.isActive),
                                });
                              }}
                              className="inline-flex items-center gap-1 min-h-[30px] px-3 rounded-full glass-panel font-bold text-[#C8537A] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              {language === 'fa' ? 'ویرایش' : 'Edit'}
                            </button>

                            {confirmDeletePromoId === p.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => deletePromoMutation.mutate(p.id)}
                                  className="min-h-[30px] px-2.5 rounded-full bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  {language === 'fa' ? 'تایید حذف' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePromoId(null)}
                                  className="min-h-[30px] px-2 rounded-full glass-panel text-[10px] font-bold cursor-pointer"
                                >
                                  {language === 'fa' ? 'لغو' : 'No'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePromoId(p.id)}
                                className="w-8 h-8 rounded-full glass-panel text-rose-600 flex items-center justify-center cursor-pointer"
                                title={language === 'fa' ? 'حذف' : 'Delete'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          {p.discountType === 'percent' && p.discountPercent > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full glass-panel font-bold text-[#B83D68]">
                              {formatNumber(p.discountPercent, language)}٪{' '}
                              {language === 'fa' ? 'تخفیف' : 'Off'}
                            </span>
                          )}
                          {p.discountType === 'fixed_irr' && p.discountAmountIrr > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full glass-panel font-bold text-[#B83D68]">
                              {formatNumber(p.discountAmountIrr, language)}{' '}
                              {language === 'fa' ? 'تومان تخفیف' : 'Toman Off'}
                            </span>
                          )}
                          {(p.freeShipping || p.discountType === 'free_shipping') && (
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 font-bold">
                              {language === 'fa' ? 'ارسال رایگان' : 'Free Shipping'}
                            </span>
                          )}
                          {p.maxDiscountIrr && p.maxDiscountIrr > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full glass-panel">
                              {language === 'fa'
                                ? `سقف تخفیف: ${formatNumber(p.maxDiscountIrr, language)} ت`
                                : `Max cap: ${formatNumber(p.maxDiscountIrr, language)} T`}
                            </span>
                          )}
                          <span className="px-2.5 py-0.5 rounded-full glass-panel">
                            {p.scope === 'selected'
                              ? language === 'fa'
                                ? `${formatNumber(p.productIds?.length || 0, language)} محصول انتخابی`
                                : `${p.productIds?.length || 0} selected products`
                              : language === 'fa'
                              ? 'تمام محصولات'
                              : 'All products'}
                          </span>
                          {p.minOrderIrr > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full glass-panel">
                              {language === 'fa'
                                ? `کف خرید: ${formatNumber(p.minOrderIrr, language)} ت`
                                : `Min: ${formatNumber(p.minOrderIrr, language)} T`}
                            </span>
                          )}
                          {p.maxOrderIrr && p.maxOrderIrr > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full glass-panel">
                              {language === 'fa'
                                ? `سقف خرید: ${formatNumber(p.maxOrderIrr, language)} ت`
                                : `Max: ${formatNumber(p.maxOrderIrr, language)} T`}
                            </span>
                          )}
                          {p.perUserLimit !== null && p.perUserLimit > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full glass-panel">
                              {language === 'fa'
                                ? `حداکثر ${formatNumber(p.perUserLimit, language)} بار برای هر کاربر`
                                : `${p.perUserLimit}x / user`}
                            </span>
                          )}
                          {p.firstOrderOnly && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#E27396]/15 text-[#B83D68] font-bold">
                              {language === 'fa' ? 'فقط سفارش اول' : 'First Order Only'}
                            </span>
                          )}
                          {p.expiresAt && (
                            <span className="px-2.5 py-0.5 rounded-full glass-panel">
                              {language === 'fa' ? 'انقضا:' : 'Exp:'}{' '}
                              {new Date(p.expiresAt).toLocaleDateString(
                                language === 'fa' ? 'fa-IR' : 'en-US'
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </section>
        </div>
      )}

      {/* ================= TAB 4: CONTENT, SCIENCE & COMMUNITY ================= */}
      {activeTab === 'content' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'science' as const, fa: 'بانک دانش علمی ترکیبات', en: 'Science Ingredients', count: data.science.length },
              { id: 'reviews' as const, fa: 'نظرات محصولات', en: 'Product Reviews', count: data.reviews.length },
              { id: 'topics' as const, fa: 'پرسش‌های انجمن', en: 'Community Topics', count: data.topics.length },
            ].map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setContentSubTab(sub.id)}
                className={`min-h-[38px] px-4 rounded-full text-xs font-extrabold cursor-pointer ${
                  contentSubTab === sub.id
                    ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                    : 'glass-panel text-[var(--text-primary)]'
                }`}
              >
                {language === 'fa' ? sub.fa : sub.en} ({formatNumber(sub.count, language)})
              </button>
            ))}
          </div>

          {contentSubTab === 'science' && (
            <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-5">
              <div className="rounded-2xl glass-sub p-4 space-y-3 text-xs">
                <h3 className="font-extrabold">
                  {language === 'fa' ? 'افزودن ماده علمی جدید' : 'Add Scientific Ingredient'}
                </h3>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <input
                    value={newScience.slug}
                    onChange={(e) => setNewScience({ ...newScience, slug: e.target.value })}
                    placeholder="slug (e.g. tranexamic-acid)"
                    dir="ltr"
                    className="rounded-full glass-panel px-3 py-2 outline-none font-mono"
                  />
                  <input
                    value={newScience.nameFa}
                    onChange={(e) => setNewScience({ ...newScience, nameFa: e.target.value })}
                    placeholder="نام فارسی ترکیب *"
                    className="rounded-full glass-panel px-3 py-2 outline-none"
                  />
                  <input
                    value={newScience.nameEn}
                    onChange={(e) => setNewScience({ ...newScience, nameEn: e.target.value })}
                    placeholder="English Name *"
                    dir="ltr"
                    className="rounded-full glass-panel px-3 py-2 outline-none"
                  />
                  <input
                    value={newScience.category}
                    onChange={(e) => setNewScience({ ...newScience, category: e.target.value })}
                    placeholder="Category"
                    className="rounded-full glass-panel px-3 py-2 outline-none"
                  />
                  <input
                    value={newScience.knownConcentrations}
                    onChange={(e) =>
                      setNewScience({ ...newScience, knownConcentrations: e.target.value })
                    }
                    placeholder="Concentrations (e.g. 2% - 5%)"
                    dir="ltr"
                    className="rounded-full glass-panel px-3 py-2 outline-none"
                  />
                  <select
                    value={newScience.evidenceLevel}
                    onChange={(e) =>
                      setNewScience({
                        ...newScience,
                        evidenceLevel: e.target.value as 'strong' | 'moderate' | 'emerging',
                      })
                    }
                    className="rounded-full glass-panel px-3 py-2 font-bold outline-none"
                  >
                    <option value="strong">{language === 'fa' ? 'شواهد قوی' : 'Strong Evidence'}</option>
                    <option value="moderate">{language === 'fa' ? 'شواهد متوسط' : 'Moderate Evidence'}</option>
                    <option value="emerging">{language === 'fa' ? 'شواهد نوظهور' : 'Emerging'}</option>
                  </select>
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <textarea
                    rows={2}
                    value={newScience.safetyNotesFa}
                    onChange={(e) => setNewScience({ ...newScience, safetyNotesFa: e.target.value })}
                    placeholder="توضیحات علمی و نکات ایمنی فارسی"
                    className="rounded-2xl glass-panel px-3 py-2 outline-none"
                  />
                  <textarea
                    rows={2}
                    value={newScience.safetyNotesEn}
                    onChange={(e) => setNewScience({ ...newScience, safetyNotesEn: e.target.value })}
                    placeholder="Scientific Summary & Safety Notes (EN)"
                    dir="ltr"
                    className="rounded-2xl glass-panel px-3 py-2 outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newScience.pregnancySafe}
                      onChange={(e) =>
                        setNewScience({ ...newScience, pregnancySafe: e.target.checked })
                      }
                      className="accent-[#DF6B92]"
                    />
                    {language === 'fa' ? 'ایمن در بارداری' : 'Pregnancy Safe'}
                  </label>
                  <button
                    type="button"
                    disabled={!newScience.slug.trim() || (!newScience.nameFa.trim() && !newScience.nameEn.trim()) || createScienceMutation.isPending}
                    onClick={() => createScienceMutation.mutate()}
                    className="min-h-[36px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    + {language === 'fa' ? 'افزودن ترکیب علمی' : 'Add Ingredient'}
                  </button>
                </div>
              </div>

              <div className="space-y-2 max-h-96 overflow-y-auto pe-1">
                {data.science.map((ing) => (
                  <div key={ing.id} className="rounded-2xl glass-sub p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5 flex-1 min-w-[200px]">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold">
                          {language === 'fa' ? ing.nameFa : ing.nameEn}
                        </span>
                        <span className="px-2 py-0.5 rounded-full glass-panel text-[10px] font-bold">
                          {ing.knownConcentrations}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            ing.pregnancySafe
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {ing.pregnancySafe
                            ? language === 'fa'
                              ? 'مجاز در بارداری'
                              : 'Pregnancy Safe'
                            : language === 'fa'
                            ? 'احتیاط در بارداری'
                            : 'Pregnancy Caution'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] line-clamp-1">
                        {language === 'fa' ? ing.safetyNotesFa : ing.safetyNotesEn}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingScience({ ...ing })}
                        className="min-h-[30px] px-3 rounded-full glass-panel font-bold text-[#C8537A] dark:text-[#F2A0BA] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteScienceMutation.mutate(ing.id)}
                        className="min-h-[30px] px-2.5 rounded-full glass-panel text-rose-600 dark:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {contentSubTab === 'reviews' && (
            <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-3">
              {data.reviews.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-6">
                  {language === 'fa' ? 'هنوز دیدگاهی ثبت نشده است.' : 'No product reviews yet.'}
                </p>
              ) : (
                data.reviews.map((rev) => (
                  <div key={rev.id} className="rounded-2xl glass-sub p-3.5 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold">{rev.authorName}</span>
                        <span className="inline-flex items-center gap-0.5 text-amber-500 font-bold">
                          <Star className="w-3.5 h-3.5 fill-amber-500" />
                          {formatNumber(rev.rating, language)}
                        </span>
                        <span className="text-[11px] text-[#C8537A] dark:text-[#F2A0BA] font-bold">
                          {language === 'fa'
                            ? rev.productNameFa || rev.productNameEn
                            : rev.productNameEn || rev.productNameFa}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)]">{rev.comment}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteReviewMutation.mutate(rev.id)}
                      className="shrink-0 w-8 h-8 rounded-full glass-panel text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </section>
          )}

          {contentSubTab === 'topics' && (
            <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-3">
              {data.topics.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-6">
                  {language === 'fa' ? 'هنوز پرسشی در انجمن ثبت نشده است.' : 'No community topics yet.'}
                </p>
              ) : (
                data.topics.map((t) => (
                  <div key={t.id} className="rounded-2xl glass-sub p-3.5 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="w-3.5 h-3.5 text-[#C8537A] dark:text-[#F2A0BA]" />
                        <span className="font-extrabold">{t.title}</span>
                        <span className="text-[10px] text-[var(--text-muted)]">({t.authorName})</span>
                      </div>
                      <p className="text-[var(--text-secondary)] line-clamp-2">{t.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteTopicMutation.mutate(t.id)}
                      className="shrink-0 w-8 h-8 rounded-full glass-panel text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </section>
          )}
        </div>
      )}

      {/* ================= TAB 5: USERS & WALLET ================= */}
      {activeTab === 'users' && (
        <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-extrabold">
              {language === 'fa' ? 'کاربران و اعتبار کیف پول' : 'Users & Wallet Adjustments'}
              <span className="ms-2 text-xs text-[var(--text-muted)]">
                ({formatNumber(filteredUsers.length, language)})
              </span>
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={language === 'fa' ? 'جستجوی نام، موبایل یا ایمیل…' : 'Search name, phone, email…'}
                className="w-full rounded-full glass-sub ps-9 pe-3 py-2 text-xs outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5 max-h-[600px] overflow-y-auto pe-1">
            {filteredUsers.map((u) => {
              const draftAmount = walletDraftByUser[u.id] || '';
              const draftReason = walletReasonByUser[u.id] || '';
              const parsedDelta = parseInt(toEnglishDigits(draftAmount), 10) || 0;
              return (
                <div key={u.id} className="rounded-2xl glass-sub p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-[210px]">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold">
                        {u.displayName || (language === 'fa' ? 'کاربر' : 'User')}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          u.role === 'admin'
                            ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                            : 'glass-panel text-[var(--text-muted)]'
                        }`}
                      >
                        {u.role === 'admin' ? (language === 'fa' ? 'مدیر' : 'Admin') : language === 'fa' ? 'کاربر' : 'User'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]" dir="ltr">
                      {u.phone || u.email || u.uid}
                    </p>
                    <p className="text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA]">
                      <Coins className="w-3 h-3 inline me-1" />
                      {formatNumber(u.walletBalanceIrr, language)}{' '}
                      {language === 'fa' ? 'تومان موجودی کیف پول' : 'Toman Wallet'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      inputMode="text"
                      dir="ltr"
                      value={draftAmount}
                      onChange={(e) =>
                        setWalletDraftByUser((prev) => ({
                          ...prev,
                          [u.id]: toEnglishDigits(e.target.value),
                        }))
                      }
                      placeholder={language === 'fa' ? '+/- مبلغ تومان (مثال: 500000)' : '+/- Toman'}
                      className="w-36 rounded-full glass-panel px-3 py-1.5 text-xs outline-none"
                    />
                    <input
                      value={draftReason}
                      onChange={(e) =>
                        setWalletReasonByUser((prev) => ({ ...prev, [u.id]: e.target.value }))
                      }
                      placeholder={language === 'fa' ? 'بابت (اختیاری)' : 'Reason'}
                      className="w-32 rounded-full glass-panel px-3 py-1.5 text-xs outline-none"
                    />
                    <button
                      type="button"
                      disabled={!parsedDelta || updateUserMutation.isPending}
                      onClick={() =>
                        updateUserMutation.mutate({
                          id: u.id,
                          walletDeltaIrr: parsedDelta,
                          reason: draftReason.trim() || undefined,
                        })
                      }
                      className="min-h-[32px] px-3 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer disabled:opacity-45"
                    >
                      {language === 'fa' ? 'اعمال اعتبار' : 'Apply'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updateUserMutation.mutate({
                          id: u.id,
                          role: u.role === 'admin' ? 'user' : 'admin',
                        })
                      }
                      className="min-h-[32px] px-3 rounded-full glass-panel font-bold cursor-pointer"
                    >
                      {u.role === 'admin'
                        ? language === 'fa'
                          ? 'تبدیل به کاربر'
                          : 'Set User'
                        : language === 'fa'
                        ? 'ارتقا به ادمین'
                        : 'Set Admin'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ================= TAB: ACCOUNTING & REVENUE ================= */}
      {activeTab === 'accounting' && <AdminAccountingPanel />}

      {/* ================= TAB 6: SETTINGS & HOST KEYS ================= */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          <AdminCommercePanels />
          {/* Admin Credentials Rotation */}
          <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-[#C8537A] dark:text-[#F2A0BA]" />
                <div>
                  <h2 className="font-display text-lg font-extrabold">
                    {language === 'fa'
                      ? 'نام کاربری / شماره و رمز ورود پنل مدیریت'
                      : 'Admin Access Credentials'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {accessStatus?.source === 'env'
                      ? language === 'fa'
                        ? 'نام کاربری و رمز مدیریت از طریق متغیرهای محیطی سرور (Secrets/.env) قفل شده است.'
                        : 'Admin credentials are locked via server environment variables.'
                      : language === 'fa'
                      ? 'می‌توانید نام کاربری یا شماره تماس مجاز و رمز عبور پنل مدیریت را تغییر دهید.'
                      : 'Update designated admin username/phone and passcode.'}
                  </p>
                </div>
              </div>
            </div>

            {accessStatus?.source !== 'env' && (
              <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
                <input
                  type="text"
                  dir="ltr"
                  value={adminPhone}
                  onChange={(e) => setAdminPhone(toEnglishDigits(e.target.value))}
                  placeholder={language === 'fa' ? 'نام کاربری یا شماره جدید' : 'New Username or Phone'}
                  className="rounded-full glass-sub px-4 py-2.5 outline-none"
                />
                <input
                  type="password"
                  dir="ltr"
                  value={adminPasscode}
                  onChange={(e) => setAdminPasscode(e.target.value)}
                  placeholder={language === 'fa' ? 'رمز جدید (حداقل ۴ کاراکتر)' : 'New Passcode (min 4)'}
                  className="rounded-full glass-sub px-4 py-2.5 outline-none"
                />
                <button
                  type="button"
                  disabled={
                    toEnglishDigits(adminPhone).trim().length < 3 ||
                    toEnglishDigits(adminPasscode).trim().length < 4 ||
                    rotateCredentialsMutation.isPending
                  }
                  onClick={() => rotateCredentialsMutation.mutate()}
                  className="min-h-[42px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {rotateCredentialsMutation.isPending
                    ? language === 'fa'
                      ? 'در حال ذخیره...'
                      : 'Saving...'
                    : language === 'fa'
                    ? 'ذخیره اطلاعات جدید'
                    : 'Save Credentials'}
                </button>
              </div>
            )}
          </section>

          {/* Read-only Host & Secrets Readiness Checklist */}
          <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-extrabold flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#C8537A] dark:text-[#F2A0BA]" />
                  {language === 'fa'
                    ? 'وضعیت کلیدهای اتصال هاست، درگاه و هوش مصنوعی'
                    : 'Host, Payment, SMS & AI Environment Checklist'}
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  {language === 'fa'
                    ? 'برای امنیت کامل، کلیدهای محرمانه تنها باید در بخش Secrets یا فایل .env سرور وارد شوند.'
                    : 'For security, API keys and merchant IDs must be placed in your server .env or hosting Secrets panel.'}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(envSnippet);
                    showToast(
                      language === 'fa'
                        ? 'فهرست کلیدهای .env در حافظه کپی شد'
                        : '.env variable names copied'
                    );
                  } catch {
                    showToast(language === 'fa' ? 'کپی انجام نشد' : 'Copy failed');
                  }
                }}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full glass-sub text-xs font-bold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {language === 'fa' ? 'کپی الگوی .env' : 'Copy .env Template'}
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              {hostKeysChecklist.map((item) => (
                <div key={item.keyName} className="rounded-2xl glass-sub p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-extrabold text-[11px]" dir="ltr">
                      {item.keyName}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        item.configured
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {item.configured && <CheckCircle2 className="w-3 h-3" />}
                      {item.configured
                        ? language === 'fa'
                          ? 'متصل و فعال'
                          : 'Configured'
                        : language === 'fa'
                        ? 'نیازمند تنظیم در Secrets'
                        : 'Needs Setup'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {language === 'fa' ? item.descFa : item.descEn}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl glass-sub p-3.5 text-[11px] flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">
                {language === 'fa' ? 'حالت فعلی درگاه زرین‌پال:' : 'Zarinpal Mode:'}
              </span>
              <span className="font-mono font-extrabold">
                {data.configFlags.zarinpalSandbox
                  ? language === 'fa'
                    ? 'سندباکس / آزمایشی (ZARINPAL_SANDBOX=true)'
                    : 'Sandbox Mode'
                  : language === 'fa'
                  ? 'عملیاتی / پرداخت واقعی (ZARINPAL_SANDBOX=false)'
                  : 'Production Live Mode'}
              </span>
            </div>

            {/* Live External Connections Verification Runner */}
            <div className="rounded-2xl glass-sub p-4 space-y-3 border border-[#E27396]/25">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold">
                    {language === 'fa'
                      ? 'تست زنده اتصالات خارجی سرور'
                      : 'Live External Connection Diagnostics'}
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {language === 'fa'
                      ? 'بررسی لحظه‌ای اتصال واقعی به دیتابیس، هوش مصنوعی، زرین‌پال، کاوه‌نگار و Firebase'
                      : 'Runs real server-side health checks across PostgreSQL, AI, Zarinpal, Kavenegar, and Firebase'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={testIntegrationsMutation.isPending}
                  onClick={() => testIntegrationsMutation.mutate()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-55"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${testIntegrationsMutation.isPending ? 'animate-spin' : ''}`}
                  />
                  {testIntegrationsMutation.isPending
                    ? language === 'fa'
                      ? 'در حال بررسی زنده...'
                      : 'Testing Connections...'
                    : language === 'fa'
                    ? 'تست زنده همه اتصالات'
                    : 'Test All Connections'}
                </button>
              </div>

              {liveIntegrations && (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs pt-1">
                  {/* PostgreSQL */}
                  <div className="rounded-xl glass-panel p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">PostgreSQL / Cloud SQL</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          liveIntegrations.database.ok
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : 'bg-rose-500/15 text-rose-700'
                        }`}
                      >
                        {liveIntegrations.database.ok
                          ? `${liveIntegrations.database.latencyMs} ms`
                          : language === 'fa'
                          ? 'خطا'
                          : 'Error'}
                      </span>
                    </div>
                    {liveIntegrations.database.error && (
                      <p className="text-[10px] text-rose-600">{liveIntegrations.database.error}</p>
                    )}
                  </div>

                  {/* AI Provider */}
                  <div className="rounded-xl glass-panel p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">
                        AI ({liveIntegrations.ai.provider.toUpperCase()})
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          liveIntegrations.ai.ok
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : liveIntegrations.ai.configured
                            ? 'bg-rose-500/15 text-rose-700'
                            : 'bg-amber-500/15 text-amber-700'
                        }`}
                      >
                        {liveIntegrations.ai.ok
                          ? `${liveIntegrations.ai.model || 'OK'} (${liveIntegrations.ai.latencyMs ?? 0}ms)`
                          : liveIntegrations.ai.configured
                          ? language === 'fa'
                            ? 'خطای اتصال'
                            : 'Failed'
                          : language === 'fa'
                          ? 'پیکربندی نشده'
                          : 'Unconfigured'}
                      </span>
                    </div>
                    {liveIntegrations.ai.error && (
                      <p className="text-[10px] text-rose-600 line-clamp-2">
                        {liveIntegrations.ai.error}
                      </p>
                    )}
                  </div>

                  {/* Zarinpal */}
                  <div className="rounded-xl glass-panel p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">
                        Zarinpal ({liveIntegrations.zarinpal.sandbox ? 'Sandbox' : 'Live'})
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          liveIntegrations.zarinpal.ok && liveIntegrations.zarinpal.gatewayReachable
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : liveIntegrations.zarinpal.gatewayReachable
                            ? 'bg-amber-500/15 text-amber-700'
                            : 'bg-rose-500/15 text-rose-700'
                        }`}
                      >
                        {liveIntegrations.zarinpal.ok && liveIntegrations.zarinpal.gatewayReachable
                          ? language === 'fa'
                            ? 'آماده پرداخت'
                            : 'Ready'
                          : liveIntegrations.zarinpal.gatewayReachable
                          ? language === 'fa'
                            ? 'درگاه در دسترس (مرچنت؟)'
                            : 'Reachable'
                          : language === 'fa'
                          ? 'خطای درگاه'
                          : 'Unreachable'}
                      </span>
                    </div>
                    {liveIntegrations.zarinpal.error && (
                      <p className="text-[10px] text-amber-700 line-clamp-2">
                        {liveIntegrations.zarinpal.error}
                      </p>
                    )}
                  </div>

                  {/* Kavenegar */}
                  <div className="rounded-xl glass-panel p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">Kavenegar SMS</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          liveIntegrations.kavenegar.ok
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : liveIntegrations.kavenegar.configured
                            ? 'bg-rose-500/15 text-rose-700'
                            : 'bg-amber-500/15 text-amber-700'
                        }`}
                      >
                        {liveIntegrations.kavenegar.ok
                          ? language === 'fa'
                            ? `متصل · اعتبار ${formatNumber(
                                liveIntegrations.kavenegar.remainCredit ?? 0,
                                language
                              )}`
                            : `OK · Credit ${liveIntegrations.kavenegar.remainCredit ?? 0}`
                          : liveIntegrations.kavenegar.configured
                          ? language === 'fa'
                            ? 'خطای احراز'
                            : 'Auth Error'
                          : language === 'fa'
                          ? 'پیکربندی نشده'
                          : 'Unconfigured'}
                      </span>
                    </div>
                    {liveIntegrations.kavenegar.error && (
                      <p className="text-[10px] text-rose-600 line-clamp-2">
                        {liveIntegrations.kavenegar.error}
                      </p>
                    )}
                  </div>

                  {/* Firebase Admin */}
                  <div className="rounded-xl glass-panel p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">Firebase Auth</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          liveIntegrations.firebase.ok
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : 'bg-amber-500/15 text-amber-700'
                        }`}
                      >
                        {liveIntegrations.firebase.projectId}
                      </span>
                    </div>
                  </div>

                  {/* Host & CORS Origins */}
                  <div className="rounded-xl glass-panel p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">Host & CORS</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          liveIntegrations.host.ok
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : 'bg-amber-500/15 text-amber-700'
                        }`}
                      >
                        {language === 'fa'
                          ? `${formatNumber(liveIntegrations.host.allowedOriginsCount, language)} دامنه`
                          : `${liveIntegrations.host.allowedOriginsCount} origin(s)`}
                      </span>
                    </div>
                    <p className="text-[10px] font-mono text-[var(--text-muted)] truncate" dir="ltr">
                      {liveIntegrations.host.appOrigin}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ================= MODAL: EDIT PRODUCT ================= */}
      {editingProd && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-3xl glass-panel p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-extrabold">
                {language === 'fa' ? 'ویرایش کامل محصول' : 'Edit Product'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProd(null)}
                className="w-9 h-9 rounded-full glass-sub flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <input
                value={editingProd.sku}
                onChange={(e) => setEditingProd({ ...editingProd, sku: e.target.value.toUpperCase() })}
                placeholder="SKU"
                dir="ltr"
                className="rounded-full glass-sub px-4 py-2.5 font-mono"
              />
              <input
                value={editingProd.brand}
                onChange={(e) => setEditingProd({ ...editingProd, brand: e.target.value })}
                placeholder={language === 'fa' ? 'برند' : 'Brand'}
                className="rounded-full glass-sub px-4 py-2.5"
              />
              <input
                value={editingProd.nameFa}
                onChange={(e) => setEditingProd({ ...editingProd, nameFa: e.target.value })}
                placeholder={language === 'fa' ? 'نام فارسی' : 'Persian Name'}
                className="rounded-full glass-sub px-4 py-2.5"
              />
              <input
                value={editingProd.nameEn}
                onChange={(e) => setEditingProd({ ...editingProd, nameEn: e.target.value })}
                placeholder="English Name"
                dir="ltr"
                className="rounded-full glass-sub px-4 py-2.5"
              />
              <select
                value={editingProd.category}
                onChange={(e) => setEditingProd({ ...editingProd, category: e.target.value })}
                className="rounded-full glass-sub px-4 py-2.5 font-bold"
              >
                {allCategoryOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {language === 'fa' ? c.labelFa : c.labelEn}
                  </option>
                ))}
              </select>
              <select
                value={editingProd.originCountry}
                onChange={(e) => setEditingProd({ ...editingProd, originCountry: e.target.value })}
                className="rounded-full glass-sub px-4 py-2.5 font-bold"
              >
                {PRODUCT_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {language === 'fa' ? `ساخت ${c.nameFa}` : `Made in ${c.nameEn}`}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2 rounded-full glass-sub px-4 py-2">
                <span className="text-[11px] font-bold text-[var(--text-muted)] shrink-0">
                  {language === 'fa' ? 'قیمت (تومان):' : 'Toman:'}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={editingProd.priceIrr}
                  onChange={(e) => {
                    const irr = parseEnglishInt(e.target.value, 10000);
                    setEditingProd({
                      ...editingProd,
                      priceIrr: irr,
                      priceUsd: Math.max(100, Math.round(irr / TOMAN_PER_USD_CENT)),
                    });
                  }}
                  className="w-full bg-transparent outline-none font-bold"
                />
              </div>
              <div className="flex items-center gap-2 rounded-full glass-sub px-4 py-2">
                <span className="text-[11px] font-bold text-[var(--text-muted)] shrink-0">
                  {language === 'fa' ? 'تخفیف (٪):' : 'Discount (%):'}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={editingProd.discountPercent ?? 0}
                  onChange={(e) =>
                    setEditingProd({
                      ...editingProd,
                      discountPercent: Math.min(95, Math.max(0, parseEnglishInt(e.target.value, 0))),
                    })
                  }
                  className="w-full bg-transparent outline-none font-bold"
                />
              </div>
              <div className="flex items-center gap-2 rounded-full glass-sub px-4 py-2">
                <span className="text-[11px] font-bold text-[var(--text-muted)] shrink-0">
                  {language === 'fa' ? 'موجودی:' : 'Stock:'}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={editingProd.stock}
                  onChange={(e) =>
                    setEditingProd({
                      ...editingProd,
                      stock: parseEnglishInt(e.target.value, 0),
                    })
                  }
                  className="w-full bg-transparent outline-none font-bold"
                />
              </div>
              <select
                value={editingProd.status}
                onChange={(e) => setEditingProd({ ...editingProd, status: e.target.value })}
                className="rounded-full glass-sub px-4 py-2.5 font-bold"
              >
                <option value="active">{language === 'fa' ? 'وضعیت: فعال' : 'Status: Active'}</option>
                <option value="draft">{language === 'fa' ? 'پیش‌نویس' : 'Draft'}</option>
                <option value="archived">{language === 'fa' ? 'بایگانی' : 'Archived'}</option>
              </select>
              <label className="flex items-center gap-2 rounded-full glass-sub px-4 py-2.5 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProd.isAvailable}
                  onChange={(e) =>
                    setEditingProd({ ...editingProd, isAvailable: e.target.checked })
                  }
                  className="accent-[#DF6B92]"
                />
                {language === 'fa' ? 'موجود و قابل خرید' : 'Available for Purchase'}
              </label>

              <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
                <img
                  src={editingProd.imageUrl || DEFAULT_PRODUCT_IMAGE}
                  alt="Preview"
                  className="w-11 h-11 rounded-2xl object-cover object-center shrink-0 border border-[var(--border-hairline)]"
                />
                <input
                  value={editingProd.imageUrl}
                  onChange={(e) => setEditingProd({ ...editingProd, imageUrl: e.target.value })}
                  dir="ltr"
                  className="flex-1 min-w-0 rounded-full glass-sub px-4 py-2.5"
                />
                <input
                  ref={editProdImageInputRef}
                  type="file"
                  accept="image/*"
                  tabIndex={-1}
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      void uploadProductImageFile(f, (url) =>
                        setEditingProd((prev) => (prev ? { ...prev, imageUrl: url } : null))
                      );
                    }
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => editProdImageInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full glass-sub px-3.5 py-2.5 cursor-pointer font-bold shrink-0 disabled:opacity-60"
                >
                  <ImagePlus className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />
                  <span>{language === 'fa' ? 'آپلود عکس' : 'Upload'}</span>
                </button>
              </div>

              <input
                value={editingProd.shortDescFa}
                onChange={(e) => setEditingProd({ ...editingProd, shortDescFa: e.target.value })}
                placeholder="توضیح کوتاه فارسی"
                className="rounded-full glass-sub px-4 py-2.5"
              />
              <input
                value={editingProd.shortDescEn}
                onChange={(e) => setEditingProd({ ...editingProd, shortDescEn: e.target.value })}
                placeholder="Short Desc (EN)"
                dir="ltr"
                className="rounded-full glass-sub px-4 py-2.5"
              />
              <textarea
                rows={2}
                value={editingProd.longDescFa}
                onChange={(e) => setEditingProd({ ...editingProd, longDescFa: e.target.value })}
                placeholder="توضیح کامل فارسی"
                className="rounded-2xl glass-sub px-4 py-2.5"
              />
              <textarea
                rows={2}
                value={editingProd.applicationMethodFa || ''}
                onChange={(e) =>
                  setEditingProd({ ...editingProd, applicationMethodFa: e.target.value })
                }
                placeholder="روش مصرف فارسی"
                className="rounded-2xl glass-sub px-4 py-2.5"
              />
              <input
                value={editingActivesText}
                onChange={(e) => setEditingActivesText(e.target.value)}
                placeholder="Active Ingredients (e.g. Niacinamide 5%, Panthenol 2%)"
                dir="ltr"
                className="rounded-full glass-sub px-4 py-2.5"
              />
              <input
                value={editingFullInciText}
                onChange={(e) => setEditingFullInciText(e.target.value)}
                placeholder="Full INCI (comma separated)"
                dir="ltr"
                className="rounded-full glass-sub px-4 py-2.5"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs">
              {CONTRAINDICATION_OPTIONS.map((flag) => {
                const active = (editingProd.contraindicatedFlags || []).includes(flag.id);
                return (
                  <button
                    key={flag.id}
                    type="button"
                    onClick={() =>
                      setEditingProd({
                        ...editingProd,
                        contraindicatedFlags: toggleArrayValue(
                          editingProd.contraindicatedFlags || [],
                          flag.id
                        ),
                      })
                    }
                    className={`min-h-[30px] px-3 rounded-full text-[11px] font-bold cursor-pointer ${
                      active
                        ? 'bg-rose-500/20 text-rose-700 dark:text-rose-200 border border-rose-500/30'
                        : 'glass-sub text-[var(--text-muted)]'
                    }`}
                  >
                    {language === 'fa' ? flag.fa : flag.en}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() =>
                  archiveOrDeleteProduct.mutate({ id: editingProd.id, permanent: false })
                }
                className="min-h-[42px] px-4 rounded-full glass-sub text-xs font-bold text-rose-600 dark:text-rose-300 cursor-pointer"
              >
                {language === 'fa' ? 'بایگانی محصول' : 'Archive'}
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingProd(null)}
                  className="min-h-[42px] px-5 rounded-full glass-sub text-xs font-bold cursor-pointer"
                >
                  {language === 'fa' ? 'انصراف' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={saveEditProd.isPending}
                  onClick={() => saveEditProd.mutate(editingProd)}
                  className="min-h-[42px] px-6 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {saveEditProd.isPending
                    ? language === 'fa'
                      ? 'در حال ذخیره...'
                      : 'Saving...'
                    : language === 'fa'
                    ? 'ذخیره تغییرات'
                    : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: EDIT SCIENCE INGREDIENT ================= */}
      {editingScience && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl glass-panel p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold">
                {language === 'fa' ? 'ویرایش ماده علمی' : 'Edit Ingredient'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingScience(null)}
                className="w-8 h-8 rounded-full glass-sub flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <input
                value={editingScience.nameFa}
                onChange={(e) => setEditingScience({ ...editingScience, nameFa: e.target.value })}
                className="w-full rounded-full glass-sub px-4 py-2.5"
              />
              <input
                value={editingScience.nameEn}
                dir="ltr"
                onChange={(e) => setEditingScience({ ...editingScience, nameEn: e.target.value })}
                className="w-full rounded-full glass-sub px-4 py-2.5"
              />
              <input
                value={editingScience.knownConcentrations}
                dir="ltr"
                onChange={(e) =>
                  setEditingScience({ ...editingScience, knownConcentrations: e.target.value })
                }
                className="w-full rounded-full glass-sub px-4 py-2.5"
              />
              <textarea
                rows={3}
                value={editingScience.safetyNotesFa}
                onChange={(e) =>
                  setEditingScience({ ...editingScience, safetyNotesFa: e.target.value })
                }
                className="w-full rounded-2xl glass-sub px-4 py-2.5"
              />
              <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingScience.pregnancySafe}
                  onChange={(e) =>
                    setEditingScience({ ...editingScience, pregnancySafe: e.target.checked })
                  }
                  className="accent-[#DF6B92]"
                />
                {language === 'fa' ? 'مجاز در بارداری' : 'Pregnancy Safe'}
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingScience(null)}
                className="min-h-[38px] px-4 rounded-full glass-sub text-xs font-bold cursor-pointer"
              >
                {language === 'fa' ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={updateScienceMutation.isPending}
                onClick={() => updateScienceMutation.mutate(editingScience)}
                className="min-h-[38px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer"
              >
                {language === 'fa' ? 'ذخیره' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: PRINTABLE POSTAL SHIPPING LABEL & INVOICE ================= */}
      <PostalLabelModal
        order={printableOrder}
        senderInfo={normalizeAdminSenderInfo(data?.senderInfo ?? senderDraft)}
        language={language}
        onClose={() => setPrintableOrder(null)}
        onSaveSenderInfo={async (nextSender) => {
          await saveSenderInfoMutation.mutateAsync(nextSender);
        }}
        savingSender={saveSenderInfoMutation.isPending}
      />
    </div>
  );
};

export const AdminPage: React.FC = () => <AdminConsole />;
