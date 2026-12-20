import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, PanInfo, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  Percent,
  Sparkles,
  TrendingUp,
  X,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { apiFetch } from '../lib/api';
import { formatMoney, formatNumber } from '../i18n/translations';
import { AuthGateCard } from './Layout';
import { LiveCartControl } from './LiveCartControl';
import { CountryFlag } from '../lib/countries';
import { ImageLightboxModal } from './ImageLightboxModal';
import { ProductBlurBackdrop } from './ProductBlurBackdrop';
import { applyProductDiscount, getDiscountPercent } from '../lib/pricing';
import {
  DEFAULT_STOREFRONT_FILTER_CONFIG,
  DEFAULT_STOREFRONT_HIGHLIGHTS,
  normalizeStorefrontFilterConfig,
  type StorefrontConfigPayload,
} from '../lib/storefrontDefaults';

export interface ShowcaseProductItem {
  id: number;
  sku?: string;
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
  activeIngredients?: Array<{ name: string; concentration: string; slug: string }>;
  skinSuitability?: string[];
  intendedConcerns?: string[];
  contraindicatedFlags?: string[];
  variants?: Array<{ label: string; sizeMl: number; priceUsd: number; priceIrr: number; stock: number }>;
  priceUsd: number;
  priceIrr: number;
  discountPercent?: number;
  stock?: number;
  isAvailable: boolean;
}

type DeckMode = 'trending' | 'discounted' | 'bestsellers';

interface EnrichedShowcaseCard {
  product: ShowcaseProductItem;
  discountPercent: number;
  finalUsd: number;
  finalIrr: number;
  compareAtUsd: number;
  compareAtIrr: number;
  rankLabelEn: string;
  rankLabelFa: string;
}

const CATEGORY_LABELS: Record<string, { en: string; fa: string }> = {
  cleansers: { en: 'Cleansers', fa: 'شوینده صورت' },
  toners: { en: 'Toners', fa: 'تونر' },
  serums: { en: 'Serums', fa: 'سرم صورت' },
  moisturizers: { en: 'Moisturizers', fa: 'مرطوب‌کننده' },
  sunscreens: { en: 'Sunscreens', fa: 'ضدآفتاب' },
  exfoliants: { en: 'Exfoliants', fa: 'لایه‌بردار' },
  treatments: { en: 'Treatments', fa: 'درمان تخصصی' },
  eye_creams: { en: 'Eye Care', fa: 'دور چشم' },
  masks: { en: 'Masks', fa: 'ماسک صورت' },
  hair_shampoos: { en: 'Hair Shampoos', fa: 'شامپو تخصصی' },
  hair_serums: { en: 'Hair Density Serums', fa: 'سرم رشد و تراکم مو' },
  hair_masks: { en: 'Hair Repair Masks', fa: 'ماسک ترمیم‌کننده مو' },
  scalp_care: { en: 'Scalp Care', fa: 'مراقبت کف سر' },
};

