import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, PanInfo, useDragControls } from 'motion/react';
import {
  AlertTriangle,
  BadgeCheck,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Flame,
  Heart,
  MessageCircle,
  MessagesSquare,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { apiFetch } from '../lib/api';
import { formatDateLocalized, formatMoney, formatNumber } from '../i18n/translations';
import { LiveCartControl } from './LiveCartControl';
import { CountryFlag, getCountryMeta } from '../lib/countries';
import { ImageLightboxModal } from './ImageLightboxModal';
import { ProductBlurBackdrop } from './ProductBlurBackdrop';
import { applyProductDiscount } from '../lib/pricing';
import { acquireScrollLock } from '../lib/scrollLock';
import type { UserAvatarSettings } from '../lib/avatar';
import { UserAvatar } from './UserAvatar';
import {
  DEFAULT_STOREFRONT_FILTER_CONFIG,
  DEFAULT_STOREFRONT_HIGHLIGHTS,
  normalizeStorefrontFilterConfig,
  type StorefrontConfigPayload,
} from '../lib/storefrontDefaults';
import { AuthGateCard } from './Layout';

export interface ProductDetailRecord {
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

interface ProductFitResult {
  status: 'compatible' | 'caution' | 'avoid';
  reasonsEn: string[];
  reasonsFa: string[];
  verdictEn: string;
  verdictFa: string;
  pairingTipEn: string;
  pairingTipFa: string;
}

interface ProductReviewRecord {
  id: number;
  productId: number;
  userId: number;
  authorName: string;
  authorAvatarUrl?: string | null;
  authorAvatarSettings?: UserAvatarSettings | null;
  skinTypeSnapshot: string | null;
  rating: number;
  comment: string;
  createdAt: string;
  verifiedBuyer: boolean;
  isMine?: boolean;
}

interface ProductReviewsResponse {
  reviews: ProductReviewRecord[];
  totalCount: number;
  verifiedCount: number;
  averageRating: number | null;
  verifiedAverageRating: number | null;
  ratingBreakdown?: Record<string, number>;
  viewerHasPurchased?: boolean;
}

interface TaggedProductSummary {
  id: number;
  nameEn: string;
  nameFa: string;
  brand: string;
  category: string;
  imageUrl: string;
  priceUsd: number;
  priceIrr: number;
  discountPercent?: number;
}

interface ProductTopicReply {
  id: number;
  topicId: number;
  userId: number;
  authorName: string;
  authorAvatarUrl?: string | null;
  authorAvatarSettings?: UserAvatarSettings | null;
  body: string;
  taggedProductIds?: number[];
  taggedProducts?: TaggedProductSummary[];
  createdAt: string;
  isMine: boolean;
  verifiedBuyer?: boolean;
}

interface ProductTopicItem {
  id: number;
  userId: number;
  authorName: string;
  authorAvatarUrl?: string | null;
  authorAvatarSettings?: UserAvatarSettings | null;
  title: string;
  body: string;
  category: 'skincare' | 'haircare' | 'routine' | 'ingredients';
  skinTypeTag: string | null;
  taggedProductIds?: number[];
  taggedProducts?: TaggedProductSummary[];
  createdAt: string;
  isMine: boolean;
  verifiedBuyer?: boolean;
  replyCount: number;
  likeCount: number;
  dislikeCount: number;
  userVote: 1 | -1 | 0;
  interactionScore: number;
  replies: ProductTopicReply[];
}

interface ProductTopicsResponse {
  topics: ProductTopicItem[];
  totalCount: number;
  viewerHasPurchased?: boolean;
}

const SKIN_SUITABILITY_LABELS: Record<string, { fa: string; en: string }> = {
  all: { fa: 'انواع پوست', en: 'All Skin Types' },
  dry: { fa: 'خشک', en: 'Dry' },
  oily: { fa: 'چرب', en: 'Oily' },
  combination: { fa: 'مختلط', en: 'Combination' },
  normal: { fa: 'نرمال', en: 'Normal' },
  sensitive: { fa: 'حساس', en: 'Sensitive' },
};

const CONCERN_FEATURE_LABELS: Record<string, { fa: string; en: string }> = {
  acne: { fa: 'ضدجوش و کنترل آکنه', en: 'Blemish & Acne Care' },
  dark_spots: { fa: 'ضدلک و روشن‌کننده', en: 'Dark Spot Brightening' },
  post_acne_marks: { fa: 'محو جای جوش', en: 'Post-Acne Mark Recovery' },
  redness: { fa: 'کاهش قرمزی و التهاب', en: 'Redness Soothing' },
  uneven_tone: { fa: 'یکدست‌سازی رنگ پوست', en: 'Tone Evening' },
  pores: { fa: 'کاهش منافذ باز', en: 'Pore Refining' },
  texture: { fa: 'نرم‌کننده بافت پوست', en: 'Texture Smoothing' },
  dryness: { fa: 'آبرسانی و رفع خشکی', en: 'Deep Hydration' },
  sensitivity: { fa: 'ترمیم و آرامش پوست حساس', en: 'Barrier Comfort' },
  hydration: { fa: 'رطوبت‌رسانی عمقی', en: 'Deep Moisture' },
  barrier: { fa: 'تقویت سد دفاعی پوست', en: 'Barrier Repair' },
  anti_aging: { fa: 'جوان‌سازی و ضدچروک', en: 'Firming & Anti-Aging' },
  hair_thinning: { fa: 'تقویت ریشه و تراکم مو', en: 'Hair Root Density' },
  scalp_oiliness: { fa: 'کنترل چربی کف سر', en: 'Scalp Oil Balance' },
  scalp_dryness: { fa: 'آبرسانی و رفع خشکی کف سر', en: 'Scalp Hydration' },
  hair_damage: { fa: 'ترمیم ساقه آسیب‌دیده مو', en: 'Hair Cuticle Repair' },
};

const FREQUENCY_FEATURE_LABELS: Record<string, { fa: string; en: string }> = {
  daily_am_pm: { fa: 'صبح و شب (روزانه)', en: 'Twice daily (AM & PM)' },
  twice_daily: { fa: 'صبح و شب (روزانه)', en: 'Twice daily (AM & PM)' },
  daily_am: { fa: 'هر روز صبح', en: 'Daily (Morning)' },
  morning: { fa: 'هر روز صبح', en: 'Daily (Morning)' },
  daily_pm: { fa: 'هر شب', en: 'Nightly (Evening)' },
  evening: { fa: 'هر شب', en: 'Nightly (Evening)' },
  weekly_2x: { fa: '۲ بار در هفته', en: '2 times weekly' },
  weekly_3x: { fa: '۳ بار در هفته', en: '3 times weekly' },
};

export const ProductDetailModal: React.FC = () => {
  const {
    activeProductModalId,
    productModalCanGoBack,
    openProductModal,
    backProductModal,
    closeProductModal,
    isAuthenticated,
    authUid,
    dbUser,
    skinProfile,
    t,
    language,
    currency,
    showToast,
  } = useApp();

  const queryClient = useQueryClient();
  const modalScrollRef = useRef<HTMLDivElement | null>(null);
  const detailSheetRef = useRef<HTMLDivElement | null>(null);
  const detailTouchStartY = useRef<number | null>(null);
  const detailPullYRef = useRef(0);
  const detailDragControls = useDragControls();

  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [authPromptOpen, setAuthPromptOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  // Review state
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewFilter, setReviewFilter] = useState<'all' | 'verified'>('all');

  // Product-tagged Q&A topic state
  const [newQuestionOpen, setNewQuestionOpen] = useState(false);
  const [newQuestionTitle, setNewQuestionTitle] = useState('');
  const [newQuestionBody, setNewQuestionBody] = useState('');
  const [newQuestionCategory, setNewQuestionCategory] = useState<
    'skincare' | 'haircare' | 'routine' | 'ingredients'
  >('skincare');
  const [expandedTopics, setExpandedTopics] = useState<Record<number, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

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

  const { data: products = [], isLoading: productsLoading } = useQuery<ProductDetailRecord[]>({
    queryKey: ['products'],
    queryFn: () => apiFetch<ProductDetailRecord[]>('/api/products'),
  });

  const { data: wishlistIds = [] } = useQuery<number[]>({
    queryKey: ['wishlist', authUid],
    queryFn: () => apiFetch<number[]>('/api/wishlist'),
    enabled: Boolean(isAuthenticated),
  });

  const selectedProduct = useMemo(
    () => (activeProductModalId ? products.find((p) => p.id === activeProductModalId) || null : null),
    [products, activeProductModalId]
  );

  const isOpen = Boolean(activeProductModalId);

  const applyDetailPull = (y: number) => {
    detailPullYRef.current = y;
    const el = detailSheetRef.current;
    if (!el) return;
    if (y > 0) {
      el.style.transition = 'none';
      el.style.transform = `translate3d(0, ${y}px, 0)`;
    } else {
      el.style.transition = '';
      el.style.transform = '';
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    return acquireScrollLock();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !lightboxImage && !authPromptOpen) {
        closeProductModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, lightboxImage, authPromptOpen, closeProductModal]);

  useEffect(() => {
    applyDetailPull(0);
    setReviewFilter('all');
    setNewQuestionOpen(false);
    setNewQuestionTitle('');
    setNewQuestionBody('');
    setExpandedTopics({});
    setReplyDrafts({});
    if (selectedProduct) {
      setSelectedVariant(selectedProduct.variants?.[0]?.label || 'Standard');
      const isHair =
        selectedProduct.category.startsWith('hair_') || selectedProduct.category === 'scalp_care';
      setNewQuestionCategory(isHair ? 'haircare' : 'skincare');
      if (modalScrollRef.current) {
        modalScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
    }
  }, [selectedProduct?.id]);

  const handleActionRequiresAuth = (fn: () => void) => {
    if (!isAuthenticated) {
      setAuthPromptOpen(true);
      return;
    }
    fn();
  };

  const getCategoryLabel = (categoryId: string) => {
    const found = filterConfig.categoryOptions.find((c) => c.id === categoryId);
    if (found) return language === 'fa' ? found.labelFa : found.labelEn;
    const map: Record<string, { fa: string; en: string }> = {
      cleansers: { fa: 'شوینده صورت', en: 'Cleansers' },
      toners: { fa: 'تونر و اسنس', en: 'Toners & Essences' },
      serums: { fa: 'سرم و درمان', en: 'Serums & Treatments' },
      moisturizers: { fa: 'آبرسان و مرطوب‌کننده', en: 'Moisturizers' },
      sunscreens: { fa: 'ضدآفتاب', en: 'Sunscreens' },
      masks: { fa: 'ماسک و مراقبت ویژه', en: 'Masks & Special Care' },
      hair_shampoos: { fa: 'شامپو و شوینده کف سر', en: 'Scalp Shampoos' },
      hair_serums: { fa: 'سرم و تونیک تقویت مو', en: 'Hair & Scalp Serums' },
      hair_masks: { fa: 'ماسک و نرم‌کننده مو', en: 'Hair Masks & Conditioners' },
      scalp_care: { fa: 'مراقبت تخصصی کف سر', en: 'Targeted Scalp Care' },
    };
    const fb = map[categoryId];
    return fb ? (language === 'fa' ? fb.fa : fb.en) : categoryId.replace(/_/g, ' ');
  };

  const recommendedProducts = useMemo(() => {
    if (!selectedProduct) return [];
    const safetyFlags = new Set<string>();
    if (skinProfile?.isPregnant) safetyFlags.add('pregnancy');
    if (skinProfile?.isBreastfeeding) safetyFlags.add('breastfeeding');
    if (skinProfile?.sensitivityLevel === 'high') safetyFlags.add('high_sensitivity');

    const isSelectedHair =
      selectedProduct.category.startsWith('hair_') || selectedProduct.category === 'scalp_care';

    return products
      .filter((p) => {
        if (p.id === selectedProduct.id || !p.isAvailable || p.stock <= 0) return false;
        const flags = p.contraindicatedFlags || [];
        return !flags.some((f) => safetyFlags.has(f));
      })
      .map((p) => {
        let score = 0;
        let reasonEn = 'Complements your daily care routine';
        let reasonFa = 'مکمل متعادل برای روتین روزانه شما';

        const matchesSkin =
          skinProfile &&
          (p.skinSuitability.includes(skinProfile.skinType) || p.skinSuitability.includes('all'));
        if (matchesSkin) {
          score += 28;
          reasonEn = `Formulated for ${skinProfile.skinType} skin`;
          reasonFa = 'سازگار با نوع پوست شما';
        }

        const matchedConcerns = (p.intendedConcerns || []).filter((c) =>
          skinProfile?.concerns.includes(c)
        );
        if (matchedConcerns.length > 0) {
          score += matchedConcerns.length * 24;
          reasonEn = 'Matches your profile goals';
          reasonFa = 'متناسب با نیازهای ثبت‌شده شما';
        }

        const pIsHair = p.category.startsWith('hair_') || p.category === 'scalp_care';
        if (pIsHair === isSelectedHair && p.category !== selectedProduct.category) {
          score += 18;
          if (!skinProfile) {
            reasonEn = isSelectedHair ? 'Pairs cleanly in hair care' : 'Pairs cleanly in skincare';
            reasonFa = isSelectedHair ? 'مکمل روتین مراقبت مو' : 'مکمل روتین پوستی';
          }
        }

        if (p.category === 'sunscreens' && !isSelectedHair) score += 12;
        if (p.category === 'moisturizers' && !isSelectedHair) score += 10;

        return { product: p, score, reasonEn, reasonFa };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
  }, [products, selectedProduct, skinProfile]);

  const { data: productFit, isFetching: fitLoading } = useQuery<ProductFitResult>({
    queryKey: ['product-fit', authUid, selectedProduct?.id],
    queryFn: () =>
      apiFetch<ProductFitResult>('/api/ai/product-fit', {
        method: 'POST',
        body: JSON.stringify({ productId: selectedProduct!.id }),
      }),
    enabled: Boolean(isAuthenticated && selectedProduct?.id),
    staleTime: 60_000,
  });

  const { data: reviewsData, isFetching: reviewsLoading } = useQuery<ProductReviewsResponse>({
    queryKey: ['product-reviews', selectedProduct?.id, authUid],
    queryFn: () =>
      apiFetch<ProductReviewsResponse>(`/api/products/${selectedProduct!.id}/reviews`),
    enabled: Boolean(selectedProduct?.id),
  });

  const { data: topicsData, isFetching: topicsLoading } = useQuery<ProductTopicsResponse>({
    queryKey: ['product-topics', selectedProduct?.id, authUid],
    queryFn: () =>
      apiFetch<ProductTopicsResponse>(`/api/products/${selectedProduct!.id}/topics`),
    enabled: Boolean(selectedProduct?.id),
  });

  const createReviewMutation = useMutation({
    mutationFn: () =>
      apiFetch<ProductReviewRecord>(`/api/products/${selectedProduct!.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment.trim() }),
      }),
    onSuccess: (created) => {
      setReviewComment('');
      setReviewRating(5);
      queryClient.invalidateQueries({ queryKey: ['product-reviews', selectedProduct?.id] });
      queryClient.invalidateQueries({ queryKey: ['product-stats'] });
      showToast(
        created.verifiedBuyer
          ? language === 'fa'
            ? 'نظر شما با نشان خریدار واقعی تایید شده ثبت شد'
            : 'Review posted with Verified Real Buyer badge'
          : language === 'fa'
          ? 'نظر و امتیاز شما با موفقیت ثبت شد'
          : 'Your review & rating were posted'
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteReviewMutation = useMutation({
    mutationFn: (reviewId: number) =>
      apiFetch(`/api/products/${selectedProduct!.id}/reviews/${reviewId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['product-reviews', selectedProduct?.id] });
      queryClient.invalidateQueries({ queryKey: ['product-stats'] });
      showToast(language === 'fa' ? 'نظر حذف شد' : 'Review deleted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const createProductTopicMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/topics', {
        method: 'POST',
        body: JSON.stringify({
          title: newQuestionTitle.trim(),
          body: newQuestionBody.trim(),
          category: newQuestionCategory,
          taggedProductIds: [selectedProduct!.id],
        }),
      }),
    onSuccess: () => {
      setNewQuestionTitle('');
      setNewQuestionBody('');
      setNewQuestionOpen(false);
      queryClient.invalidateQueries({ queryKey: ['product-topics', selectedProduct?.id] });
      queryClient.invalidateQueries({ queryKey: ['community-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-stats'] });
      showToast(
        language === 'fa'
          ? 'پرسش شما با تگ این محصول منتشر شد'
          : 'Your question was posted and tagged to this product'
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const createProductReplyMutation = useMutation({
    mutationFn: ({ topicId, body }: { topicId: number; body: string }) =>
      apiFetch(`/api/topics/${topicId}/replies`, {
        method: 'POST',
        body: JSON.stringify({
          body: body.trim(),
          taggedProductIds: [],
        }),
      }),
    onSuccess: (_data, vars) => {
      setReplyDrafts((prev) => ({ ...prev, [vars.topicId]: '' }));
      queryClient.invalidateQueries({ queryKey: ['product-topics', selectedProduct?.id] });
      queryClient.invalidateQueries({ queryKey: ['community-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-stats'] });
      showToast(language === 'fa' ? 'پاسخ شما ثبت شد' : 'Reply posted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const voteTopicMutation = useMutation({
    mutationFn: ({ topicId, vote }: { topicId: number; vote: 1 | -1 }) =>
      apiFetch(`/api/topics/${topicId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ vote }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['product-topics', selectedProduct?.id] });
      queryClient.invalidateQueries({ queryKey: ['community-topics'] });
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteTopicMutation = useMutation({
    mutationFn: (topicId: number) => apiFetch(`/api/topics/${topicId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['product-topics', selectedProduct?.id] });
      queryClient.invalidateQueries({ queryKey: ['community-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-stats'] });
      showToast(language === 'fa' ? 'تاپیک حذف شد' : 'Topic deleted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteReplyMutation = useMutation({
    mutationFn: ({ topicId, replyId }: { topicId: number; replyId: number }) =>
      apiFetch(`/api/topics/${topicId}/replies/${replyId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['product-topics', selectedProduct?.id] });
      queryClient.invalidateQueries({ queryKey: ['community-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-stats'] });
      showToast(language === 'fa' ? 'پاسخ حذف شد' : 'Reply deleted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const toggleWishlist = useMutation({
    mutationFn: (productId: number) =>
      apiFetch(`/api/wishlist/${productId}`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
    onError: (err: Error) => showToast(err.message),
  });

  const addToRoutine = useMutation({
    mutationFn: (productId: number) =>
      apiFetch<{ alreadyExists?: boolean }>('/api/routines/add-product', {
        method: 'POST',
        body: JSON.stringify({ productId, period: 'morning' }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['active-routine'] });
      queryClient.invalidateQueries({ queryKey: ['home-ai-insights'] });
      showToast(
        res.alreadyExists
          ? language === 'fa'
            ? 'این محصول در روتین شما موجود است'
            : 'Already in your active routine'
          : language === 'fa'
          ? 'به روتین روزانه شما اضافه شد'
          : 'Added to your daily routine'
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const filteredReviews = useMemo(() => {
    const all = reviewsData?.reviews || [];
    if (reviewFilter === 'verified') {
      return all.filter((r) => r.verifiedBuyer);
    }
    return all;
  }, [reviewsData?.reviews, reviewFilter]);

  const taggedTopics = topicsData?.topics || [];

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="global-product-detail-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeProductModal}
            className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-md p-0 sm:p-4 touch-none overscroll-none"
          >
            <motion.div
              ref={detailSheetRef}
              key={`global-detail-sheet-${activeProductModalId}`}
              initial={{ y: '100%', opacity: 0.92 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 32, stiffness: 360 }}
              drag="y"
              dragControls={detailDragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 520 }}
              dragElastic={{ top: 0, bottom: 0.45 }}
              onDragEnd={(_e, info: PanInfo) => {
                if (info.offset.y > 105 || info.velocity.y > 460) {
                  closeProductModal();
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[92vh] mx-auto flex flex-col rounded-t-3xl sm:rounded-3xl product-drawer-glass shadow-2xl overflow-hidden text-[var(--text-primary)]"
            >
              {/* Swipeable Top Pill Handle + Navigation Header */}
              <div
                onPointerDown={(e) => detailDragControls.start(e)}
                className="shrink-0 touch-none cursor-grab active:cursor-grabbing bg-white/75 backdrop-blur-xl border-b border-[var(--border-hairline)]"
              >
                <div className="pt-2.5 pb-1 flex justify-center">
                  <span className="w-11 h-1.5 rounded-full bg-[#C8537A]/35" />
                </div>
                <div className="flex items-center justify-between px-4 pb-3 pt-1">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={backProductModal}
                    aria-label={productModalCanGoBack ? (language === 'fa' ? 'بازگشت' : 'Back') : (language === 'fa' ? 'بستن' : 'Close')}
                    className="w-10 h-10 rounded-full home-seamless-sub flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
                  </button>
                  <span className="text-sm font-extrabold">
                    {language === 'fa' ? 'مشخصات، تاپیک‌ها و نظرات محصول' : 'Product Details, Q&A & Reviews'}
                  </span>
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="flex items-center gap-1.5"
                  >
                    {selectedProduct && (
                      <button
                        type="button"
                        onClick={() =>
                          handleActionRequiresAuth(() => toggleWishlist.mutate(selectedProduct.id))
                        }
                        aria-label="Wishlist"
                        className="w-10 h-10 rounded-full home-seamless-sub flex items-center justify-center cursor-pointer"
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            wishlistIds.includes(selectedProduct.id)
                              ? 'fill-[#E27396] text-[#E27396]'
                              : ''
                          }`}
                        />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={closeProductModal}
                      aria-label={t.common.close}
                      className="w-10 h-10 rounded-full home-seamless-sub flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {!selectedProduct ? (
                <div className="p-8 text-center space-y-3">
                  {productsLoading ? (
                    <div className="space-y-3">
                      <div className="h-52 rounded-3xl glass-sub animate-pulse" />
                      <div className="h-24 rounded-3xl glass-sub animate-pulse" />
                    </div>
                  ) : (
                    <>
                      <p className="text-sm font-bold text-[var(--text-muted)]">
                        {language === 'fa' ? 'محصول موردنظر یافت نشد.' : 'Product could not be loaded.'}
                      </p>
                      <button
                        type="button"
                        onClick={closeProductModal}
                        className="min-h-[40px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer"
                      >
                        {t.common.close}
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div
                  ref={modalScrollRef}
                  onTouchStart={(e) => {
                    const el = modalScrollRef.current;
                    if (el && el.scrollTop <= 2) {
                      detailTouchStartY.current = e.touches[0]?.clientY ?? null;
                    } else {
                      detailTouchStartY.current = null;
                    }
                  }}
                  onTouchMove={(e) => {
                    if (detailTouchStartY.current === null) return;
                    const el = modalScrollRef.current;
                    if (!el || el.scrollTop > 2) {
                      detailTouchStartY.current = null;
                      applyDetailPull(0);
                      return;
                    }
                    const dy = (e.touches[0]?.clientY ?? 0) - detailTouchStartY.current;
                    if (dy > 10) {
                      applyDetailPull(Math.min(dy * 0.65, 220));
                    } else {
                      applyDetailPull(0);
                    }
                  }}
                  onTouchEnd={() => {
                    if (detailPullYRef.current > 85) {
                      closeProductModal();
                    } else {
                      applyDetailPull(0);
                    }
                    detailTouchStartY.current = null;
                  }}
                  className="flex-1 overflow-y-auto overscroll-contain touch-pan-y"
                >
                  {/* Product Visual Stage */}
                  <div className="relative h-60 sm:h-76 px-5 sm:px-6 pt-3 pb-2 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxImage({
                          url: selectedProduct.imageUrl,
                          title:
                            language === 'fa' ? selectedProduct.nameFa : selectedProduct.nameEn,
                          subtitle: selectedProduct.brand,
                        })
                      }
                      aria-label={language === 'fa' ? 'بزرگ‌نمایی تصویر محصول' : 'Zoom product image'}
                      className="group relative h-full w-full max-w-md mx-auto flex items-center justify-center cursor-zoom-in focus:outline-none"
                    >
                      <img
                        src={selectedProduct.imageUrl}
                        alt={language === 'fa' ? selectedProduct.nameFa : selectedProduct.nameEn}
                        referrerPolicy="no-referrer"
                        className="max-h-full max-w-full w-auto h-auto object-contain object-center product-media-fade transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                      <span className="absolute bottom-1.5 end-1.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 backdrop-blur-md text-[11px] font-bold text-[#B83D68] shadow-sm border border-[#E27396]/25">
                        <ZoomIn className="w-3.5 h-3.5" />
                        <span>{language === 'fa' ? 'بزرگ‌نمایی' : 'Zoom'}</span>
                      </span>
                    </button>
                  </div>

                  <div className="p-5 sm:p-6 space-y-5 text-start">
                    {/* Top Metadata + Rating + Topic Count */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 text-[var(--text-muted)]">
                        <span className="font-bold text-[var(--text-primary)]">
                          {selectedProduct.brand}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{getCategoryLabel(selectedProduct.category)}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-bold text-[#C8537A] tabular-nums">
                          <Star className="w-3.5 h-3.5 fill-[#E27396] text-[#E27396]" />
                          {reviewsData && reviewsData.totalCount > 0 && reviewsData.averageRating
                            ? `${formatNumber(reviewsData.averageRating, language)} (${formatNumber(
                                reviewsData.totalCount,
                                language
                              )} ${language === 'fa' ? 'نظر' : 'reviews'})`
                            : language === 'fa'
                            ? 'تاییدشده علمی'
                            : 'Verified Formula'}
                        </span>
                        {taggedTopics.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E27396]/14 text-[#B83D68] text-[11px] font-bold tabular-nums">
                            <MessagesSquare className="w-3 h-3" />
                            {formatNumber(taggedTopics.length, language)}{' '}
                            {language === 'fa' ? 'تاپیک' : 'Q&A'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Title, Country Origin, Descriptions & Features */}
                    <div className="space-y-2.5">
                      <h2 className="font-display text-2xl sm:text-3xl font-bold text-balance">
                        {language === 'fa' ? selectedProduct.nameFa : selectedProduct.nameEn}
                      </h2>

                      {(() => {
                        const origin = getCountryMeta(selectedProduct.originCountry);
                        return (
                          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full home-seamless-sub text-[var(--text-primary)]">
                              <CountryFlag country={origin.code} size="sm" />
                              <span>
                                {language === 'fa'
                                  ? `ساخت ${origin.nameFa}`
                                  : `Made in ${origin.nameEn}`}
                              </span>
                            </span>
                            <span className="text-[11px]">
                              {language === 'fa' ? selectedProduct.nameEn : selectedProduct.nameFa}
                            </span>
                          </div>
                        );
                      })()}

                      {(language === 'fa' ? selectedProduct.shortDescFa : selectedProduct.shortDescEn) && (
                        <p className="text-sm font-medium text-[var(--text-primary)] leading-relaxed">
                          {language === 'fa' ? selectedProduct.shortDescFa : selectedProduct.shortDescEn}
                        </p>
                      )}

                      <div className="rounded-2xl glass-sub p-3.5 space-y-1.5 text-xs">
                        <p className="font-extrabold text-[#B83D68]">
                          {language === 'fa' ? 'طریقه مصرف:' : 'How to Use:'}
                        </p>
                        <p className="text-[var(--text-primary)] leading-relaxed font-medium">
                          {language === 'fa'
                            ? selectedProduct.applicationMethodFa
                            : selectedProduct.applicationMethodEn}
                        </p>
                      </div>

                      {(language === 'fa' ? selectedProduct.longDescFa : selectedProduct.longDescEn) && (
                        <div className="rounded-2xl glass-sub p-3.5 space-y-1.5 text-xs">
                          <p className="font-extrabold text-[#B83D68]">
                            {language === 'fa' ? 'توضیحات کامل محصول:' : 'Full Product Description:'}
                          </p>
                          <p className="text-[var(--text-primary)] leading-relaxed font-medium">
                            {language === 'fa' ? selectedProduct.longDescFa : selectedProduct.longDescEn}
                          </p>
                        </div>
                      )}

                      {/* Product Features Section */}
                      {(() => {
                        const sep = language === 'fa' ? '، ' : ', ';
                        const skinList = (selectedProduct.skinSuitability || []).map((key) => {
                          const mapped = SKIN_SUITABILITY_LABELS[key.toLowerCase()];
                          return mapped ? (language === 'fa' ? mapped.fa : mapped.en) : key;
                        });
                        const skinText = skinList.length
                          ? skinList.join(sep)
                          : language === 'fa'
                          ? 'انواع پوست'
                          : 'All skin types';

                        const concernList = (selectedProduct.intendedConcerns || []).map((key) => {
                          const fromCfg = (filterConfig.concernOptions || []).find(
                            (c) => c.id === key || c.matchKeys.includes(key)
                          );
                          if (fromCfg) return language === 'fa' ? fromCfg.labelFa : fromCfg.labelEn;
                          const mapped = CONCERN_FEATURE_LABELS[key.toLowerCase()];
                          return mapped ? (language === 'fa' ? mapped.fa : mapped.en) : key.replace(/_/g, ' ');
                        });
                        const concernText = concernList.length
                          ? Array.from(new Set(concernList)).join(sep)
                          : getCategoryLabel(selectedProduct.category);

                        const variantSizes = (selectedProduct.variants || [])
                          .map((v) =>
                            v.sizeMl > 0
                              ? language === 'fa'
                                ? `${formatNumber(v.sizeMl, 'fa')} میلی‌لیتر`
                                : `${v.sizeMl} ml`
                              : v.label
                          )
                          .filter(Boolean);

                        const freqKey = (selectedProduct.frequency || 'daily_am_pm').toLowerCase();
                        const freqLabel = FREQUENCY_FEATURE_LABELS[freqKey]
                          ? language === 'fa'
                            ? FREQUENCY_FEATURE_LABELS[freqKey].fa
                            : FREQUENCY_FEATURE_LABELS[freqKey].en
                          : selectedProduct.frequency || '';
                        const doseText =
                          language === 'fa' ? selectedProduct.quantityFa : selectedProduct.quantityEn;
                        const waitSec = selectedProduct.waitingSeconds ?? 0;
                        const usageSummaryParts = [
                          doseText,
                          freqLabel,
                          waitSec > 0
                            ? language === 'fa'
                              ? `مکث جذب ${formatNumber(waitSec, 'fa')} ثانیه`
                              : `${waitSec}s absorption wait`
                            : '',
                        ].filter(Boolean);

                        const flags = new Set(selectedProduct.contraindicatedFlags || []);
                        const safetyParts: string[] = [];
                        if (!flags.has('pregnancy') && !flags.has('breastfeeding')) {
                          safetyParts.push(
                            language === 'fa'
                              ? 'ایمن در بارداری و شیردهی'
                              : 'Pregnancy & breastfeeding safe'
                          );
                        } else if (!flags.has('pregnancy')) {
                          safetyParts.push(
                            language === 'fa' ? 'مناسب دوران بارداری' : 'Pregnancy safe'
                          );
                        } else {
                          safetyParts.push(
                            language === 'fa'
                              ? 'در بارداری با نظر پزشک مصرف شود'
                              : 'Consult clinician in pregnancy'
                          );
                        }
                        if (
                          (selectedProduct.skinSuitability || []).includes('sensitive') &&
                          !flags.has('high_sensitivity')
                        ) {
                          safetyParts.push(
                            language === 'fa' ? 'فرمولاسیون ملایم پوست حساس' : 'Gentle for sensitive skin'
                          );
                        }

                        const origin = getCountryMeta(selectedProduct.originCountry);
                        const featureRows = [
                          {
                            label: language === 'fa' ? 'نوع پوست / مو مناسب' : 'Suitable For',
                            value: skinText,
                          },
                          {
                            label: language === 'fa' ? 'عملکرد و مزایا' : 'Key Benefits',
                            value: concernText,
                          },
                          ...(variantSizes.length > 0
                            ? [
                                {
                                  label: language === 'fa' ? 'حجم و اندازه' : 'Volume / Sizes',
                                  value: variantSizes.join(' · '),
                                },
                              ]
                            : []),
                          ...(usageSummaryParts.length > 0
                            ? [
                                {
                                  label: language === 'fa' ? 'مقدار و تناوب مصرف' : 'Dosage & Schedule',
                                  value: usageSummaryParts.join(' · '),
                                },
                              ]
                            : []),
                          {
                            label: language === 'fa' ? 'ایمنی و سازگاری' : 'Safety Profile',
                            value: safetyParts.join(' · '),
                          },
                          {
                            label: language === 'fa' ? 'برند و کشور سازنده' : 'Brand & Origin',
                            value:
                              language === 'fa'
                                ? `${selectedProduct.brand} · ساخت ${origin.nameFa}`
                                : `${selectedProduct.brand} · Made in ${origin.nameEn}`,
                          },
                        ];

                        return (
                          <div className="rounded-2xl glass-sub p-3.5 space-y-2.5 text-xs">
                            <p className="font-extrabold text-[#B83D68] flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-[#D8668B] shrink-0" />
                              <span>{language === 'fa' ? 'ویژگی‌های محصول:' : 'Product Features:'}</span>
                            </p>
                            <div className="grid sm:grid-cols-2 gap-2">
                              {featureRows.map((row) => (
                                <div
                                  key={row.label}
                                  className="rounded-xl bg-white/55 border border-[var(--border-hairline)] px-3 py-2 space-y-0.5"
                                >
                                  <p className="text-[11px] font-bold text-[var(--text-muted)]">
                                    {row.label}
                                  </p>
                                  <p className="font-semibold text-[var(--text-primary)] leading-relaxed">
                                    {row.value}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Connected AI Compatibility & Safety Analysis Box */}
                    {isAuthenticated && (
                      <div className="rounded-2xl glass-sub border border-[#E27396]/28 p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#C8537A]">
                            <Brain className="w-4 h-4" />
                            {language === 'fa'
                              ? 'تحلیل هوشمند تطابق با پوست، مو و روتین شما'
                              : 'AI Compatibility & Routine Fit'}
                          </span>
                          {productFit && (
                            <span
                              className={`inline-flex items-center gap-1 font-bold ${
                                productFit.status === 'avoid'
                                  ? 'text-rose-500'
                                  : productFit.status === 'caution'
                                  ? 'text-amber-600'
                                  : 'text-emerald-600'
                              }`}
                            >
                              {productFit.status === 'avoid' ? (
                                <ShieldAlert className="w-3.5 h-3.5" />
                              ) : productFit.status === 'caution' ? (
                                <AlertTriangle className="w-3.5 h-3.5" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              {productFit.status === 'compatible'
                                ? language === 'fa'
                                  ? 'سازگار و ایمن'
                                  : 'Compatible'
                                : productFit.status === 'caution'
                                ? language === 'fa'
                                  ? 'نیاز به دقت مصرف'
                                  : 'Use with Caution'
                                : language === 'fa'
                                ? 'توصیه نمی‌شود'
                                : 'Not Recommended'}
                            </span>
                          )}
                        </div>

                        {fitLoading ? (
                          <p className="text-xs text-[var(--text-muted)] animate-pulse">
                            {language === 'fa'
                              ? 'در حال بررسی تداخل ترکیبات با پروفایل و روتین فعال شما…'
                              : 'Analyzing ingredient safety against your profile & active routine…'}
                          </p>
                        ) : productFit ? (
                          <div className="space-y-1.5 text-xs">
                            <p className="text-[var(--text-primary)] leading-relaxed">
                              {language === 'fa' ? productFit.verdictFa : productFit.verdictEn}
                            </p>
                            <p className="text-[var(--text-muted)] leading-relaxed">
                              <strong>{language === 'fa' ? 'نکته ترکیب با روتین:' : 'Pairing tip:'}</strong>{' '}
                              {language === 'fa' ? productFit.pairingTipFa : productFit.pairingTipEn}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    )}

                    <div className="rounded-2xl glass-sub p-4 text-xs">
                      <p className="font-extrabold text-[#B83D68] mb-1">{t.routine.precautions}</p>
                      <p className="text-[var(--text-primary)] font-medium leading-relaxed">
                        {language === 'fa' ? selectedProduct.warningsFa : selectedProduct.warningsEn}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-extrabold text-[#B83D68] mb-1">{t.products.fullIngredients}</p>
                      <p className="text-xs text-[var(--text-muted)] font-medium leading-relaxed">
                        {selectedProduct.fullIngredients.join(', ')}
                      </p>
                    </div>

                    {/* Variant Selector, Price & Buy Controls */}
                    {(() => {
                      const activeVariant =
                        (selectedProduct.variants || []).find(
                          (v) => v.label === selectedVariant
                        ) || selectedProduct.variants?.[0];
                      const effectivePriceUsd =
                        activeVariant && activeVariant.priceUsd > 0
                          ? activeVariant.priceUsd
                          : selectedProduct.priceUsd;
                      const effectivePriceIrr =
                        activeVariant && activeVariant.priceIrr > 0
                          ? activeVariant.priceIrr
                          : selectedProduct.priceIrr;
                      const effectiveStock =
                        activeVariant && typeof activeVariant.stock === 'number' && activeVariant.stock > 0
                          ? Math.min(selectedProduct.stock, activeVariant.stock)
                          : selectedProduct.stock;
                      const pricing = applyProductDiscount(
                        effectivePriceUsd,
                        effectivePriceIrr,
                        selectedProduct.discountPercent
                      );
                      const resolvedVariantLabel = activeVariant?.label || 'Standard';

                      return (
                        <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3.5">
                          {(selectedProduct.variants || []).length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-bold text-[var(--text-muted)]">
                                {language === 'fa' ? 'انتخاب حجم / مدل:' : 'Select Volume / Variant:'}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {selectedProduct.variants.map((variant) => {
                                  const isSelected = resolvedVariantLabel === variant.label;
                                  return (
                                    <button
                                      key={variant.label}
                                      type="button"
                                      onClick={() => setSelectedVariant(variant.label)}
                                      className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                                        isSelected
                                          ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm shadow-[#E27396]/25'
                                          : 'glass-sub text-[var(--text-primary)] hover:border-[#E27396]/45'
                                      }`}
                                    >
                                      {variant.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="text-[11px] text-[var(--text-muted)]">
                                {language === 'fa' ? 'قیمت نهایی' : 'Final price'}
                              </p>
                              <div className="flex flex-wrap items-baseline gap-2.5 tabular-nums">
                                <span className="text-2xl font-extrabold text-[#B83D68]">
                                  {formatMoney(pricing.finalUsd, pricing.finalIrr, currency, language)}
                                </span>
                                {pricing.hasDiscount && (
                                  <>
                                    <span className="text-sm line-through text-[var(--text-muted)]">
                                      {formatMoney(pricing.originalUsd, pricing.originalIrr, currency, language)}
                                    </span>
                                    <span className="text-xs font-extrabold text-[#B83D68]">
                                      {language === 'fa'
                                        ? `${formatNumber(pricing.discountPercent, language)}٪ تخفیف`
                                        : `${pricing.discountPercent}% OFF`}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleActionRequiresAuth(() => addToRoutine.mutate(selectedProduct.id))
                                }
                                className="min-h-[42px] px-4 rounded-full glass-sub text-xs font-bold active:scale-[0.97] transition-all cursor-pointer"
                              >
                                {language === 'fa' ? 'افزودن به روتین' : 'Add to Routine'}
                              </button>
                              <LiveCartControl
                                productId={selectedProduct.id}
                                variantLabel={resolvedVariantLabel}
                                isAvailable={selectedProduct.isAvailable}
                                stock={effectiveStock}
                                size="modal"
                                buyLabel={
                                  (language === 'fa'
                                    ? filterConfig.buyButtonLabelFa
                                    : filterConfig.buyButtonLabelEn) || t.products.addToCart
                                }
                                onRequireAuth={handleActionRequiresAuth}
                                className="min-w-[148px]"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Personalized & Complementary Products */}
                    {recommendedProducts.length > 0 && (
                      <div className="pt-4 border-t border-[var(--border-hairline)] space-y-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#C8537A]">
                          <Sparkles className="w-4 h-4" />
                          {skinProfile
                            ? language === 'fa'
                              ? 'پیشنهادهای مناسب نوع پوست و نیاز شما'
                              : 'Recommended for Your Skin Profile'
                            : language === 'fa'
                            ? 'محصولات پیشنهادی و مکمل این مراقبت'
                            : 'Recommended & Complementary Picks'}
                        </span>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {recommendedProducts.map(({ product: rec, reasonEn, reasonFa }) => {
                            const recPricing = applyProductDiscount(
                              rec.priceUsd,
                              rec.priceIrr,
                              rec.discountPercent
                            );
                            return (
                              <div
                                key={rec.id}
                                className="relative isolate overflow-hidden rounded-2xl product-seamless-card p-3 flex items-center gap-3 transition-all"
                              >
                                <ProductBlurBackdrop imageUrl={rec.imageUrl} subtle />
                                <button
                                  type="button"
                                  onClick={() => openProductModal(rec.id)}
                                  className="relative z-10 w-14 h-14 rounded-2xl overflow-hidden shrink-0 cursor-pointer"
                                >
                                  <img
                                    src={rec.imageUrl}
                                    alt={language === 'fa' ? rec.nameFa : rec.nameEn}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover object-center"
                                  />
                                  <span className="absolute bottom-1 end-1">
                                    <CountryFlag country={rec.originCountry} size="xs" />
                                  </span>
                                </button>

                                <div className="relative z-10 min-w-0 flex-1">
                                  <button
                                    type="button"
                                    onClick={() => openProductModal(rec.id)}
                                    className="text-xs font-extrabold text-[#1A0F15] text-start line-clamp-1 hover:text-[#B83D68] cursor-pointer"
                                  >
                                    {language === 'fa' ? rec.nameFa : rec.nameEn}
                                  </button>
                                  <p className="text-[11px] text-[#4A2636] truncate mt-0.5">
                                    {language === 'fa' ? reasonFa : reasonEn}
                                  </p>
                                  <p className="text-xs font-extrabold text-[#B83D68] tabular-nums mt-1 flex items-baseline gap-1.5">
                                    <span>{formatMoney(recPricing.finalUsd, recPricing.finalIrr, currency, language)}</span>
                                    {recPricing.hasDiscount && (
                                      <span className="text-[10px] line-through text-[#5C3848]">
                                        {formatMoney(recPricing.originalUsd, recPricing.originalIrr, currency, language)}
                                      </span>
                                    )}
                                  </p>
                                </div>

                                <div className="relative z-10 shrink-0">
                                  <LiveCartControl
                                    productId={rec.id}
                                    variantLabel={rec.variants[0]?.label || 'Standard'}
                                    isAvailable={rec.isAvailable}
                                    stock={rec.stock}
                                    size="pill"
                                    onRequireAuth={handleActionRequiresAuth}
                                    className="shrink-0"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* ============================================================
                        1) PRODUCT-TAGGED TOPICS & Q&A DISCUSSIONS
                    ============================================================ */}
                    <div className="pt-4 border-t border-[var(--border-hairline)] space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-[#E27396]/14 text-[#C8537A] flex items-center justify-center shrink-0">
                            <MessagesSquare className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-extrabold">
                              {language === 'fa'
                                ? 'تاپیک‌ها و پرسش‌وپاسخ تگ‌شده این محصول'
                                : 'Product-Tagged Q&A & Community Topics'}
                            </h3>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {language === 'fa'
                                ? 'سوال‌ها، تجربه‌های مصرف و گفتگوهای کاربران متصل به همین محصول'
                                : 'Questions, answers, and real discussions tagged with this formula'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleActionRequiresAuth(() => setNewQuestionOpen((v) => !v))
                          }
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-sm shadow-[#E27396]/25 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{language === 'fa' ? 'پرسش سوال درباره محصول' : 'Ask Question'}</span>
                        </button>
                      </div>

                      {newQuestionOpen && isAuthenticated && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (
                              createProductTopicMutation.isPending ||
                              newQuestionTitle.trim().length < 3 ||
                              newQuestionBody.trim().length < 6
                            ) {
                              return;
                            }
                            createProductTopicMutation.mutate();
                          }}
                          className="rounded-2xl glass-sub border border-[#E27396]/28 p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-[#B83D68]">
                              {language === 'fa'
                                ? `ایجاد تاپیک با تگ: ${selectedProduct.nameFa}`
                                : `New Topic Tagged: ${selectedProduct.nameEn}`}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {(
                                [
                                  { id: 'skincare', fa: 'مراقبت پوست', en: 'Skincare' },
                                  { id: 'haircare', fa: 'مراقبت مو', en: 'Haircare' },
                                  { id: 'routine', fa: 'ترتیب روتین', en: 'Routine' },
                                  { id: 'ingredients', fa: 'ترکیبات', en: 'Ingredients' },
                                ] as const
                              ).map((cat) => (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => setNewQuestionCategory(cat.id)}
                                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                                    newQuestionCategory === cat.id
                                      ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                                      : 'bg-white/75 text-[var(--text-muted)]'
                                  }`}
                                >
                                  {language === 'fa' ? cat.fa : cat.en}
                                </button>
                              ))}
                            </div>
                          </div>

                          <input
                            value={newQuestionTitle}
                            onChange={(e) => setNewQuestionTitle(e.target.value)}
                            placeholder={
                              language === 'fa'
                                ? 'عنوان پرسش (مثلاً: با نیاسینامید هم‌زمان بزنم؟)'
                                : 'Question title (e.g., Can I layer this with niacinamide?)'
                            }
                            className="w-full rounded-2xl bg-white/80 border border-black/[0.06] px-3.5 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#E27396]/55"
                          />

                          <textarea
                            rows={2}
                            value={newQuestionBody}
                            onChange={(e) => setNewQuestionBody(e.target.value)}
                            placeholder={
                              language === 'fa'
                                ? 'جزئیات سوال یا تجربه خود با این محصول را بنویسید…'
                                : 'Share details or ask your question about this formula…'
                            }
                            className="w-full rounded-2xl bg-white/80 border border-black/[0.06] px-3.5 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#E27396]/55"
                          />

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setNewQuestionOpen(false)}
                              className="min-h-[34px] px-4 rounded-full glass-panel text-xs font-semibold cursor-pointer"
                            >
                              {t.common.cancel}
                            </button>
                            <button
                              type="submit"
                              disabled={
                                createProductTopicMutation.isPending ||
                                newQuestionTitle.trim().length < 3 ||
                                newQuestionBody.trim().length < 6
                              }
                              className="inline-flex items-center gap-1.5 min-h-[34px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>
                                {createProductTopicMutation.isPending
                                  ? t.common.loading
                                  : language === 'fa'
                                  ? 'انتشار تاپیک'
                                  : 'Publish Topic'}
                              </span>
                            </button>
                          </div>
                        </form>
                      )}

                      {topicsLoading ? (
                        <div className="space-y-2.5">
                          {[1, 2].map((n) => (
                            <div key={n} className="h-24 rounded-2xl glass-sub animate-pulse" />
                          ))}
                        </div>
                      ) : taggedTopics.length === 0 ? (
                        <div className="rounded-2xl glass-sub p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                          <span>
                            {language === 'fa'
                              ? 'هنوز تاپیکی به این محصول تگ نشده است. اولین سوال را درباره این محصول بپرسید!'
                              : 'No community topics tagged with this product yet. Ask the first question!'}
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {taggedTopics.map((topic) => {
                            const isExpanded = expandedTopics[topic.id] ?? true;
                            const canDeleteTopic = topic.isMine || dbUser?.role === 'admin';
                            const draft = replyDrafts[topic.id] || '';
                            const categoryLabel =
                              topic.category === 'haircare'
                                ? language === 'fa'
                                  ? 'مو و کف سر'
                                  : 'Haircare'
                                : topic.category === 'routine'
                                ? language === 'fa'
                                  ? 'روتین'
                                  : 'Routine'
                                : topic.category === 'ingredients'
                                ? language === 'fa'
                                  ? 'ترکیبات'
                                  : 'Ingredients'
                                : language === 'fa'
                                ? 'مراقبت پوست'
                                : 'Skincare';

                            return (
                              <div
                                key={topic.id}
                                className="rounded-2xl glass-sub border border-[#E27396]/18 p-4 space-y-3"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <UserAvatar
                                      avatarUrl={topic.authorAvatarUrl}
                                      settings={topic.authorAvatarSettings}
                                      alt={topic.authorName}
                                      size="sm"
                                      verifiedBadge={topic.verifiedBuyer}
                                    />
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-xs font-extrabold truncate">
                                          {topic.authorName}
                                        </span>
                                        {topic.verifiedBuyer && (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 text-[10px] font-bold">
                                            <BadgeCheck className="w-3 h-3 shrink-0" />
                                            <span>
                                              {language === 'fa'
                                                ? 'خریدار واقعی تایید شده'
                                                : 'Verified Buyer'}
                                            </span>
                                          </span>
                                        )}
                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/75 text-[var(--text-muted)]">
                                          {categoryLabel}
                                        </span>
                                        {topic.skinTypeTag && (
                                          <span className="text-[10px] font-medium text-[var(--text-muted)]">
                                            · {topic.skinTypeTag}
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[10px] text-[var(--text-muted)]">
                                        {formatDateLocalized(topic.createdAt, language)}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {canDeleteTopic && (
                                      <button
                                        type="button"
                                        onClick={() => deleteTopicMutation.mutate(topic.id)}
                                        aria-label={language === 'fa' ? 'حذف تاپیک' : 'Delete topic'}
                                        className="p-1 text-rose-500 hover:bg-rose-500/10 rounded-full cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedTopics((prev) => ({
                                          ...prev,
                                          [topic.id]: !isExpanded,
                                        }))
                                      }
                                      className="inline-flex items-center gap-1 min-h-[28px] px-2.5 rounded-full bg-white/75 text-[11px] font-bold text-[#C8537A] cursor-pointer"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      <span className="tabular-nums">{formatNumber(topic.replyCount, language)}</span>
                                      {isExpanded ? (
                                        <ChevronUp className="w-3 h-3" />
                                      ) : (
                                        <ChevronDown className="w-3 h-3" />
                                      )}
                                    </button>
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <h4 className="text-xs sm:text-sm font-extrabold">{topic.title}</h4>
                                  <p className="text-xs text-[var(--text-muted)] leading-relaxed whitespace-pre-line">
                                    {topic.body}
                                  </p>
                                </div>

                                {/* Other tagged products on this topic */}
                                {topic.taggedProducts &&
                                  topic.taggedProducts.some((tp) => tp.id !== selectedProduct.id) && (
                                    <div className="flex flex-wrap gap-1.5">
                                      {topic.taggedProducts
                                        .filter((tp) => tp.id !== selectedProduct.id)
                                        .map((tp) => (
                                          <button
                                            key={tp.id}
                                            type="button"
                                            onClick={() => openProductModal(tp.id)}
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 border border-[#E27396]/25 text-[10px] font-bold text-[#B83D68] hover:border-[#E27396]/60 cursor-pointer"
                                          >
                                            <img
                                              src={tp.imageUrl}
                                              alt={tp.nameEn}
                                              className="w-4 h-4 rounded-full object-cover"
                                            />
                                            <span className="max-w-[140px] truncate">
                                              {language === 'fa' ? tp.nameFa : tp.nameEn}
                                            </span>
                                          </button>
                                        ))}
                                    </div>
                                  )}

                                {/* Vote & Interaction row */}
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={voteTopicMutation.isPending}
                                      onClick={() =>
                                        handleActionRequiresAuth(() =>
                                          voteTopicMutation.mutate({ topicId: topic.id, vote: 1 })
                                        )
                                      }
                                      className={`inline-flex items-center gap-1 min-h-[28px] px-2.5 rounded-full text-[11px] font-bold cursor-pointer ${
                                        topic.userVote === 1
                                          ? 'bg-emerald-500/18 text-emerald-700 border border-emerald-400/40'
                                          : 'bg-white/75 text-[var(--text-muted)]'
                                      }`}
                                    >
                                      <ThumbsUp className="w-3 h-3" />
                                      <span className="tabular-nums">{formatNumber(topic.likeCount, language)}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={voteTopicMutation.isPending}
                                      onClick={() =>
                                        handleActionRequiresAuth(() =>
                                          voteTopicMutation.mutate({ topicId: topic.id, vote: -1 })
                                        )
                                      }
                                      className={`inline-flex items-center gap-1 min-h-[28px] px-2.5 rounded-full text-[11px] font-bold cursor-pointer ${
                                        topic.userVote === -1
                                          ? 'bg-rose-500/18 text-rose-700 border border-rose-400/40'
                                          : 'bg-white/75 text-[var(--text-muted)]'
                                      }`}
                                    >
                                      <ThumbsDown className="w-3 h-3" />
                                      <span className="tabular-nums">{formatNumber(topic.dislikeCount, language)}</span>
                                    </button>
                                  </div>
                                  {topic.interactionScore > 0 && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#C8537A] tabular-nums">
                                      <Flame className="w-3 h-3" />
                                      {formatNumber(topic.interactionScore, language)}{' '}
                                      {language === 'fa' ? 'تعامل' : 'interactions'}
                                    </span>
                                  )}
                                </div>

                                {/* Replies + Quick Reply Form */}
                                {isExpanded && (
                                  <div className="pt-2.5 border-t border-[var(--border-hairline)] space-y-2">
                                    {topic.replies.map((reply) => {
                                      const canDeleteReply =
                                        reply.isMine || dbUser?.role === 'admin';
                                      return (
                                        <div
                                          key={reply.id}
                                          className="rounded-xl bg-white/70 px-3 py-2 space-y-1"
                                        >
                                          <div className="flex items-center justify-between gap-2 text-[10px]">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <UserAvatar
                                                avatarUrl={reply.authorAvatarUrl}
                                                settings={reply.authorAvatarSettings}
                                                alt={reply.authorName}
                                                size="xs"
                                                verifiedBadge={reply.verifiedBuyer}
                                              />
                                              <span className="font-extrabold text-[var(--text-primary)]">
                                                {reply.authorName}
                                              </span>
                                              {reply.verifiedBuyer && (
                                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 font-bold">
                                                  <BadgeCheck className="w-2.5 h-2.5" />
                                                  <span>
                                                    {language === 'fa' ? 'خریدار واقعی' : 'Verified Buyer'}
                                                  </span>
                                                </span>
                                              )}
                                              <span className="text-[var(--text-muted)]">
                                                · {formatDateLocalized(reply.createdAt, language)}
                                              </span>
                                            </div>
                                            {canDeleteReply && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  deleteReplyMutation.mutate({
                                                    topicId: topic.id,
                                                    replyId: reply.id,
                                                  })
                                                }
                                                aria-label={language === 'fa' ? 'حذف پاسخ' : 'Delete reply'}
                                                className="text-rose-500 cursor-pointer"
                                              >
                                                <Trash2 className="w-3 h-3" />
                                              </button>
                                            )}
                                          </div>
                                          <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                                            {reply.body}
                                          </p>
                                          {reply.taggedProducts &&
                                            reply.taggedProducts.some((rp) => rp.id !== selectedProduct.id) && (
                                              <div className="flex flex-wrap gap-1 pt-0.5">
                                                {reply.taggedProducts
                                                  .filter((rp) => rp.id !== selectedProduct.id)
                                                  .map((rp) => (
                                                    <button
                                                      key={rp.id}
                                                      type="button"
                                                      onClick={() => openProductModal(rp.id)}
                                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFF6FA] border border-[#E27396]/25 text-[10px] font-bold text-[#B83D68] cursor-pointer"
                                                    >
                                                      <img
                                                        src={rp.imageUrl}
                                                        alt={rp.nameEn}
                                                        className="w-3.5 h-3.5 rounded-full object-cover"
                                                      />
                                                      <span className="max-w-[120px] truncate">
                                                        {language === 'fa' ? rp.nameFa : rp.nameEn}
                                                      </span>
                                                    </button>
                                                  ))}
                                              </div>
                                            )}
                                        </div>
                                      );
                                    })}

                                    <form
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        handleActionRequiresAuth(() => {
                                          if (
                                            draft.trim().length < 2 ||
                                            createProductReplyMutation.isPending
                                          ) {
                                            return;
                                          }
                                          createProductReplyMutation.mutate({
                                            topicId: topic.id,
                                            body: draft,
                                          });
                                        });
                                      }}
                                      className="flex items-center gap-2 pt-0.5"
                                    >
                                      <input
                                        value={draft}
                                        onChange={(e) =>
                                          setReplyDrafts((prev) => ({
                                            ...prev,
                                            [topic.id]: e.target.value,
                                          }))
                                        }
                                        placeholder={
                                          language === 'fa'
                                            ? 'پاسخ خود را درباره این محصول بنویسید…'
                                            : 'Write an answer or reply…'
                                        }
                                        className="flex-1 rounded-full bg-white/80 border border-black/[0.06] px-3.5 py-1.5 text-xs focus:outline-none focus:border-[#E27396]/55"
                                      />
                                      <button
                                        type="submit"
                                        disabled={
                                          createProductReplyMutation.isPending ||
                                          draft.trim().length < 2
                                        }
                                        className="min-h-[32px] px-3.5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-[11px] font-bold disabled:opacity-40 cursor-pointer shrink-0"
                                      >
                                        {language === 'fa' ? 'پاسخ' : 'Reply'}
                                      </button>
                                    </form>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* ============================================================
                        2) VERIFIED REAL-BUYER REVIEWS & STAR RATINGS
                    ============================================================ */}
                    <div className="pt-4 border-t border-[var(--border-hairline)] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-emerald-500/12 text-emerald-700 flex items-center justify-center shrink-0">
                            <ShieldCheck className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-extrabold">
                              {language === 'fa'
                                ? 'نظرات و امتیازدهی خریداران واقعی تایید شده'
                                : 'Verified Buyer Ratings & Reviews'}
                            </h3>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {language === 'fa'
                                ? 'برچسب خریدار واقعی بر اساس سفارش پرداخت‌شده تایید می‌شود'
                                : 'Verified Buyer badge is strictly matched against paid orders'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Star Rating Summary & Verified Buyer Metrics */}
                      {reviewsData && (
                        <div className="rounded-2xl glass-sub border border-[#E27396]/20 p-4 grid sm:grid-cols-[auto_1fr] gap-4 items-center">
                          <div className="text-center sm:text-start sm:pe-4 sm:border-e border-[var(--border-hairline)] space-y-1">
                            <p className="text-3xl font-extrabold text-[#B83D68] tabular-nums leading-none">
                              {reviewsData.averageRating
                                ? formatNumber(reviewsData.averageRating, language)
                                : language === 'fa'
                                ? '۵'
                                : '5.0'}
                            </p>
                            <div className="flex items-center justify-center sm:justify-start gap-0.5">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3.5 h-3.5 ${
                                    s <= Math.round(reviewsData.averageRating || 0)
                                      ? 'fill-[#E27396] text-[#E27396]'
                                      : 'text-[#D6B0C2]'
                                  }`}
                                />
                              ))}
                            </div>
                            <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                              {formatNumber(reviewsData.totalCount, language)}{' '}
                              {language === 'fa' ? 'دیدگاه' : 'reviews'}
                            </p>
                            {reviewsData.verifiedCount > 0 && (
                              <p className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 text-[10px] font-bold tabular-nums">
                                <BadgeCheck className="w-3 h-3" />
                                {language === 'fa'
                                  ? `${formatNumber(reviewsData.verifiedCount, language)} خریدار تایید شده (★ ${formatNumber(
                                      reviewsData.verifiedAverageRating ?? reviewsData.averageRating ?? 5,
                                      language
                                    )})`
                                  : `${reviewsData.verifiedCount} verified (★ ${
                                      reviewsData.verifiedAverageRating ?? reviewsData.averageRating
                                    })`}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            {[5, 4, 3, 2, 1].map((star) => {
                              const countForStar =
                                reviewsData.ratingBreakdown?.[String(star)] ?? 0;
                              const pct =
                                reviewsData.totalCount > 0
                                  ? Math.round((countForStar / reviewsData.totalCount) * 100)
                                  : 0;
                              return (
                                <div key={star} className="flex items-center gap-2 text-[11px] tabular-nums">
                                  <span className="w-7 font-bold text-[#B83D68] flex items-center gap-0.5">
                                    {formatNumber(star, language)}
                                    <Star className="w-2.5 h-2.5 fill-[#E27396] text-[#E27396]" />
                                  </span>
                                  <div className="flex-1 h-2 rounded-full bg-black/[0.06] overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] transition-all duration-300"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                  <span className="w-8 text-end text-[var(--text-muted)]">
                                    {formatNumber(countForStar, language)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Review Filter Tabs: All vs Verified Real Buyers */}
                      {reviewsData && reviewsData.totalCount > 0 && (
                        <div className="inline-flex items-center gap-1 p-1 rounded-full glass-sub">
                          <button
                            type="button"
                            onClick={() => setReviewFilter('all')}
                            className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer tabular-nums ${
                              reviewFilter === 'all'
                                ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {language === 'fa'
                              ? `همه نظرات (${formatNumber(reviewsData.totalCount, language)})`
                              : `All Reviews (${reviewsData.totalCount})`}
                          </button>
                          <button
                            type="button"
                            onClick={() => setReviewFilter('verified')}
                            className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer tabular-nums ${
                              reviewFilter === 'verified'
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'text-emerald-700'
                            }`}
                          >
                            <BadgeCheck className="w-3.5 h-3.5" />
                            <span>
                              {language === 'fa'
                                ? `خریداران واقعی تایید شده (${formatNumber(
                                    reviewsData.verifiedCount,
                                    language
                                  )})`
                                : `Verified Buyers (${reviewsData.verifiedCount})`}
                            </span>
                          </button>
                        </div>
                      )}

                      {/* Write Review & Star Rating Form */}
                      {isAuthenticated ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!reviewComment.trim() || createReviewMutation.isPending) return;
                            createReviewMutation.mutate();
                          }}
                          className="rounded-2xl glass-sub border border-white/60 p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold">
                              {language === 'fa'
                                ? 'امتیازدهی و ثبت دیدگاه درباره این محصول'
                                : 'Rate & Share Your Review'}
                            </span>
                            <div className="flex items-center gap-1" role="group" aria-label="Rating">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() => setReviewRating(star)}
                                  aria-label={`${star} stars`}
                                  className="p-1 cursor-pointer transition-transform active:scale-90"
                                >
                                  <Star
                                    className={`w-4 h-4 ${
                                      star <= reviewRating
                                        ? 'fill-[#E27396] text-[#E27396]'
                                        : 'text-[#D6B0C2]'
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>
                          </div>

                          <div
                            className={`rounded-xl px-3 py-2 text-[11px] font-semibold flex items-center gap-1.5 ${
                              reviewsData?.viewerHasPurchased
                                ? 'bg-emerald-500/12 text-emerald-700'
                                : 'bg-white/65 text-[var(--text-muted)]'
                            }`}
                          >
                            <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {reviewsData?.viewerHasPurchased
                                ? language === 'fa'
                                  ? 'شما خریدار تایید شده این محصول هستید — دیدگاه شما با نشان «خریدار واقعی تایید شده» ثبت می‌شود.'
                                  : 'You are a verified buyer — your review will carry the Verified Real Buyer badge.'
                                : language === 'fa'
                                ? 'پس از ثبت و پرداخت سفارش این محصول، نشان «خریدار واقعی تایید شده» کنار نظرات شما نمایش داده می‌شود.'
                                : 'The Verified Real Buyer badge automatically appears on reviews after purchasing this product.'}
                            </span>
                          </div>

                          <textarea
                            rows={2}
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder={
                              language === 'fa'
                                ? 'تجربه خود از بافت، جذب یا تاثیر این محصول روی پوست یا مو را بنویسید…'
                                : 'Share how this formula felt on your skin or hair…'
                            }
                            className="w-full rounded-2xl bg-white/80 border border-black/[0.06] px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:border-[#E27396]/55"
                          />

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={
                                createReviewMutation.isPending || reviewComment.trim().length < 3
                              }
                              className="inline-flex items-center gap-1.5 min-h-[38px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-sm shadow-[#E27396]/25 disabled:opacity-40 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>
                                {createReviewMutation.isPending
                                  ? t.common.loading
                                  : language === 'fa'
                                  ? 'ارسال نظر و امتیاز'
                                  : 'Post Review'}
                              </span>
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="rounded-2xl glass-sub p-4 flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs text-[var(--text-muted)]">
                            {language === 'fa'
                              ? 'برای ثبت امتیاز و نظر درباره این محصول وارد حساب خود شوید.'
                              : 'Sign in to rate and review this product.'}
                          </p>
                          <button
                            type="button"
                            onClick={() => setAuthPromptOpen(true)}
                            className="min-h-[36px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer"
                          >
                            {language === 'fa' ? 'ورود به حساب' : 'Sign In'}
                          </button>
                        </div>
                      )}

                      {/* Reviews Feed */}
                      {reviewsLoading ? (
                        <div className="space-y-2.5">
                          {[1, 2].map((n) => (
                            <div key={n} className="h-20 rounded-2xl glass-sub animate-pulse" />
                          ))}
                        </div>
                      ) : filteredReviews.length > 0 ? (
                        <div className="space-y-2.5">
                          {filteredReviews.map((rev) => {
                            const canDelete =
                              Boolean(dbUser) &&
                              (rev.userId === dbUser!.id || dbUser!.role === 'admin');
                            const skinTypeLabel =
                              rev.skinTypeSnapshot &&
                              filterConfig.skinTypeOptions.find((s) => s.id === rev.skinTypeSnapshot);
                            return (
                              <div
                                key={rev.id}
                                className={`rounded-2xl glass-sub p-3.5 space-y-2 border ${
                                  rev.verifiedBuyer
                                    ? 'border-emerald-500/30 bg-emerald-500/[0.03]'
                                    : 'border-white/50'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <UserAvatar
                                      avatarUrl={rev.authorAvatarUrl}
                                      settings={rev.authorAvatarSettings}
                                      alt={rev.authorName}
                                      size="sm"
                                      verifiedBadge={rev.verifiedBuyer}
                                    />
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-xs font-extrabold truncate">
                                          {rev.authorName}
                                        </span>
                                        {rev.verifiedBuyer && (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 text-[10px] font-bold">
                                            <ShieldCheck className="w-3 h-3 shrink-0" />
                                            <span>
                                              {language === 'fa'
                                                ? 'خریدار واقعی تایید شده'
                                                : 'Verified Real Buyer'}
                                            </span>
                                          </span>
                                        )}
                                        {skinTypeLabel && (
                                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E27396]/12 text-[#C8537A]">
                                            {language === 'fa'
                                              ? `پوست ${skinTypeLabel.labelFa}`
                                              : `${skinTypeLabel.labelEn} skin`}
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[10px] text-[var(--text-muted)]">
                                        {formatDateLocalized(rev.createdAt, language)}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <div className="flex items-center gap-0.5">
                                      {[1, 2, 3, 4, 5].map((s) => (
                                        <Star
                                          key={s}
                                          className={`w-3 h-3 ${
                                            s <= rev.rating
                                              ? 'fill-[#E27396] text-[#E27396]'
                                              : 'text-[#D6B0C2]'
                                          }`}
                                        />
                                      ))}
                                    </div>
                                    {canDelete && (
                                      <button
                                        type="button"
                                        onClick={() => deleteReviewMutation.mutate(rev.id)}
                                        aria-label={language === 'fa' ? 'حذف نظر' : 'Delete review'}
                                        className="p-1 text-rose-500 hover:bg-rose-500/10 rounded-full cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
                                  {rev.comment}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--text-muted)] py-2">
                          {reviewFilter === 'verified'
                            ? language === 'fa'
                              ? 'هنوز دیدگاهی از خریداران تایید شده ثبت نشده است.'
                              : 'No verified-buyer reviews yet.'
                            : language === 'fa'
                            ? 'هنوز دیدگاهی ثبت نشده است. اولین نفری باشید که تجربه خود را می‌نویسد.'
                            : 'No reviews yet — be the first to share your thoughts.'}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Inline Auth Prompt inside Modal so signing in keeps user right on this product */}
      {authPromptOpen && !isAuthenticated && (
        <div
          onClick={() => setAuthPromptOpen(false)}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 touch-none overscroll-none"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md relative">
            <button
              type="button"
              onClick={() => setAuthPromptOpen(false)}
              className="absolute top-4 end-4 z-10 w-8 h-8 rounded-full glass-sub flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <AuthGateCard compact />
          </div>
        </div>
      )}

      <ImageLightboxModal
        isOpen={Boolean(lightboxImage)}
        imageUrl={lightboxImage?.url || ''}
        title={lightboxImage?.title || ''}
        subtitle={lightboxImage?.subtitle}
        onClose={() => setLightboxImage(null)}
      />
    </>
  );
};
