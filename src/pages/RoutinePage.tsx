import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Calendar,
  CalendarCheck2,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Package,
  Plus,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SkipForward,
  Sparkles,
  Timer,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { apiFetch } from '../lib/api';
import { applyProductDiscount } from '../lib/pricing';
import { formatDateLocalized, formatMoney, formatNumber } from '../i18n/translations';
import { parseEnglishInt } from '../lib/digits';
import { AuthGateCard } from '../components/Layout';
import { AddToRoutineModal } from '../components/AddToRoutineModal';
import { NextRoutineAlarmCard } from '../components/NextRoutineAlarmCard';
import { LiveCartControl } from '../components/LiveCartControl';
import { RoutineOptimizerPanel, SmartRefillPanel } from '../components/SmartBeautyWidgets';
import { useOnlineStatus } from '../hooks/usePWA';

interface RoutineStepRow {
  id: number;
  productId: number;
  period: 'morning' | 'evening' | 'weekly';
  stepOrder: number;
  scheduledTime: string;
  frequency: string;
  waitingSeconds: number;
  whySelectedEn: string;
  whySelectedFa: string;
  howToUseEn: string;
  howToUseFa: string;
  precautionsEn: string;
  precautionsFa: string;
  product: {
    id: number;
    nameEn: string;
    nameFa: string;
    brand: string;
    imageUrl: string;
    priceUsd: number;
    priceIrr: number;
    discountPercent?: number;
    category?: string;
    isAvailable: boolean;
    stock: number;
  };
}

interface ActiveRoutineResponse {
  routine: {
    id: number;
    titleEn: string;
    titleFa: string;
    tier: string;
    safetyNotesEn: string;
    safetyNotesFa: string;
    ownedProductIds?: number[];
    packAcknowledged?: boolean;
    weeklySchedule: Array<{
      day: string;
      focusEn: string;
      focusFa: string;
      specialActionEn?: string;
      specialActionFa?: string;
      isRestDay: boolean;
    }>;
  } | null;
  assessment?: {
    id: number;
    aiSummaryEn: string;
    aiSummaryFa: string;
    limitationsEn: string;
    limitationsFa: string;
    hasImages: boolean;
    redFlagsDetected: string[];
    createdAt: string;
  } | null;
  steps: RoutineStepRow[];
  todayLogs: Array<{ routineStepId: number; status: string }>;
  stats: { todayPercent: number; weekCompleted: number; monthCompleted: number };
}

interface ReminderRow {
  id: number;
  category: string;
  titleEn: string;
  titleFa: string;
  timeOfDay: string;
  enabled: boolean;
  quietStart: string;
  quietEnd: string;
}

interface JourneyRow {
  id: number;
  entryDate: string;
  adherencePercent: number;
  toleranceScore: number;
  satisfactionScore: number;
  reportedChangesEn: string;
  reportedChangesFa: string;
  irritationFlag: boolean;
  aiObservationEn: string;
  aiObservationFa: string;
  lightingCondition: string;
}

const OFFLINE_QUEUE_KEY = 'beautyt_offline_logs';
const OFFLINE_ROUTINE_CACHE_KEY = 'beautyt_cached_routine';