export const CurvedGlassProductDeck: React.FC<{ products: ShowcaseProductItem[] }> = ({
  products,
}) => {
  const { isAuthenticated, authUid, language, currency, showToast, openProductModal } = useApp();
  const isRtl = language === 'fa';
  const prefersReducedMotion = useReducedMotion();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<DeckMode>('trending');
  const [activeIndex, setActiveIndex] = useState(0);
  const [flipDirection, setFlipDirection] = useState<1 | -1>(1);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [zoomImageOpen, setZoomImageOpen] = useState(false);
  const imgPointerDownRef = React.useRef<{ x: number; y: number } | null>(null);

  const { data: storefrontCfg = {
    highlights: DEFAULT_STOREFRONT_HIGHLIGHTS,
    filterConfig: DEFAULT_STOREFRONT_FILTER_CONFIG,
  } } = useQuery<StorefrontConfigPayload>({
    queryKey: ['storefront-config'],
    queryFn: () => apiFetch<StorefrontConfigPayload>('/api/storefront-config'),
    staleTime: 60_000,
  });

  const dynamicCategoryMap = useMemo(() => {
    const normalized = normalizeStorefrontFilterConfig(storefrontCfg.filterConfig);
    const map: Record<string, { en: string; fa: string }> = { ...CATEGORY_LABELS };
    for (const cat of normalized.categoryOptions || []) {
      map[cat.id] = { en: cat.labelEn, fa: cat.labelFa };
    }
    return map;
  }, [storefrontCfg.filterConfig]);

  const { data: wishlistIds = [] } = useQuery<number[]>({
    queryKey: ['wishlist', authUid],
    queryFn: () => apiFetch<number[]>('/api/wishlist'),
    enabled: Boolean(isAuthenticated),
  });

  const toggleWishlist = useMutation({
    mutationFn: (productId: number) => apiFetch(`/api/wishlist/${productId}`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
    onError: (err: Error) => showToast(err.message),
  });

  const availableProducts = useMemo(
    () => products.filter((p) => p.isAvailable && (p.stock ?? 1) > 0),
    [products]
  );

  const deckCards = useMemo<EnrichedShowcaseCard[]>(() => {
    const source = availableProducts.length > 0 ? availableProducts : products;
    if (source.length === 0) return [];

    let ordered: ShowcaseProductItem[];
    const realDiscounted = source.filter((p) => getDiscountPercent(p.discountPercent) > 0);
    if (mode === 'trending') {
      // Surface newly added products immediately at the front of the flipping deck
      ordered = [...source].sort((a, b) => b.id - a.id);
    } else if (mode === 'discounted') {
      ordered = [...realDiscounted].sort(
        (a, b) =>
          getDiscountPercent(b.discountPercent) - getDiscountPercent(a.discountPercent) ||
          b.id - a.id
      );
    } else {
      // Bestsellers: daily skin + hair essentials, surfacing newest items within each group
      const bestOrder = [
        'sunscreens',
        'hair_shampoos',
        'cleansers',
        'serums',
        'hair_masks',
        'moisturizers',
        'hair_serums',
        'toners',
        'scalp_care',
        'treatments',
        'masks',
        'exfoliants',
      ];
      ordered = [...source].sort((a, b) => {
        const ia = bestOrder.indexOf(a.category);
        const ib = bestOrder.indexOf(b.category);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || b.id - a.id;
      });
    }

    return ordered.slice(0, 20).map((product, idx) => {
      const realPct = getDiscountPercent(product.discountPercent);
      const pricing = applyProductDiscount(product.priceUsd, product.priceIrr, realPct);
      const discountPercent = realPct;
      const compareAtUsd = pricing.originalUsd;
      const compareAtIrr = pricing.originalIrr;

      const rankLabelEn =
        realPct > 0
          ? `Save ${realPct}%`
          : mode === 'trending'
          ? `Trending #${idx + 1}`
          : `Bestseller #${idx + 1}`;
      const rankLabelFa =
        realPct > 0
          ? `${formatNumber(realPct, 'fa')}٪ تخفیف`
          : mode === 'trending'
          ? `ترند #${formatNumber(idx + 1, 'fa')}`
          : `پرفروش #${formatNumber(idx + 1, 'fa')}`;

      return {
        product,
        discountPercent,
        finalUsd: pricing.finalUsd,
        finalIrr: pricing.finalIrr,
        compareAtUsd,
        compareAtIrr,
        rankLabelEn,
        rankLabelFa,
      };
    });
  }, [availableProducts, products, mode]);

  useEffect(() => {
    setActiveIndex(0);
    setFlipDirection(1);
  }, [mode, deckCards.length]);

  const totalCards = deckCards.length;
  const safeIndex = totalCards > 0 ? ((activeIndex % totalCards) + totalCards) % totalCards : 0;

  const stepDeck = (delta: 1 | -1) => {
    if (totalCards <= 1) return;
    setFlipDirection(delta);
    setActiveIndex((prev) => (prev + delta + totalCards) % totalCards);
  };

  const jumpToCard = (targetIdx: number) => {
    if (targetIdx === safeIndex || totalCards <= 1) return;
    const forwardDist = (targetIdx - safeIndex + totalCards) % totalCards;
    const backwardDist = (safeIndex - targetIdx + totalCards) % totalCards;
    setFlipDirection(forwardDist <= backwardDist ? 1 : -1);
    setActiveIndex(targetIdx);
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (totalCards <= 1) return;
    const threshold = 45;
    if (info.offset.x < -threshold || info.velocity.x < -300) {
      stepDeck(isRtl ? -1 : 1);
    } else if (info.offset.x > threshold || info.velocity.x > 300) {
      stepDeck(isRtl ? 1 : -1);
    }
  };

  const handleAuthAction = (fn: () => void) => {
    if (!isAuthenticated) {
      setAuthModalOpen(true);
      return;
    }
    fn();
  };

  if (products.length === 0) return null;

  if (totalCards === 0 && mode === 'discounted') {
    const emptyTabs: Array<{ id: DeckMode; labelEn: string; labelFa: string; icon: React.ReactNode }> = [
      { id: 'trending', labelEn: 'Trending', labelFa: 'ترندها', icon: <TrendingUp className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'discounted', labelEn: 'On Offer', labelFa: 'تخفیف‌دارها', icon: <Percent className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'bestsellers', labelEn: 'Bestsellers', labelFa: 'پرفروش‌ها', icon: <Flame className="w-3.5 h-3.5 shrink-0" /> },
    ];
    return (
      <section
        aria-label={language === 'fa' ? 'منتخب محصولات شیشه‌ای' : 'Curated Glass Product Showcase'}
        className="relative py-2 overflow-hidden space-y-6"
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#C8537A]">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{language === 'fa' ? 'ویترین شیشه‌ای زیبایی' : 'Crystal Glass Collection'}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
              {language === 'fa' ? 'محصولات ترند، تخفیف‌دار و پرفروش' : 'Trending, On-Offer & Bestselling Care'}
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2 p-1.5 rounded-full home-seamless-sub w-full lg:w-auto lg:min-w-[390px] shrink-0">
            {emptyTabs.map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className={`min-w-0 min-h-[42px] px-2 sm:px-4 rounded-full inline-flex items-center justify-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_24px_rgba(226,115,150,0.52)]'
                      : 'text-[#C8537A] hover:bg-[#E27396]/10'
                  }`}
                >
                  {tab.icon}
                  <span className="truncate">{language === 'fa' ? tab.labelFa : tab.labelEn}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="rounded-3xl home-seamless-panel p-8 text-center space-y-3">
          <Percent className="w-8 h-8 text-[#C8537A] mx-auto" />
          <h3 className="font-display text-lg font-bold">
            {language === 'fa'
              ? 'در حال حاضر محصول تخفیف‌دار فعالی ثبت نشده است'
              : 'No Active Product Discounts Right Now'}
          </h3>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
            {language === 'fa'
              ? 'تنها تخفیف‌های واقعی ثبت‌شده توسط مدیر در این بخش نمایش داده می‌شوند. می‌توانید از کدهای تخفیف در سبد خرید استفاده کنید یا محصولات ترند را ببینید.'
              : 'Only genuine store discounts set in the catalog appear here. You can still apply promo codes in checkout or explore trending formulas.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setMode('trending')}
              className="min-h-[42px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer"
            >
              {language === 'fa' ? 'مشاهده ترندها' : 'View Trending'}
            </button>
            <Link
              to="/products"
              className="min-h-[42px] px-5 rounded-full home-seamless-sub text-xs font-bold inline-flex items-center"
            >
              {language === 'fa' ? 'کل فروشگاه' : 'Full Store'}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (totalCards === 0) return null;

  const activeCard = deckCards[safeIndex];
  const activeProduct = activeCard.product;
  const isWishlisted = wishlistIds.includes(activeProduct.id);

  // Compute behind cards peeking along the curved arc (slots 1, 2, 3, 4)
  const visibleBackSlots = [1, 2, 3, 4]
    .filter((offset) => offset < totalCards)
    .map((offset) => {
      const idx = (safeIndex + offset) % totalCards;
      return { offset, idx, card: deckCards[idx] };
    })
    .reverse(); // Render furthest back first so closer cards stack cleanly above

  const tabs: Array<{ id: DeckMode; labelEn: string; labelFa: string; icon: React.ReactNode }> = [
    { id: 'trending', labelEn: 'Trending', labelFa: 'ترندها', icon: <TrendingUp className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'discounted', labelEn: 'On Offer', labelFa: 'تخفیف‌دارها', icon: <Percent className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'bestsellers', labelEn: 'Bestsellers', labelFa: 'پرفروش‌ها', icon: <Flame className="w-3.5 h-3.5 shrink-0" /> },
  ];

  const dirSign = isRtl ? -1 : 1;

  // Motion variants creating the "swing out from behind on a curve" flip animation
  const frontCardVariants = {
    enter: (dir: 1 | -1) =>
      prefersReducedMotion
        ? { opacity: 0 }
        : dir === 1
        ? {
            x: [dirSign * 42, dirSign * 92, 0],
            y: [22, -14, 0],
            rotate: [dirSign * 9, dirSign * 14, 0],
            scale: [0.89, 0.96, 1],
            opacity: [0.65, 0.94, 1],
          }
        : {
            x: [-dirSign * 140, -dirSign * 45, 0],
            y: [20, -8, 0],
            rotate: [-dirSign * 13, -dirSign * 5, 0],
            scale: [0.92, 0.98, 1],
            opacity: [0.4, 0.9, 1],
          },
    center: {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1,
      opacity: 1,
    },
    exit: (dir: 1 | -1) =>
      prefersReducedMotion
        ? { opacity: 0 }
        : dir === 1
        ? {
            x: -dirSign * 195,
            y: 28,
            rotate: -dirSign * 15,
            scale: 0.88,
            opacity: 0,
          }
        : {
            x: dirSign * 64,
            y: 24,
            rotate: dirSign * 11,
            scale: 0.88,
            opacity: 0,
          },
  };

  return (
    <section
      aria-label={language === 'fa' ? 'منتخب محصولات شیشه‌ای' : 'Curated Glass Product Showcase'}
      className="relative py-2 overflow-hidden"
    >
      {/* Soft ambient glass luminescence behind deck */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 start-1/3 w-72 h-72 rounded-full bg-[#F5B7CC]/18 dark:bg-[#E27396]/[0.05] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 end-1/4 w-64 h-64 rounded-full bg-[#E9D7BC]/18 dark:bg-[#C6A16B]/[0.04] blur-3xl"
      />

      {/* Section Header + Equal-Sized Glowing Collection Tabs */}
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA]">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{language === 'fa' ? 'ویترین شیشه‌ای زیبایی' : 'Crystal Glass Collection'}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
            {language === 'fa' ? 'محصولات ترند، تخفیف‌دار و پرفروش' : 'Trending, On-Offer & Bestselling Care'}
          </h2>
        </div>

        {/* 3 Equal-Sized Glowing Interactive Tabs */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2 p-1.5 rounded-full home-seamless-sub w-full lg:w-auto lg:min-w-[390px] shrink-0">
          {tabs.map((tab) => {
            const active = mode === tab.id;
            return (
              <motion.button
                key={tab.id}
                type="button"
                whileTap={{ scale: 0.94 }}
                animate={{ scale: active ? 1.03 : 1 }}
                transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                onClick={() => setMode(tab.id)}
                className={`min-w-0 min-h-[42px] px-2 sm:px-4 rounded-full inline-flex items-center justify-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_24px_rgba(226,115,150,0.52)]'
                    : 'text-[#C8537A] dark:text-[#F2A0BA] hover:bg-[#E27396]/10'
                }`}
              >
                {tab.icon}
                <span className="truncate">{language === 'fa' ? tab.labelFa : tab.labelEn}</span>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Main Content Split: Centered Frosted Glass Card Stack (7 cols) + Quick Flip Selector & Details (5 cols) */}
      <div className="relative z-10 grid lg:grid-cols-12 gap-7 items-center">
        {/* Interactive Frosted Glass Deck — Symmetric Margins & Centered Stack */}
        <div className="lg:col-span-7 flex flex-col items-center justify-center w-full min-w-0">
          <div className="relative mx-auto w-full max-w-[440px] h-[465px] sm:h-[495px] flex items-center justify-center select-none">
            {/* Centered Depth Cards Behind Front Card (equal left/right margins) */}
            {visibleBackSlots.map(({ offset, idx, card }) => {
              const prod = card.product;
              const yShift = offset * 10;
              const scl = 1 - offset * 0.045;
              const opac = Math.max(0.28, 0.72 - offset * 0.18);

              return (
                <motion.button
                  key={`${mode}-back-${prod.id}`}
                  type="button"
                  onClick={() => jumpToCard(idx)}
                  aria-label={language === 'fa' ? prod.nameFa : prod.nameEn}
                  initial={false}
                  animate={{
                    x: 0,
                    y: yShift,
                    rotate: 0,
                    scale: scl,
                    opacity: opac,
                  }}
                  transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                  style={{ zIndex: 20 - offset * 4, transformOrigin: '50% 80%' }}
                  className="absolute inset-x-0 top-2 bottom-4 rounded-[30px] overflow-hidden cursor-pointer text-start product-seamless-card transition-opacity isolate"
                >
                  <ProductBlurBackdrop imageUrl={prod.imageUrl} subtle />
                  <div className="relative z-10 p-4 h-full flex flex-col justify-between opacity-75">
                    <div className="h-[64%] p-2 flex items-center justify-center overflow-hidden">
                      {!failedImages[prod.id] ? (
                        <img
                          src={prod.imageUrl}
                          alt={language === 'fa' ? prod.nameFa : prod.nameEn}
                          referrerPolicy="no-referrer"
                          onError={() => setFailedImages((prev) => ({ ...prev, [prod.id]: true }))}
                          className="max-w-full max-h-full w-auto h-auto block object-contain object-center product-media-fade"
                        />
                      ) : (
                        <div className="w-full h-full rounded-2xl flex items-center justify-center bg-gradient-to-br from-[#F7D7E3]/60 to-[#EFE5EC]/60 dark:from-[#0C0C0C]/85 dark:to-black/85">
                          <Sparkles className="w-8 h-8 text-[#C8537A] dark:text-[#F2A0BA]" />
                        </div>
                      )}
                    </div>
                    <div className="pt-3 flex items-center justify-between gap-2 text-xs font-bold text-[#1A0F15] dark:text-white">
                      <span className="truncate">{language === 'fa' ? prod.nameFa : prod.nameEn}</span>
                      <span className="tabular-nums text-[#B83D68] dark:text-[#F7B3C9] shrink-0">
                        {formatMoney(card.finalUsd, card.finalIrr, currency, language)}
                      </span>
                    </div>
                  </div>
                </motion.button>
              );
            })}

            {/* Active Front Card — Full Symmetric Width, Borderless & Centered */}
            <AnimatePresence initial={false} mode="wait" custom={flipDirection}>
              <motion.article
                key={`${mode}-front-${activeProduct.id}`}
                custom={flipDirection}
                variants={frontCardVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{
                  type: 'spring',
                  stiffness: 270,
                  damping: 25,
                  mass: 0.85,
                }}
                drag={totalCards > 1 && !prefersReducedMotion ? 'x' : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.4}
                onDragEnd={handleDragEnd}
                whileDrag={{ scale: 1.02, cursor: 'grabbing' }}
                style={{ zIndex: 35, transformOrigin: '50% 80%' }}
                className="absolute inset-x-0 top-2 bottom-4 rounded-[30px] overflow-hidden flex flex-col justify-between p-4 sm:p-5 cursor-grab active:cursor-grabbing product-seamless-card isolate"
              >
                <ProductBlurBackdrop imageUrl={activeProduct.imageUrl} />

                {/* Centered Product Image Stage Inside Card */}
                <div className="relative z-10 h-[52%] sm:h-[55%] p-2 sm:p-3 flex items-center justify-center overflow-hidden">
                  {!failedImages[activeProduct.id] ? (
                    <img
                      src={activeProduct.imageUrl}
                      alt={language === 'fa' ? activeProduct.nameFa : activeProduct.nameEn}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onPointerDown={(e) => {
                        imgPointerDownRef.current = { x: e.clientX, y: e.clientY };
                      }}
                      onClick={(e) => {
                        const start = imgPointerDownRef.current;
                        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return;
                        setZoomImageOpen(true);
                      }}
                      onError={() => setFailedImages((prev) => ({ ...prev, [activeProduct.id]: true }))}
                      className="max-w-full max-h-full w-auto h-auto block object-contain object-center product-media-fade transition-transform duration-500 hover:scale-[1.03] cursor-zoom-in"
                    />
                  ) : (
                    <div className="w-full h-full rounded-2xl flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#F7D7E3]/70 to-[#EFE5EC]/70 dark:from-[#0C0C0C]/85 dark:to-black/85">
                      <Sparkles className="w-10 h-10 text-[#C8537A] dark:text-[#F2A0BA]" />
                      <span className="text-xs font-bold text-[var(--text-muted)]">{activeProduct.brand}</span>
                    </div>
                  )}

                  <div className="absolute top-2 start-2 end-2 flex items-center justify-between gap-2">
                    <span className="px-3 py-1.5 rounded-full bg-white/92 dark:bg-black/88 backdrop-blur-xl text-[11px] font-extrabold text-[#B83D68] dark:text-[#F7B3C9] tabular-nums">
                      {language === 'fa' ? activeCard.rankLabelFa : activeCard.rankLabelEn}
                    </span>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() =>
                        handleAuthAction(() => toggleWishlist.mutate(activeProduct.id))
                      }
                      aria-label={language === 'fa' ? 'علاقه‌مندی' : 'Wishlist'}
                      className="w-11 h-11 rounded-full bg-white/92 dark:bg-black/88 backdrop-blur-xl flex items-center justify-center text-[#C8537A] dark:text-[#F7B3C9] hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                    >
                      <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <div className="absolute bottom-2 start-2 px-2.5 py-0.5 rounded-full bg-white/85 dark:bg-black/75 backdrop-blur-md text-[11px] font-bold text-[#1A0F15] dark:text-white tabular-nums">
                    {formatNumber(safeIndex + 1, language)} / {formatNumber(totalCards, language)}
                  </div>
                  <div className="absolute bottom-2 end-3 flex items-center gap-2">
                    {!failedImages[activeProduct.id] && (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setZoomImageOpen(true);
                        }}
                        aria-label={language === 'fa' ? 'بزرگ‌نمایی تصویر' : 'Zoom image'}
                        title={language === 'fa' ? 'بزرگ‌نمایی تصویر' : 'Zoom image'}
                        className="w-9 h-9 rounded-full bg-white/90 dark:bg-black/85 backdrop-blur-xl flex items-center justify-center text-[#C8537A] dark:text-[#F7B3C9] hover:scale-105 active:scale-95 transition-transform cursor-pointer shadow-sm"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                    )}
                    <CountryFlag country={activeProduct.originCountry} size="md" className="shadow-sm" />
                  </div>
                </div>

                {/* Product Typography, Pricing & Primary Actions (Clean Original Alignment) */}
                <div className="relative z-10 pt-3 flex flex-col justify-between flex-1 min-h-0 gap-2.5 text-start">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#4A2636] dark:text-[#F5D5E0] min-w-0">
                      <CountryFlag country={activeProduct.originCountry} size="xs" />
                      <span className="truncate max-w-[48%] shrink-0">{activeProduct.brand}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate min-w-0">
                        {dynamicCategoryMap[activeProduct.category]
                          ? language === 'fa'
                            ? dynamicCategoryMap[activeProduct.category].fa
                            : dynamicCategoryMap[activeProduct.category].en
                          : activeProduct.category.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <h3
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => openProductModal(activeProduct.id)}
                      className="font-display text-lg sm:text-xl font-extrabold leading-snug line-clamp-1 text-[#1A0F15] dark:text-white cursor-pointer hover:text-[#B83D68] transition-colors"
                    >
                      {language === 'fa' ? activeProduct.nameFa : activeProduct.nameEn}
                    </h3>

                    {(language === 'fa' ? activeProduct.shortDescFa : activeProduct.shortDescEn) && (
                      <p className="text-[11px] font-medium text-[#4A2636] dark:text-[#F5D5E0] line-clamp-1">
                        {language === 'fa' ? activeProduct.shortDescFa : activeProduct.shortDescEn}
                      </p>
                    )}

                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 pt-0.5 tabular-nums">
                      <span className="text-base sm:text-lg font-extrabold text-[#B83D68] dark:text-[#F7B3C9]">
                        {formatMoney(activeCard.finalUsd, activeCard.finalIrr, currency, language)}
                      </span>
                      {activeCard.discountPercent > 0 && (
                        <span className="text-xs line-through text-[#6E3E52] dark:text-[#E5B8CA]">
                          {formatMoney(
                            activeCard.compareAtUsd,
                            activeCard.compareAtIrr,
                            currency,
                            language
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Interactive Actions */}
                  <div
                    className="flex items-center gap-2.5"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <LiveCartControl
                      productId={activeProduct.id}
                      variantLabel={activeProduct.variants?.[0]?.label || 'Standard'}
                      isAvailable={activeProduct.isAvailable}
                      stock={activeProduct.stock ?? 10}
                      size="modal"
                      buyLabel={language === 'fa' ? 'افزودن به سبد' : 'Add to Bag'}
                      outOfStockLabel={language === 'fa' ? 'ناموجود' : 'Out of Stock'}
                      onRequireAuth={handleAuthAction}
                      className="flex-1 min-h-[44px]"
                    />

                    <button
                      type="button"
                      onClick={() => openProductModal(activeProduct.id)}
                      className="min-h-[44px] px-4 rounded-full home-seamless-sub text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {language === 'fa' ? 'مشاهده' : 'Details'}
                    </button>
                  </div>
                </div>
              </motion.article>
            </AnimatePresence>
          </div>

          {/* Interactive Curved Flip Controls */}
          <div className="flex items-center justify-center gap-4 pt-1">
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => stepDeck(-1)}
              aria-label={language === 'fa' ? 'کارت قبلی' : 'Previous product'}
              className="w-11 h-11 rounded-full home-seamless-sub flex items-center justify-center text-[var(--text-primary)] hover:shadow-[0_0_16px_rgba(226,115,150,0.28)] transition-all cursor-pointer"
            >
              {isRtl ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
            </motion.button>

            <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-[230px] sm:max-w-[340px]">
              {deckCards.map((c, idx) => {
                const active = idx === safeIndex;
                return (
                  <button
                    key={c.product.id}
                    type="button"
                    onClick={() => jumpToCard(idx)}
                    aria-label={language === 'fa' ? c.product.nameFa : c.product.nameEn}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      active
                        ? 'w-6 bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] shadow-[0_0_12px_rgba(226,115,150,0.55)]'
                        : 'w-2 bg-[#E27396]/25 dark:bg-white/20 hover:bg-[#E27396]/50'
                    }`}
                  />
                );
              })}
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => stepDeck(1)}
              aria-label={language === 'fa' ? 'کارت بعدی' : 'Next product'}
              className="w-11 h-11 rounded-full home-seamless-sub flex items-center justify-center text-[var(--text-primary)] hover:shadow-[0_0_16px_rgba(226,115,150,0.28)] transition-all cursor-pointer"
            >
              {isRtl ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
            </motion.button>
          </div>
        </div>

        {/* Companion Frosted Stack Navigator & Active Highlight (5 cols on desktop) */}
        <div className="lg:col-span-5 space-y-3.5 min-w-0">
          <div className="rounded-3xl home-seamless-sub p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">
                {language === 'fa'
                  ? mode === 'trending'
                    ? 'برترین‌های ترند این هفته'
                    : mode === 'discounted'
                    ? 'پیشنهادهای دارای تخفیف'
                    : 'پرفروش‌ترین فرمولاسیون‌ها'
                  : mode === 'trending'
                  ? 'Trending Formulations'
                  : mode === 'discounted'
                  ? 'Curated Special Offers'
                  : 'Most Loved Bestsellers'}
              </h3>
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                {language === 'fa' ? 'برای ورق زدن لمس کنید' : 'Swipe or tap card'}
              </span>
            </div>

            <div className="space-y-2 max-h-[410px] overflow-y-auto pe-1">
              {deckCards.map((c, idx) => {
                const isSelected = idx === safeIndex;
                return (
                  <button
                    key={c.product.id}
                    type="button"
                    onClick={() => jumpToCard(idx)}
                    className={`w-full min-h-[56px] p-2.5 rounded-2xl flex items-center gap-3 text-start transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-white/75 dark:bg-white/[0.08] shadow-[0_6px_20px_rgba(226,115,150,0.14)] scale-[1.01]'
                        : 'hover:bg-white/45 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <img
                      src={c.product.imageUrl}
                      alt={language === 'fa' ? c.product.nameFa : c.product.nameEn}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-2xl object-cover object-center shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <CountryFlag country={c.product.originCountry} size="xs" />
                        <p className="text-xs font-bold truncate text-[var(--text-primary)]">
                          {language === 'fa' ? c.product.nameFa : c.product.nameEn}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                        <span className="font-bold text-[#C8537A] dark:text-[#F2A0BA]">
                          {formatMoney(c.finalUsd, c.finalIrr, currency, language)}
                        </span>
                        {c.discountPercent > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="line-through opacity-75">
                              {formatMoney(c.compareAtUsd, c.compareAtIrr, currency, language)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA] shrink-0 tabular-nums">
                      {c.discountPercent > 0
                        ? `-${formatNumber(c.discountPercent, language)}%`
                        : `#${formatNumber(idx + 1, language)}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <Link
            to="/products"
            className="w-full min-h-[46px] px-5 rounded-full home-seamless-sub flex items-center justify-between text-xs font-bold text-[var(--text-primary)] transition-all"
          >
            <span>
              {language === 'fa' ? 'مشاهده کل فروشگاه و فیلتر کامل' : 'Browse Full Skincare Store'}
            </span>
            {isRtl ? <ChevronLeft className="w-4 h-4 text-[#C8537A]" /> : <ChevronRight className="w-4 h-4 text-[#C8537A]" />}
          </Link>
        </div>
      </div>

      {/* Sign-In Modal for Unauthenticated Cart / Wishlist Actions */}
      {authModalOpen && !isAuthenticated && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-md">
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              aria-label={language === 'fa' ? 'بستن' : 'Close'}
              className="absolute top-4 end-4 z-10 w-10 h-10 rounded-full glass-sub flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <AuthGateCard />
          </div>
        </div>
      )}
      <ImageLightboxModal
        isOpen={zoomImageOpen}
        imageUrl={activeProduct.imageUrl}
        title={language === 'fa' ? activeProduct.nameFa : activeProduct.nameEn}
        subtitle={activeProduct.brand}
        onClose={() => setZoomImageOpen(false)}
      />
    </section>
  );
};
