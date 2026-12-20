export type SkinMetricKey =
  | 'acne'
  | 'pigmentation'
  | 'redness'
  | 'pores'
  | 'oiliness'
  | 'hydration'
  | 'wrinkles'
  | 'evenness';

export type MetricDirection = 'improved' | 'worsened' | 'unchanged';

export interface SkinMetricItem {
  key: SkinMetricKey;
  label_fa: string;
  score_before: number;
  score_after: number;
  change_percent: number;
  direction: MetricDirection;
  note_fa: string;
}

export interface SkinComparisonAnalysisResult {
  metrics: SkinMetricItem[];
  overall_score_before: number;
  overall_score_after: number;
  overall_change_percent: number;
  summary_fa: string;
  routine_suggestion_fa?: string;
  quality_warning: string | null;
  is_approximate?: boolean;
  unsuitable_reason?: string | null;
}

export interface RoutineSnapshotItem {
  productId: number;
  nameEn: string;
  nameFa: string;
  period: string;
  actives: string[];
}

export interface TrackingChatCardMeta {
  type: 'skin_tracking_result';
  checkinId: number;
  isBaseline: boolean;
  overallScoreBefore: number | null;
  overallScoreAfter: number;
  overallChangePercent: number;
  isApproximate: boolean;
  qualityWarning: string | null;
  earlyCheckinWarning: boolean;
  topChanges: Array<{
    key: SkinMetricKey;
    label_fa: string;
    change_percent: number;
    direction: MetricDirection;
  }>;
  summary_fa: string;
}

export const SKIN_METRIC_DEFINITIONS: Array<{
  key: SkinMetricKey;
  label_fa: string;
  label_en: string;
}> = [
  { key: 'acne', label_fa: 'جوش و آکنه', label_en: 'Acne & Blemishes' },
  { key: 'pigmentation', label_fa: 'لک و پیگمنتیشن', label_en: 'Pigmentation & Spots' },
  { key: 'redness', label_fa: 'قرمزی و التهاب', label_en: 'Redness & Calmness' },
  { key: 'pores', label_fa: 'منافذ', label_en: 'Pores Appearance' },
  { key: 'oiliness', label_fa: 'چربی و درخشندگی', label_en: 'Oiliness & Balance' },
  { key: 'hydration', label_fa: 'خشکی و آبرسانی', label_en: 'Hydration & Moisture' },
  { key: 'wrinkles', label_fa: 'چین‌وچروک و خطوط', label_en: 'Fine Lines & Wrinkles' },
  { key: 'evenness', label_fa: 'یکنواختی رنگ', label_en: 'Tone Evenness' },
];

export const SKIN_TRACKING_COPY = {
  notif7dTitle: 'یه هفته از روتینت گذشت 🎉',
  notif7dBody:
    'وقتشه ببینیم پوستت چقدر تغییر کرده. یه عکس جدید بگیر تا با عکس اول مقایسه‌اش کنیم.',
  notif2dTitle: 'یادآور پیگیری هفتگی پوست ✨',
  notif2dBody:
    'هنوز عکس پیگیری‌ات را نفرستاده‌ای. فقط ۳۰ ثانیه وقت می‌گیرد و می‌بینی روتین چه تأثیری داشته 💛',
  homeCardTitle: 'وقت پیگیری پوستته ✨',
  homeCardBody:
    'یک هفته است روتینت را شروع کرده‌ای. با یک عکس جدید، تغییرات پوستت را با درصد و جزئیات نشانت می‌دهیم.',
  homeCardButton: 'گرفتن عکس پیگیری',
  cameraTip: 'برای مقایسه دقیق‌تر، عکس را در همان نور و زاویه عکس اول بگیر.',
  cameraChecklist: [
    'نور طبیعی و یکنواخت (روبه‌روی پنجره)',
    'صورت کاملاً بدون آرایش و تمیز',
    'زاویه دقیقاً روبه‌رو و بدون کج کردن سر',
    'فاصله ثابت و مشخص با دوربین',
    'موها کامل کنار رفته از روی پیشانی و گونه‌ها',
  ],
  chatButtonTitle: '📸 ارسال عکس پیگیری هفتگی',
  chatDueText: 'وقت پیگیری پوستته! عکس جدید بفرست تا تغییراتت را ببینیم.',
  chatEarlyWarning: 'نتیجه ممکن است دقیق نباشد',
  chatNoBaselineText: 'اول یک عکس پایه بفرست تا هفته بعد مقایسه کنیم.',
  baselineSavedText: 'عکس پایه شما با موفقیت ذخیره شد. هفته بعد با عکس جدید مقایسه می‌کنیم ✨',
  approximateBadge: 'تقریبی',
} as const;

