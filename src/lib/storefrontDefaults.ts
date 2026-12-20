export type HighlightFilterKind = 'all' | 'category' | 'brand' | 'concern' | 'skinType';
export type SkinTypeIconKey = 'sparkles' | 'droplets' | 'wind' | 'contrast' | 'feather' | 'smile';

export interface StorefrontHighlightItem {
  id: string;
  filterKind: HighlightFilterKind;
  filterValue: string;
  labelEn: string;
  labelFa: string;
  imageUrl: string;
  enabled: boolean;
}

export interface StorefrontSkinTypeOption {
  id: string;
  labelEn: string;
  labelFa: string;
  iconKey: SkinTypeIconKey;
  enabled: boolean;
}

export interface StorefrontConcernOption {
  id: string;
  matchKeys: string[];
  labelEn: string;
  labelFa: string;
  enabled: boolean;
}

export interface StorefrontActiveOption {
  id: string;
  keywords: string[];
  labelEn: string;
  labelFa: string;
  enabled: boolean;
}

export interface StorefrontBrandOption {
  id: string;
  labelEn: string;
  labelFa: string;
  enabled: boolean;
}

export interface StorefrontCategoryOption {
  id: string;
  labelEn: string;
  labelFa: string;
}

export interface StorefrontFilterConfig {
  storeTitleFa?: string;
  storeTitleEn?: string;
  storeSubtitleFa?: string;
  storeSubtitleEn?: string;
  showPromoBanner?: boolean;
  promoBannerFa?: string;
  promoBannerEn?: string;
  showScienceTab?: boolean;
  showGridColsToggle?: boolean;
  showThemeToggle?: boolean;
  defaultThemeMode?: 'light' | 'dark' | 'system';
  showSearchBar?: boolean;
  searchPlaceholderFa?: string;
  searchPlaceholderEn?: string;
  defaultGridCols: 2 | 3;
  defaultSortBy?: 'recommended' | 'price_asc' | 'price_desc';
  showHighlights: boolean;
  showSkinTypeBar: boolean;
  showBrandBar: boolean;
  showCategoryPills?: boolean;
  showAdvancedFilters: boolean;
  showSortControl: boolean;
  showCountryFilter?: boolean;
  showSafetyToggles?: boolean;
  showCardBrand?: boolean;
  showCardFlag?: boolean;
  showCardShortDesc?: boolean;
  showCardWishlist?: boolean;
  showCardStockBadge?: boolean;
  buyButtonLabelFa?: string;
  buyButtonLabelEn?: string;
  shippingFeeIrr?: number;
  freeShippingThresholdIrr?: number;
  enabledSkinTypes: string[];
  enabledConcerns: string[];
  enabledActives: string[];
  hiddenBrands: string[];
  hiddenCountries?: string[];
  skinTypeOptions?: StorefrontSkinTypeOption[];
  concernOptions?: StorefrontConcernOption[];
  activeOptions?: StorefrontActiveOption[];
  brandOptions?: StorefrontBrandOption[];
  categoryOptions?: StorefrontCategoryOption[];
}

export interface AdminSenderInfo {
  senderName: string;
  senderPhone: string;
  senderCity: string;
  senderAddress: string;
  senderPostalCode: string;
}

export const DEFAULT_ADMIN_SENDER_INFO: AdminSenderInfo = {
  senderName: 'cafebioty',
  senderPhone: '',
  senderCity: '',
  senderAddress: '',
  senderPostalCode: '',
};

export function normalizeAdminSenderInfo(
  raw?: Partial<AdminSenderInfo> | null,
  fallbackPhone?: string | null
): AdminSenderInfo {
  const clean = (val: unknown, max: number) =>
    typeof val === 'string' ? val.trim().slice(0, max) : '';
  const senderName = clean(raw?.senderName, 120) || DEFAULT_ADMIN_SENDER_INFO.senderName;
  const senderPhone = clean(raw?.senderPhone, 32) || clean(fallbackPhone, 32);
  const senderCity = clean(raw?.senderCity, 80);
  const senderAddress = clean(raw?.senderAddress, 500);
  const senderPostalCode = clean(raw?.senderPostalCode, 24);
  return {
    senderName,
    senderPhone,
    senderCity,
    senderAddress,
    senderPostalCode,
  };
}

