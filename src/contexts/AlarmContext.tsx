import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { useApp } from './AppContext';
import { apiFetch } from '../lib/api';
import { formatNumber, Language } from '../i18n/translations';
import {
  isWithinIranNotificationWindow,
  SKIN_TRACKING_COPY,
} from '../lib/skinTrackingSchedule';
import type { SkinTrackingStatusResponse } from '../lib/skinTrackingApi';
import {
  AlarmScheduleEntry,
  dispatchSkincareNotification,
  getNotificationPermissionStatus,
  getRuntimePlatform,
  NotificationPermissionState,
  playAlarmChime,
  requestSkincareNotificationPermission,
  RuntimePlatform,
  syncNativeRoutineAlarms,
} from '../lib/notifications';

interface RoutineStepData {
  id: number;
  productId: number;
  period: 'morning' | 'evening' | 'weekly';
  stepOrder: number;
  scheduledTime: string;
  waitingSeconds: number;
  howToUseEn: string;
  howToUseFa: string;
  precautionsEn: string;
  precautionsFa: string;
  product: {
    id: number;
    nameEn: string;
    nameFa: string;
    brand: string;
    quantityEn?: string;
    quantityFa?: string;
  };
}

interface ActiveRoutineRes {
  routine: { id: number; titleEn: string; titleFa: string; tier: string } | null;
  steps: RoutineStepData[];
  todayLogs: Array<{ routineStepId: number; status: string }>;
}

interface ReminderRes {
  id: number;
  category: string;
  titleEn: string;
  titleFa: string;
  timeOfDay: string;
  enabled: boolean;
  quietStart: string;
  quietEnd: string;
}

export interface RoutineInstructionStep {
  id: number;
  stepOrder: number;
  productNameEn: string;
  productNameFa: string;
  actionEn: string;
  actionFa: string;
  waitingSeconds: number;
  precautionEn: string;
  precautionFa: string;
}

export interface ScheduledRoutineEvent {
  key: string;
  timeOfDay: string;
  hour: number;
  minute: number;
  period: 'morning' | 'evening' | 'weekly' | 'reminder';
  titleEn: string;
  titleFa: string;
  summaryEn: string;
  summaryFa: string;
  instructions: RoutineInstructionStep[];
  isFromRoutine: boolean;
}

export interface NextRoutineCountdown {
  event: ScheduledRoutineEvent;
  targetDate: Date;
  remainingSeconds: number;
  isTomorrow: boolean;
}

export type RoutineAlarmPeriod = 'morning' | 'evening' | 'weekly';

export interface AlarmPeriodPreferences {
  morning: boolean;
  evening: boolean;
  weekly: boolean;
}

interface AlarmContextValue {
  nextRoutine: NextRoutineCountdown | null;
  allScheduledEvents: ScheduledRoutineEvent[];
  alarmEnabled: boolean;
  soundEnabled: boolean;
  enabledPeriods: AlarmPeriodPreferences;
  notifPermission: NotificationPermissionState;
  runtimePlatform: RuntimePlatform;
  activeAlert: ScheduledRoutineEvent | null;
  snoozeUntil: number | null;
  toggleAlarmEnabled: () => Promise<void>;
  toggleSoundEnabled: () => void;
  togglePeriodAlarm: (period: RoutineAlarmPeriod) => void;
  enableNotifications: () => Promise<NotificationPermissionState>;
  triggerTestAlarm: () => Promise<void>;
  dismissActiveAlert: () => void;
  snoozeAlarm: (minutes?: number) => void;
  formatCountdown: (seconds: number, lang: Language) => string;
}

const AlarmContext = createContext<AlarmContextValue | null>(null);

function parseTimeString(raw: string | undefined, fallback: string): { timeOfDay: string; hour: number; minute: number } {
  const candidate = raw && /^\d{1,2}:\d{2}$/.test(raw.trim()) ? raw.trim() : fallback;
  const [hStr, mStr] = candidate.split(':');
  const hour = Math.min(23, Math.max(0, Number(hStr) || 0));
  const minute = Math.min(59, Math.max(0, Number(mStr) || 0));
  const padded = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { timeOfDay: padded, hour, minute };
}

