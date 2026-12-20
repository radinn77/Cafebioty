import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Brain,
  Camera,
  CheckCircle2,
  Droplets,
  Plus,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { apiFetch } from '../lib/api';
import { formatMoney, formatNumber } from '../i18n/translations';
import { AuthGateCard, PWAInstallButton } from '../components/Layout';
import { CurvedGlassProductDeck, ShowcaseProductItem } from '../components/CurvedGlassProductDeck';
import { NextRoutineAlarmCard } from '../components/NextRoutineAlarmCard';
import { LiveCartControl } from '../components/LiveCartControl';
import { ProductBlurBackdrop } from '../components/ProductBlurBackdrop';
import { SkinTrackingCaptureModal } from '../components/SkinTrackingCaptureModal';
import { SKIN_TRACKING_COPY } from '../lib/skinTrackingSchedule';
import type { SkinTrackingStatusResponse } from '../lib/skinTrackingApi';
import { applyProductDiscount } from '../lib/pricing';
import { CountryFlag } from '../lib/countries';

interface ActiveRoutineRes {
  routine: { id: number; titleEn: string; titleFa: string; tier: string } | null;
  steps: Array<{
    id: number;
    period: string;
    productId: number;
    product: ShowcaseProductItem;
  }>;
}

interface SkinGapItem {
  id: string;
  titleEn: string;
  titleFa: string;
  detailEn: string;
  detailFa: string;
  targetCategory: string;
  icon: 'sun' | 'droplet' | 'shield' | 'alert';
}

interface TailoredPick {
  product: ShowcaseProductItem;
  reasonEn: string;
  reasonFa: string;
  score: number;
}

interface HomeAiInsightsResponse {
  aiConnected: boolean;
  headlineEn: string;
  headlineFa: string;
  gaps: Array<{
    id: string;
    titleEn: string;
    titleFa: string;
    detailEn: string;
    detailFa: string;
    targetCategory: string;
    icon: 'sun' | 'droplet' | 'shield' | 'alert';
  }>;
  recommendations: Array<{
    productId: number;
    reasonEn: string;
    reasonFa: string;
  }>;
}

interface ScienceRecord {
  id: number;
  slug: string;
  nameEn: string;
  nameFa: string;
  category: string;
  evidenceLevel: string;
  knownConcentrations: string;
  safetyNotesEn: string;
  safetyNotesFa: string;
  pregnancySafe: boolean;
  references: Array<{ source: string; title: string; year: number; url?: string }>;
  lastVerifiedDate: string;
}

const CONCERN_LABELS: Record<string, { en: string; fa: string }> = {
  dryness: { en: 'dehydration & tightness', fa: 'کم‌آبی و خشکی پوست' },
  redness: { en: 'visible redness', fa: 'قرمزی و التهاب سطحی' },
  acne: { en: 'blemishes & congestion', fa: 'جوش و منافذ بسته' },
  dark_spots: { en: 'dark spots & uneven tone', fa: 'لک‌های تیره و ناهماهنگی رنگ' },
  pores: { en: 'visible pores & excess sebum', fa: 'منافذ باز و چربی اضافی' },
  texture: { en: 'uneven surface texture', fa: 'زبری و بافت ناهموار پوست' },
  uneven_tone: { en: 'dullness & uneven tone', fa: 'کدری و ناهماهنگی تناژ پوست' },
  post_acne_marks: { en: 'post-blemish marks', fa: 'جای جوش و لک پس از التهاب' },
  sensitivity: { en: 'barrier sensitivity', fa: 'حساسیت و ضعف سد دفاعی' },
  hair_thinning: { en: 'hair thinning & root density', fa: 'ریزش و کاهش تراکم ریشه مو' },
  scalp_oiliness: { en: 'scalp excess sebum', fa: 'چربی و سنگینی کف سر' },
  scalp_dryness: { en: 'scalp dryness & flaking', fa: 'خشکی و حساسیت کف سر' },
  hair_damage: { en: 'hair shaft breakage & frizz', fa: 'خشکی، آسیب‌دیدگی و موخوره ساقه مو' },
};