export interface StorefrontConfigPayload {
  highlights: StorefrontHighlightItem[];
  filterConfig: StorefrontFilterConfig;
}

export const STOREFRONT_SKIN_TYPES: StorefrontSkinTypeOption[] = [
  { id: 'oily', labelEn: 'Oily', labelFa: 'چرب', iconKey: 'droplets', enabled: true },
  { id: 'dry', labelEn: 'Dry', labelFa: 'خشک', iconKey: 'wind', enabled: true },
  { id: 'combination', labelEn: 'Combo', labelFa: 'مختلط', iconKey: 'contrast', enabled: true },
  { id: 'sensitive', labelEn: 'Sensitive', labelFa: 'حساس', iconKey: 'feather', enabled: true },
  { id: 'normal', labelEn: 'Normal', labelFa: 'نرمال', iconKey: 'smile', enabled: true },
];

export const STOREFRONT_CONCERN_OPTIONS: StorefrontConcernOption[] = [
  { id: 'acne', matchKeys: ['acne'], labelEn: 'Acne & Blemish', labelFa: 'آکنه و جوش', enabled: true },
  { id: 'spots', matchKeys: ['dark_spots', 'post_acne_marks', 'uneven_tone'], labelEn: 'Spots & Tone', labelFa: 'لک و جای جوش', enabled: true },
  { id: 'dryness', matchKeys: ['dryness'], labelEn: 'Hydration & Barrier', labelFa: 'خشکی و آبرسانی', enabled: true },
  { id: 'redness', matchKeys: ['redness', 'sensitivity'], labelEn: 'Redness & Calm', labelFa: 'قرمزی و التهاب', enabled: true },
  { id: 'pores', matchKeys: ['pores'], labelEn: 'Pores & Sebum', labelFa: 'منافذ و کنترل چربی', enabled: true },
  { id: 'texture', matchKeys: ['texture'], labelEn: 'Texture & Aging', labelFa: 'بافت و جوانسازی', enabled: true },
  { id: 'hair', matchKeys: ['hair_thinning', 'scalp_oiliness', 'scalp_dryness', 'hair_damage'], labelEn: 'Hair & Scalp', labelFa: 'ریزش و تقویت مو', enabled: true },
];

export const STOREFRONT_ACTIVE_OPTIONS: StorefrontActiveOption[] = [
  { id: 'niacinamide', keywords: ['niacinamide'], labelEn: 'Niacinamide', labelFa: 'نیاسینامید', enabled: true },
  { id: 'ceramides', keywords: ['ceramide'], labelEn: 'Ceramides', labelFa: 'سرامید', enabled: true },
  { id: 'salicylic', keywords: ['salicylic', 'bha'], labelEn: 'Salicylic / BHA', labelFa: 'سالیسیلیک / BHA', enabled: true },
  { id: 'azelaic', keywords: ['azelaic'], labelEn: 'Azelaic Acid', labelFa: 'آزلائیک اسید', enabled: true },
  { id: 'retinal', keywords: ['retinal', 'retinol', 'bakuchiol'], labelEn: 'Retinal & Anti-Aging', labelFa: 'رتینال و ضدچروک', enabled: true },
  { id: 'panthenol', keywords: ['panthenol', 'hyaluronic', 'centella'], labelEn: 'Panthenol & Hyaluron', labelFa: 'پانتنول و هیالورونیک', enabled: true },
  { id: 'zinc_spf', keywords: ['zinc oxide', 'spf'], labelEn: 'Mineral SPF', labelFa: 'ضدآفتاب مینرال', enabled: true },
  { id: 'peptides_hair', keywords: ['peptide', 'rosemary', 'biotin', 'caffeine', 'keratin'], labelEn: 'Hair Peptides', labelFa: 'پپتید و رزماری مو', enabled: true },
];