const DAY_MS = 86_400_000;

export interface IranClockParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dateKey: string;
}

export function getIranClockParts(date: Date = new Date()): IranClockParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const lookup = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value || '0');
  const year = lookup('year');
  const month = lookup('month');
  const day = lookup('day');
  const rawHour = lookup('hour');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = lookup('minute');
  const dateKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, hour, minute, dateKey };
}

/**
 * Iran window: 09:00 <= hour < 21:00 Asia/Tehran
 */
export function isWithinIranNotificationWindow(date: Date = new Date()): boolean {
  const { hour } = getIranClockParts(date);
  return hour >= 9 && hour < 21;
}

/**
 * Computes next valid 09:00 Asia/Tehran timestamp when outside 09:00–21:00 window.
 * Iran Standard Time is UTC+03:30 year-round (since Iran abolished DST in 2022).
 */
export function getNextIranNotificationTime(date: Date = new Date()): Date {
  const { year, month, day, hour } = getIranClockParts(date);
  if (hour >= 9 && hour < 21) {
    return new Date(date.getTime());
  }
  const TEHRAN_OFFSET_MS = 3.5 * 3600 * 1000;
  // Build UTC midnight of the Tehran calendar date, add 9h Tehran local, subtract UTC+3:30 offset
  const baseUtcMidnight = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  const targetDayShift = hour >= 21 ? DAY_MS : 0;
  return new Date(baseUtcMidnight + targetDayShift + 9 * 3600 * 1000 - TEHRAN_OFFSET_MS);
}

export type WeeklyTrackingDueStatus =
  | 'no_routine'
  | 'needs_baseline'
  | 'upcoming'
  | 'due_7d'
  | 'overdue_2d';

export interface ComputeTrackingScheduleInput {
  routineCreatedAt: Date | string | null | undefined;
  lastCheckInAt: Date | string | null | undefined;
  hasBaseline: boolean;
  last7DayNotifAt?: Date | string | null;
  last7DayNotifAnchor?: string | null;
  last2DayReminderAt?: Date | string | null;
  last2DayReminderAnchor?: string | null;
  notificationsEnabled: boolean;
  now?: Date;
}

export interface ComputedTrackingSchedule {
  anchorAt: string | null;
  anchorKey: string | null;
  dueStatus: WeeklyTrackingDueStatus;
  exactDaysElapsed: number;
  daysElapsed: number;
  daysUntilNext: number;
  isDue: boolean;
  isEarlyCheckIn: boolean;
  showHomeCard: boolean;
  withinIranWindow: boolean;
  nextNotificationAt: string | null;
  shouldTrigger7DayNotif: boolean;
  shouldTrigger2DayReminder: boolean;
  hasSent7DayForCycle: boolean;
  hasSent2DayForCycle: boolean;
}