export const HomePage: React.FC = () => {
  const {
    language,
    currency,
    isAuthenticated,
    authUid,
    skinProfile,
    showToast,
    openProductModal,
  } = useApp();
  const queryClient = useQueryClient();

  const [tipsModalOpen, setTipsModalOpen] = useState(false);
  const [scienceModalOpen, setScienceModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [trackingModalOpen, setTrackingModalOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  const { data: products = [] } = useQuery<ShowcaseProductItem[]>({
    queryKey: ['products'],
    queryFn: () => apiFetch<ShowcaseProductItem[]>('/api/products'),
  });

  const { data: science = [], isLoading: scienceLoading } = useQuery<ScienceRecord[]>({
    queryKey: ['science'],
    queryFn: () => apiFetch<ScienceRecord[]>('/api/science'),
    enabled: scienceModalOpen,
  });

  const { data: routineData } = useQuery<ActiveRoutineRes>({
    queryKey: ['active-routine', authUid],
    queryFn: () => apiFetch<ActiveRoutineRes>('/api/routines/active'),
    enabled: Boolean(isAuthenticated),
  });

  const { data: aiInsights, isFetching: aiLoading } = useQuery<HomeAiInsightsResponse>({
    queryKey: ['home-ai-insights', authUid],
    queryFn: () => apiFetch<HomeAiInsightsResponse>('/api/ai/home-insights'),
    enabled: Boolean(isAuthenticated && products.length > 0),
    staleTime: 60_000,
  });

  const { data: skinTrackingStatus } = useQuery<SkinTrackingStatusResponse>({
    queryKey: ['skin-tracking-status', authUid],
    queryFn: () => apiFetch<SkinTrackingStatusResponse>('/api/skin-tracking/status'),
    enabled: Boolean(isAuthenticated),
    staleTime: 60_000,
  });

  const addToRoutine = useMutation({
    mutationFn: (productId: number) =>
      apiFetch<{ alreadyExists?: boolean }>('/api/routines/add-product', {
        method: 'POST',
        body: JSON.stringify({ productId, period: 'evening' }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['active-routine'] });
      queryClient.invalidateQueries({ queryKey: ['home-ai-insights'] });
      showToast(
        res.alreadyExists
          ? language === 'fa'
            ? 'این محصول در روتین فعال شما وجود دارد'
            : 'Already in your active routine'
          : language === 'fa'
          ? 'به روتین فعال شما اضافه شد'
          : 'Added to your active routine'
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const handleAuthAction = (fn: () => void) => {
    if (!isAuthenticated) {
      setAuthModalOpen(true);
      return;
    }
    fn();
  };

  // Merge live Gemini holistic AI insights with deterministic skin+hair safety fallback
  const { skinGaps, tailoredPicks, activeCategoriesCount, aiHeadline } = useMemo(() => {
    const activeSteps = routineData?.steps || [];
    const activeProductIds = new Set(activeSteps.map((s) => s.product?.id ?? s.productId));
    const activeCategories = new Set(activeSteps.map((s) => s.product?.category).filter(Boolean));
    const productMap = new Map(products.map((p) => [p.id, p]));

    const hasHairInRoutine = activeSteps.some((s) =>
      ['hair_shampoos', 'hair_serums', 'hair_masks', 'scalp_care'].includes(s.product?.category)
    );

    const fallbackGaps: SkinGapItem[] = [];

    if (
      !activeCategories.has('sunscreens') ||
      skinProfile?.sunscreenHabit === 'rarely' ||
      skinProfile?.sunscreenHabit === 'never'
    ) {
      fallbackGaps.push({
        id: 'gap-spf',
        titleEn: 'Daily UV & Pigment Shield Gap',
        titleFa: 'کمبود محافظت روزانه در برابر UV و لک',
        detailEn:
          activeSteps.length > 0
            ? 'Your active routine lacks a broad-spectrum SPF 50+ morning shield.'
            : 'Daily mineral SPF protects collagen and prevents dark spots from deepening.',
        detailFa:
          activeSteps.length > 0
            ? 'در روتین فعال فعلی شما ضدآفتاب مینرال طیف‌گسترده برای محافظت صبح ثبت نشده است.'
            : 'نبود ضدآفتاب روزانه باعث تشدید لک، قرمزی و تضعیف نتیجه سایر سرم‌ها می‌شود.',
        targetCategory: 'sunscreens',
        icon: 'sun',
      });
    }

    if (
      !activeCategories.has('moisturizers') ||
      skinProfile?.concerns.includes('dryness') ||
      skinProfile?.sensitivityLevel === 'high'
    ) {
      fallbackGaps.push({
        id: 'gap-barrier',
        titleEn: 'Ceramide Lipid & Moisture Deficit',
        titleFa: 'نیاز به ترمیم سد دفاعی و رطوبت‌رسانی عمقی',
        detailEn:
          skinProfile?.sensitivityLevel === 'high'
            ? 'High sensitivity cues benefit from ceramide 3:1:1 + panthenol reinforcement.'
            : 'Your routine can be strengthened with a barrier-sealing ceramide moisturizer.',
        detailFa:
          skinProfile?.sensitivityLevel === 'high'
            ? 'پوست حساس شما برای کاهش تحریک‌پذیری به کمپلکس سرامید و پانتنول نیاز دارد.'
            : 'برای جلوگیری از تبخیر رطوبت شبانه، تقویت سد لیپیدی پوست با سرامید توصیه می‌شود.',
        targetCategory: 'moisturizers',
        icon: 'shield',
      });
    }

    if (!hasHairInRoutine) {
      fallbackGaps.push({
        id: 'gap-hair',
        titleEn: 'Scalp Microbiome & Hair Density Care',
        titleFa: 'تقویت ریشه مو و تعادل سلامت کف سر',
        detailEn:
          'Complementing facial skincare with peptide scalp care keeps hair follicles resilient and balanced.',
        detailFa:
          'در کنار مراقبت صورت، تقویت ریشه مو و تغذیه کراتین ساقه مو باعث حفظ تراکم و درخشندگی مو می‌شود.',
        targetCategory: 'hair_serums',
        icon: 'droplet',
      });
    }

    if (!activeCategories.has('serums') && !activeCategories.has('toners') && fallbackGaps.length < 4) {
      fallbackGaps.push({
        id: 'gap-hydration',
        titleEn: 'Targeted Hydration & Pore Balance Need',
        titleFa: 'کمبود آبرسانی لایه‌ای و تنظیم منافذ',
        detailEn:
          'Adding a balanced niacinamide or panthenol essence optimizes hydration retention.',
        detailFa:
          'اضافه کردن سرم یا تونر آبرسان متعادل، شفافیت و تعادل چربی و آب پوست را بهبود می‌دهد.',
        targetCategory: 'serums',
        icon: 'droplet',
      });
    }

    const aiGaps = aiInsights?.gaps && aiInsights.gaps.length > 0 ? aiInsights.gaps : fallbackGaps;

    const safetyFlags = new Set<string>();
    if (skinProfile?.isPregnant) safetyFlags.add('pregnancy');
    if (skinProfile?.isBreastfeeding) safetyFlags.add('breastfeeding');
    if (skinProfile?.sensitivityLevel === 'high') safetyFlags.add('high_sensitivity');

    let picks: TailoredPick[] = [];
    if (aiInsights?.recommendations && aiInsights.recommendations.length > 0) {
      picks = aiInsights.recommendations
        .map((rec, idx) => {
          const prod = productMap.get(rec.productId);
          if (!prod || !prod.isAvailable) return null;
          return {
            product: prod,
            reasonEn: rec.reasonEn,
            reasonFa: rec.reasonFa,
            score: 100 - idx,
          };
        })
        .filter((x): x is TailoredPick => Boolean(x));
    }

    if (picks.length < 4) {
      const existingPickIds = new Set(picks.map((p) => p.product.id));
      const gapCategories = new Set(aiGaps.map((g) => g.targetCategory));

      const extraPicks = products
        .filter((p) => {
          if (!p.isAvailable || activeProductIds.has(p.id) || existingPickIds.has(p.id)) return false;
          const flags = p.contraindicatedFlags || [];
          return !flags.some((f) => safetyFlags.has(f));
        })
        .map<TailoredPick>((p) => {
          let score = 0;
          let reasonEn = 'Clinically balanced formulation complementing your daily skin & hair care.';
          let reasonFa = 'فرمولاسیون ایمن و متعادل برای تکمیل مراقبت پوست و موی شما.';

          if (gapCategories.has(p.category) && !activeCategories.has(p.category)) {
            score += 50;
            reasonEn =
              activeSteps.length > 0
                ? `Fills the missing ${p.category.replace('_', ' ')} step in your active routine.`
                : `Covers a core ${p.category.replace('_', ' ')} need.`;
            reasonFa =
              activeSteps.length > 0
                ? 'جای خالی این مرحله را در روتین فعال فعلی شما تکمیل می‌کند.'
                : 'پاسخ‌گوی مستقیم یکی از نیازهای کلیدی پوست و موی شماست.';
          }

          const matchedConcerns = (p.intendedConcerns || []).filter((c) =>
            skinProfile?.concerns.includes(c)
          );
          if (matchedConcerns.length > 0) {
            score += matchedConcerns.length * 25;
            const firstConcern = CONCERN_LABELS[matchedConcerns[0]];
            if (firstConcern) {
              reasonEn = `Targets your noted ${firstConcern.en} safely alongside your routine.`;
              reasonFa = `متناسب با هدف‌گذاری «${firstConcern.fa}» بدون تداخل با روتین فعال شما.`;
            }
          }

          if (skinProfile && (p.skinSuitability || []).includes(skinProfile.skinType)) {
            score += 18;
          }

          if (p.category.startsWith('hair_') && !hasHairInRoutine) {
            score += 22;
          }

          return { product: p, reasonEn, reasonFa, score };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 4 - picks.length);

      picks = [...picks, ...extraPicks];
    }

    return {
      skinGaps: aiGaps.slice(0, 4),
      tailoredPicks: picks.slice(0, 4),
      activeCategoriesCount: activeSteps.length,
      aiHeadline:
        language === 'fa'
          ? aiInsights?.headlineFa ||
            (routineData?.routine
              ? `تحلیل‌شده بر اساس روتین «${routineData.routine.titleFa}»، پروفایل و مشاهدات تصویری شما.`
              : 'تحلیل هوشمند نیازهای پوست و مو بر اساس علم سد دفاعی و ارزیابی شخصی.')
          : aiInsights?.headlineEn ||
            (routineData?.routine
              ? `Analyzed against your active "${routineData.routine.titleEn}" schedule and AI profile.`
              : 'AI-backed skin barrier & hair wellness gap overview tailored to your profile.'),
    };
  }, [aiInsights, language, products, routineData, skinProfile]);

  const renderGapIcon = (icon: SkinGapItem['icon']) => {
    switch (icon) {
      case 'sun':
        return <Sun className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />;
      case 'shield':
        return <ShieldCheck className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />;
      case 'alert':
        return <AlertCircle className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />;
      default:
        return <Droplets className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* SECTION 1: First Showcase — Curved Frosted-Glass Product Deck (Skin + Hair Care) */}
      <CurvedGlassProductDeck products={products} />

      {/* SECTION 2: Strictly Minimal Next Routine Name & Live Countdown Timer */}
      <NextRoutineAlarmCard variant="timer-only" />

      {/* SECTION 2.5: Weekly Skin Tracking Card (exact 7-day prompt or quick Changes bar) */}
      {isAuthenticated && skinTrackingStatus?.schedule?.showHomeCard && (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          aria-label={SKIN_TRACKING_COPY.homeCardTitle}
          className="rounded-3xl home-seamless-panel border !border-[#E27396]/35 dark:!border-[#E88AA8]/28 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_12px_32px_rgba(226,115,150,0.12)]"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#DF6B92] to-[#EE8FAD] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Camera className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
                {SKIN_TRACKING_COPY.homeCardTitle}
              </h2>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {SKIN_TRACKING_COPY.homeCardBody}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(skinTrackingStatus.checkins?.length ?? 0) > 0 && (
              <Link
                to="/changes"
                className="min-h-[42px] px-4 rounded-full home-seamless-sub text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{language === 'fa' ? 'صفحه تغییرات' : 'Changes'}</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setTrackingModalOpen(true)}
              className="min-h-[42px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md shadow-[#E27396]/25 active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              <span>{SKIN_TRACKING_COPY.homeCardButton}</span>
            </button>
          </div>
        </motion.section>
      )}

      {isAuthenticated &&
        skinTrackingStatus &&
        !skinTrackingStatus.schedule.showHomeCard &&
        skinTrackingStatus.checkins.length > 0 && (
          <div className="rounded-3xl home-seamless-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#E27396]/14 text-[#C8537A] dark:text-[#F2A0BA] flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold truncate">
                  {language === 'fa' ? 'پیگیری هفتگی تغییرات پوست' : 'Weekly Skin Progress'}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] tabular-nums truncate">
                  {language === 'fa'
                    ? `آخرین امتیاز: ${formatNumber(skinTrackingStatus.checkins[skinTrackingStatus.checkins.length - 1].overallScoreAfter, 'fa')} از ۱۰۰ · پیگیری بعدی تا ${formatNumber(skinTrackingStatus.schedule.daysUntilNext, 'fa')} روز دیگر`
                    : `Latest score: ${skinTrackingStatus.checkins[skinTrackingStatus.checkins.length - 1].overallScoreAfter}/100 · Next check-in in ${skinTrackingStatus.schedule.daysUntilNext}d`}
                </p>
              </div>
            </div>
            <Link
              to="/changes"
              className="min-h-[36px] px-4 rounded-full home-seamless-sub text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{language === 'fa' ? 'مشاهده تغییرات' : 'View Changes'}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </Link>
          </div>
        )}

      {/* SECTION 3: Deep-Learning AI Skin & Hair Gap Diagnosis + Tailored Recommendations */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        aria-label={
          language === 'fa'
            ? 'تحلیل هوشمند کمبودهای پوست و مو و پیشنهادهای ویژه'
            : 'AI Skin & Hair Gaps and Recommendations'
        }
        className="grid lg:grid-cols-12 gap-5 items-start"
      >
        {/* Left: AI Skin & Hair Needs Analysis (5 cols) */}
        <div className="lg:col-span-5 min-w-0 rounded-3xl home-seamless-panel p-4 sm:p-5 space-y-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA]">
                <Brain className="w-4 h-4 shrink-0" />
                {aiInsights?.aiConnected
                  ? language === 'fa'
                    ? 'متصل به هوش مصنوعی تحلیل‌گر پوست و مو'
                    : 'Connected to AI Deep Analysis'
                  : language === 'fa'
                  ? 'تحلیل هوشمند وضعیت پوست و مو'
                  : 'Skin, Hair & Routine Gap Check'}
              </span>
              {activeCategoriesCount > 0 && (
                <span className="text-[11px] font-bold text-[var(--text-muted)] tabular-nums shrink-0">
                  {formatNumber(activeCategoriesCount, language)}{' '}
                  {language === 'fa' ? 'گام فعال' : 'active'}
                </span>
              )}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-balance">
              {language === 'fa' ? 'کمبودها و نیازهای فعلی شما' : 'What Your Skin & Hair Need Now'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {aiLoading
                ? language === 'fa'
                  ? 'در حال همگام‌سازی تحلیل هوش مصنوعی با تصاویر و روتین شما…'
                  : 'Syncing deep-learning skin & hair analysis with your profile…'
                : aiHeadline}
            </p>
          </div>

          <div className="space-y-2">
            {skinGaps.map((gap) => (
              <div
                key={gap.id}
                className="rounded-2xl home-seamless-sub p-3 flex items-start gap-2.5"
              >
                <div className="w-8 h-8 rounded-full bg-[#E27396]/14 dark:bg-[#E88AA8]/16 flex items-center justify-center shrink-0 mt-0.5">
                  {renderGapIcon(gap.icon)}
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">
                    {language === 'fa' ? gap.titleFa : gap.titleEn}
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                    {language === 'fa' ? gap.detailFa : gap.detailEn}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <Link
            to="/ai-skin"
            className="w-full min-h-[42px] px-4 py-2 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-xs font-bold inline-flex items-center justify-center gap-2 text-center shadow-md shadow-[#E27396]/20 active:scale-[0.98] transition-all"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>
              {skinProfile
                ? language === 'fa'
                  ? 'به‌روزرسانی آنالیز تصویر و پوست AI'
                  : 'Update AI Vision & Diagnosis'
                : language === 'fa'
                ? 'شروع آنالیز هوشمند پوست و مو'
                : 'Start AI Skin & Hair Diagnosis'}
            </span>
            <ArrowRight className="w-4 h-4 shrink-0 rtl:rotate-180" />
          </Link>
        </div>

        {/* Right: Special AI-Matched Recommendations (7 cols) */}
        <div className="lg:col-span-7 min-w-0 rounded-3xl home-seamless-panel p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA]">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {language === 'fa'
                    ? 'پیشنهادهای ایمن متصل به تحلیل AI و روتین فعال'
                    : 'AI-Matched & Safety-Checked for Your Routine'}
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-balance">
                {language === 'fa'
                  ? 'محصولات مکمل پوست و مو برای شما'
                  : 'Tailored Skin & Hair Picks'}
              </h2>
            </div>

            <Link
              to="/products"
              className="min-h-[38px] px-4 rounded-full home-seamless-sub text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
            >
              <span>{language === 'fa' ? 'همه محصولات' : 'All Products'}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            {tailoredPicks.map(({ product, reasonEn, reasonFa }) => {
              const pricing = applyProductDiscount(
                product.priceUsd,
                product.priceIrr,
                product.discountPercent
              );
              return (
              <div
                key={product.id}
                className="relative isolate overflow-hidden rounded-3xl product-seamless-card p-3.5 flex flex-col justify-between gap-3 transition-all min-w-0"
              >
                <ProductBlurBackdrop imageUrl={product.imageUrl} subtle />
                <div className="relative z-10 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openProductModal(product.id)}
                    className="relative w-16 h-16 rounded-2xl overflow-hidden shrink-0 cursor-pointer"
                  >
                    {!failedImages[product.id] ? (
                      <img
                        src={product.imageUrl}
                        alt={language === 'fa' ? product.nameFa : product.nameEn}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                        }
                        className="w-full h-full object-cover object-center hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center rounded-2xl bg-gradient-to-br from-[#F7D7E3]/70 to-[#EFE5EC]/70 dark:from-[#0C0C0C]/85 dark:to-black/85">
                        <Sparkles className="w-5 h-5 text-[#C8537A] dark:text-[#F2A0BA]" />
                      </div>
                    )}
                    <span className="absolute bottom-1 end-1">
                      <CountryFlag country={product.originCountry} size="xs" />
                    </span>
                  </button>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#4A2636] dark:text-[#F5D5E0]">
                      <span className="truncate">{product.brand}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#B83D68] dark:text-[#F7B3C9] font-bold shrink-0">
                        {product.category.startsWith('hair_') || product.category === 'scalp_care'
                          ? language === 'fa'
                            ? 'مراقبت مو'
                            : 'Hair Care'
                          : language === 'fa'
                          ? 'پیشنهاد AI'
                          : 'AI Pick'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openProductModal(product.id)}
                      className="block w-full text-start text-sm font-extrabold text-[#1A0F15] dark:text-white line-clamp-1 hover:text-[#B83D68] dark:hover:text-[#F7B3C9] transition-colors cursor-pointer"
                    >
                      {language === 'fa' ? product.nameFa : product.nameEn}
                    </button>
                    <p className="text-[11px] text-[#4A2636] dark:text-[#F5D5E0] leading-relaxed line-clamp-2">
                      {language === 'fa' ? reasonFa : reasonEn}
                    </p>
                  </div>
                </div>

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pt-1.5">
                  <div className="flex flex-wrap items-baseline gap-1.5 tabular-nums min-w-0">
                    <span className="text-xs sm:text-sm font-extrabold text-[#B83D68] dark:text-[#F7B3C9]">
                      {formatMoney(pricing.finalUsd, pricing.finalIrr, currency, language)}
                    </span>
                    {pricing.hasDiscount && (
                      <>
                        <span className="text-[11px] line-through text-[#5C3848] dark:text-[#E5B8CA]">
                          {formatMoney(pricing.originalUsd, pricing.originalIrr, currency, language)}
                        </span>
                        <span className="text-[10px] font-extrabold text-[#B83D68] dark:text-[#F7B3C9]">
                          -{formatNumber(pricing.discountPercent, language)}%
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ms-auto">
                    {routineData?.routine && (
                      <button
                        type="button"
                        disabled={addToRoutine.isPending}
                        onClick={() => handleAuthAction(() => addToRoutine.mutate(product.id))}
                        aria-label={language === 'fa' ? 'افزودن به روتین' : 'Add to routine'}
                        className="min-h-[34px] px-2.5 rounded-full home-seamless-panel text-[11px] font-bold inline-flex items-center gap-1 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3 text-[#C8537A] dark:text-[#F2A0BA]" />
                        <span>{language === 'fa' ? 'روتین' : 'Routine'}</span>
                      </button>
                    )}

                    <LiveCartControl
                      productId={product.id}
                      variantLabel={product.variants?.[0]?.label || 'Standard'}
                      isAvailable={product.isAvailable}
                      stock={product.stock ?? 10}
                      size="pill"
                      buyLabel={language === 'fa' ? 'خرید' : 'Add'}
                      onRequireAuth={handleAuthAction}
                    />
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      </motion.section>

      {/* SECTION 4: Compact Skincare & Hair Science Tips + PWA Install */}
      <div className="rounded-3xl home-seamless-panel p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-[220px] flex-1">
          <img
            src="/src/assets/images/product_serum_niacinamide_1796660038446.jpg"
            alt="Skincare formulation"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-2xl object-cover shrink-0"
          />
          <div className="space-y-0.5 min-w-0">
            <h3 className="text-sm font-extrabold">
              {language === 'fa' ? 'اصول علمی مراقبت از پوست و مو' : 'Science-Backed Skin & Hair Notes'}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {language === 'fa'
                ? '۵ نکته کلیدی برای جلوگیری از تداخل ترکیبات و تقویت سد دفاعی'
                : '5 clinical principles for gentle, consistent skin and scalp balance'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => setScienceModalOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full glass-sub text-xs font-bold text-[#C8537A] hover:opacity-85 active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4" />
            <span>{language === 'fa' ? 'مجله علمی' : 'Science Journal'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTipsModalOpen(true)}
            className="min-h-[40px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-xs font-bold shadow-sm shadow-[#E27396]/20 active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
          >
            {language === 'fa' ? 'مطالعه نکات علمی' : 'Read Science Tips'}
          </button>
        </div>
      </div>

      {scienceModalOpen && (
        <div
          onClick={() => setScienceModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-3xl glass-panel p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#C8537A]" />
                <h3 className="font-display text-xl font-bold">
                  {language === 'fa' ? 'مجله علمی و پایگاه دانش ترکیبات' : 'Science Journal & Ingredient Evidence'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setScienceModalOpen(false)}
                aria-label={language === 'fa' ? 'بستن' : 'Close'}
                className="w-10 h-10 flex items-center justify-center rounded-full glass-sub cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pe-1 grid md:grid-cols-2 gap-3.5">
              {scienceLoading ? (
                <div className="col-span-full py-10 text-center text-xs text-[var(--text-muted)]">
                  {language === 'fa' ? 'در حال بارگذاری مقالات علمی…' : 'Loading scientific journal…'}
                </div>
              ) : (
                science.map((ing) => (
                  <div key={ing.id} className="rounded-3xl glass-sub p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#C8537A] capitalize">
                        {language === 'fa' ? `سطح شواهد: ${ing.evidenceLevel}` : `Evidence: ${ing.evidenceLevel}`}
                      </span>
                      <span className="text-[var(--text-muted)] tabular-nums">
                        {language === 'fa' ? `تایید ${ing.lastVerifiedDate}` : `Verified ${ing.lastVerifiedDate}`}
                      </span>
                    </div>
                    <h4 className="text-sm sm:text-base font-extrabold">
                      {language === 'fa' ? ing.nameFa : ing.nameEn}
                    </h4>
                    <p className="text-xs text-[var(--text-muted)]">{ing.knownConcentrations}</p>
                    <p className="text-xs leading-relaxed">
                      {language === 'fa' ? ing.safetyNotesFa : ing.safetyNotesEn}
                    </p>
                    <div className="text-[11px] text-[var(--text-muted)] pt-2 border-t border-[var(--border-hairline)] space-y-0.5">
                      {ing.references.map((ref, idx) => (
                        <div key={idx}>
                          {ref.source} ({ref.year}) — {ref.title}
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tipsModalOpen && (
        <div
          onClick={() => setTipsModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl glass-panel p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold">
                {language === 'fa' ? '۵ اصل علمی برای پوست و موی سالم' : '5 Science-Backed Tips for Skin & Hair'}
              </h3>
              <button
                type="button"
                onClick={() => setTipsModalOpen(false)}
                aria-label={language === 'fa' ? 'بستن' : 'Close'}
                className="w-10 h-10 flex items-center justify-center rounded-full glass-sub cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2.5 text-sm text-[var(--text-muted)] list-decimal ps-5 leading-relaxed">
              <li>
                {language === 'fa'
                  ? 'ضدآفتاب مینرال یا طیف‌گسترده را هر صبح به اندازه دو بند انگشت استفاده کنید.'
                  : 'Apply broad-spectrum SPF 50 every morning using the two-finger rule.'}
              </li>
              <li>
                {language === 'fa'
                  ? 'ترکیبات فعال قوی (مثل رتینال و BHA) را در یک شب با هم استفاده نکنید.'
                  : 'Never stack strong exfoliating acids and retinoids in the same evening.'}
              </li>
              <li>
                {language === 'fa'
                  ? 'سرم‌های پپتیدی کف سر را مستقیم روی ریشه تمیز و خشک ماساژ دهید تا جذب بهتر شود.'
                  : 'Massage peptide scalp serums directly onto clean, dry roots for optimal absorption.'}
              </li>
              <li>
                {language === 'fa'
                  ? 'سرامیدها و پانتنول در روزهای استراحت، سد دفاعی پوست و ساقه مو را تقویت می‌کنند.'
                  : 'Ceramides and panthenol strengthen both facial barrier lipids and hair cuticles.'}
              </li>
              <li>
                {language === 'fa'
                  ? 'اگر نوبتی را فراموش کردید، هرگز دوز مصرفی را دو برابر نکنید.'
                  : 'Consistency beats intensity — if you miss a step, never double the dose.'}
              </li>
            </ol>
          </div>
        </div>
      )}

      {authModalOpen && !isAuthenticated && (
        <div
          onClick={() => setAuthModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        >
          <div onClick={(e) => e.stopPropagation()} className="relative w-full max-w-md">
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

      {isAuthenticated && (
        <SkinTrackingCaptureModal
          open={trackingModalOpen}
          onClose={() => setTrackingModalOpen(false)}
          source="home"
          hasBaseline={Boolean(skinTrackingStatus?.hasBaseline)}
          privacyConsentAccepted={Boolean(skinTrackingStatus?.privacyConsentAccepted)}
          isEarlyCheckIn={Boolean(skinTrackingStatus?.schedule?.isEarlyCheckIn)}
          daysUntilNext={skinTrackingStatus?.schedule?.daysUntilNext ?? 7}
        />
      )}
    </div>
  );
};