export const STOREFRONT_CATEGORY_OPTIONS: StorefrontCategoryOption[] = [
  { id: 'cleansers', labelEn: 'Cleansers', labelFa: 'شوینده صورت' },
  { id: 'toners', labelEn: 'Toners', labelFa: 'تونرها' },
  { id: 'serums', labelEn: 'Serums', labelFa: 'سرم صورت' },
  { id: 'moisturizers', labelEn: 'Moisturizers', labelFa: 'مرطوب‌کننده' },
  { id: 'sunscreens', labelEn: 'Sunscreens', labelFa: 'ضدآفتاب‌ها' },
  { id: 'exfoliants', labelEn: 'Exfoliants', labelFa: 'لایه‌بردارها' },
  { id: 'treatments', labelEn: 'Treatments', labelFa: 'درمان تخصصی' },
  { id: 'eye_creams', labelEn: 'Eye Care', labelFa: 'دور چشم' },
  { id: 'masks', labelEn: 'Masks', labelFa: 'ماسک صورت' },
  { id: 'hair_shampoos', labelEn: 'Shampoos', labelFa: 'شامپو تخصصی' },
  { id: 'hair_serums', labelEn: 'Hair Serums', labelFa: 'سرم رشد مو' },
  { id: 'hair_masks', labelEn: 'Hair Masks', labelFa: 'ماسک مو' },
  { id: 'scalp_care', labelEn: 'Scalp Care', labelFa: 'مراقبت کف سر' },
];

export const DEFAULT_STOREFRONT_HIGHLIGHTS: StorefrontHighlightItem[] = [
  {
    id: 'all',
    filterKind: 'all',
    filterValue: 'all',
    labelEn: 'All Care',
    labelFa: 'همه محصولات',
    imageUrl: '/src/assets/images/hero_skincare_editorial_1796660040212.jpg',
    enabled: true,
  },
  {
    id: 'cleansers',
    filterKind: 'category',
    filterValue: 'cleansers',
    labelEn: 'Cleansers',
    labelFa: 'شوینده صورت',
    imageUrl: '/src/assets/images/product_cleanser_silk_1796660037992.jpg',
    enabled: true,
  },
  {
    id: 'toners',
    filterKind: 'category',
    filterValue: 'toners',
    labelEn: 'Toners',
    labelFa: 'تونرها',
    imageUrl: '/src/assets/images/product_cleanser_silk_1796660037992.jpg',
    enabled: true,
  },
  {
    id: 'serums',
    filterKind: 'category',
    filterValue: 'serums',
    labelEn: 'Serums',
    labelFa: 'سرم صورت',
    imageUrl: '/src/assets/images/product_serum_niacinamide_1796660038446.jpg',
    enabled: true,
  },
  {
    id: 'moisturizers',
    filterKind: 'category',
    filterValue: 'moisturizers',
    labelEn: 'Moisturizers',
    labelFa: 'مرطوب‌کننده',
    imageUrl: '/src/assets/images/product_moisturizer_ceramide_1796660038857.jpg',
    enabled: true,
  },
  {
    id: 'sunscreens',
    filterKind: 'category',
    filterValue: 'sunscreens',
    labelEn: 'Sunscreens',
    labelFa: 'ضدآفتاب‌ها',
    imageUrl: '/src/assets/images/product_sunscreen_fluid_1796660039531.jpg',
    enabled: true,
  },
  {
    id: 'exfoliants',
    filterKind: 'category',
    filterValue: 'exfoliants',
    labelEn: 'Exfoliants',
    labelFa: 'لایه‌بردارها',
    imageUrl: '/src/assets/images/product_serum_niacinamide_1796660038446.jpg',
    enabled: true,
  },
  {
    id: 'treatments',
    filterKind: 'category',
    filterValue: 'treatments',
    labelEn: 'Treatments',
    labelFa: 'درمان تخصصی',
    imageUrl: '/src/assets/images/product_serum_niacinamide_1796660038446.jpg',
    enabled: true,
  },
  {
    id: 'eye_creams',
    filterKind: 'category',
    filterValue: 'eye_creams',
    labelEn: 'Eye Care',
    labelFa: 'دور چشم',
    imageUrl: '/src/assets/images/product_moisturizer_ceramide_1796660038857.jpg',
    enabled: true,
  },
  {
    id: 'masks',
    filterKind: 'category',
    filterValue: 'masks',
    labelEn: 'Masks',
    labelFa: 'ماسک صورت',
    imageUrl: '/src/assets/images/product_moisturizer_ceramide_1796660038857.jpg',
    enabled: true,
  },
  {
    id: 'hair_shampoos',
    filterKind: 'category',
    filterValue: 'hair_shampoos',
    labelEn: 'Shampoos',
    labelFa: 'شامپو تخصصی',
    imageUrl: '/src/assets/images/product_hair_shampoo_1796666246127.jpg',
    enabled: true,
  },
  {
    id: 'hair_serums',
    filterKind: 'category',
    filterValue: 'hair_serums',
    labelEn: 'Hair Serums',
    labelFa: 'سرم رشد مو',
    imageUrl: '/src/assets/images/product_hair_serum_1796666246205.jpg',
    enabled: true,
  },
  {
    id: 'hair_masks',
    filterKind: 'category',
    filterValue: 'hair_masks',
    labelEn: 'Hair Masks',
    labelFa: 'ماسک مو',
    imageUrl: '/src/assets/images/product_hair_mask_1796666246256.jpg',
    enabled: true,
  },
  {
    id: 'scalp_care',
    filterKind: 'category',
    filterValue: 'scalp_care',
    labelEn: 'Scalp Care',
    labelFa: 'مراقبت کف سر',
    imageUrl: '/src/assets/images/product_hair_serum_1796666246205.jpg',
    enabled: true,
  },
];

