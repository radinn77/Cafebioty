import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlarmClock,
  ChevronDown,
  ChevronUp,
  Clock,
  Settings,
  ShieldAlert,
  Timer,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { useAlarm } from '../contexts/AlarmContext';
import { formatNumber } from '../i18n/translations';

export const NextRoutineAlarmCard: React.FC<{ variant?: 'full' | 'compact' | 'timer-only' }> = ({
  variant = 'full',
}) => {
  const { language } = useApp();
  const { nextRoutine, alarmEnabled, snoozeUntil, formatCountdown } = useAlarm();

  const [showInstructions, setShowInstructions] = useState(variant === 'full');
  const [localNowMs, setLocalNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!nextRoutine) return;
    setLocalNowMs(Date.now());
    const id = window.setInterval(() => setLocalNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [nextRoutine]);

  if (!nextRoutine) return null;

  const { event, targetDate, isTomorrow } = nextRoutine;
  const remainingSeconds = Math.max(0, Math.floor((targetDate.getTime() - localNowMs) / 1000));
  const countdownText = formatCountdown(remainingSeconds, language);
  const formattedClock =
    language === 'fa'
      ? event.timeOfDay
          .split(':')
          .map((part) => formatNumber(Number(part), 'fa').padStart(2, '۰'))
          .join(':')
      : event.timeOfDay;

  // Minimal Home variant: ONLY Next Routine Name + Scheduled Clock + Live Countdown Timer
  if (variant === 'timer-only') {
    return (
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        aria-label={language === 'fa' ? 'تایمر و اسم روتین بعدی' : 'Next Routine Timer'}
      >
        <Link
          to="/routine"
          className="rounded-3xl home-seamless-panel px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between gap-3 transition-all"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#DF6B92]/18 to-[#EE8FAD]/26 flex items-center justify-center shrink-0">
              <AlarmClock className="w-5 h-5 text-[#C8537A] dark:text-[#F2A0BA]" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA] tabular-nums">
                {language === 'fa' ? 'روتین بعدی' : 'Next Routine'} · {formattedClock}
                {isTomorrow ? (language === 'fa' ? ' (فردا)' : ' (Tomorrow)') : ''}
              </p>
              <h2 className="font-display text-sm sm:text-base font-extrabold truncate text-[var(--text-primary)]">
                {language === 'fa' ? event.titleFa : event.titleEn}
              </h2>
            </div>
          </div>

          <div className="px-3.5 py-2 rounded-2xl home-seamless-sub flex items-center gap-2 shrink-0">
            <Timer className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA] shrink-0" />
            <span
              dir="ltr"
              className="text-base sm:text-lg font-extrabold tracking-wider tabular-nums text-[#C8537A] dark:text-[#F2A0BA]"
            >
              {countdownText}
            </span>
          </div>
        </Link>
      </motion.section>
    );
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      aria-label={language === 'fa' ? 'تایمر نوبت بعدی روتین' : 'Next Routine Timer'}
      className="rounded-3xl glass-panel border !border-[#E27396]/30 dark:!border-[#E88AA8]/22 p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#DF6B92]/20 to-[#EE8FAD]/28 border border-[#E27396]/35 flex items-center justify-center shrink-0">
            <AlarmClock
              className={`w-6 h-6 ${
                alarmEnabled
                  ? 'text-[#C8537A] dark:text-[#F2A0BA]'
                  : 'text-[var(--text-muted)]'
              }`}
            />
          </div>

          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <span className="font-bold text-[#C8537A] dark:text-[#F2A0BA]">
                {language === 'fa' ? 'نوبت بعدی روتین' : 'Next Routine'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold tabular-nums">
                {language === 'fa' ? `ساعت ${formattedClock}` : `At ${formattedClock}`}{' '}
                {isTomorrow ? (language === 'fa' ? '(فردا)' : '(Tomorrow)') : ''}
              </span>
            </div>

            <h2 className="font-display text-base sm:text-lg font-extrabold truncate">
              {language === 'fa' ? event.titleFa : event.titleEn}
            </h2>

            {snoozeUntil && (
              <p className="text-[11px] font-semibold text-[#C8537A] dark:text-[#F2A0BA] tabular-nums">
                {language === 'fa'
                  ? 'حالت تعویق ۱۰ دقیقه‌ای فعال است'
                  : '10-minute snooze active'}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <div className="px-3.5 py-2 rounded-2xl glass-sub border border-[#E27396]/28 flex items-center gap-2">
            <Timer className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />
            <span
              dir="ltr"
              className="text-base sm:text-lg font-extrabold tracking-wider tabular-nums text-[#C8537A] dark:text-[#F2A0BA]"
            >
              {countdownText}
            </span>
          </div>

          <Link
            to="/profile?tab=settings"
            title={language === 'fa' ? 'تنظیمات و تست یادآور' : 'Notification Settings'}
            className="min-h-[40px] px-3.5 rounded-full glass-sub border border-white/60 dark:border-white/15 text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#E27396]/45 whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5 text-[#C8537A] dark:text-[#F2A0BA]" />
            <span>{language === 'fa' ? 'تنظیم اعلان' : 'Alerts'}</span>
          </Link>
        </div>
      </div>

      {/* What To Do Instructions Summary + Collapsible Step-by-Step Guide */}
      <div className="rounded-2xl glass-sub border border-white/60 dark:border-white/12 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA]">
              {language === 'fa' ? 'مراحل این نوبت:' : 'Session overview:'}
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
              {language === 'fa' ? event.summaryFa : event.summaryEn}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowInstructions((v) => !v)}
            className="min-h-[34px] px-3 rounded-full glass-panel text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>
              {showInstructions
                ? language === 'fa'
                  ? 'بستن'
                  : 'Hide'
                : language === 'fa'
                ? 'راهنمای مراحل'
                : 'Steps'}
            </span>
            {showInstructions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {showInstructions && (
          <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
            {event.instructions.map((step, idx) => (
              <div
                key={`${step.id}-${idx}`}
                className="rounded-xl bg-white/45 dark:bg-white/[0.04] border border-white/60 dark:border-white/10 p-2.5 space-y-1 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-[var(--text-primary)]">
                    {formatNumber(idx + 1, language)}.{' '}
                    {language === 'fa' ? step.productNameFa : step.productNameEn}
                  </span>
                  {step.waitingSeconds > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA] tabular-nums">
                      <Clock className="w-3 h-3" />
                      {language === 'fa'
                        ? `مکث ${formatNumber(step.waitingSeconds, 'fa')} ثانیه`
                        : `Wait ${step.waitingSeconds}s`}
                    </span>
                  )}
                </div>
                <p className="text-[var(--text-muted)] leading-relaxed">
                  {language === 'fa' ? step.actionFa : step.actionEn}
                </p>
                {step.precautionEn && (
                  <p className="inline-flex items-start gap-1.5 text-[11px] text-[var(--text-muted)] opacity-90">
                    <ShieldAlert className="w-3.5 h-3.5 text-[#C8537A] dark:text-[#F2A0BA] shrink-0 mt-0.5" />
                    <span>{language === 'fa' ? step.precautionFa : step.precautionEn}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.section>
  );
};