function toValidDate(input: Date | string | null | undefined): Date | null {
  if (!input) return null;
  const d = input instanceof Date ? input : new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function computeWeeklyTrackingState(
  input: ComputeTrackingScheduleInput
): ComputedTrackingSchedule {
  const now = input.now ? new Date(input.now.getTime()) : new Date();
  const routineStart = toValidDate(input.routineCreatedAt);
  const lastCheckIn = toValidDate(input.lastCheckInAt);

  // Anchor is the latest tracking check-in if one exists, otherwise when the routine started
  const anchorDate =
    lastCheckIn && (!routineStart || lastCheckIn.getTime() >= routineStart.getTime())
      ? lastCheckIn
      : routineStart || lastCheckIn;

  const withinIranWindow = isWithinIranNotificationWindow(now);

  if (!anchorDate) {
    return {
      anchorAt: null,
      anchorKey: null,
      dueStatus: input.hasBaseline ? 'upcoming' : 'no_routine',
      exactDaysElapsed: 0,
      daysElapsed: 0,
      daysUntilNext: 7,
      isDue: false,
      isEarlyCheckIn: false,
      showHomeCard: false,
      withinIranWindow,
      nextNotificationAt: null,
      shouldTrigger7DayNotif: false,
      shouldTrigger2DayReminder: false,
      hasSent7DayForCycle: false,
      hasSent2DayForCycle: false,
    };
  }

  const anchorKey = anchorDate.toISOString();
  const elapsedMs = Math.max(0, now.getTime() - anchorDate.getTime());
  const exactDaysElapsed = elapsedMs / DAY_MS;
  const daysElapsed = Math.floor(exactDaysElapsed);
  const isDue = exactDaysElapsed >= 7;
  const daysUntilNext = isDue ? 0 : Math.max(1, Math.ceil(7 - exactDaysElapsed));

  const notif7Date = toValidDate(input.last7DayNotifAt);
  const notif2Date = toValidDate(input.last2DayReminderAt);

  const hasSent7DayForCycle = Boolean(
    notif7Date &&
      ((input.last7DayNotifAnchor && input.last7DayNotifAnchor === anchorKey) ||
        notif7Date.getTime() >= anchorDate.getTime())
  );

  const hasSent2DayForCycle = Boolean(
    notif2Date &&
      ((input.last2DayReminderAnchor && input.last2DayReminderAnchor === anchorKey) ||
        notif2Date.getTime() >= anchorDate.getTime())
  );

  // 2-day reminder becomes eligible strictly 2 days after the 7-day notification (or >= 9 days elapsed if missed)
  const twoDaysAfter7dMs = notif7Date
    ? now.getTime() - notif7Date.getTime() >= 2 * DAY_MS
    : exactDaysElapsed >= 9;

  const isOverdue2d = isDue && twoDaysAfter7dMs;

  let dueStatus: WeeklyTrackingDueStatus;
  if (!input.hasBaseline && !isDue) {
    dueStatus = 'needs_baseline';
  } else if (isOverdue2d) {
    dueStatus = 'overdue_2d';
  } else if (isDue) {
    dueStatus = 'due_7d';
  } else {
    dueStatus = 'upcoming';
  }

  const shouldTrigger7DayNotif =
    input.notificationsEnabled &&
    withinIranWindow &&
    isDue &&
    !hasSent7DayForCycle &&
    !hasSent2DayForCycle;

  // Enforce at most ONE 2-day reminder per cycle; automatically suppressed when anchor advances after upload
  const shouldTrigger2DayReminder =
    input.notificationsEnabled &&
    withinIranWindow &&
    isDue &&
    twoDaysAfter7dMs &&
    !hasSent2DayForCycle;

  // Show the Home card when 7+ days elapsed (works even if notifications are disabled!)
  const showHomeCard = isDue;

  const isEarlyCheckIn = input.hasBaseline && exactDaysElapsed < 7;

  const nextNotificationAt =
    isDue && (!hasSent7DayForCycle || (!hasSent2DayForCycle && twoDaysAfter7dMs))
      ? getNextIranNotificationTime(now).toISOString()
      : null;

  return {
    anchorAt: anchorKey,
    anchorKey,
    dueStatus,
    exactDaysElapsed: Math.round(exactDaysElapsed * 100) / 100,
    daysElapsed,
    daysUntilNext,
    isDue,
    isEarlyCheckIn,
    showHomeCard,
    withinIranWindow,
    nextNotificationAt,
    shouldTrigger7DayNotif,
    shouldTrigger2DayReminder,
    hasSent7DayForCycle,
    hasSent2DayForCycle,
  };
}

export function clampScore(val: unknown, fallback = 70): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(0, Math.round(n)));
}