export const DEFAULT_STOREFRONT_FILTER_CONFIG: StorefrontFilterConfig = {
  storeTitleFa: 'فروشگاه مراقبت پوست و مو',
  storeTitleEn: 'Skincare & Hair Store',
  storeSubtitleFa: '',
  storeSubtitleEn: '',
  showPromoBanner: false,
  promoBannerFa: 'کد تخفیف ۱۰٪ ویژه اولین سفارش: SCIENCE10',
  promoBannerEn: 'Use code SCIENCE10 for 10% off your clinical routine',
  showScienceTab: true,
  showGridColsToggle: true,
  showThemeToggle: false,
  defaultThemeMode: 'light',
  showSearchBar: true,
  searchPlaceholderFa: 'جستجوی محصول، برند یا ماده موثره…',
  searchPlaceholderEn: 'Search products, brands or active ingredients…',
  defaultGridCols: 2,
  defaultSortBy: 'recommended',
  showHighlights: true,
  showSkinTypeBar: true,
  showBrandBar: true,
  showCategoryPills: false,
  showAdvancedFilters: true,
  showSortControl: true,
  showCountryFilter: true,
  showSafetyToggles: true,
  showCardBrand: true,
  showCardFlag: true,
  showCardShortDesc: true,
  showCardWishlist: true,
  showCardStockBadge: false,
  buyButtonLabelFa: 'افزودن به سبد',
  buyButtonLabelEn: 'Add to Cart',
  shippingFeeIrr: 65000,
  freeShippingThresholdIrr: 0,
  enabledSkinTypes: STOREFRONT_SKIN_TYPES.map((s) => s.id),
  enabledConcerns: STOREFRONT_CONCERN_OPTIONS.map((c) => c.id),
  enabledActives: STOREFRONT_ACTIVE_OPTIONS.map((a) => a.id),
  hiddenBrands: [],
  hiddenCountries: [],
  skinTypeOptions: STOREFRONT_SKIN_TYPES,
  concernOptions: STOREFRONT_CONCERN_OPTIONS,
  activeOptions: STOREFRONT_ACTIVE_OPTIONS,
  brandOptions: [],
  categoryOptions: STOREFRONT_CATEGORY_OPTIONS,
};

