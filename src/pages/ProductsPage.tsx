import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, PanInfo, useDragControls } from 'motion/react';
import {
  ArrowUpDown,
  Brain,
  Check,
  CheckCircle2,
  Columns2,
  Columns3,
  Contrast,
  Droplets,
  Feather,
  Heart,
  MessagesSquare,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Star,
  Wind,
  X,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { apiFetch } from '../lib/api';
import { formatMoney, formatNumber } from '../i18n/translations';
import { AuthGateCard } from '../components/Layout';
import { LiveCartControl } from '../components/LiveCartControl';
import { CountryFlag, getCountryMeta, normalizeCountryCode } from '../lib/countries';
import { ImageLightboxModal } from '../components/ImageLightboxModal';
import { ProductBlurBackdrop } from '../components/ProductBlurBackdrop';
import { SmartProductFinderModal } from '../components/SmartBeautyWidgets';
import { applyProductDiscount } from '../lib/pricing';
import { acquireScrollLock } from '../lib/scrollLock';
import {
  DEFAULT_STOREFRONT_FILTER_CONFIG,
  DEFAULT_STOREFRONT_HIGHLIGHTS,
  normalizeStorefrontFilterConfig,
  type SkinTypeIconKey,
  type StorefrontConfigPayload,
  type StorefrontHighlightItem,
} from '../lib/storefrontDefaults';

interface ProductRecord {
  id: number;
  sku: string;
  nameEn: string;
  nameFa: string;
  shortDescEn?: string;
  shortDescFa?: string;
  longDescEn?: string;
  longDescFa?: string;
  originCountry?: string;
  brand: string;
  category: string;
  imageUrl: string;
  fullIngredients: string[];
  activeIngredients: Array<{ name: string; concentration: string; slug: string }>;
  skinSuitability: string[];
  intendedConcerns: string[];
  contraindicatedFlags?: string[];
  applicationMethodEn: string;
  applicationMethodFa: string;
  quantityEn: string;
  quantityFa: string;
  frequency?: string;
  waitingSeconds?: number;
  warningsEn: string;
  warningsFa: string;
  priceUsd: number;
  priceIrr: number;
  discountPercent?: number;
  variants: Array<{ label: string; sizeMl: number; priceUsd: number; priceIrr: number; stock: number }>;
  stock: number;
  isAvailable: boolean;
}

interface ProductStatsMap {
  [productId: string]: {
    avgRating: number | null;
    reviewCount: number;
    verifiedCount: number;
    topicCount: number;
  };
}

interface ProductComparisonResponse {
  source?: 'ai' | 'clinical_engine';
  abstractFa: string;
  abstractEn: string;
  summaryAFa?: string;
  summaryAEn?: string;
  summaryBFa?: string;
  summaryBEn?: string;
  comparisonPoints: Array<{
    aspectFa: string;
    aspectEn: string;
    productAFa: string;
    productAEn: string;
    productBFa: string;
    productBEn: string;
    winner: 'A' | 'B' | 'tie';
  }>;
  detailedAnalysisFa: string;
  detailedAnalysisEn: string;
  conclusionFa: string;
  conclusionEn: string;
  recommendationFa: string;
  recommendationEn: string;
  recommendedSide: 'A' | 'B' | 'both';
}

const SKIN_ICON_MAP: Record<SkinTypeIconKey, React.ElementType> = {
  sparkles: Sparkles,
  droplets: Droplets,
  wind: Wind,
  contrast: Contrast,
  feather: Feather,
  smile: Smile,
};

export const ProductsPage: React.FC = () => {
  const {
    isAuthenticated,
    authUid,
    skinProfile,
    t,
    language,
    currency,
    showToast,
    activeProductModalId,
    openProductModal,
  } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [skinFilter, setSkinFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [concernFilter, setConcernFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('all');
  const [activeFilter, setActiveFilter] = useState('all');
  const [pregnancySafeOnly, setPregnancySafeOnly] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [aiMatchOnly, setAiMatchOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'recommended' | 'price_asc' | 'price_desc'>('recommended');
  const [userChangedSort, setUserChangedSort] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [gridCols, setGridCols] = useState<2 | 3>(2);
  const [userToggledCols, setUserToggledCols] = useState(false);
  const [activeHighlightId, setActiveHighlightId] = useState<string>('all');
  const [authPromptOpen, setAuthPromptOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [smartFinderOpen, setSmartFinderOpen] = useState(false);

  const compareScrollRef = useRef<HTMLDivElement | null>(null);
  const compareSheetRef = useRef<HTMLDivElement | null>(null);
  const compareTouchStartY = useRef<number | null>(null);
  const comparePullYRef = useRef(0);
  const compareDragControls = useDragControls();
  const selectedId = Number(searchParams.get('selected') || 0);

  // Support deep links like /products?selected=12 by opening the global product modal cleanly
  useEffect(() => {
    if (selectedId > 0) {
      openProductModal(selectedId, { pushHistory: false });
      const next = new URLSearchParams(searchParams);
      next.delete('selected');
      setSearchParams(next, { replace: true });
    }
  }, [selectedId, openProductModal, searchParams, setSearchParams]);

  const { data: storefrontCfg = {
    highlights: DEFAULT_STOREFRONT_HIGHLIGHTS,
    filterConfig: DEFAULT_STOREFRONT_FILTER_CONFIG,
  } } = useQuery<StorefrontConfigPayload>({
    queryKey: ['storefront-config'],
    queryFn: () => apiFetch<StorefrontConfigPayload>('/api/storefront-config'),
  });

  const filterConfig = useMemo(
    () => normalizeStorefrontFilterConfig(storefrontCfg.filterConfig),
    [storefrontCfg.filterConfig]
  );
  const visibleHighlights = useMemo(
    () => (storefrontCfg.highlights || DEFAULT_STOREFRONT_HIGHLIGHTS).filter((h) => h.enabled),
    [storefrontCfg.highlights]
  );

  useEffect(() => {
    if (!userToggledCols && filterConfig.defaultGridCols) {
      setGridCols(filterConfig.defaultGridCols === 3 ? 3 : 2);
    }
  }, [filterConfig.defaultGridCols, userToggledCols]);

  useEffect(() => {
    if (!userChangedSort && filterConfig.defaultSortBy) {
      setSortBy(filterConfig.defaultSortBy);
    }
  }, [filterConfig.defaultSortBy, userChangedSort]);

  const { data: products = [], isLoading } = useQuery<ProductRecord[]>({
    queryKey: ['products'],
    queryFn: () => apiFetch<ProductRecord[]>('/api/products'),
  });

  const { data: productStats = {} } = useQuery<ProductStatsMap>({
    queryKey: ['product-stats'],
    queryFn: () => apiFetch<ProductStatsMap>('/api/products/stats'),
    staleTime: 30_000,
  });

  const { data: wishlistIds = [] } = useQuery<number[]>({
    queryKey: ['wishlist', authUid],
    queryFn: () => apiFetch<number[]>('/api/wishlist'),
    enabled: Boolean(isAuthenticated),
  });

  const compareProductA = useMemo(
    () => products.find((p) => p.id === compareIds[0]) || null,
    [products, compareIds]
  );
  const compareProductB = useMemo(
    () => products.find((p) => p.id === compareIds[1]) || null,
    [products, compareIds]
  );
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  const applyComparePull = (y: number) => {
    comparePullYRef.current = y;
    const el = compareSheetRef.current;
    if (!el) return;
    if (y > 0) {
      el.style.transition = 'none';
      el.style.transform = `translate3d(0, ${y}px, 0)`;
    } else {
      el.style.transition = '';
      el.style.transform = '';
    }
  };

  const closeCompareModal = () => {
    applyComparePull(0);
    setCompareModalOpen(false);
  };

  const toggleCompareProduct = (productId: number) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) {
        const next = prev.filter((id) => id !== productId);
        if (next.length < 2) setCompareModalOpen(false);
        return next;
      }
      if (prev.length === 0) {
        showToast(
          language === 'fa'
            ? 'محصول اول انتخاب شد — محصول دوم را برای مقایسه انتخاب کنید'
            : '1st product selected — pick a 2nd product to compare'
        );
        return [productId];
      }
      if (prev.length === 1) {
        setCompareModalOpen(true);
        return [prev[0], productId];
      }
      setCompareModalOpen(true);
      return [prev[0], productId];
    });
  };

  // Lock background scroll & touch when drawer modals are open
  useEffect(() => {
    if (!authPromptOpen && !compareModalOpen) return;
    return acquireScrollLock();
  }, [authPromptOpen, compareModalOpen]);

  useEffect(() => {
    applyComparePull(0);
    if (compareModalOpen && compareScrollRef.current) {
      compareScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [compareModalOpen, compareProductA?.id, compareProductB?.id]);

  const { data: compareData, isFetching: compareLoading } = useQuery<ProductComparisonResponse>({
    queryKey: ['ai-compare', compareProductA?.id, compareProductB?.id, authUid],
    queryFn: () =>
      apiFetch<ProductComparisonResponse>('/api/ai/compare-products', {
        method: 'POST',
        body: JSON.stringify({
          productAId: compareProductA!.id,
          productBId: compareProductB!.id,
        }),
      }),
    enabled: Boolean(compareModalOpen && compareProductA && compareProductB),
    staleTime: 120_000,
  });

  const toggleWishlist = useMutation({
    mutationFn: (productId: number) =>
      apiFetch(`/api/wishlist/${productId}`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
    onError: (err: Error) => showToast(err.message),
  });

  const availableBrands = useMemo(() => {
    const hidden = new Set(filterConfig.hiddenBrands || []);
    const customMap = new Map<string, { id: string; labelEn: string; labelFa: string; enabled: boolean }>();
    for (const b of filterConfig.brandOptions || []) {
      customMap.set(b.id, b);
    }
    const result = new Map<string, { id: string; labelEn: string; labelFa: string }>();

    for (const b of filterConfig.brandOptions || []) {
      if (b.enabled && !hidden.has(b.id)) {
        result.set(b.id, { id: b.id, labelEn: b.labelEn || b.id, labelFa: b.labelFa || b.id });
      }
    }
    for (const p of products) {
      const b = p.brand?.trim();
      if (!b || hidden.has(b)) continue;
      const custom = customMap.get(b);
      if (custom && !custom.enabled) continue;
      if (!result.has(b)) {
        result.set(b, {
          id: b,
          labelEn: custom?.labelEn || b,
          labelFa: custom?.labelFa || b,
        });
      }
    }
    return Array.from(result.values()).sort((a, b) => a.labelEn.localeCompare(b.labelEn));
  }, [products, filterConfig.hiddenBrands, filterConfig.brandOptions]);

  const visibleSkinTypeFilters = useMemo(
    () => [
      { id: 'all', labelEn: 'All Types', labelFa: 'همه انواع', icon: Sparkles },
      ...filterConfig.skinTypeOptions
        .filter((st) => st.enabled)
        .map((st) => ({
          id: st.id,
          labelEn: st.labelEn,
          labelFa: st.labelFa,
          icon: SKIN_ICON_MAP[st.iconKey] || Sparkles,
        })),
    ],
    [filterConfig.skinTypeOptions]
  );

  const visibleConcernFilters = useMemo(
    () => [
      { id: 'all', matchKeys: [] as string[], labelEn: 'All Concerns', labelFa: 'همه نیازها' },
      ...filterConfig.concernOptions
        .filter((cf) => cf.enabled)
        .map((cf) => ({
          id: cf.id,
          matchKeys: cf.matchKeys,
          labelEn: cf.labelEn,
          labelFa: cf.labelFa,
        })),
    ],
    [filterConfig.concernOptions]
  );

  const visibleActiveFilters = useMemo(
    () => [
      { id: 'all', keywords: [] as string[], labelEn: 'All Actives', labelFa: 'همه ترکیبات' },
      ...filterConfig.activeOptions
        .filter((af) => af.enabled)
        .map((af) => ({
          id: af.id,
          keywords: af.keywords,
          labelEn: af.labelEn,
          labelFa: af.labelFa,
        })),
    ],
    [filterConfig.activeOptions]
  );

  const availableCountries = useMemo(() => {
    const hidden = new Set((filterConfig.hiddenCountries || []).map((c) => c.toUpperCase()));
    const map = new Map<string, ReturnType<typeof getCountryMeta>>();
    for (const p of products) {
      const code = normalizeCountryCode(p.originCountry);
      if (hidden.has(code)) continue;
      if (!map.has(code)) {
        map.set(code, getCountryMeta(code));
      }
    }
    return Array.from(map.values());
  }, [products, filterConfig.hiddenCountries]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (sortBy !== 'recommended') count++;
    if (brandFilter !== 'all') count++;
    if (concernFilter !== 'all') count++;
    if (countryFilter !== 'all') count++;
    if (activeFilter !== 'all') count++;
    if (pregnancySafeOnly) count++;
    if (inStockOnly) count++;
    if (aiMatchOnly) count++;
    if (skinFilter !== 'all') count++;
    if (category !== 'all') count++;
    return count;
  }, [
    sortBy,
    brandFilter,
    concernFilter,
    countryFilter,
    activeFilter,
    pregnancySafeOnly,
    inStockOnly,
    aiMatchOnly,
    skinFilter,
    category,
  ]);

  const resetAllFilters = () => {
    setActiveHighlightId('all');
    setCategory('all');
    setSkinFilter('all');
    setBrandFilter('all');
    setConcernFilter('all');
    setCountryFilter('all');
    setActiveFilter('all');
    setPregnancySafeOnly(false);
    setInStockOnly(false);
    setAiMatchOnly(false);
    setSearch('');
    setSortBy('recommended');
  };

  const applyHighlight = (h: StorefrontHighlightItem) => {
    setActiveHighlightId(h.id);
    if (h.filterKind === 'all' || h.filterValue === 'all') {
      setCategory('all');
      setBrandFilter('all');
      setConcernFilter('all');
      setSkinFilter('all');
      return;
    }
    if (h.filterKind === 'category') {
      setCategory(h.filterValue);
    } else if (h.filterKind === 'brand') {
      setCategory('all');
      setBrandFilter(h.filterValue);
    } else if (h.filterKind === 'concern') {
      setCategory('all');
      setConcernFilter(h.filterValue);
    } else if (h.filterKind === 'skinType') {
      setCategory('all');
      setSkinFilter(h.filterValue);
    }
  };

  const filtered = useMemo(() => {
    const concernDef = visibleConcernFilters.find((c) => c.id === concernFilter);
    const activeDef = visibleActiveFilters.find((a) => a.id === activeFilter);

    const list = products.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (brandFilter !== 'all' && p.brand.trim().toLowerCase() !== brandFilter.trim().toLowerCase()) {
        return false;
      }
      if (countryFilter !== 'all' && normalizeCountryCode(p.originCountry) !== countryFilter) {
        return false;
      }
      if (
        skinFilter !== 'all' &&
        !p.skinSuitability.includes(skinFilter) &&
        !p.skinSuitability.includes('all')
      ) {
        return false;
      }
      if (concernDef && concernDef.matchKeys.length > 0) {
        const hasConcern = (p.intendedConcerns || []).some((c) =>
          concernDef.matchKeys.includes(c)
        );
        if (!hasConcern) return false;
      }
      if (activeDef && activeDef.keywords.length > 0) {
        const hay = [
          ...p.activeIngredients.map((a) => `${a.name} ${a.slug}`),
          ...(p.fullIngredients || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!activeDef.keywords.some((kw) => hay.includes(kw.toLowerCase()))) return false;
      }
      if (pregnancySafeOnly && (p.contraindicatedFlags || []).includes('pregnancy')) {
        return false;
      }
      if (inStockOnly && (!p.isAvailable || p.stock <= 0)) {
        return false;
      }
      if (aiMatchOnly && skinProfile) {
        const skinOk =
          p.skinSuitability.includes(skinProfile.skinType) || p.skinSuitability.includes('all');
        if (!skinOk) return false;
        const flags = p.contraindicatedFlags || [];
        if (skinProfile.isPregnant && flags.includes('pregnancy')) return false;
        if (skinProfile.isBreastfeeding && flags.includes('breastfeeding')) return false;
        if (skinProfile.sensitivityLevel === 'high' && flags.includes('high_sensitivity')) {
          return false;
        }
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          p.nameEn.toLowerCase().includes(q) ||
          p.nameFa.includes(search) ||
          p.brand.toLowerCase().includes(q) ||
          p.activeIngredients.some((a) => a.name.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });

    const isInStockItem = (p: ProductRecord) => Boolean(p.isAvailable && p.stock > 0);
    const compareWithinGroup = (a: ProductRecord, b: ProductRecord) => {
      if (sortBy === 'price_asc') {
        const pa = applyProductDiscount(a.priceUsd, a.priceIrr, a.discountPercent).finalIrr;
        const pb = applyProductDiscount(b.priceUsd, b.priceIrr, b.discountPercent).finalIrr;
        return pa - pb || b.id - a.id;
      }
      if (sortBy === 'price_desc') {
        const pa = applyProductDiscount(a.priceUsd, a.priceIrr, a.discountPercent).finalIrr;
        const pb = applyProductDiscount(b.priceUsd, b.priceIrr, b.discountPercent).finalIrr;
        return pb - pa || b.id - a.id;
      }
      if (skinProfile) {
        const score = (p: ProductRecord) => {
          let s = 0;
          if (p.skinSuitability.includes(skinProfile.skinType)) s += 20;
          s += (p.intendedConcerns || []).filter((c) => skinProfile.concerns.includes(c)).length * 15;
          return s;
        };
        const diff = score(b) - score(a);
        if (diff !== 0) return diff;
      }
      return b.id - a.id;
    };

    const inStockList = list.filter(isInStockItem).sort(compareWithinGroup);
    const outOfStockList = list.filter((p) => !isInStockItem(p)).sort(compareWithinGroup);
    return [...inStockList, ...outOfStockList];
  }, [
    products,
    category,
    brandFilter,
    countryFilter,
    skinFilter,
    concernFilter,
    activeFilter,
    visibleConcernFilters,
    visibleActiveFilters,
    pregnancySafeOnly,
    inStockOnly,
    aiMatchOnly,
    skinProfile,
    search,
    sortBy,
  ]);

  const handleActionRequiresAuth = (fn: () => void) => {
    if (!isAuthenticated) {
      setAuthPromptOpen(true);
      return;
    }
    fn();
  };

  const getCategoryLabel = (id: string) => {
    const found = (filterConfig.categoryOptions || []).find((c) => c.id === id);
    if (!found) return id.replace(/_/g, ' ');
    return language === 'fa' ? found.labelFa : found.labelEn;
  };

  return (
    <div className="space-y-5 w-full max-w-full overflow-x-hidden">
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold">
              {(language === 'fa' ? filterConfig.storeTitleFa : filterConfig.storeTitleEn) ||
                t.products.title}
            </h1>
            {(language === 'fa' ? filterConfig.storeSubtitleFa : filterConfig.storeSubtitleEn) && (
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {language === 'fa' ? filterConfig.storeSubtitleFa : filterConfig.storeSubtitleEn}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSmartFinderOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full glass-panel border !border-[#E27396]/30 text-xs font-bold text-[#B83D68] hover:bg-[#FCEAF0]/60 cursor-pointer shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{language === 'fa' ? 'انتخابگر هوشمند' : 'Smart Finder'}</span>
          </button>
        </div>

        {/* Optional Admin Promo / Announcement Banner */}
        {filterConfig.showPromoBanner &&
          (language === 'fa' ? filterConfig.promoBannerFa : filterConfig.promoBannerEn) && (
            <div className="rounded-2xl glass-sub border !border-[#E27396]/30 bg-gradient-to-r from-[#DF6B92]/10 to-[#EE8FAD]/10 px-4 py-2.5 flex items-center gap-2 text-xs font-semibold text-[#C8537A]">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                {language === 'fa' ? filterConfig.promoBannerFa : filterConfig.promoBannerEn}
              </span>
            </div>
          )}

        {/* Dynamic Admin-Configured Circular Highlights (Categories, Brands, Concerns) */}
        {filterConfig.showHighlights && visibleHighlights.length > 0 && (
          <div className="flex items-center gap-3.5 overflow-x-auto pb-1">
            {visibleHighlights.map((h) => {
              const active =
                h.filterKind === 'category'
                  ? category === h.filterValue && activeHighlightId === h.id
                  : h.filterKind === 'brand'
                  ? brandFilter === h.filterValue
                  : h.filterKind === 'concern'
                  ? concernFilter === h.filterValue
                  : h.filterKind === 'skinType'
                  ? skinFilter === h.filterValue
                  : activeHighlightId === h.id &&
                    category === 'all' &&
                    brandFilter === 'all' &&
                    concernFilter === 'all' &&
                    skinFilter === 'all';
              return (
                <motion.button
                  key={h.id}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => applyHighlight(h)}
                  className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer group"
                >
                  <div
                    className={`w-14 h-14 rounded-full p-[2px] transition-all ${
                      active
                        ? 'scale-105 bg-gradient-to-tr from-[#F7C3D5] via-[#E681A3] to-[#D45D83] shadow-[0_0_18px_rgba(226,115,150,0.45)]'
                        : 'bg-[var(--border-hairline)]'
                    }`}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden bg-white p-[2px]">
                      <img
                        src={h.imageUrl}
                        alt={language === 'fa' ? h.labelFa : h.labelEn}
                        referrerPolicy="no-referrer"
                        className="w-full h-full rounded-full object-cover"
                      />
                    </div>
                  </div>
                  <span
                    className={`text-[11px] whitespace-nowrap ${
                      active ? 'font-bold text-[#C8537A]' : 'font-medium text-[var(--text-muted)]'
                    }`}
                  >
                    {language === 'fa' ? h.labelFa : h.labelEn}
                  </span>
                </motion.button>
              );
            })}
          </div>
        )}

        {/* Search + Filters Toggle + 2/3 Column Layout Icon directly under Highlights */}
        {(filterConfig.showSearchBar !== false ||
          filterConfig.showAdvancedFilters ||
          filterConfig.showGridColsToggle !== false) && (
          <div className="flex flex-wrap items-center gap-2">
            {filterConfig.showSearchBar !== false && (
              <div className="relative flex-1 min-w-[140px]">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-4" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    (language === 'fa'
                      ? filterConfig.searchPlaceholderFa
                      : filterConfig.searchPlaceholderEn) || t.products.searchPlaceholder
                  }
                  className="w-full min-h-[42px] rounded-full glass-sub ps-11 pe-4 text-sm focus:outline-none"
                />
              </div>
            )}

            {filterConfig.showAdvancedFilters && (
              <button
                type="button"
                onClick={() => setShowAdvancedFilters((v) => !v)}
                className={`min-h-[42px] px-4 rounded-full inline-flex items-center gap-2 text-xs font-bold transition-all cursor-pointer shrink-0 ${
                  showAdvancedFilters || activeFiltersCount > 0
                    ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_16px_rgba(226,115,150,0.4)]'
                    : 'glass-sub text-[var(--text-primary)] hover:border-[#E27396]/45'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{language === 'fa' ? 'فیلترها' : 'Filters'}</span>
                {activeFiltersCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white/25 text-[10px] tabular-nums">
                    {formatNumber(activeFiltersCount, language)}
                  </span>
                )}
              </button>
            )}

            {filterConfig.showGridColsToggle !== false && (
              <button
                type="button"
                onClick={() => {
                  setUserToggledCols(true);
                  setGridCols((prev) => (prev === 2 ? 3 : 2));
                }}
                aria-label={
                  gridCols === 2
                    ? language === 'fa'
                      ? 'تغییر به ۳ لاین'
                      : 'Switch to 3 columns'
                    : language === 'fa'
                    ? 'تغییر به ۲ لاین'
                    : 'Switch to 2 columns'
                }
                title={
                  gridCols === 2
                    ? language === 'fa'
                      ? 'نمایش ۳ لاینی'
                      : 'Switch to 3 columns'
                    : language === 'fa'
                    ? 'نمایش ۲ لاینی'
                    : 'Switch to 2 columns'
                }
                className="w-[42px] h-[42px] rounded-full glass-sub flex items-center justify-center text-[#C8537A] hover:border-[#E27396]/55 active:scale-90 transition-all cursor-pointer shrink-0"
              >
                {gridCols === 2 ? (
                  <Columns3 className="w-4 h-4" />
                ) : (
                  <Columns2 className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
        )}
      </div>

      <>

          {/* Rounded Glass Skin-Type Selector with Matching Skin Icons */}
          {filterConfig.showSkinTypeBar && visibleSkinTypeFilters.length > 1 && (
            <div className="rounded-3xl glass-sub p-2.5 flex items-center gap-2 overflow-x-auto">
              <span className="text-[11px] font-bold text-[var(--text-muted)] px-2 whitespace-nowrap shrink-0">
                {language === 'fa' ? 'نوع پوست:' : 'Skin Type:'}
              </span>
              {visibleSkinTypeFilters.map((st) => {
                const Icon = st.icon;
                const active = skinFilter === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSkinFilter(st.id)}
                    className={`min-h-[38px] ps-1.5 pe-3.5 rounded-full inline-flex items-center gap-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_16px_rgba(226,115,150,0.42)]'
                        : 'glass-panel text-[var(--text-primary)] hover:border-[#E27396]/45'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-[#E27396]/14 text-[#C8537A] dark:text-[#F2A0BA]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span>{language === 'fa' ? st.labelFa : st.labelEn}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Brand Filter Bar (Dynamic across all catalog & imported brands) */}
          {filterConfig.showBrandBar && availableBrands.length > 0 && (
            <div className="rounded-3xl glass-sub p-2.5 flex items-center gap-2 overflow-x-auto">
              <span className="text-[11px] font-bold text-[var(--text-muted)] px-2 whitespace-nowrap shrink-0">
                {language === 'fa' ? 'برند:' : 'Brand:'}
              </span>
              <button
                type="button"
                onClick={() => setBrandFilter('all')}
                className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  brandFilter === 'all'
                    ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_14px_rgba(226,115,150,0.4)]'
                    : 'glass-panel text-[var(--text-primary)] hover:border-[#E27396]/45'
                }`}
              >
                {language === 'fa' ? 'همه برندها' : 'All Brands'}
              </button>
              {availableBrands.map((brand) => {
                const active = brandFilter === brand.id;
                return (
                  <button
                    key={brand.id}
                    type="button"
                    onClick={() => setBrandFilter(active ? 'all' : brand.id)}
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_14px_rgba(226,115,150,0.4)]'
                        : 'glass-panel text-[var(--text-primary)] hover:border-[#E27396]/45'
                    }`}
                  >
                    {language === 'fa' ? brand.labelFa : brand.labelEn}
                  </button>
                );
              })}
            </div>
          )}

          {/* Category Filter Bar (Configurable from Admin Panel) */}
          {filterConfig.showCategoryPills && (filterConfig.categoryOptions || []).length > 0 && (
            <div className="rounded-3xl glass-sub p-2.5 flex items-center gap-2 overflow-x-auto">
              <span className="text-[11px] font-bold text-[var(--text-muted)] px-2 whitespace-nowrap shrink-0">
                {language === 'fa' ? 'دسته‌بندی:' : 'Category:'}
              </span>
              <button
                type="button"
                onClick={() => setCategory('all')}
                className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  category === 'all'
                    ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_14px_rgba(226,115,150,0.4)]'
                    : 'glass-panel text-[var(--text-primary)] hover:border-[#E27396]/45'
                }`}
              >
                {language === 'fa' ? 'همه دسته‌ها' : 'All Categories'}
              </button>
              {(filterConfig.categoryOptions || []).map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(active ? 'all' : cat.id)}
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_14px_rgba(226,115,150,0.4)]'
                        : 'glass-panel text-[var(--text-primary)] hover:border-[#E27396]/45'
                    }`}
                  >
                    {language === 'fa' ? cat.labelFa : cat.labelEn}
                  </button>
                );
              })}
            </div>
          )}

          {/* Collapsible Key Skincare Filters (Concerns, Origin Country, Actives, Safety & Stock) */}
          {filterConfig.showAdvancedFilters && showAdvancedFilters && (
            <div className="rounded-3xl glass-panel p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#D8668B]" />
                  {language === 'fa' ? 'فیلترهای تخصصی مراقبت پوست و مو' : 'Clinical Skincare & Hair Filters'}
                </p>
                {activeFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA] cursor-pointer hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {language === 'fa' ? 'پاک کردن همه' : 'Reset all'}
                  </button>
                )}
              </div>

              {/* 0. Sort Order (Recommended / Price Low->High / High->Low) */}
              {filterConfig.showSortControl && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[var(--text-muted)] flex items-center gap-1.5">
                    <ArrowUpDown className="w-3 h-3 text-[#D8668B]" />
                    {language === 'fa' ? 'مرتب‌سازی:' : 'Sort By:'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      {
                        id: 'recommended' as const,
                        labelFa: 'پیشنهادی',
                        labelEn: 'Recommended',
                      },
                      {
                        id: 'price_asc' as const,
                        labelFa: 'ارزان‌ترین',
                        labelEn: 'Price: Low → High',
                      },
                      {
                        id: 'price_desc' as const,
                        labelFa: 'گران‌ترین',
                        labelEn: 'Price: High → Low',
                      },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setUserChangedSort(true);
                          setSortBy(opt.id);
                        }}
                        className={`min-h-[32px] px-3 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                          sortBy === opt.id
                            ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                            : 'glass-sub text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {language === 'fa' ? opt.labelFa : opt.labelEn}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 1. Skin & Hair Concerns */}
              {visibleConcernFilters.length > 1 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[var(--text-muted)]">
                    {language === 'fa' ? 'نیاز و دغدغه پوستی:' : 'Target Concern:'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {visibleConcernFilters.map((cf) => (
                      <button
                        key={cf.id}
                        type="button"
                        onClick={() => setConcernFilter(cf.id)}
                        className={`min-h-[32px] px-3 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                          concernFilter === cf.id
                            ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                            : 'glass-sub text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {language === 'fa' ? cf.labelFa : cf.labelEn}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 2. Key Active Ingredient */}
              {visibleActiveFilters.length > 1 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[var(--text-muted)]">
                    {language === 'fa' ? 'ماده موثره کلیدی:' : 'Active Ingredient:'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {visibleActiveFilters.map((af) => (
                      <button
                        key={af.id}
                        type="button"
                        onClick={() => setActiveFilter(af.id)}
                        className={`min-h-[32px] px-3 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                          activeFilter === af.id
                            ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                            : 'glass-sub text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {language === 'fa' ? af.labelFa : af.labelEn}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. Country of Origin */}
              {filterConfig.showCountryFilter && availableCountries.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[var(--text-muted)]">
                    {language === 'fa' ? 'کشور سازنده:' : 'Origin Country:'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCountryFilter('all')}
                      className={`min-h-[32px] px-3 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                        countryFilter === 'all'
                          ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                          : 'glass-sub text-[var(--text-muted)]'
                      }`}
                    >
                      {language === 'fa' ? 'همه کشورها' : 'All Origins'}
                    </button>
                    {availableCountries.map((country) => (
                      <button
                        key={country.code}
                        type="button"
                        onClick={() =>
                          setCountryFilter(countryFilter === country.code ? 'all' : country.code)
                        }
                        className={`min-h-[32px] ps-2 pe-3 rounded-full inline-flex items-center gap-1.5 text-[11px] font-bold transition-all cursor-pointer ${
                          countryFilter === country.code
                            ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                            : 'glass-sub text-[var(--text-primary)]'
                        }`}
                      >
                        <CountryFlag country={country.code} size="xs" />
                        <span>{language === 'fa' ? country.nameFa : country.nameEn}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. Safety & Availability Toggles */}
              {filterConfig.showSafetyToggles && (
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-hairline)]">
                  <button
                    type="button"
                    onClick={() => setPregnancySafeOnly((v) => !v)}
                    className={`min-h-[34px] px-3.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-bold transition-all cursor-pointer ${
                      pregnancySafeOnly
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40'
                        : 'glass-sub text-[var(--text-muted)]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{language === 'fa' ? 'ایمن در بارداری' : 'Pregnancy Safe'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInStockOnly((v) => !v)}
                    className={`min-h-[34px] px-3.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-bold transition-all cursor-pointer ${
                      inStockOnly
                        ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                        : 'glass-sub text-[var(--text-muted)]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{language === 'fa' ? 'فقط کالاهای موجود' : 'In Stock Only'}</span>
                  </button>

                  {skinProfile && (
                    <button
                      type="button"
                      onClick={() => setAiMatchOnly((v) => !v)}
                      className={`min-h-[34px] px-3.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-bold transition-all cursor-pointer ${
                        aiMatchOnly
                          ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                          : 'glass-sub text-[var(--text-muted)]'
                      }`}
                    >
                      <Brain className="w-3.5 h-3.5" />
                      <span>{language === 'fa' ? 'سازگار با آنالیز پوست من' : 'Matches My AI Profile'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Product Grid (2-Lane or 3-Lane) */}
          {isLoading ? (
            <div className={gridCols === 3 ? 'grid grid-cols-3 gap-2 sm:gap-4' : 'grid grid-cols-2 gap-3.5 sm:gap-5'}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-64 rounded-3xl glass-sub animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-3xl glass-panel p-8 text-center space-y-3">
              <p className="text-sm text-[var(--text-muted)]">
                {language === 'fa' ? 'محصولی با این فیلترها یافت نشد.' : 'No products match your filters.'}
              </p>
              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="min-h-[38px] px-5 rounded-full glass-sub text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] cursor-pointer"
                >
                  {language === 'fa' ? 'نمایش همه محصولات' : 'Reset filters'}
                </button>
              )}
            </div>
          ) : (
            <div
              className={
                gridCols === 3
                  ? 'grid grid-cols-3 gap-2.5 sm:gap-4'
                  : 'grid grid-cols-2 gap-3.5 sm:gap-5'
              }
            >
              {filtered.map((prod) => {
                const wished = wishlistIds.includes(prod.id);
                const compared = compareIds.includes(prod.id);
                const isCompact = gridCols === 3;
                const isAvailable = prod.isAvailable && prod.stock > 0;
                const pricing = applyProductDiscount(
                  prod.priceUsd,
                  prod.priceIrr,
                  prod.discountPercent
                );
                const buyLabel =
                  (language === 'fa'
                    ? filterConfig.buyButtonLabelFa
                    : filterConfig.buyButtonLabelEn) || t.products.addToCart;
                return (
                  <div
                    key={prod.id}
                    className={`relative isolate product-seamless-card overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 ${
                      !isAvailable ? 'grayscale opacity-80' : ''
                    } ${
                      compared ? 'shadow-[0_0_26px_rgba(223,107,146,0.34)]' : ''
                    } ${isCompact ? 'rounded-2xl sm:rounded-3xl' : 'rounded-3xl'}`}
                  >
                    <ProductBlurBackdrop imageUrl={prod.imageUrl} grayscale={!isAvailable} />
                    <div className="relative z-10">
                      <div
                        onClick={() => openProductModal(prod.id)}
                        className="aspect-square sm:aspect-[4/3] p-2 sm:p-3 overflow-hidden cursor-pointer relative flex items-center justify-center"
                      >
                        <img
                          src={prod.imageUrl}
                          alt={language === 'fa' ? prod.nameFa : prod.nameEn}
                          referrerPolicy="no-referrer"
                          className={`max-w-full max-h-full w-auto h-auto block object-contain object-center product-media-fade hover:scale-[1.03] transition-transform duration-300 ${
                            !isAvailable ? 'grayscale' : ''
                          }`}
                        />
                        {filterConfig.showCardStockBadge && (
                          <span
                            className={`absolute top-2 start-2 px-2 py-0.5 rounded-full text-[10px] font-bold backdrop-blur-md tabular-nums ${
                              isAvailable
                                ? prod.stock <= 5
                                  ? 'bg-amber-500/90 text-white'
                                  : 'bg-[#2B1723]/80 text-white'
                                : 'bg-black/85 text-white'
                            }`}
                          >
                            {isAvailable
                              ? prod.stock <= 5
                                ? language === 'fa'
                                  ? `تنها ${formatNumber(prod.stock, language)} عدد`
                                  : `Only ${prod.stock} left`
                                : language === 'fa'
                                ? `${formatNumber(prod.stock, language)} موجود`
                                : `${prod.stock} in stock`
                              : language === 'fa'
                              ? 'ناموجود'
                              : 'Sold out'}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCompareProduct(prod.id);
                          }}
                          aria-label={language === 'fa' ? 'مقایسه هوشمند' : 'Compare'}
                          title={language === 'fa' ? 'مقایسه هوشمند محصول' : 'AI Compare'}
                          className={`absolute top-2 end-2 ${
                            isCompact ? 'w-7 h-7' : 'w-8 h-8'
                          } rounded-full backdrop-blur-md flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
                            compared
                              ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-md shadow-[#E27396]/35'
                              : 'bg-white/75 dark:bg-black/50 text-[#1F1B24] dark:text-white hover:bg-white dark:hover:bg-black/75'
                          }`}
                        >
                          {compared ? (
                            <Check className={isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                          ) : (
                            <Scale className={isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLightboxImage({
                              url: prod.imageUrl,
                              title: language === 'fa' ? prod.nameFa : prod.nameEn,
                              subtitle: prod.brand,
                            });
                          }}
                          aria-label={language === 'fa' ? 'بزرگ‌نمایی تصویر' : 'Zoom image'}
                          title={language === 'fa' ? 'بزرگ‌نمایی تصویر' : 'Zoom image'}
                          className={`absolute ${
                            isCompact ? 'bottom-1.5 start-1.5 w-7 h-7' : 'bottom-2 start-2 w-8 h-8'
                          } rounded-full bg-white/80 dark:bg-black/60 backdrop-blur-md text-[#B83D68] dark:text-[#F7B3C9] hover:bg-white dark:hover:bg-black/80 flex items-center justify-center transition-all active:scale-90 cursor-pointer shadow-sm`}
                        >
                          <ZoomIn className={isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                        </button>
                        {filterConfig.showCardFlag !== false && (
                          <span
                            className={`absolute ${
                              isCompact ? 'bottom-1.5 end-1.5' : 'bottom-2 end-2'
                            } inline-flex items-center justify-center`}
                          >
                            <CountryFlag
                              country={prod.originCountry}
                              size={isCompact ? 'sm' : 'md'}
                              className="shadow-sm"
                            />
                          </span>
                        )}
                      </div>
                      <div className={`${isCompact ? 'p-2 sm:p-3.5' : 'p-3.5 sm:p-4'} space-y-1 text-start`}>
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-baseline gap-1.5 tabular-nums">
                            <p className={`${isCompact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'} font-extrabold text-[#B83D68] dark:text-[#F7B3C9]`}>
                              {formatMoney(pricing.finalUsd, pricing.finalIrr, currency, language)}
                            </p>
                            {pricing.hasDiscount && (
                              <>
                                <span className="text-[10px] sm:text-[11px] line-through text-[#5C3848] dark:text-[#E5B8CA]">
                                  {formatMoney(pricing.originalUsd, pricing.originalIrr, currency, language)}
                                </span>
                                <span className="text-[10px] font-extrabold text-[#B83D68] dark:text-[#F7B3C9]">
                                  -{formatNumber(pricing.discountPercent, language)}%
                                </span>
                              </>
                            )}
                          </div>
                          {!isCompact && filterConfig.showCardBrand !== false && (
                            <span className="text-[10px] font-bold text-[#4A2636] dark:text-[#F5D5E0] truncate">
                              {prod.brand}
                            </span>
                          )}
                        </div>
                        <h3
                          onClick={() => openProductModal(prod.id)}
                          className={`${isCompact ? 'text-[11px] sm:text-xs line-clamp-2' : 'text-xs sm:text-sm line-clamp-2'} font-extrabold text-[#1A0F15] dark:text-white cursor-pointer hover:text-[#D8668B]`}
                        >
                          {language === 'fa' ? prod.nameFa : prod.nameEn}
                        </h3>
                        {!isCompact && filterConfig.showCardShortDesc !== false && (
                          <p className="text-[11px] font-medium text-[#4A2636] line-clamp-2 leading-relaxed">
                            {(language === 'fa' ? prod.shortDescFa : prod.shortDescEn) ||
                              getCategoryLabel(prod.category)}
                          </p>
                        )}
                        {(() => {
                          const stats = productStats[String(prod.id)];
                          if (!stats || (stats.reviewCount === 0 && stats.topicCount === 0)) {
                            return null;
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => openProductModal(prod.id)}
                              className="w-full flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[10px] font-bold text-start cursor-pointer"
                            >
                              {stats.reviewCount > 0 && (
                                <span className="inline-flex items-center gap-1 text-[#B83D68] tabular-nums">
                                  <Star className="w-3 h-3 fill-[#E27396] text-[#E27396]" />
                                  <span>{formatNumber(stats.avgRating || 0, language)}</span>
                                  <span className="text-[var(--text-muted)]">
                                    ({formatNumber(stats.reviewCount, language)})
                                  </span>
                                </span>
                              )}
                              {stats.verifiedCount > 0 && !isCompact && (
                                <span className="inline-flex items-center gap-0.5 text-emerald-700">
                                  <ShieldCheck className="w-3 h-3" />
                                  <span>
                                    {language === 'fa'
                                      ? `${formatNumber(stats.verifiedCount, language)} خریدار`
                                      : `${stats.verifiedCount} verified`}
                                  </span>
                                </span>
                              )}
                              {stats.topicCount > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-[#7A3550]">
                                  <MessagesSquare className="w-3 h-3 text-[#C8537A]" />
                                  <span>
                                    {language === 'fa'
                                      ? `${formatNumber(stats.topicCount, language)} گفتگو`
                                      : `${stats.topicCount} Q&A`}
                                  </span>
                                </span>
                              )}
                            </button>
                          );
                        })()}
                      </div>
                    </div>

                    <div className={`relative z-10 ${isCompact ? 'px-2 pb-2 sm:px-3.5 sm:pb-3.5 flex items-center gap-1.5' : 'px-3.5 pb-3.5 sm:px-4 sm:pb-4 flex items-center justify-between gap-2'}`}>
                      {filterConfig.showCardWishlist !== false && (
                        <button
                          onClick={() => handleActionRequiresAuth(() => toggleWishlist.mutate(prod.id))}
                          aria-label="Wishlist"
                          className={`${isCompact ? 'w-8 h-8 sm:w-9 sm:h-9' : 'w-9 h-9'} flex items-center justify-center rounded-full home-seamless-sub active:scale-90 transition-transform cursor-pointer shrink-0`}
                        >
                          <Heart className={`${isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} ${wished ? 'fill-[#E27396] text-[#E27396]' : ''}`} />
                        </button>
                      )}
                      <LiveCartControl
                        productId={prod.id}
                        variantLabel={prod.variants[0]?.label || 'Standard'}
                        isAvailable={prod.isAvailable}
                        stock={prod.stock}
                        size={isCompact ? 'compact' : 'default'}
                        buyLabel={isCompact ? (language === 'fa' ? 'افزودن' : 'Add') : buyLabel}
                        onRequireAuth={handleActionRequiresAuth}
                        className="flex-1"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>

      {/* Auth Gate Modal for unauthenticated Shoppers */}
      {authPromptOpen && !isAuthenticated && (
        <div
          onClick={() => setAuthPromptOpen(false)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 touch-none overscroll-none"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md relative">
            <button
              onClick={() => setAuthPromptOpen(false)}
              className="absolute top-4 end-4 z-10 w-8 h-8 rounded-full glass-sub flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <AuthGateCard compact />
          </div>
        </div>
      )}

      {/* Slim Floating Top-Corner Compare Tray (never overlaps bottom tab bar) */}
      <AnimatePresence>
        {compareIds.length > 0 && !compareModalOpen && !activeProductModalId && (
          <motion.div
            initial={{ y: -24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -24, opacity: 0 }}
            className="fixed top-[68px] lg:top-[78px] end-3 sm:end-6 max-w-[calc(100vw-24px)] sm:max-w-md z-40 rounded-full glass-panel border border-[#DF6B92]/40 shadow-2xl px-3 py-2 flex items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex items-center -space-x-2 rtl:space-x-reverse shrink-0">
                {[compareProductA, compareProductB].filter(Boolean).map((cp) => (
                  <img
                    key={cp!.id}
                    src={cp!.imageUrl}
                    alt={language === 'fa' ? cp!.nameFa : cp!.nameEn}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover ring-2 ring-white dark:ring-black"
                  />
                ))}
              </div>
              <span className="text-[11px] sm:text-xs font-bold truncate">
                {compareIds.length === 2
                  ? language === 'fa'
                    ? '۲ محصول آماده مقایسه هوشمند'
                    : '2 products ready to compare'
                  : language === 'fa'
                  ? 'محصول دوم را انتخاب کنید'
                  : 'Select 2nd product'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {compareIds.length === 2 && (
                <button
                  type="button"
                  onClick={() => setCompareModalOpen(true)}
                  className="min-h-[34px] px-3.5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-sm shadow-[#E27396]/25 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{language === 'fa' ? 'مقایسه AI' : 'Compare AI'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCompareIds([]);
                  setCompareModalOpen(false);
                }}
                aria-label={language === 'fa' ? 'بستن مقایسه' : 'Clear compare'}
                className="w-8 h-8 rounded-full glass-sub flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Side-by-Side Product Comparison Drawer */}
      <AnimatePresence>
        {compareModalOpen && compareProductA && compareProductB && (
          <motion.div
            key="ai-compare-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeCompareModal}
            className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-md p-0 sm:p-4 touch-none overscroll-none"
          >
            <motion.div
              ref={compareSheetRef}
              key="ai-compare-sheet"
              initial={{ y: '100%', opacity: 0.92 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 32, stiffness: 360 }}
              drag="y"
              dragControls={compareDragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 520 }}
              dragElastic={{ top: 0, bottom: 0.45 }}
              onDragEnd={(_e, info: PanInfo) => {
                if (info.offset.y > 105 || info.velocity.y > 460) {
                  closeCompareModal();
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[92vh] mx-auto flex flex-col rounded-t-3xl sm:rounded-3xl product-drawer-glass shadow-2xl overflow-hidden text-[var(--text-primary)]"
            >
              {/* Drag Pill Handle + Header */}
              <div
                onPointerDown={(e) => compareDragControls.start(e)}
                className="shrink-0 touch-none cursor-grab active:cursor-grabbing bg-white/65 dark:bg-[#0A0A0A]/90 backdrop-blur-xl"
              >
                <div className="pt-2.5 pb-1 flex justify-center">
                  <span className="w-11 h-1.5 rounded-full bg-[#C8537A]/35 dark:bg-[#F2A0BA]/40" />
                </div>
                <div className="flex items-center justify-between px-4 pb-3 pt-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white flex items-center justify-center shrink-0">
                      <Scale className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-extrabold truncate">
                        {language === 'fa' ? 'مقایسه هوشمند محصولات' : 'AI Product Comparison'}
                      </h3>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {language === 'fa'
                          ? 'برای بستن به پایین بکشید · با همکاری هوش مصنوعی'
                          : 'Swipe down to close · Powered by clinical AI'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={closeCompareModal}
                    aria-label={language === 'fa' ? 'بستن' : 'Close'}
                    className="w-9 h-9 rounded-full home-seamless-sub flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Comparison Body */}
              <div
                ref={compareScrollRef}
                onTouchStart={(e) => {
                  const el = compareScrollRef.current;
                  if (el && el.scrollTop <= 2) {
                    compareTouchStartY.current = e.touches[0]?.clientY ?? null;
                  } else {
                    compareTouchStartY.current = null;
                  }
                }}
                onTouchMove={(e) => {
                  if (compareTouchStartY.current === null) return;
                  const el = compareScrollRef.current;
                  if (!el || el.scrollTop > 2) {
                    compareTouchStartY.current = null;
                    applyComparePull(0);
                    return;
                  }
                  const dy = (e.touches[0]?.clientY ?? 0) - compareTouchStartY.current;
                  if (dy > 10) {
                    applyComparePull(Math.min(dy * 0.65, 220));
                  } else {
                    applyComparePull(0);
                  }
                }}
                onTouchEnd={() => {
                  if (comparePullYRef.current > 85) {
                    closeCompareModal();
                  } else {
                    applyComparePull(0);
                  }
                  compareTouchStartY.current = null;
                }}
                className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-6 space-y-5"
              >
                {/* Product Swap Selectors */}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
                  <select
                    value={compareProductA.id}
                    onChange={(e) => {
                      const nextId = Number(e.target.value);
                      if (nextId && nextId !== compareProductB.id) {
                        setCompareIds([nextId, compareProductB.id]);
                      }
                    }}
                    aria-label={language === 'fa' ? 'محصول اول' : 'First product'}
                    className="w-full rounded-2xl glass-sub border border-[#E27396]/25 px-3 py-2 text-[11px] sm:text-xs font-bold text-[var(--text-primary)] bg-white/80 dark:bg-[#0A0A0A] focus:outline-none"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id} disabled={p.id === compareProductB.id}>
                        {language === 'fa' ? p.nameFa : p.nameEn}
                      </option>
                    ))}
                  </select>
                  <select
                    value={compareProductB.id}
                    onChange={(e) => {
                      const nextId = Number(e.target.value);
                      if (nextId && nextId !== compareProductA.id) {
                        setCompareIds([compareProductA.id, nextId]);
                      }
                    }}
                    aria-label={language === 'fa' ? 'محصول دوم' : 'Second product'}
                    className="w-full rounded-2xl glass-sub border border-[#E27396]/25 px-3 py-2 text-[11px] sm:text-xs font-bold text-[var(--text-primary)] bg-white/80 dark:bg-[#0A0A0A] focus:outline-none"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id} disabled={p.id === compareProductA.id}>
                        {language === 'fa' ? p.nameFa : p.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 1. AI Executive Abstract (TOP) */}
                <div className="rounded-3xl glass-sub border border-[#E27396]/35 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#C8537A] dark:text-[#F2A0BA]">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>
                      {language === 'fa'
                        ? 'چکیده مقایسه هوش مصنوعی'
                        : 'AI Comparison Abstract'}
                    </span>
                  </div>
                  {compareLoading ? (
                    <div className="space-y-2">
                      <div className="h-3.5 rounded-full bg-black/10 dark:bg-white/10 animate-pulse w-11/12" />
                      <div className="h-3.5 rounded-full bg-black/10 dark:bg-white/10 animate-pulse w-3/4" />
                    </div>
                  ) : compareData ? (
                    <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-primary)] font-medium">
                      {language === 'fa' ? compareData.abstractFa : compareData.abstractEn}
                    </p>
                  ) : null}
                </div>

                {/* 2. Dual Side-by-Side Product Cards (MIDDLE TOP) */}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-4 items-stretch">
                  {[
                    { side: 'A' as const, prod: compareProductA },
                    { side: 'B' as const, prod: compareProductB },
                  ].map(({ side, prod }) => {
                    const isBest =
                      compareData?.recommendedSide === side ||
                      compareData?.recommendedSide === 'both';
                    const comparePricing = applyProductDiscount(
                      prod.priceUsd,
                      prod.priceIrr,
                      prod.discountPercent
                    );
                    return (
                      <div
                        key={prod.id}
                        className={`relative isolate overflow-hidden rounded-3xl product-seamless-card p-3 sm:p-4 flex flex-col justify-between gap-3 ${
                          isBest
                            ? 'shadow-[0_0_26px_rgba(16,185,129,0.22)]'
                            : ''
                        }`}
                      >
                        <ProductBlurBackdrop imageUrl={prod.imageUrl} subtle />
                        <div className="relative z-10 space-y-2.5 text-start">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-extrabold text-[#B83D68] dark:text-[#F7B3C9]">
                              {side === 'A'
                                ? language === 'fa'
                                  ? 'محصول اول'
                                  : 'Product A'
                                : language === 'fa'
                                ? 'محصول دوم'
                                : 'Product B'}
                            </span>
                            {isBest && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{language === 'fa' ? 'پیشنهاد AI' : 'AI Pick'}</span>
                              </span>
                            )}
                          </div>

                          <div
                            onClick={() => openProductModal(prod.id)}
                            className="relative aspect-[4/3] p-2 overflow-hidden flex items-center justify-center cursor-pointer"
                          >
                            <img
                              src={prod.imageUrl}
                              alt={language === 'fa' ? prod.nameFa : prod.nameEn}
                              referrerPolicy="no-referrer"
                              className="max-w-full max-h-full w-auto h-auto block object-contain object-center product-media-fade"
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLightboxImage({
                                  url: prod.imageUrl,
                                  title: language === 'fa' ? prod.nameFa : prod.nameEn,
                                  subtitle: prod.brand,
                                });
                              }}
                              aria-label={language === 'fa' ? 'بزرگ‌نمایی تصویر' : 'Zoom image'}
                              className="absolute bottom-1.5 start-1.5 w-7 h-7 rounded-full bg-white/85 dark:bg-black/65 backdrop-blur-md text-[#B83D68] dark:text-[#F7B3C9] flex items-center justify-center cursor-pointer shadow-sm"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                            <span className="absolute bottom-1.5 end-1.5">
                              <CountryFlag country={prod.originCountry} size="xs" />
                            </span>
                          </div>

                          <div className="space-y-1">
                            <p className="text-[10px] font-bold text-[#4A2636] dark:text-[#F5D5E0] truncate">
                              {prod.brand}
                            </p>
                            <h4
                              onClick={() => openProductModal(prod.id)}
                              className="text-xs sm:text-sm font-extrabold text-[#1A0F15] dark:text-white line-clamp-2 cursor-pointer hover:text-[#B83D68]"
                            >
                              {language === 'fa' ? prod.nameFa : prod.nameEn}
                            </h4>
                            <p className="text-xs sm:text-sm font-extrabold text-[#B83D68] dark:text-[#F7B3C9] tabular-nums flex items-baseline gap-1.5">
                              <span>{formatMoney(comparePricing.finalUsd, comparePricing.finalIrr, currency, language)}</span>
                              {comparePricing.hasDiscount && (
                                <span className="text-[11px] line-through text-[#5C3848] dark:text-[#E5B8CA]">
                                  {formatMoney(comparePricing.originalUsd, comparePricing.originalIrr, currency, language)}
                                </span>
                              )}
                            </p>
                            {prod.activeIngredients.length > 0 && (
                              <p className="text-[10px] text-[#4A2636] dark:text-[#F5D5E0] line-clamp-2 leading-relaxed">
                                {prod.activeIngredients
                                  .slice(0, 2)
                                  .map((a) => `${a.name} ${a.concentration}`)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="relative z-10">
                          <LiveCartControl
                            productId={prod.id}
                            variantLabel={prod.variants[0]?.label || 'Standard'}
                            isAvailable={prod.isAvailable}
                            stock={prod.stock}
                            size="compact"
                            onRequireAuth={handleActionRequiresAuth}
                            className="w-full"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 3. AI Breakdown & Explanations (BELOW Dual Cards) */}
                {compareLoading ? (
                  <div className="rounded-3xl glass-sub p-4 space-y-2.5">
                    <div className="h-4 rounded-full bg-black/10 dark:bg-white/10 animate-pulse w-1/3" />
                    <div className="h-12 rounded-2xl bg-black/5 dark:bg-white/5 animate-pulse" />
                    <div className="h-12 rounded-2xl bg-black/5 dark:bg-white/5 animate-pulse" />
                  </div>
                ) : compareData ? (
                  <div className="space-y-4">
                    {/* Useful Distilled Product Description Summaries */}
                    {(compareData.summaryAFa ||
                      compareData.summaryAEn ||
                      compareData.summaryBFa ||
                      compareData.summaryBEn) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-3xl bg-[#FFF6FA] border border-[#E27396]/25 p-3.5 space-y-1.5">
                          <p className="text-[11px] font-extrabold text-[#B83D68]">
                            {language === 'fa'
                              ? `خلاصه کاربردی ${compareProductA.nameFa}`
                              : `${compareProductA.nameEn} Summary`}
                          </p>
                          <p className="text-xs leading-relaxed text-[#2D1822]">
                            {language === 'fa'
                              ? compareData.summaryAFa || compareProductA.shortDescFa
                              : compareData.summaryAEn || compareProductA.shortDescEn}
                          </p>
                        </div>
                        <div className="rounded-3xl bg-[#FFF6FA] border border-[#E27396]/25 p-3.5 space-y-1.5">
                          <p className="text-[11px] font-extrabold text-[#B83D68]">
                            {language === 'fa'
                              ? `خلاصه کاربردی ${compareProductB.nameFa}`
                              : `${compareProductB.nameEn} Summary`}
                          </p>
                          <p className="text-xs leading-relaxed text-[#2D1822]">
                            {language === 'fa'
                              ? compareData.summaryBFa || compareProductB.shortDescFa
                              : compareData.summaryBEn || compareProductB.shortDescEn}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Structured Point-by-Point Table */}
                    <div className="rounded-3xl glass-sub border border-[#E27396]/20 overflow-hidden">
                      <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] flex items-center gap-2 text-xs font-extrabold">
                        <Brain className="w-4 h-4 text-[#C8537A]" />
                        <span>
                          {language === 'fa'
                            ? 'توضیحات تخصصی و مقایسه شاخص‌ها'
                            : 'Detailed Clinical Comparison'}
                        </span>
                      </div>
                      <div className="divide-y divide-[var(--border-hairline)]">
                        {compareData.comparisonPoints.map((pt, idx) => (
                          <div key={idx} className="p-3 sm:p-3.5 space-y-1.5 text-xs">
                            <p className="font-bold text-[#C8537A]">
                              {language === 'fa' ? pt.aspectFa : pt.aspectEn}
                            </p>
                            <div className="grid grid-cols-2 gap-2.5">
                              <div
                                className={`rounded-xl p-2 ${
                                  pt.winner === 'A'
                                    ? 'bg-emerald-500/14 text-[var(--text-primary)] font-bold'
                                    : 'bg-[#FFF5F9]/85 text-[var(--text-primary)]'
                                }`}
                              >
                                {language === 'fa' ? pt.productAFa : pt.productAEn}
                              </div>
                              <div
                                className={`rounded-xl p-2 ${
                                  pt.winner === 'B'
                                    ? 'bg-emerald-500/14 text-[var(--text-primary)] font-bold'
                                    : 'bg-[#FFF5F9]/85 text-[var(--text-primary)]'
                                }`}
                              >
                                {language === 'fa' ? pt.productBFa : pt.productBEn}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Full AI Clinical Explanation Paragraph */}
                    <div className="rounded-3xl glass-sub p-4 space-y-1.5 text-xs sm:text-sm">
                      <p className="font-extrabold text-[#B83D68] dark:text-[#F7B3C9]">
                        {language === 'fa' ? 'توضیحات هوش مصنوعی:' : 'AI Formulation Analysis:'}
                      </p>
                      <p className="text-[var(--text-primary)] leading-relaxed font-medium">
                        {language === 'fa'
                          ? compareData.detailedAnalysisFa
                          : compareData.detailedAnalysisEn}
                      </p>
                    </div>

                    {/* 4. Final Conclusion & Recommendation (BOTTOM) */}
                    <div className="rounded-3xl bg-gradient-to-br from-[#DF6B92]/12 via-emerald-500/8 to-transparent border border-emerald-500/35 p-4 sm:p-5 space-y-3">
                      <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          {language === 'fa'
                            ? 'جمع‌بندی نهایی و پیشنهاد هوش مصنوعی'
                            : 'Final Conclusion & AI Recommendation'}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
                        {language === 'fa' ? compareData.conclusionFa : compareData.conclusionEn}
                      </p>
                      <div className="rounded-2xl glass-sub p-3 text-xs sm:text-sm font-bold text-[#C8537A] dark:text-[#F2A0BA]">
                        {language === 'fa'
                          ? compareData.recommendationFa
                          : compareData.recommendationEn}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {(compareData.recommendedSide === 'A' ||
                          compareData.recommendedSide === 'both') && (
                          <LiveCartControl
                            productId={compareProductA.id}
                            variantLabel={compareProductA.variants[0]?.label || 'Standard'}
                            isAvailable={compareProductA.isAvailable}
                            stock={compareProductA.stock}
                            size="pill"
                            buyLabel={
                              language === 'fa'
                                ? `افزودن ${compareProductA.nameFa.slice(0, 18)}`
                                : `Add ${compareProductA.nameEn.slice(0, 18)}`
                            }
                            onRequireAuth={handleActionRequiresAuth}
                          />
                        )}
                        {(compareData.recommendedSide === 'B' ||
                          compareData.recommendedSide === 'both') && (
                          <LiveCartControl
                            productId={compareProductB.id}
                            variantLabel={compareProductB.variants[0]?.label || 'Standard'}
                            isAvailable={compareProductB.isAvailable}
                            stock={compareProductB.stock}
                            size="pill"
                            buyLabel={
                              language === 'fa'
                                ? `افزودن ${compareProductB.nameFa.slice(0, 18)}`
                                : `Add ${compareProductB.nameEn.slice(0, 18)}`
                            }
                            onRequireAuth={handleActionRequiresAuth}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ImageLightboxModal
        isOpen={Boolean(lightboxImage)}
        imageUrl={lightboxImage?.url || ''}
        title={lightboxImage?.title || ''}
        subtitle={lightboxImage?.subtitle}
        onClose={() => setLightboxImage(null)}
      />
      <SmartProductFinderModal open={smartFinderOpen} onClose={() => setSmartFinderOpen(false)} />
    </div>
  );
};