export function computeDirectionFromDelta(changePercent: number): MetricDirection {
  if (Math.abs(changePercent) < 3) return 'unchanged';
  return changePercent > 0 ? 'improved' : 'worsened';
}

export function normalizeSkinComparisonResult(
  raw: Omit<Partial<SkinComparisonAnalysisResult>, 'metrics'> & {
    metrics?: Array<Partial<SkinMetricItem>>;
  }
): SkinComparisonAnalysisResult {
  const byKey = new Map<string, Partial<SkinMetricItem>>();
  for (const m of raw.metrics || []) {
    if (m && typeof m.key === 'string') {
      byKey.set(m.key, m);
    }
  }

  const normalizedMetrics: SkinMetricItem[] = SKIN_METRIC_DEFINITIONS.map((def) => {
    const found = byKey.get(def.key);
    const before = clampScore(found?.score_before, 68);
    const after = clampScore(found?.score_after, before);
    const rawChange =
      typeof found?.change_percent === 'number' && Number.isFinite(found.change_percent)
        ? Math.round(found.change_percent)
        : Math.round(after - before);
    const direction = computeDirectionFromDelta(rawChange);
    const finalChange = direction === 'unchanged' ? rawChange : rawChange;
    return {
      key: def.key,
      label_fa: def.label_fa,
      score_before: before,
      score_after: after,
      change_percent: finalChange,
      direction,
      note_fa:
        typeof found?.note_fa === 'string' && found.note_fa.trim()
          ? found.note_fa.trim()
          : 'وضعیت ظاهری در مقایسه با نوبت قبل بررسی شد.',
    };
  });

  const avgBefore = Math.round(
    normalizedMetrics.reduce((acc, m) => acc + m.score_before, 0) / normalizedMetrics.length
  );
  const avgAfter = Math.round(
    normalizedMetrics.reduce((acc, m) => acc + m.score_after, 0) / normalizedMetrics.length
  );

  const overallBefore = clampScore(raw.overall_score_before, avgBefore);
  const overallAfter = clampScore(raw.overall_score_after, avgAfter);
  const overallChange =
    typeof raw.overall_change_percent === 'number' && Number.isFinite(raw.overall_change_percent)
      ? Math.round(raw.overall_change_percent)
      : Math.round(overallAfter - overallBefore);

  const qualityWarning =
    typeof raw.quality_warning === 'string' && raw.quality_warning.trim().length > 0
      ? raw.quality_warning.trim()
      : null;

  return {
    metrics: normalizedMetrics,
    overall_score_before: overallBefore,
    overall_score_after: overallAfter,
    overall_change_percent: overallChange,
    summary_fa:
      typeof raw.summary_fa === 'string' && raw.summary_fa.trim()
        ? raw.summary_fa.trim()
        : 'مقایسه پوست شما با روتین فعلی انجام شد. ادامه مراقبت ملایم و ضدآفتاب روزانه توصیه می‌شود.',
    routine_suggestion_fa:
      typeof raw.routine_suggestion_fa === 'string' && raw.routine_suggestion_fa.trim()
        ? raw.routine_suggestion_fa.trim()
        : '',
    quality_warning: qualityWarning,
    is_approximate: Boolean(qualityWarning || raw.is_approximate),
    unsuitable_reason:
      typeof raw.unsuitable_reason === 'string' && raw.unsuitable_reason.trim()
        ? raw.unsuitable_reason.trim()
        : null,
  };
}