export function normalizeStorefrontFilterConfig(
  raw?: Partial<StorefrontFilterConfig> | null
): Required<StorefrontFilterConfig> {
  const merged = {
    ...DEFAULT_STOREFRONT_FILTER_CONFIG,
    ...(raw || {}),
  };

  const skinTypeOptions: StorefrontSkinTypeOption[] =
    merged.skinTypeOptions && merged.skinTypeOptions.length > 0
      ? merged.skinTypeOptions
      : STOREFRONT_SKIN_TYPES.map((s) => ({
          ...s,
          enabled: merged.enabledSkinTypes.includes(s.id),
        }));

  const concernOptions: StorefrontConcernOption[] =
    merged.concernOptions && merged.concernOptions.length > 0
      ? merged.concernOptions
      : STOREFRONT_CONCERN_OPTIONS.map((c) => ({
          ...c,
          enabled: merged.enabledConcerns.includes(c.id),
        }));

  const activeOptions: StorefrontActiveOption[] =
    merged.activeOptions && merged.activeOptions.length > 0
      ? merged.activeOptions
      : STOREFRONT_ACTIVE_OPTIONS.map((a) => ({
          ...a,
          enabled: merged.enabledActives.includes(a.id),
        }));

  const categoryOptions: StorefrontCategoryOption[] =
    merged.categoryOptions && merged.categoryOptions.length > 0
      ? merged.categoryOptions
      : STOREFRONT_CATEGORY_OPTIONS;

  return {
    storeTitleFa: merged.storeTitleFa ?? DEFAULT_STOREFRONT_FILTER_CONFIG.storeTitleFa!,
    storeTitleEn: merged.storeTitleEn ?? DEFAULT_STOREFRONT_FILTER_CONFIG.storeTitleEn!,
    storeSubtitleFa: merged.storeSubtitleFa ?? '',
    storeSubtitleEn: merged.storeSubtitleEn ?? '',
    showPromoBanner: merged.showPromoBanner ?? false,
    promoBannerFa: merged.promoBannerFa ?? DEFAULT_STOREFRONT_FILTER_CONFIG.promoBannerFa!,
    promoBannerEn: merged.promoBannerEn ?? DEFAULT_STOREFRONT_FILTER_CONFIG.promoBannerEn!,
    showScienceTab: merged.showScienceTab ?? true,
    showGridColsToggle: merged.showGridColsToggle ?? true,
    showThemeToggle: false,
    defaultThemeMode: 'light',
    showSearchBar: merged.showSearchBar ?? true,
    searchPlaceholderFa: merged.searchPlaceholderFa ?? DEFAULT_STOREFRONT_FILTER_CONFIG.searchPlaceholderFa!,
    searchPlaceholderEn: merged.searchPlaceholderEn ?? DEFAULT_STOREFRONT_FILTER_CONFIG.searchPlaceholderEn!,
    defaultGridCols: merged.defaultGridCols === 3 ? 3 : 2,
    defaultSortBy:
      merged.defaultSortBy === 'price_asc' || merged.defaultSortBy === 'price_desc'
        ? merged.defaultSortBy
        : 'recommended',
    showHighlights: merged.showHighlights ?? true,
    showSkinTypeBar: merged.showSkinTypeBar ?? true,
    showBrandBar: merged.showBrandBar ?? true,
    showCategoryPills: merged.showCategoryPills ?? false,
    showAdvancedFilters: merged.showAdvancedFilters ?? true,
    showSortControl: merged.showSortControl ?? true,
    showCountryFilter: merged.showCountryFilter ?? true,
    showSafetyToggles: merged.showSafetyToggles ?? true,
    showCardBrand: merged.showCardBrand ?? true,
    showCardFlag: merged.showCardFlag ?? true,
    showCardShortDesc: merged.showCardShortDesc ?? true,
    showCardWishlist: merged.showCardWishlist ?? true,
    showCardStockBadge: merged.showCardStockBadge ?? false,
    buyButtonLabelFa: merged.buyButtonLabelFa ?? DEFAULT_STOREFRONT_FILTER_CONFIG.buyButtonLabelFa!,
    buyButtonLabelEn: merged.buyButtonLabelEn ?? DEFAULT_STOREFRONT_FILTER_CONFIG.buyButtonLabelEn!,
    shippingFeeIrr: Math.max(0, Math.round(Number(merged.shippingFeeIrr ?? DEFAULT_STOREFRONT_FILTER_CONFIG.shippingFeeIrr ?? 65000) || 0)),
    freeShippingThresholdIrr: Math.max(0, Math.round(Number(merged.freeShippingThresholdIrr ?? 0) || 0)),
    enabledSkinTypes: skinTypeOptions.filter((s) => s.enabled).map((s) => s.id),
    enabledConcerns: concernOptions.filter((c) => c.enabled).map((c) => c.id),
    enabledActives: activeOptions.filter((a) => a.enabled).map((a) => a.id),
    hiddenBrands: merged.hiddenBrands || [],
    hiddenCountries: merged.hiddenCountries || [],
    skinTypeOptions,
    concernOptions,
    activeOptions,
    brandOptions: merged.brandOptions || [],
    categoryOptions,
  };
}