export const RoutinePage: React.FC = () => {
  const { isAuthenticated, authUid, t, language, currency, showToast, setCartOpen, openProductModal } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const isOnline = useOnlineStatus();
  const queryClient = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);

  const [tab, setTab] = useState<'morning' | 'evening' | 'weekly' | 'reminders' | 'journey'>('morning');
  const [expandedStepId, setExpandedStepId] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [packOpen, setPackOpen] = useState(false);
  const [ownedByProduct, setOwnedByProduct] = useState<Record<number, boolean>>({});
  const [packAnalysisExpanded, setPackAnalysisExpanded] = useState(true);
  const [waitTimer, setWaitTimer] = useState<{ stepId: number; remaining: number } | null>(null);
  const [irritationModalStep, setIrritationModalStep] = useState<RoutineStepRow | null>(null);
  const [followUpFeedback, setFollowUpFeedback] = useState({
    improving: 'same' as 'yes' | 'same' | 'worse',
    irritation: true,
    dryness: false,
    redness: false,
    newBreakouts: false,
    symptomStart: '',
    notes: '',
  });
  const [followUpAdvice, setFollowUpAdvice] = useState<{
    guidanceEn: string;
    guidanceFa: string;
    shouldPauseActives: boolean;
  } | null>(null);

  const [journeyNote, setJourneyNote] = useState('');
  const [toleranceScore, setToleranceScore] = useState(5);
  const [lighting, setLighting] = useState<'natural_daylight' | 'indoor_soft' | 'evening_lamp'>('natural_daylight');

  const [newReminderTime, setNewReminderTime] = useState('08:00');
  const [newReminderTitle, setNewReminderTitle] = useState('');
  const [editingStepId, setEditingStepId] = useState<number | null>(null);
  const [stepEditTime, setStepEditTime] = useState('08:00');
  const [stepEditPeriod, setStepEditPeriod] = useState<'morning' | 'evening' | 'weekly'>('morning');

  const { data: routineData, isLoading } = useQuery<ActiveRoutineResponse>({
    queryKey: ['active-routine', authUid, today],
    queryFn: async () => {
      try {
        const res = await apiFetch<ActiveRoutineResponse>(`/api/routines/active?date=${today}`);
        localStorage.setItem(OFFLINE_ROUTINE_CACHE_KEY, JSON.stringify(res));
        return res;
      } catch (err) {
        const cached = localStorage.getItem(OFFLINE_ROUTINE_CACHE_KEY);
        if (cached) return JSON.parse(cached) as ActiveRoutineResponse;
        throw err;
      }
    },
    enabled: Boolean(isAuthenticated),
  });

  const { data: reminders = [] } = useQuery<ReminderRow[]>({
    queryKey: ['reminders', authUid],
    queryFn: () => apiFetch<ReminderRow[]>('/api/reminders'),
    enabled: Boolean(isAuthenticated && tab === 'reminders'),
  });

  const { data: journeyRows = [] } = useQuery<JourneyRow[]>({
    queryKey: ['journey', authUid],
    queryFn: () => apiFetch<JourneyRow[]>('/api/journey'),
    enabled: Boolean(isAuthenticated && tab === 'journey'),
  });

  useEffect(() => {
    if (!waitTimer || waitTimer.remaining <= 0) return;
    const id = setTimeout(() => {
      setWaitTimer((prev) => (prev ? { ...prev, remaining: prev.remaining - 1 } : null));
    }, 1000);
    return () => clearTimeout(id);
  }, [waitTimer]);

  useEffect(() => {
    if (!isOnline || !isAuthenticated) return;
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return;
    const queued = JSON.parse(raw) as Array<{ routineStepId: number; logDate: string; status: string }>;
    if (queued.length === 0) return;
    (async () => {
      for (const item of queued) {
        await apiFetch('/api/routines/logs', {
          method: 'POST',
          body: JSON.stringify(item),
        }).catch(() => {});
      }
      localStorage.removeItem(OFFLINE_QUEUE_KEY);
      queryClient.invalidateQueries({ queryKey: ['active-routine'] });
    })();
  }, [isOnline, isAuthenticated, queryClient]);

  const logStepMutation = useMutation({
    mutationFn: async (payload: { routineStepId: number; status: 'completed' | 'skipped' | 'delayed' | 'irritation_reported' }) => {
      if (!isOnline) {
        const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
        const queue = raw ? JSON.parse(raw) : [];
        queue.push({ ...payload, logDate: today });
        localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
        return { offlineQueued: true };
      }
      return apiFetch('/api/routines/logs', {
        method: 'POST',
        body: JSON.stringify({ ...payload, logDate: today }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['active-routine'] });
      showToast(language === 'fa' ? 'وضعیت مرحله ثبت شد' : 'Step status updated');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const activeRoutineId = routineData?.routine?.id ?? null;
  const isNewPackParam = searchParams.get('pack') === 'new';

  useEffect(() => {
    if (!activeRoutineId) return;
    const serverOwnedIds = routineData?.routine?.ownedProductIds;
    if (Array.isArray(serverOwnedIds) && serverOwnedIds.length > 0) {
      const mapped: Record<number, boolean> = {};
      for (const pid of serverOwnedIds) mapped[pid] = true;
      setOwnedByProduct(mapped);
    } else {
      try {
        const savedOwned = localStorage.getItem(`beautyt_routine_owned_${activeRoutineId}`);
        setOwnedByProduct(savedOwned ? (JSON.parse(savedOwned) as Record<number, boolean>) : {});
      } catch {
        setOwnedByProduct({});
      }
    }

    const ackKey = `beautyt_routine_pack_ack_${activeRoutineId}`;
    if (isNewPackParam) {
      localStorage.removeItem(ackKey);
      setPackOpen(true);
    } else {
      const serverAck = routineData?.routine?.packAcknowledged;
      const isAcked =
        typeof serverAck === 'boolean' ? serverAck : localStorage.getItem(ackKey) === '1';
      setPackOpen(!isAcked);
    }
  }, [
    activeRoutineId,
    isNewPackParam,
    routineData?.routine?.ownedProductIds,
    routineData?.routine?.packAcknowledged,
  ]);

  const syncPackStateMutation = useMutation({
    mutationFn: (payload: {
      routineId: number;
      ownedProductIds?: number[];
      packAcknowledged?: boolean;
    }) =>
      apiFetch(`/api/routines/${payload.routineId}/pack-state`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(payload.ownedProductIds !== undefined
            ? { ownedProductIds: payload.ownedProductIds }
            : {}),
          ...(payload.packAcknowledged !== undefined
            ? { packAcknowledged: payload.packAcknowledged }
            : {}),
        }),
      }),
    onError: (err: Error) => showToast(err.message),
  });

  const toggleOwnedProduct = (productId: number) => {
    setOwnedByProduct((prev) => {
      const next = { ...prev, [productId]: !prev[productId] };
      if (activeRoutineId) {
        localStorage.setItem(`beautyt_routine_owned_${activeRoutineId}`, JSON.stringify(next));
        const ownedProductIds = Object.entries(next)
          .filter(([, owned]) => owned)
          .map(([id]) => Number(id));
        syncPackStateMutation.mutate({ routineId: activeRoutineId, ownedProductIds });
      }
      return next;
    });
  };

  const packProducts = useMemo(() => {
    const grouped = new Map<
      number,
      {
        product: RoutineStepRow['product'];
        periods: Array<'morning' | 'evening' | 'weekly'>;
        whySelectedEn: string;
        whySelectedFa: string;
        howToUseEn: string;
        howToUseFa: string;
      }
    >();
    for (const s of routineData?.steps || []) {
      const existing = grouped.get(s.product.id);
      if (existing) {
        if (!existing.periods.includes(s.period)) {
          existing.periods.push(s.period);
        }
      } else {
        grouped.set(s.product.id, {
          product: s.product,
          periods: [s.period],
          whySelectedEn: s.whySelectedEn,
          whySelectedFa: s.whySelectedFa,
          howToUseEn: s.howToUseEn,
          howToUseFa: s.howToUseFa,
        });
      }
    }
    return Array.from(grouped.values()).map((entry) => {
      const pricing = applyProductDiscount(
        entry.product.priceUsd,
        entry.product.priceIrr,
        entry.product.discountPercent
      );
      const canPurchase = entry.product.isAvailable && entry.product.stock > 0;
      const isOwned = Boolean(ownedByProduct[entry.product.id]);
      return {
        ...entry,
        pricing,
        canPurchase,
        isOwned,
      };
    });
  }, [routineData?.steps, ownedByProduct]);

  const packTotals = useMemo(() => {
    let totalAllIrr = 0;
    let totalToBuyIrr = 0;
    let ownedCount = 0;
    const toBuyIds: number[] = [];
    let unavailableUnownedCount = 0;

    for (const item of packProducts) {
      totalAllIrr += item.pricing.finalIrr;
      if (item.isOwned) {
        ownedCount += 1;
        continue;
      }
      if (item.canPurchase) {
        totalToBuyIrr += item.pricing.finalIrr;
        toBuyIds.push(item.product.id);
      } else {
        unavailableUnownedCount += 1;
      }
    }
    return {
      totalAllIrr,
      totalToBuyIrr,
      ownedCount,
      toBuyIds,
      unavailableUnownedCount,
    };
  }, [packProducts]);

  const acknowledgeAndCollapsePack = () => {
    if (activeRoutineId) {
      localStorage.setItem(`beautyt_routine_pack_ack_${activeRoutineId}`, '1');
      syncPackStateMutation.mutate({ routineId: activeRoutineId, packAcknowledged: true });
    }
    setPackOpen(false);
    if (searchParams.has('pack')) {
      const next = new URLSearchParams(searchParams);
      next.delete('pack');
      setSearchParams(next, { replace: true });
    }
  };

  const buyCompleteMutation = useMutation({
    mutationFn: (productIds?: number[]) =>
      apiFetch<{ addedCount: number; unavailable: Array<{ nameEn: string; nameFa: string }> }>(
        '/api/cart/add-routine',
        {
          method: 'POST',
          body: JSON.stringify(productIds !== undefined ? { productIds } : {}),
        }
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      acknowledgeAndCollapsePack();
      setCartOpen(true);
      if (res.unavailable.length > 0) {
        const names = res.unavailable.map((u) => (language === 'fa' ? u.nameFa : u.nameEn)).join(', ');
        showToast(
          language === 'fa'
            ? `${formatNumber(res.addedCount, language)} محصول به سبد خرید اضافه شد. ناموجود: ${names}`
            : `Added ${res.addedCount} item(s). Out of stock: ${names}`
        );
      } else {
        showToast(
          language === 'fa'
            ? `${formatNumber(res.addedCount, language)} محصول روتین به سبد خرید منتقل شد — سفارش را نهایی کنید`
            : `Moved ${res.addedCount} routine product(s) to bag — ready to finalize`
        );
      }
    },
    onError: (err: Error) => showToast(err.message),
  });

  const handleSkipPackPurchase = () => {
    acknowledgeAndCollapsePack();
    showToast(
      language === 'fa'
        ? 'خرید پک رد شد — روتین روزانه شما آماده اجراست.'
        : 'Pack purchase skipped — your daily routine is ready.'
    );
  };

  const handleBuyRoutinePack = () => {
    if (packProducts.length === 0) return;
    if (packTotals.toBuyIds.length === 0) {
      if (packTotals.ownedCount === packProducts.length) {
        acknowledgeAndCollapsePack();
        showToast(
          language === 'fa'
            ? 'همه محصولات روتین را دارید — مستقیم مراحل روزانه را دنبال کنید.'
            : 'You already own all routine products — follow your daily steps.'
        );
      } else {
        showToast(
          language === 'fa'
            ? 'محصولات باقی‌مانده در حال حاضر ناموجود هستند.'
            : 'Remaining selected items are currently out of stock.'
        );
      }
      return;
    }
    buyCompleteMutation.mutate(packTotals.toBuyIds);
  };

  const followUpMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ guidanceEn: string; guidanceFa: string; shouldPauseActives: boolean }>(
        '/api/ai/follow-up',
        {
          method: 'POST',
          body: JSON.stringify({
            ...followUpFeedback,
            suspectedProductName: irritationModalStep?.product.nameEn,
          }),
        }
      ),
    onSuccess: (res) => {
      setFollowUpAdvice(res);
      if (irritationModalStep) {
        logStepMutation.mutate({ routineStepId: irritationModalStep.id, status: 'irritation_reported' });
      }
    },
    onError: (err: Error) => showToast(err.message),
  });

  const updateStepMutation = useMutation({
    mutationFn: ({
      stepId,
      scheduledTime,
      period,
    }: {
      stepId: number;
      scheduledTime: string;
      period: 'morning' | 'evening' | 'weekly';
    }) =>
      apiFetch(`/api/routines/steps/${stepId}`, {
        method: 'PATCH',
        body: JSON.stringify({ scheduledTime, period }),
      }),
    onSuccess: () => {
      setEditingStepId(null);
      queryClient.invalidateQueries({ queryKey: ['active-routine'] });
      showToast(language === 'fa' ? 'زمان‌بندی مرحله بروزرسانی شد' : 'Routine step updated');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteStepMutation = useMutation({
    mutationFn: (stepId: number) =>
      apiFetch(`/api/routines/steps/${stepId}`, { method: 'DELETE' }),
    onSuccess: () => {
      setExpandedStepId(null);
      queryClient.invalidateQueries({ queryKey: ['active-routine'] });
      showToast(language === 'fa' ? 'مرحله از روتین حذف شد' : 'Step removed from routine');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const toggleReminder = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      apiFetch(`/api/reminders/${id}`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['reminders'] }),
    onError: (err: Error) => showToast(err.message),
  });

  const deleteReminderMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/reminders/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reminders'] });
      showToast(language === 'fa' ? 'یادآور حذف شد' : 'Reminder deleted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const createReminder = useMutation({
    mutationFn: () =>
      apiFetch('/api/reminders', {
        method: 'POST',
        body: JSON.stringify({
          category: 'treatment',
          titleEn: newReminderTitle || 'Skincare Check-In',
          titleFa: newReminderTitle || 'یادآور مراقبت پوست',
          timeOfDay: newReminderTime,
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        }),
      }),
    onSuccess: () => {
      setNewReminderTitle('');
      queryClient.invalidateQueries({ queryKey: ['reminders'] });
      showToast(language === 'fa' ? 'یادآور جدید ذخیره شد' : 'Reminder created');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const createJourney = useMutation({
    mutationFn: () =>
      apiFetch('/api/journey', {
        method: 'POST',
        body: JSON.stringify({
          entryDate: today,
          adherencePercent: routineData?.stats?.todayPercent ?? 0,
          toleranceScore,
          satisfactionScore: toleranceScore,
          reportedChangesEn: journeyNote || 'Skin feels calm and balanced.',
          reportedChangesFa: journeyNote || 'پوست آرام و متعادل احساس می‌شود.',
          irritationFlag: toleranceScore <= 2,
          lightingCondition: lighting,
        }),
      }),
    onSuccess: () => {
      setJourneyNote('');
      queryClient.invalidateQueries({ queryKey: ['journey'] });
      showToast(language === 'fa' ? 'یادداشت سفر پوستی ثبت شد' : 'Skin Journey entry saved');
    },
    onError: (err: Error) => showToast(err.message),
  });

  if (!isAuthenticated) return <AuthGateCard />;

  const statusMap = new Map((routineData?.todayLogs || []).map((l) => [l.routineStepId, l.status]));
  const visibleSteps = (routineData?.steps || []).filter((s) => s.period === tab);
  const remainingInTab = visibleSteps.filter((s) => statusMap.get(s.id) !== 'completed').length;

  const todayPercent = routineData?.stats?.todayPercent ?? 0;
  const ringRadius = 36;
  const circumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = circumference - (todayPercent / 100) * circumference;

  const tabItems = [
    { id: 'morning', label: t.routine.morning },
    { id: 'evening', label: t.routine.evening },
    { id: 'weekly', label: t.routine.weekly },
    { id: 'reminders', label: t.routine.reminders },
    { id: 'journey', label: t.routine.journey },
  ] as const;

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* CALM, CLEAN & LUMINOUS "MY ROUTINE" HEADER */}
      <section className="rounded-3xl glass-panel border !border-[#E27396]/35 dark:!border-[#E88AA8]/25 p-4 sm:p-5 shadow-[0_14px_42px_rgba(226,115,150,0.09),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_16px_42px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.14)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {routineData?.routine && (
              <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
                <svg className="w-20 h-20 -rotate-90" viewBox="0 0 88 88">
                  <defs>
                    <linearGradient id="kbeautyRoutinePageRing" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#F6B8CE" />
                      <stop offset="55%" stopColor="#E681A3" />
                      <stop offset="100%" stopColor="#D45D83" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="44"
                    cy="44"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6.5"
                    className="text-black/[0.06] dark:text-white/[0.08]"
                  />
                  <circle
                    cx="44"
                    cy="44"
                    r={ringRadius}
                    fill="none"
                    stroke="url(#kbeautyRoutinePageRing)"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className="transition-all duration-500"
                  />
                </svg>
                <span className="absolute text-base font-extrabold tabular-nums">
                  {formatNumber(todayPercent, language)}%
                </span>
              </div>
            )}

            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA]">
                <CalendarCheck2 className="w-4 h-4" />
                <span>{t.nav.routine}</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">
                {t.routine.title}
              </h1>
              <p className="mt-0.5 text-xs sm:text-sm text-[var(--text-muted)]">
                {routineData?.routine
                  ? language === 'fa'
                    ? routineData.routine.titleFa
                    : routineData.routine.titleEn
                  : language === 'fa'
                  ? 'مراحل مراقبت صبح و شب شما به ترتیب گام‌ها'
                  : 'Your AM & PM steps organized simply'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setAddOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full glass-sub text-xs font-bold cursor-pointer hover:opacity-85 active:scale-[0.97] transition-all whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-[#D8668B] dark:text-[#F2A0BA]" />
              {language === 'fa' ? 'افزودن محصول' : 'Add Product'}
            </button>
            {routineData?.routine && (
              <button
                onClick={() => setPackOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-xs font-bold shadow-md shadow-[#E27396]/22 cursor-pointer transition-all active:scale-[0.97] whitespace-nowrap"
              >
                <Package className="w-4 h-4" />
                {packOpen
                  ? language === 'fa'
                    ? 'بستن نمای پک'
                    : 'Hide Routine Pack'
                  : language === 'fa'
                  ? 'پک یکپارچه و خرید روتین'
                  : 'Routine Pack & Buy'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* UNIFIED ALL-IN-ONE CLINICAL ROUTINE PACK (SHOW PRODUCTS TOGETHER + "دارمش" / BUY OR SKIP) */}
      {routineData?.routine && packProducts.length > 0 && packOpen && (
        <section className="rounded-3xl glass-panel border !border-[#E27396]/40 dark:!border-[#E88AA8]/30 p-4 sm:p-6 space-y-5 shadow-[0_18px_48px_rgba(226,115,150,0.12)]">
          {/* Clinical AI Analysis & Pack Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  {language === 'fa'
                    ? 'پک اختصاصی روتین بر اساس تحلیل علمی'
                    : 'Your Personalized Clinical Routine Pack'}
                </span>
                {routineData.assessment?.hasImages && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
                    <span aria-hidden="true">·</span>
                    <Camera className="w-3.5 h-3.5" />
                    {language === 'fa' ? 'همراه با تحلیل تصویر چهره' : 'Visual scan included'}
                  </span>
                )}
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold">
                {language === 'fa' ? routineData.routine.titleFa : routineData.routine.titleEn}
              </h2>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {language === 'fa'
                  ? 'تمام محصولات روتین علمی شما در این پک یکجا آماده شده‌اند. محصولاتی که در خانه دارید را با «دارمش» مشخص کنید، یا کل پک را به سبد خرید منتقل و نهایی کنید یا خرید را رد کنید.'
                  : 'All products prescribed for your routine are bundled here. Mark items you already own with “I Have It”, transfer the rest to your bag to finalize, or skip purchasing.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setPackAnalysisExpanded((v) => !v)}
              className="inline-flex items-center gap-1.5 self-start min-h-[34px] px-3.5 rounded-full glass-sub text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{language === 'fa' ? 'تحلیل علمی پزشک هوشمند' : 'Clinical Analysis'}</span>
              {packAnalysisExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {packAnalysisExpanded && (
            <div className="rounded-2xl glass-sub p-4 space-y-2.5 text-xs sm:text-sm">
              {routineData.assessment && (
                <div className="space-y-1">
                  <p className="font-bold text-[#C8537A] dark:text-[#F2A0BA] text-xs">
                    {language === 'fa' ? 'جمع‌بندی علمی پوست و مو:' : 'Scientific Assessment Summary:'}
                  </p>
                  <p className="leading-relaxed text-[var(--text-primary)]">
                    {language === 'fa'
                      ? routineData.assessment.aiSummaryFa
                      : routineData.assessment.aiSummaryEn}
                  </p>
                </div>
              )}
              <div className="pt-2 border-t border-[var(--border-hairline)] text-xs text-[var(--text-muted)] leading-relaxed">
                <strong className="text-[var(--text-primary)]">
                  {language === 'fa' ? 'پروتکل ایمنی و تداخل:' : 'Safety & Protocol Notes:'}
                </strong>{' '}
                {language === 'fa'
                  ? routineData.routine.safetyNotesFa
                  : routineData.routine.safetyNotesEn}
              </div>
            </div>
          )}

          {/* Unified Product Bundle List */}
          <div className="space-y-2.5">
            {packProducts.map((item) => {
              const periodLabels = item.periods
                .map((p) =>
                  p === 'morning'
                    ? language === 'fa'
                      ? 'صبح'
                      : 'AM'
                    : p === 'evening'
                    ? language === 'fa'
                      ? 'شب'
                      : 'PM'
                    : language === 'fa'
                    ? 'هفتگی'
                    : 'Weekly'
                )
                .join(' · ');

              return (
                <div
                  key={item.product.id}
                  className={`rounded-2xl glass-sub p-3.5 transition-all flex flex-col sm:flex-row sm:items-center gap-3.5 ${
                    item.isOwned
                      ? '!border-emerald-400/50 bg-emerald-500/[0.04]'
                      : !item.canPurchase
                      ? 'opacity-75 grayscale-[0.4]'
                      : ''
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => openProductModal(item.product.id)}
                      className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 bg-white/40 dark:bg-white/5 cursor-pointer"
                    >
                      <img
                        src={item.product.imageUrl}
                        alt={language === 'fa' ? item.product.nameFa : item.product.nameEn}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center"
                      />
                    </button>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA]">
                        <span>{item.product.brand}</span>
                        <span aria-hidden="true">·</span>
                        <span>{periodLabels}</span>
                        {!item.canPurchase && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-500">{t.products.outOfStock}</span>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openProductModal(item.product.id)}
                        className="block w-full text-start font-extrabold text-sm sm:text-base hover:text-[#D8668B] transition-colors truncate cursor-pointer"
                      >
                        {language === 'fa' ? item.product.nameFa : item.product.nameEn}
                      </button>
                      <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
                        {language === 'fa' ? item.whySelectedFa : item.whySelectedEn}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border-hairline)] shrink-0">
                    <div className="text-start sm:text-end">
                      <p
                        className={`text-sm font-extrabold tabular-nums ${
                          item.isOwned
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[#B83D68] dark:text-[#F7B3C9]'
                        }`}
                      >
                        {formatMoney(item.pricing.finalUsd, item.pricing.finalIrr, currency, language)}
                      </p>
                      {item.pricing.hasDiscount && !item.isOwned && (
                        <p className="text-[11px] tabular-nums line-through text-[var(--text-muted)]">
                          {formatMoney(item.pricing.originalUsd, item.pricing.originalIrr, currency, language)}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleOwnedProduct(item.product.id)}
                      className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap ${
                        item.isOwned
                          ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/25'
                          : 'glass-panel hover:border-[#E27396]/50 text-[var(--text-primary)]'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {item.isOwned
                          ? language === 'fa'
                            ? 'دارمش'
                            : 'I Have It'
                          : language === 'fa'
                          ? 'دارمش؟'
                          : 'I Have It'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pack Total & Purchase / Skip Decision Bar */}
          <div className="rounded-2xl glass-sub p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {language === 'fa'
                  ? `${formatNumber(packTotals.toBuyIds.length, language)} محصول برای خرید انتخاب شده · ${formatNumber(packTotals.ownedCount, language)} محصول دارید`
                  : `${packTotals.toBuyIds.length} item(s) to buy · ${packTotals.ownedCount} marked owned`}
              </p>
              <div className="flex items-baseline gap-2">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  {language === 'fa' ? 'جمع قابل پرداخت پک:' : 'Pack Subtotal:'}
                </span>
                <span className="text-lg font-extrabold tabular-nums text-[#B83D68] dark:text-[#F7B3C9]">
                  {formatMoney(0, packTotals.totalToBuyIrr, currency, language)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSkipPackPurchase}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-full glass-panel text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:opacity-85 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
              >
                <SkipForward className="w-4 h-4 text-[#D8668B]" />
                <span>{language === 'fa' ? 'دارمش / رد کردن خرید' : 'Already Have / Skip Buy'}</span>
              </button>

              <button
                type="button"
                disabled={buyCompleteMutation.isPending}
                onClick={handleBuyRoutinePack}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-xs sm:text-sm font-bold shadow-md shadow-[#E27396]/25 active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer whitespace-nowrap"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {buyCompleteMutation.isPending
                    ? t.common.loading
                    : language === 'fa'
                    ? 'خرید روتین و انتقال به سبد خرید'
                    : 'Buy Pack & Finalize in Bag'}
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* NEXT ROUTINE COUNTDOWN, INSTRUCTIONS & ACTIVE PWA/ANDROID ALARM */}
      <NextRoutineAlarmCard variant="full" />

      {/* EQUAL-SIZED GLOWING ROUTINE TABS */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 p-1.5 rounded-[24px] sm:rounded-full glass-sub">
        {tabItems.map((item) => {
          const active = tab === item.id;
          return (
            <motion.button
              key={item.id}
              whileTap={{ scale: 0.94 }}
              animate={{ scale: active ? 1.03 : 1 }}
              transition={{ type: 'spring', stiffness: 450, damping: 24 }}
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] px-3 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_20px_rgba(226,115,150,0.48)]'
                  : 'text-[#C8537A] dark:text-[#F2A0BA] hover:bg-[#E27396]/10'
              }`}
            >
              {item.label}
            </motion.button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 rounded-3xl glass-sub animate-pulse" />
          ))}
        </div>
      ) : !routineData?.routine && (tab === 'morning' || tab === 'evening' || tab === 'weekly') ? (
        <div className="rounded-3xl glass-panel p-6 sm:p-8 text-center space-y-4">
          <Sparkles className="w-8 h-8 mx-auto text-[#D8668B] dark:text-[#F2A0BA]" />
          <h2 className="font-display text-2xl font-bold">{t.routine.emptyTitle}</h2>
          <p className="text-sm text-[var(--text-muted)] max-w-md mx-auto">{t.routine.emptyBody}</p>
          <Link
            to="/ai-skin"
            className="inline-flex items-center justify-center min-h-[44px] px-7 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-sm font-bold shadow-md shadow-[#E27396]/22"
          >
            {t.home.startConsultation}
          </Link>
        </div>
      ) : null}

      {/* CLEAN, UNCLUTTERED STEP LIST */}
      {(tab === 'morning' || tab === 'evening') && routineData?.routine && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between px-1 text-xs text-[var(--text-muted)]">
            <span>
              {remainingInTab === 0
                ? language === 'fa'
                  ? 'آفرین! تمام مراحل این نوبت انجام شد'
                  : 'All steps completed for this session!'
                : language === 'fa'
                ? `${formatNumber(remainingInTab, language)} مرحله تا تکمیل این نوبت باقی مانده`
                : `${remainingInTab} step(s) left in this session`}
            </span>
            <span className="tabular-nums font-semibold">
              {formatNumber(routineData.stats.weekCompleted, language)}{' '}
              {language === 'fa' ? 'گام در ۷ روز' : 'steps / 7d'}
            </span>
          </div>

          {visibleSteps.length === 0 ? (
            <div className="rounded-3xl glass-panel p-6 text-center text-sm text-[var(--text-muted)]">
              {language === 'fa'
                ? 'مرحله‌ای برای این نوبت ثبت نشده است. با دکمه افزودن محصول اضافه کنید.'
                : 'No steps in this period yet. Tap Add Product above.'}
            </div>
          ) : (
            visibleSteps.map((step) => {
              const currentStatus = statusMap.get(step.id);
              const isCompleted = currentStatus === 'completed';
              const isExpanded = expandedStepId === step.id;

              return (
                <div
                  key={step.id}
                  className={`glass-panel transition-all ${
                    isCompleted
                      ? 'rounded-2xl p-2.5 sm:p-3 !border-emerald-400/45 bg-emerald-500/[0.04]'
                      : 'rounded-3xl p-3.5 sm:p-4'
                  }`}
                >
                  {/* Clean Primary Row — Super Compact When Completed */}
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openProductModal(step.product.id)}
                      className={`shrink-0 bg-gradient-to-tr from-[#F7C3D5] via-[#E681A3] to-[#D45D83] p-[1.5px] cursor-pointer ${
                        isCompleted ? 'w-10 h-10 rounded-xl' : 'w-14 h-14 rounded-2xl'
                      }`}
                    >
                      <img
                        src={step.product.imageUrl}
                        alt={language === 'fa' ? step.product.nameFa : step.product.nameEn}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover object-center ${
                          isCompleted ? 'rounded-[10px]' : 'rounded-[14px]'
                        }`}
                      />
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA] tabular-nums">
                        <span>
                          {language === 'fa'
                            ? `گام ${formatNumber(step.stepOrder, language)}`
                            : `Step ${step.stepOrder}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{step.scheduledTime}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openProductModal(step.product.id)}
                        className={`block w-full text-start font-extrabold truncate hover:text-[#D8668B] transition-colors cursor-pointer ${
                          isCompleted ? 'text-xs sm:text-sm' : 'text-sm sm:text-base mt-0.5'
                        }`}
                      >
                        {language === 'fa' ? step.product.nameFa : step.product.nameEn}
                      </button>
                      {!isCompleted && (
                        <p className="text-xs text-[var(--text-muted)] line-clamp-1 mt-0.5">
                          {language === 'fa' ? step.howToUseFa : step.howToUseEn}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isCompleted && step.waitingSeconds > 0 && (
                        <button
                          onClick={() =>
                            setWaitTimer({ stepId: step.id, remaining: step.waitingSeconds })
                          }
                          title={t.routine.waitLabel}
                          className="hidden sm:inline-flex items-center gap-1 min-h-[36px] px-3 rounded-full glass-sub text-[11px] font-semibold tabular-nums cursor-pointer"
                        >
                          <Timer className="w-3.5 h-3.5 text-[#D8668B]" />
                          {waitTimer?.stepId === step.id && waitTimer.remaining > 0
                            ? `${waitTimer.remaining}s`
                            : `${step.waitingSeconds}s`}
                        </button>
                      )}

                      <button
                        onClick={() =>
                          logStepMutation.mutate({ routineStepId: step.id, status: 'completed' })
                        }
                        className={`inline-flex items-center gap-1 rounded-full font-bold cursor-pointer transition-all active:scale-95 ${
                          isCompleted
                            ? 'min-h-[32px] px-3 bg-emerald-500/90 text-white text-[11px]'
                            : 'min-h-[38px] px-4 bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs shadow-sm shadow-[#E27396]/25'
                        }`}
                      >
                        <Check className={isCompleted ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                        <span>{t.routine.markDone}</span>
                      </button>

                      <button
                        onClick={() => setExpandedStepId(isExpanded ? null : step.id)}
                        aria-label="Details"
                        className={`${
                          isCompleted ? 'w-8 h-8' : 'w-9 h-9'
                        } rounded-full glass-sub flex items-center justify-center cursor-pointer text-[var(--text-muted)]`}
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Live Cart Stepper directly accessible on uncompleted product card */}
                  {!isCompleted && (
                    <div className="mt-2.5 pt-2.5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)] truncate">
                        {step.product.brand}
                      </span>
                      <LiveCartControl
                        productId={step.product.id}
                        isAvailable={step.product.isAvailable}
                        stock={step.product.stock}
                        size="pill"
                        onRequireAuth={(fn) => fn()}
                      />
                    </div>
                  )}

                  {/* Collapsible Details & Secondary Actions (keeps screen clean) */}
                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-[var(--border-hairline)] space-y-3 text-xs">
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="rounded-2xl glass-sub p-3">
                          <p className="font-bold mb-0.5">{t.routine.howToUse}</p>
                          <p className="text-[var(--text-muted)] leading-relaxed">
                            {language === 'fa' ? step.howToUseFa : step.howToUseEn}
                          </p>
                        </div>
                        <div className="rounded-2xl glass-sub p-3">
                          <p className="font-bold mb-0.5">{t.routine.whySelected}</p>
                          <p className="text-[var(--text-muted)] leading-relaxed">
                            {language === 'fa' ? step.whySelectedFa : step.whySelectedEn}
                          </p>
                        </div>
                      </div>
                      <p className="text-[var(--text-muted)]">
                        <strong>{t.routine.precautions}:</strong>{' '}
                        {language === 'fa' ? step.precautionsFa : step.precautionsEn}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {isCompleted && (
                          <LiveCartControl
                            productId={step.product.id}
                            isAvailable={step.product.isAvailable}
                            stock={step.product.stock}
                            size="pill"
                            onRequireAuth={(fn) => fn()}
                          />
                        )}
                        <button
                          onClick={() =>
                            logStepMutation.mutate({ routineStepId: step.id, status: 'skipped' })
                          }
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-full glass-sub font-semibold cursor-pointer"
                        >
                          <SkipForward className="w-3.5 h-3.5" />
                          {t.routine.skip}
                        </button>
                        <button
                          onClick={() =>
                            logStepMutation.mutate({ routineStepId: step.id, status: 'delayed' })
                          }
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-full glass-sub font-semibold cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {t.routine.delay}
                        </button>
                        <button
                          onClick={() => {
                            setFollowUpAdvice(null);
                            setIrritationModalStep(step);
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-full glass-sub font-semibold text-rose-500 cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {t.routine.reportIrritation}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingStepId === step.id) {
                              setEditingStepId(null);
                            } else {
                              setEditingStepId(step.id);
                              setStepEditTime(step.scheduledTime || '08:00');
                              setStepEditPeriod(step.period);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-full glass-sub font-semibold cursor-pointer"
                        >
                          <Settings className="w-3.5 h-3.5" />
                          {language === 'fa' ? 'تغییر زمان / نوبت' : 'Reschedule'}
                        </button>
                        <button
                          type="button"
                          disabled={deleteStepMutation.isPending}
                          onClick={() => deleteStepMutation.mutate(step.id)}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-full glass-sub font-semibold text-rose-600 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {language === 'fa' ? 'حذف از روتین' : 'Remove Step'}
                        </button>
                      </div>

                      {editingStepId === step.id && (
                        <div className="rounded-2xl glass-sub p-3 flex flex-wrap items-center gap-2">
                          <select
                            value={stepEditPeriod}
                            onChange={(e) =>
                              setStepEditPeriod(e.target.value as 'morning' | 'evening' | 'weekly')
                            }
                            className="rounded-full glass-panel px-3 py-1.5 text-xs font-semibold"
                          >
                            <option value="morning">{t.routine.morning}</option>
                            <option value="evening">{t.routine.evening}</option>
                            <option value="weekly">{t.routine.weekly}</option>
                          </select>
                          <input
                            type="time"
                            value={stepEditTime}
                            onChange={(e) => setStepEditTime(e.target.value)}
                            className="rounded-full glass-panel px-3 py-1.5 text-xs tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={updateStepMutation.isPending}
                            onClick={() =>
                              updateStepMutation.mutate({
                                stepId: step.id,
                                scheduledTime: stepEditTime,
                                period: stepEditPeriod,
                              })
                            }
                            className="min-h-[32px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {t.common.save}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* WEEKLY PLAN */}
      {tab === 'weekly' && routineData?.routine && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {routineData.routine.weeklySchedule.map((day) => (
            <div
              key={day.day}
              className={`rounded-3xl glass-panel p-5 space-y-1.5 ${
                day.isRestDay ? '!border-[#E27396]/40' : ''
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#C8537A] dark:text-[#F2A0BA]">{day.day}</span>
                {day.isRestDay && (
                  <span className="text-[var(--text-muted)] font-semibold">
                    {language === 'fa' ? 'روز ریکاوری' : 'Recovery'}
                  </span>
                )}
              </div>
              <p className="text-sm font-bold">{language === 'fa' ? day.focusFa : day.focusEn}</p>
              <p className="text-xs text-[var(--text-muted)]">
                {language === 'fa' ? day.specialActionFa : day.specialActionEn}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* SMART REMINDERS */}
      {tab === 'reminders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl glass-panel p-4 sm:p-5">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold">{t.routine.reminders}</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {language === 'fa'
                  ? 'فعال‌سازی، انتخاب نوبت‌ها و تست نوتیفیکشن یادآور در بخش تنظیمات انجام می‌شود.'
                  : 'Notification activation, reminder selection, and alert testing are managed in Settings.'}
              </p>
            </div>
            <Link
              to="/profile?tab=settings"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold"
            >
              <Settings className="w-4 h-4" />
              <span>{language === 'fa' ? 'تنظیم و تست نوتیفیکشن' : 'Notification Settings'}</span>
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {reminders.map((rem) => (
              <div
                key={rem.id}
                className="rounded-3xl glass-panel p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] tabular-nums">
                    {rem.timeOfDay}
                  </p>
                  <p className="text-sm font-bold mt-0.5">
                    {language === 'fa' ? rem.titleFa : rem.titleEn}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => toggleReminder.mutate({ id: rem.id, enabled: !rem.enabled })}
                    className={`min-h-[36px] px-4 rounded-full text-xs font-bold cursor-pointer ${
                      rem.enabled
                        ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                        : 'glass-sub text-[var(--text-muted)]'
                    }`}
                  >
                    {rem.enabled ? (language === 'fa' ? 'فعال' : 'On') : language === 'fa' ? 'خاموش' : 'Off'}
                  </button>
                  <button
                    type="button"
                    disabled={deleteReminderMutation.isPending}
                    onClick={() => deleteReminderMutation.mutate(rem.id)}
                    aria-label={language === 'fa' ? 'حذف یادآور' : 'Delete reminder'}
                    className="w-9 h-9 rounded-full glass-sub text-rose-500 flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-3xl glass-panel p-5 flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[180px]">
              <label className="block text-xs font-semibold mb-1">
                {language === 'fa' ? 'عنوان یادآور جدید' : 'Custom Reminder Title'}
              </label>
              <input
                value={newReminderTitle}
                onChange={(e) => setNewReminderTitle(e.target.value)}
                placeholder={language === 'fa' ? 'مثلاً تمدید ضدآفتاب عصر' : 'e.g., Afternoon SPF'}
                className="w-full rounded-full glass-sub px-4 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {language === 'fa' ? 'ساعت' : 'Time'}
              </label>
              <input
                type="time"
                value={newReminderTime}
                onChange={(e) => setNewReminderTime(e.target.value)}
                className="rounded-full glass-sub px-4 py-2 text-sm"
              />
            </div>
            <button
              onClick={() => createReminder.mutate()}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {language === 'fa' ? 'افزودن' : 'Add'}
            </button>
          </div>
        </div>
      )}

      {/* SKIN JOURNEY */}
      {tab === 'journey' && (
        <div className="space-y-5">
          <div className="rounded-3xl glass-panel border !border-[#E27396]/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#DF6B92] to-[#EE8FAD] text-white flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold">
                  {language === 'fa' ? 'پیگیری هفتگی تصویری تغییرات پوست' : 'Weekly Visual Skin Progress'}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {language === 'fa'
                    ? 'مقایسه قبل و بعد، نمودار روند هفتگی و پیشنهاد اصلاح روتین'
                    : 'Compare before/after photos, metric trends, and routine adjustments'}
                </p>
              </div>
            </div>
            <Link
              to="/changes"
              className="min-h-[38px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{language === 'fa' ? 'صفحه تغییرات' : 'Open Changes'}</span>
            </Link>
          </div>

          <div className="rounded-3xl glass-panel p-5 space-y-4">
            <h2 className="font-display text-xl font-bold">{t.routine.journey}</h2>
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {language === 'fa' ? 'شرایط نور محیط' : 'Lighting Condition'}
                </label>
                <select
                  value={lighting}
                  onChange={(e) => setLighting(e.target.value as typeof lighting)}
                  className="w-full rounded-full glass-sub px-4 py-2 text-sm"
                >
                  <option value="natural_daylight">
                    {language === 'fa' ? 'نور طبیعی روز' : 'Natural Daylight'}
                  </option>
                  <option value="indoor_soft">
                    {language === 'fa' ? 'نور ملایم داخلی' : 'Indoor Soft Light'}
                  </option>
                  <option value="evening_lamp">
                    {language === 'fa' ? 'نور چراغ شب' : 'Evening Lamp'}
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {language === 'fa' ? 'تحمل پوست (۱ تا ۵)' : 'Tolerance (1–5)'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  maxLength={1}
                  value={toleranceScore}
                  onChange={(e) =>
                    setToleranceScore(Math.min(5, Math.max(1, parseEnglishInt(e.target.value, 5))))
                  }
                  className="w-full rounded-full glass-sub px-4 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {language === 'fa' ? 'تغییرات مشاهده‌شده' : 'Skin Feel Notes'}
                </label>
                <input
                  value={journeyNote}
                  onChange={(e) => setJourneyNote(e.target.value)}
                  placeholder={language === 'fa' ? 'حس نرمی، قرمزی یا خشکی…' : 'Comfort or glow notes…'}
                  className="w-full rounded-full glass-sub px-4 py-2 text-sm"
                />
              </div>
            </div>
            <button
              onClick={() => createJourney.mutate()}
              disabled={createJourney.isPending}
              className="min-h-[42px] px-6 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer"
            >
              {language === 'fa' ? 'ثبت پیشرفت امروز' : 'Log Check-In'}
            </button>
          </div>

          <div className="space-y-3">
            {journeyRows.map((entry) => (
              <div key={entry.id} className="rounded-3xl glass-panel p-5 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#D8668B]" />
                    {formatDateLocalized(entry.entryDate, language)}
                  </span>
                  <span className="tabular-nums">
                    {formatNumber(entry.adherencePercent, language)}% · {formatNumber(entry.toleranceScore, language)}/5
                  </span>
                </div>
                <p className="text-sm font-semibold">
                  {language === 'fa' ? entry.reportedChangesFa : entry.reportedChangesEn}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {language === 'fa' ? entry.aiObservationFa : entry.aiObservationEn}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* IRRITATION MODAL */}
      {irritationModalStep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-3xl glass-panel p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-2xl font-bold">{t.routine.followUpTitle}</h3>
            <p className="text-xs text-[var(--text-muted)]">
              {language === 'fa' ? irritationModalStep.product.nameFa : irritationModalStep.product.nameEn}
            </p>
            {followUpAdvice ? (
              <div className="space-y-3">
                <div className="rounded-2xl glass-sub p-4 text-sm leading-relaxed">
                  {language === 'fa' ? followUpAdvice.guidanceFa : followUpAdvice.guidanceEn}
                </div>
                <button
                  onClick={() => setIrritationModalStep(null)}
                  className="w-full min-h-[44px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-sm font-semibold cursor-pointer"
                >
                  {t.common.close}
                </button>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-4">
                  {[
                    { key: 'irritation', en: 'Stinging / Irritation', fa: 'سوزش یا تحریک' },
                    { key: 'dryness', en: 'Dryness', fa: 'خشکی' },
                    { key: 'redness', en: 'Redness', fa: 'قرمزی' },
                    { key: 'newBreakouts', en: 'New Breakouts', fa: 'جوش جدید' },
                  ].map((sym) => (
                    <label key={sym.key} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(followUpFeedback[sym.key as keyof typeof followUpFeedback])}
                        onChange={(e) =>
                          setFollowUpFeedback({ ...followUpFeedback, [sym.key]: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#E27396]"
                      />
                      {language === 'fa' ? sym.fa : sym.en}
                    </label>
                  ))}
                </div>
                <input
                  value={followUpFeedback.symptomStart}
                  onChange={(e) => setFollowUpFeedback({ ...followUpFeedback, symptomStart: e.target.value })}
                  placeholder={language === 'fa' ? 'علائم از چه زمانی شروع شد؟' : 'When did symptoms begin?'}
                  className="w-full rounded-full glass-sub px-4 py-2 text-sm"
                />
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => setIrritationModalStep(null)}
                    className="flex-1 min-h-[44px] rounded-full glass-sub text-xs font-semibold cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    disabled={followUpMutation.isPending}
                    onClick={() => followUpMutation.mutate()}
                    className="flex-1 min-h-[44px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-semibold cursor-pointer"
                  >
                    {followUpMutation.isPending ? t.common.loading : t.routine.followUpSubmit}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      <div className="space-y-4 pt-2">
        <SmartRefillPanel />
        <RoutineOptimizerPanel />
      </div>
      <AddToRoutineModal open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  );
};