export function formatCountdownDigits(totalSeconds: number, lang: Language): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) =>
    lang === 'fa'
      ? formatNumber(n, 'fa').padStart(2, '۰')
      : String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export const AlarmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, authUid, language, showToast } = useApp();
  const queryClient = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);

  // Track minute-level clock key instead of 1-second ticks so AlarmProvider never triggers app-wide 1Hz re-renders
  const [minuteKey, setMinuteKey] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}:${d.getMinutes()}`;
  });
  const [alarmEnabled, setAlarmEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem('beautyt_alarm_enabled') !== 'false';
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem('beautyt_alarm_sound') !== 'false';
  });
  const [enabledPeriods, setEnabledPeriods] = useState<AlarmPeriodPreferences>(() => {
    const defaults: AlarmPeriodPreferences = { morning: true, evening: true, weekly: true };
    if (typeof window === 'undefined') return defaults;
    try {
      const saved = localStorage.getItem('beautyt_alarm_periods');
      if (!saved) return defaults;
      const parsed = JSON.parse(saved);
      return {
        morning: parsed.morning !== false,
        evening: parsed.evening !== false,
        weekly: parsed.weekly !== false,
      };
    } catch {
      return defaults;
    }
  });
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionState>('default');
  const [runtimePlatform] = useState<RuntimePlatform>(() => getRuntimePlatform());
  const [activeAlert, setActiveAlert] = useState<ScheduledRoutineEvent | null>(null);
  const [snoozeUntil, setSnoozeUntil] = useState<number | null>(null);
  const [snoozedEvent, setSnoozedEvent] = useState<ScheduledRoutineEvent | null>(null);

  const firedKeysRef = useRef<Set<string>>(new Set());
  const trackingNotifSentRef = useRef<Set<string>>(new Set());

  const { data: routineData } = useQuery<ActiveRoutineRes>({
    queryKey: ['active-routine', authUid, today],
    queryFn: () => apiFetch<ActiveRoutineRes>(`/api/routines/active?date=${today}`),
    enabled: Boolean(isAuthenticated),
  });

  const { data: skinTrackingStatus } = useQuery<SkinTrackingStatusResponse>({
    queryKey: ['skin-tracking-status', authUid],
    queryFn: () =>
      apiFetch<SkinTrackingStatusResponse>(
        `/api/skin-tracking/status?notificationsEnabled=${alarmEnabled && notifPermission === 'granted'}`
      ),
    enabled: Boolean(isAuthenticated),
    refetchInterval: 5 * 60_000,
  });

  const { data: reminders = [] } = useQuery<ReminderRes[]>({
    queryKey: ['reminders', authUid],
    queryFn: () => apiFetch<ReminderRes[]>('/api/reminders'),
    enabled: Boolean(isAuthenticated),
  });

  useEffect(() => {
    getNotificationPermissionStatus().then(setNotifPermission);
  }, []);

  // Minute-boundary poll (updates only when the HH:MM changes, keeping all pages crisp)
  useEffect(() => {
    const checkMinute = () => {
      const d = new Date();
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}:${d.getMinutes()}`;
      setMinuteKey((prev) => (prev === key ? prev : key));
    };
    const id = window.setInterval(checkMinute, 5000);
    return () => window.clearInterval(id);
  }, []);

  // Build sorted list of daily scheduled events + instructions
  const allScheduledEvents = useMemo<ScheduledRoutineEvent[]>(() => {
    const events: ScheduledRoutineEvent[] = [];
    const steps = routineData?.steps || [];
    const completedSet = new Set(
      (routineData?.todayLogs || [])
        .filter((l) => l.status === 'completed')
        .map((l) => l.routineStepId)
    );

    const periodBuckets = new Map<string, RoutineStepData[]>();
    for (const s of steps) {
      const bucketKey = s.period;
      const arr = periodBuckets.get(bucketKey) || [];
      arr.push(s);
      periodBuckets.set(bucketKey, arr);
    }

    const periodDefaults: Record<'morning' | 'evening' | 'weekly', { time: string; en: string; fa: string }> = {
      morning: { time: '07:30', en: 'Morning Skincare Routine', fa: 'روتین مراقبت صبح' },
      evening: { time: '21:00', en: 'Evening Skincare Routine', fa: 'روتین مراقبت شب' },
      weekly: { time: '21:30', en: 'Weekly Targeted Treatment', fa: 'مراقبت تخصصی هفتگی' },
    };

    (['morning', 'evening', 'weekly'] as const).forEach((period) => {
      const bucket = (periodBuckets.get(period) || []).sort((a, b) => a.stepOrder - b.stepOrder);
      if (bucket.length === 0) return;

      // Prefer remaining incomplete steps for today's instruction list, or full list for next cycle
      const pendingSteps = bucket.filter((st) => !completedSet.has(st.id));
      const relevantSteps = pendingSteps.length > 0 ? pendingSteps : bucket;
      const parsedTime = parseTimeString(relevantSteps[0]?.scheduledTime, periodDefaults[period].time);

      const summaryEn = relevantSteps
        .map((st, idx) => `${idx + 1}. ${st.product.nameEn}`)
        .join(' → ');
      const summaryFa = relevantSteps
        .map((st, idx) => `${formatNumber(idx + 1, 'fa')}. ${st.product.nameFa}`)
        .join(' ← ');

      events.push({
        key: `routine-${period}-${parsedTime.timeOfDay}`,
        timeOfDay: parsedTime.timeOfDay,
        hour: parsedTime.hour,
        minute: parsedTime.minute,
        period,
        titleEn: periodDefaults[period].en,
        titleFa: periodDefaults[period].fa,
        summaryEn,
        summaryFa,
        instructions: relevantSteps.map((st) => ({
          id: st.id,
          stepOrder: st.stepOrder,
          productNameEn: st.product.nameEn,
          productNameFa: st.product.nameFa,
          actionEn: st.howToUseEn,
          actionFa: st.howToUseFa,
          waitingSeconds: st.waitingSeconds,
          precautionEn: st.precautionsEn,
          precautionFa: st.precautionsFa,
        })),
        isFromRoutine: true,
      });
    });

    // Include enabled custom reminders
    for (const rem of reminders) {
      if (!rem.enabled) continue;
      const parsedTime = parseTimeString(rem.timeOfDay, '13:00');
      const alreadySameMinute = events.some((ev) => ev.timeOfDay === parsedTime.timeOfDay);
      if (alreadySameMinute) continue;

      events.push({
        key: `reminder-${rem.id}-${parsedTime.timeOfDay}`,
        timeOfDay: parsedTime.timeOfDay,
        hour: parsedTime.hour,
        minute: parsedTime.minute,
        period: 'reminder',
        titleEn: rem.titleEn,
        titleFa: rem.titleFa,
        summaryEn: 'Follow your scheduled skincare check-in and hydration step.',
        summaryFa: 'یادآور مراقبت پوست: وضعیت پوست را بررسی و مرحله ثبت‌شده را انجام دهید.',
        instructions: [
          {
            id: rem.id,
            stepOrder: 1,
            productNameEn: rem.titleEn,
            productNameFa: rem.titleFa,
            actionEn:
              rem.category === 'sunscreen'
                ? 'Reapply broad-spectrum SPF evenly across face and neck.'
                : 'Check skin comfort, apply gentle care step, and log completion.',
            actionFa:
              rem.category === 'sunscreen'
                ? 'ضدآفتاب را به اندازه کافی روی صورت و گردن تمدید کنید.'
                : 'مراحل مراقبت پوستی این نوبت را با آرامش انجام داده و ثبت کنید.',
            waitingSeconds: 0,
            precautionEn: 'Use clean hands and lukewarm water when cleansing.',
            precautionFa: 'پیش از تماس با صورت دست‌ها را بشویید.',
          },
        ],
        isFromRoutine: false,
      });
    }

    // Fallback baseline guide when no routine steps or reminders exist yet
    if (events.length === 0) {
      events.push(
        {
          key: 'baseline-morning',
          timeOfDay: '08:00',
          hour: 8,
          minute: 0,
          period: 'morning',
          titleEn: 'Morning Hydration & SPF Routine',
          titleFa: 'روتین صبح: آبرسانی و ضدآفتاب',
          summaryEn: '1. Gentle Cleanser → 2. Hydrating Serum → 3. Broad-Spectrum SPF 50+',
          summaryFa: '۱. شوینده ملایم · ۲. سرم آبرسان · ۳. ضدآفتاب طیف‌گسترده SPF 50+',
          instructions: [
            {
              id: -1,
              stepOrder: 1,
              productNameEn: 'Gentle Amino Cleanser',
              productNameFa: 'شوینده ملایم آمینو',
              actionEn: 'Wash face for 45 seconds with lukewarm water and pat gently dry.',
              actionFa: 'صورت را به مدت ۴۵ ثانیه با آب ولرم بشویید و با حوله تمیز به‌آرامی خشک کنید.',
              waitingSeconds: 0,
              precautionEn: 'Avoid hot water to protect your skin barrier.',
              precautionFa: 'از آب داغ برای شستشو استفاده نکنید.',
            },
            {
              id: -2,
              stepOrder: 2,
              productNameEn: 'Mineral Sheer SPF 50+',
              productNameFa: 'ضدآفتاب مینرال SPF 50+',
              actionEn: 'Apply two-finger length across face and neck 15 minutes before daylight.',
              actionFa: 'به اندازه دو بند انگشت روی صورت و گردن ۱۵ دقیقه قبل از خروج از منزل بزنید.',
              waitingSeconds: 0,
              precautionEn: 'Reapply every 2 hours if outdoors.',
              precautionFa: 'در فضای باز هر ۲ ساعت تمدید شود.',
            },
          ],
          isFromRoutine: false,
        },
        {
          key: 'baseline-evening',
          timeOfDay: '21:30',
          hour: 21,
          minute: 30,
          period: 'evening',
          titleEn: 'Evening Barrier Recovery Routine',
          titleFa: 'روتین شب: پاکسازی و ترمیم سد پوستی',
          summaryEn: '1. Gentle Cleanse → 2. Recovery Serum → 3. Ceramide Barrier Cream',
          summaryFa: '۱. پاکسازی ملایم · ۲. سرم بازسازی‌کننده · ۳. کرم سرامیدی شب',
          instructions: [
            {
              id: -3,
              stepOrder: 1,
              productNameEn: 'Gentle Cleanse & Barrier Cream',
              productNameFa: 'پاکسازی ملایم و کرم سرامید شب',
              actionEn: 'Remove daytime SPF cleanly, wait 45 seconds after serum, then seal moisture with ceramide cream.',
              actionFa: 'ضدآفتاب روزانه را کامل بشویید، پس از سرم ۴۵ ثانیه صبر کنید و با کرم سرامیدی رطوبت را قفل کنید.',
              waitingSeconds: 45,
              precautionEn: 'Do not layer strong acids with retinoids on the same night.',
              precautionFa: 'لایه‌بردار اسیدی و رتینوئید را در یک شب با هم استفاده نکنید.',
            },
          ],
          isFromRoutine: false,
        }
      );
    }

    return events.sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  }, [routineData, reminders]);

  // Compute Next Routine Countdown from current minute schedule
  const nextRoutine = useMemo<NextRoutineCountdown | null>(() => {
    if (allScheduledEvents.length === 0) return null;
    const nowMs = Date.now();
    const now = new Date(nowMs);

    let chosen: { event: ScheduledRoutineEvent; targetDate: Date; isTomorrow: boolean } | null = null;
    for (const ev of allScheduledEvents) {
      const candidate = new Date(now);
      candidate.setHours(ev.hour, ev.minute, 0, 0);
      if (candidate.getTime() > nowMs) {
        chosen = { event: ev, targetDate: candidate, isTomorrow: false };
        break;
      }
    }

    if (!chosen) {
      const firstTomorrow = allScheduledEvents[0];
      const candidate = new Date(now);
      candidate.setDate(candidate.getDate() + 1);
      candidate.setHours(firstTomorrow.hour, firstTomorrow.minute, 0, 0);
      chosen = { event: firstTomorrow, targetDate: candidate, isTomorrow: true };
    }

    const remainingSeconds = Math.max(
      0,
      Math.floor((chosen.targetDate.getTime() - nowMs) / 1000)
    );
    return {
      event: chosen.event,
      targetDate: chosen.targetDate,
      remainingSeconds,
      isTomorrow: chosen.isTomorrow,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allScheduledEvents, minuteKey]);

  const nextRoutineRef = useRef<NextRoutineCountdown | null>(nextRoutine);
  useEffect(() => {
    nextRoutineRef.current = nextRoutine;
  }, [nextRoutine]);

  // Only sync and fire alarms for periods the user opted into (custom reminders already use rem.enabled)
  const alertableEvents = useMemo(
    () =>
      allScheduledEvents.filter((ev) =>
        ev.period === 'reminder' ? true : enabledPeriods[ev.period]
      ),
    [allScheduledEvents, enabledPeriods]
  );

  // Keep Android native OS LocalNotifications synced whenever schedule or enabled state changes
  useEffect(() => {
    const entries: AlarmScheduleEntry[] = alertableEvents.map((ev, idx) => ({
      id: idx + 1,
      hour: ev.hour,
      minute: ev.minute,
      title: language === 'fa' ? `Cafe Beauty · ${ev.titleFa}` : `Cafe Beauty · ${ev.titleEn}`,
      body: language === 'fa' ? ev.summaryFa : ev.summaryEn,
    }));
    syncNativeRoutineAlarms(entries, alarmEnabled);
  }, [alertableEvents, alarmEnabled, language]);

  // Listen for user tapping Android native notification (bound once on native platform)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let removeListener: (() => Promise<void>) | undefined;
    LocalNotifications.addListener('localNotificationActionPerformed', () => {
      const currentNext = nextRoutineRef.current;
      if (currentNext) {
        setActiveAlert(currentNext.event);
      }
    })
      .then((handle) => {
        removeListener = () => handle.remove();
      })
      .catch(() => {});
    return () => {
      removeListener?.().catch(() => {});
    };
  }, []);

  // Dedicated timer for snooze alarm
  useEffect(() => {
    if (!alarmEnabled || !snoozeUntil || !snoozedEvent) return;
    const delay = Math.max(0, snoozeUntil - Date.now());
    const timeoutId = window.setTimeout(() => {
      setSnoozeUntil(null);
      setActiveAlert(snoozedEvent);
      if (soundEnabled) playAlarmChime();
      dispatchSkincareNotification({
        title: language === 'fa' ? `یادآور (تعویق): ${snoozedEvent.titleFa}` : `Snoozed Alarm: ${snoozedEvent.titleEn}`,
        body: language === 'fa' ? snoozedEvent.summaryFa : snoozedEvent.summaryEn,
        tag: `beautyt-snooze-${Date.now()}`,
        requireInteraction: true,
      });
    }, delay);
    return () => window.clearTimeout(timeoutId);
  }, [alarmEnabled, snoozeUntil, snoozedEvent, soundEnabled, language]);

  // Trigger Active Alarm & PWA/Android Notification when scheduled minute hits
  useEffect(() => {
    if (!alarmEnabled) return;
    const now = new Date();
    const hh = now.getHours();
    const mm = now.getMinutes();
    const dateKey = now.toISOString().slice(0, 10);

    for (const ev of alertableEvents) {
      if (ev.hour === hh && ev.minute === mm) {
        const fireKey = `${dateKey}|${ev.key}`;
        if (!firedKeysRef.current.has(fireKey)) {
          firedKeysRef.current.add(fireKey);
          setActiveAlert(ev);
          if (soundEnabled) playAlarmChime();
          dispatchSkincareNotification({
            title: language === 'fa' ? `زمان ${ev.titleFa}` : `Time for ${ev.titleEn}`,
            body: language === 'fa' ? ev.summaryFa : ev.summaryEn,
            tag: fireKey,
            requireInteraction: true,
          });
          break;
        }
      }
    }
  }, [alarmEnabled, alertableEvents, language, minuteKey, soundEnabled]);

  // Weekly Skin Tracking 7-day notification & single 2-day reminder (09:00–21:00 Iran time only)
  useEffect(() => {
    if (!isAuthenticated || !alarmEnabled || notifPermission !== 'granted') return;
    const schedule = skinTrackingStatus?.schedule;
    if (!schedule || !schedule.anchorKey || !schedule.isDue) return;
    if (!isWithinIranNotificationWindow(new Date())) return;

    const anchorKey = schedule.anchorKey;
    const shouldSend7d = !schedule.hasSent7DayForCycle && !schedule.hasSent2DayForCycle;
    const shouldSend2d =
      !shouldSend7d &&
      schedule.dueStatus === 'overdue_2d' &&
      !schedule.hasSent2DayForCycle;

    if (shouldSend7d) {
      const guardKey = `7d|${anchorKey}`;
      if (trackingNotifSentRef.current.has(guardKey)) return;
      trackingNotifSentRef.current.add(guardKey);

      void dispatchSkincareNotification({
        title: SKIN_TRACKING_COPY.notif7dTitle,
        body: SKIN_TRACKING_COPY.notif7dBody,
        tag: `cb-skin-tracking-7d-${anchorKey.slice(0, 10)}`,
        requireInteraction: true,
      }).then((sent) => {
        if (sent) {
          void apiFetch('/api/skin-tracking/ack-notification', {
            method: 'POST',
            body: JSON.stringify({ kind: '7d', anchorKey }),
          })
            .then(() => {
              queryClient.invalidateQueries({ queryKey: ['skin-tracking-status', authUid] });
            })
            .catch(() => {});
        }
      });
    } else if (shouldSend2d) {
      const guardKey = `2d|${anchorKey}`;
      if (trackingNotifSentRef.current.has(guardKey)) return;
      trackingNotifSentRef.current.add(guardKey);

      void dispatchSkincareNotification({
        title: SKIN_TRACKING_COPY.notif2dTitle,
        body: SKIN_TRACKING_COPY.notif2dBody,
        tag: `cb-skin-tracking-2d-${anchorKey.slice(0, 10)}`,
        requireInteraction: true,
      }).then((sent) => {
        if (sent) {
          void apiFetch('/api/skin-tracking/ack-notification', {
            method: 'POST',
            body: JSON.stringify({ kind: '2d', anchorKey }),
          })
            .then(() => {
              queryClient.invalidateQueries({ queryKey: ['skin-tracking-status', authUid] });
            })
            .catch(() => {});
        }
      });
    }
  }, [alarmEnabled, authUid, isAuthenticated, minuteKey, notifPermission, queryClient, skinTrackingStatus]);

  const enableNotifications = useCallback(async () => {
    const status = await requestSkincareNotificationPermission();
    setNotifPermission(status);
    if (status === 'granted') {
      await dispatchSkincareNotification({
        title: language === 'fa' ? 'اعلان‌های Cafe Beauty فعال شد' : 'Cafe Beauty Alerts Enabled',
        body:
          language === 'fa'
            ? 'در زمان هر نوبت روتین، آلارم و راهنمای مراحل برای شما ارسال می‌شود.'
            : 'Routine countdown alarms and step instructions are now active.',
        tag: 'beautyt-welcome-notif',
      });
      showToast(
        language === 'fa'
          ? 'اعلان و آلارم روتین فعال شد'
          : 'Routine alarm notifications enabled'
      );
    } else if (status === 'denied') {
      showToast(
        language === 'fa'
          ? 'دسترسی اعلان در تنظیمات مرورگر یا گوشی مسدود شده است'
          : 'Notifications are blocked in browser or device settings'
      );
    }
    return status;
  }, [language, showToast]);

  const toggleAlarmEnabled = useCallback(async () => {
    const next = !alarmEnabled;
    setAlarmEnabled(next);
    localStorage.setItem('beautyt_alarm_enabled', String(next));
    if (next && notifPermission !== 'granted') {
      await enableNotifications();
    } else {
      showToast(
        next
          ? language === 'fa'
            ? 'آلارم روتین فعال شد'
            : 'Routine alarm enabled'
          : language === 'fa'
          ? 'آلارم روتین موقتاً خاموش شد'
          : 'Routine alarm paused'
      );
    }
  }, [alarmEnabled, enableNotifications, language, notifPermission, showToast]);

  const toggleSoundEnabled = useCallback(() => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    localStorage.setItem('beautyt_alarm_sound', String(next));
  }, [soundEnabled]);

  const togglePeriodAlarm = useCallback((period: RoutineAlarmPeriod) => {
    setEnabledPeriods((prev) => {
      const next = { ...prev, [period]: !prev[period] };
      localStorage.setItem('beautyt_alarm_periods', JSON.stringify(next));
      return next;
    });
  }, []);

  const triggerTestAlarm = useCallback(async () => {
    let perm = notifPermission;
    if (perm !== 'granted') {
      perm = await requestSkincareNotificationPermission();
      setNotifPermission(perm);
    }
    const target = nextRoutine?.event || allScheduledEvents[0];
    if (!target) return;

    if (soundEnabled) playAlarmChime();
    setActiveAlert(target);

    const sent = await dispatchSkincareNotification({
      title: language === 'fa' ? `آلارم روتین: ${target.titleFa}` : `Routine Alarm: ${target.titleEn}`,
      body: language === 'fa' ? target.summaryFa : target.summaryEn,
      tag: `beautyt-test-${Date.now()}`,
      requireInteraction: true,
    });

    if (!sent && perm !== 'granted') {
      showToast(
        language === 'fa'
          ? 'آلارم داخل برنامه اجرا شد؛ برای اعلان سیستم دسترسی را تایید کنید'
          : 'In-app alarm triggered; allow notification permission for system alerts'
      );
    }
  }, [allScheduledEvents, language, nextRoutine, notifPermission, showToast, soundEnabled]);

  const dismissActiveAlert = useCallback(() => {
    setActiveAlert(null);
  }, []);

  const snoozeAlarm = useCallback(
    (minutes = 10) => {
      if (activeAlert) {
        setSnoozedEvent(activeAlert);
        setSnoozeUntil(Date.now() + minutes * 60_000);
        setActiveAlert(null);
        showToast(
          language === 'fa'
            ? `آلارم برای ${formatNumber(minutes, 'fa')} دقیقه به تعویق افتاد`
            : `Alarm snoozed for ${minutes} minutes`
        );
      }
    },
    [activeAlert, language, showToast]
  );

  const value = useMemo<AlarmContextValue>(
    () => ({
      nextRoutine,
      allScheduledEvents,
      alarmEnabled,
      soundEnabled,
      enabledPeriods,
      notifPermission,
      runtimePlatform,
      activeAlert,
      snoozeUntil,
      toggleAlarmEnabled,
      toggleSoundEnabled,
      togglePeriodAlarm,
      enableNotifications,
      triggerTestAlarm,
      dismissActiveAlert,
      snoozeAlarm,
      formatCountdown: formatCountdownDigits,
    }),
    [
      activeAlert,
      alarmEnabled,
      allScheduledEvents,
      dismissActiveAlert,
      enableNotifications,
      enabledPeriods,
      nextRoutine,
      notifPermission,
      runtimePlatform,
      snoozeAlarm,
      snoozeUntil,
      soundEnabled,
      toggleAlarmEnabled,
      togglePeriodAlarm,
      toggleSoundEnabled,
      triggerTestAlarm,
    ]
  );

  return <AlarmContext.Provider value={value}>{children}</AlarmContext.Provider>;
};

export function useAlarm() {
  const ctx = useContext(AlarmContext);
  if (!ctx) throw new Error('useAlarm must be used inside AlarmProvider');
  return ctx;
}
