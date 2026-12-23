import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Home,
  MapPin,
  Package,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatDateLocalized, Language } from '../i18n/translations';

export type FulfillmentStageKey = 'confirmed' | 'preparing' | 'shipped' | 'delivered';

export interface OrderShippingDetailsMeta {
  fullName?: string;
  phone?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  trackingCode?: string;
  stageTimestamps?: Record<string, string>;
}

export interface OrderTrackingTimelineProps {
  orderNumber: string;
  status: string;
  paymentStatus: string;
  createdAt: string;
  zarinpalRefId?: string | null;
  shippingDetails?: OrderShippingDetailsMeta | null;
  language: Language;
  onCopyTracking?: (code: string) => void;
  highlightNew?: boolean;
}

interface StageConfig {
  key: FulfillmentStageKey;
  titleFa: string;
  titleEn: string;
  shortFa: string;
  shortEn: string;
  descFa: string;
  descEn: string;
  badgeFa: string;
  badgeEn: string;
}

const STAGES: StageConfig[] = [
  {
    key: 'confirmed',
    titleFa: 'تایید پرداخت و ثبت سفارش',
    titleEn: 'Payment Verified & Confirmed',
    shortFa: 'تایید سفارش',
    shortEn: 'Confirmed',
    descFa: 'پرداخت با موفقیت تایید شد و سفارش شما وارد صف آماده‌سازی cafebioty گردید.',
    descEn: 'Payment verified and your order is queued at cafebioty fulfillment.',
    badgeFa: 'تراکنش تایید شد',
    badgeEn: 'Payment Verified',
  },
  {
    key: 'preparing',
    titleFa: 'پردازش و بسته‌بندی تخصصی',
    titleEn: 'Processing & Skincare Packing',
    shortFa: 'پردازش بسته',
    shortEn: 'Processing',
    descFa: 'کنترل کیفی محصولات، پلمب بهداشتی و بسته‌بندی محافظ دما در حال انجام است.',
    descEn: 'Quality verification, hygiene sealing, and protective packaging are underway.',
    badgeFa: 'در حال آماده‌سازی',
    badgeEn: 'Packing Now',
  },
  {
    key: 'shipped',
    titleFa: 'تایید پستچی و تحویل به پست',
    titleEn: 'Courier Verified & Handed to Post',
    shortFa: 'تحویل به پست',
    shortEn: 'With Courier',
    descFa: 'بسته توسط پستچی تحویل گرفته و تایید شد؛ مرسوله اکنون در مسیر نشانی شماست.',
    descEn: 'Verified and picked up by postal courier — your parcel is on the way.',
    badgeFa: 'تایید شده توسط پست',
    badgeEn: 'Courier Verified',
  },
  {
    key: 'delivered',
    titleFa: 'تحویل داده شده به مشتری',
    titleEn: 'Delivered to You',
    shortFa: 'تحویل شده',
    shortEn: 'Delivered',
    descFa: 'مرسوله با موفقیت به دست شما رسید. مراقبت از پوستتان نوش جان!',
    descEn: 'Order arrived safely at your doorstep. Enjoy your skincare ritual!',
    badgeFa: 'تحویل کامل شد',
    badgeEn: 'Completed',
  },
];

function resolveStageIndex(status: string, paymentStatus: string): number {
  if (status === 'cancelled') return -2;
  if (status === 'returned') return -3;
  if (status === 'delivered') return 3;
  if (status === 'handed_to_carrier' || status === 'shipped' || status === 'out_for_delivery') return 2;
  if (status === 'preparing') return 1;
  if (status === 'confirmed' || paymentStatus === 'paid') return 0;
  return -1; // awaiting_payment
}

const StageIllustration: React.FC<{
  stage: FulfillmentStageKey;
  city?: string;
  language: Language;
  reducedMotion: boolean;
}> = ({ stage, city, language, reducedMotion }) => {
  if (stage === 'confirmed') {
    return (
      <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
        {!reducedMotion && (
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0.85, opacity: 0.45 }}
            animate={{ scale: [0.9, 1.45], opacity: [0.45, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeOut' }}
            className="absolute inset-1 rounded-full bg-[#E27396]/35"
          />
        )}
        <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-[#DF6B92] to-[#EE8FAD] text-white shadow-md shadow-[#E27396]/30 flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-8 h-8" fill="none" aria-hidden="true">
            <motion.circle
              cx="18"
              cy="18"
              r="13"
              stroke="white"
              strokeOpacity="0.45"
              strokeWidth="2"
              initial={reducedMotion ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
            />
            <motion.path
              d="M11.5 18.5L16 23L25 13.5"
              stroke="white"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={reducedMotion ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.45, delay: 0.12, ease: 'easeOut' }}
            />
          </svg>
        </div>
      </div>
    );
  }

  if (stage === 'preparing') {
    return (
      <div className="relative w-20 h-16 shrink-0 flex items-center justify-center">
        {!reducedMotion && (
          <motion.svg
            viewBox="0 0 64 64"
            className="absolute inset-0 w-16 h-16 mx-auto text-[#E27396]"
            fill="none"
            aria-hidden="true"
            animate={{ rotate: 360 }}
            transition={{ duration: 7, repeat: Infinity, ease: 'linear' }}
          >
            <circle
              cx="32"
              cy="32"
              r="28"
              stroke="currentColor"
              strokeOpacity="0.28"
              strokeWidth="2"
              strokeDasharray="10 8"
              strokeLinecap="round"
            />
          </motion.svg>
        )}
        <div className="relative w-12 h-12 rounded-2xl bg-[#FCEAF0] border border-[#E27396]/25 flex items-center justify-center overflow-hidden">
          <motion.div
            animate={reducedMotion ? undefined : { y: [0, -3, 0], scale: [1, 1.05, 1] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            className="text-[#C8537A]"
          >
            <Package className="w-6 h-6" />
          </motion.div>
          {!reducedMotion && (
            <motion.span
              aria-hidden="true"
              animate={{ opacity: [0.2, 1, 0.2], scale: [0.75, 1.15, 0.75] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute top-1.5 end-1.5 text-[#E27396]"
            >
              <Sparkles className="w-3 h-3" />
            </motion.span>
          )}
        </div>
      </div>
    );
  }

  if (stage === 'shipped') {
    return (
      <div
        dir="ltr"
        className="relative w-36 sm:w-44 h-16 shrink-0 rounded-2xl bg-gradient-to-r from-[#FFF5F8] via-[#FAF2FA] to-[#F3FBF7] border border-[#E27396]/20 px-3 flex flex-col justify-center overflow-hidden"
      >
        <div className="flex items-center justify-between text-[9px] font-bold text-[#5C3848] mb-1">
          <span className="inline-flex items-center gap-1 text-[#B83D68]">
            <ShieldCheck className="w-3 h-3" />
            <span>{language === 'fa' ? 'تایید پست' : 'Post OK'}</span>
          </span>
          <span className="inline-flex items-center gap-0.5 text-emerald-700 truncate max-w-[68px]">
            <MapPin className="w-2.5 h-2.5 shrink-0" />
            <span className="truncate">{city || (language === 'fa' ? 'مقصد' : 'Home')}</span>
          </span>
        </div>

        <div className="relative h-7 flex items-center">
          {/* Animated road dashes */}
          <div className="absolute inset-x-1 bottom-1 h-[2px] overflow-hidden rounded-full bg-[#E27396]/15">
            {!reducedMotion && (
              <motion.div
                aria-hidden="true"
                animate={{ x: ['-30%', '0%'] }}
                transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
                className="w-[200%] h-full border-b-2 border-dashed border-[#E27396]/55"
              />
            )}
          </div>

          {/* Moving courier van / postman scooter */}
          <motion.div
            animate={
              reducedMotion
                ? undefined
                : {
                    x: [4, 72, 4],
                    y: [0, -1.5, 0],
                  }
            }
            transition={{
              x: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
              y: { duration: 0.45, repeat: Infinity, ease: 'easeInOut' },
            }}
            className="relative z-10 flex items-center gap-1"
          >
            <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#DF6B92] to-[#EE8FAD] text-white flex items-center justify-center shadow-sm shadow-[#E27396]/35">
              <Truck className="w-4 h-4" />
            </div>
          </motion.div>

          <div className="ms-auto relative z-10 w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-700 flex items-center justify-center">
            <Home className="w-3 h-3" />
          </div>
        </div>
      </div>
    );
  }

  // delivered
  return (
    <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
      {!reducedMotion && (
        <motion.span
          aria-hidden="true"
          initial={{ scale: 0.85, opacity: 0.5 }}
          animate={{ scale: [0.95, 1.38], opacity: [0.45, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeOut' }}
          className="absolute inset-1 rounded-full bg-emerald-400/35"
        />
      )}
      <motion.div
        initial={reducedMotion ? false : { scale: 0.8, rotate: -6 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/25 flex items-center justify-center"
      >
        <PackageCheck className="w-7 h-7" />
      </motion.div>
    </div>
  );
};

export const OrderTrackingTimeline: React.FC<OrderTrackingTimelineProps> = ({
  status,
  paymentStatus,
  createdAt,
  zarinpalRefId,
  shippingDetails,
  language,
  onCopyTracking,
  highlightNew = false,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isRtl = language === 'fa';
  const liveIndex = resolveStageIndex(status, paymentStatus);
  const [inspectedIndex, setInspectedIndex] = useState<number | null>(null);

  useEffect(() => {
    setInspectedIndex(null);
  }, [status, paymentStatus]);

  if (liveIndex === -2 || liveIndex === -3) {
    const isReturned = liveIndex === -3;
    return (
      <div className="rounded-2xl bg-rose-50/80 border border-rose-200/80 px-4 py-3 flex items-center gap-3 text-xs">
        <div className="w-9 h-9 rounded-full bg-rose-500/15 text-rose-600 flex items-center justify-center shrink-0">
          <XCircle className="w-4 h-4" />
        </div>
        <div>
          <p className="font-bold text-rose-700">
            {isReturned
              ? language === 'fa'
                ? 'سفارش مرجوع شده است'
                : 'Order Returned'
              : language === 'fa'
              ? 'سفارش لغو شده است'
              : 'Order Cancelled'}
          </p>
          <p className="text-[11px] text-rose-600/85 mt-0.5">
            {isReturned
              ? language === 'fa'
                ? 'مرسوله مرجوعی دریافت و در تاریخچه سفارش ثبت شده است.'
                : 'Returned parcel recorded in your order history.'
              : language === 'fa'
              ? 'در صورت کسر وجه، مبلغ به کیف پول یا حساب شما بازگردانده می‌شود.'
              : 'If charged, the amount is returned to your wallet or original payment method.'}
          </p>
        </div>
      </div>
    );
  }

  if (liveIndex === -1) {
    return (
      <div className="rounded-2xl bg-amber-50/75 border border-amber-200/70 px-4 py-3 flex items-center gap-3 text-xs">
        <div className="w-9 h-9 rounded-full bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
          <Clock className="w-4 h-4" />
        </div>
        <div>
          <p className="font-bold text-amber-800">
            {language === 'fa'
              ? 'در انتظار تکمیل پرداخت برای شروع پردازش'
              : 'Awaiting Payment to Start Fulfillment'}
          </p>
          <p className="text-[11px] text-amber-700/85 mt-0.5">
            {language === 'fa'
              ? 'بلافاصله پس از تایید پرداخت، تایم‌لاین پردازش و ارسال پستی فعال می‌شود.'
              : 'Order processing and postal tracking begin immediately once payment completes.'}
          </p>
        </div>
      </div>
    );
  }

  const displayIndex = inspectedIndex !== null ? inspectedIndex : liveIndex;
  const activeStage = STAGES[displayIndex] || STAGES[0];
  const isPreviewingOther = inspectedIndex !== null && inspectedIndex !== liveIndex;
  const stageTimestamp =
    shippingDetails?.stageTimestamps?.[activeStage.key] ||
    (activeStage.key === 'confirmed' ? createdAt : undefined);

  const progressRatio = (liveIndex + 1) / STAGES.length;
  const trackingCode = shippingDetails?.trackingCode?.trim();

  const stageIcons = [ShieldCheck, Package, Truck, CheckCircle2];

  return (
    <div
      className={`rounded-2xl bg-white/75 border px-4 py-4 space-y-4 transition-colors ${
        highlightNew ? 'border-[#E27396]/55 shadow-sm shadow-[#E27396]/15' : 'border-[#E27396]/18'
      }`}
    >
      {/* Animated Stage Hero Scene */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeStage.key}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <StageIllustration
              stage={activeStage.key}
              city={shippingDetails?.city}
              language={language}
              reducedMotion={prefersReducedMotion}
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#B83D68]">
                <span>{language === 'fa' ? activeStage.badgeFa : activeStage.badgeEn}</span>
                {stageTimestamp && (
                  <>
                    <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                    <span className="text-[var(--text-muted)] tabular-nums">
                      {formatDateLocalized(stageTimestamp, language)}
                    </span>
                  </>
                )}
                {isPreviewingOther && (
                  <>
                    <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                    <button
                      type="button"
                      onClick={() => setInspectedIndex(null)}
                      className="text-[#C8537A] underline underline-offset-2 cursor-pointer"
                    >
                      {language === 'fa' ? 'بازگشت به وضعیت فعلی' : 'Back to live step'}
                    </button>
                  </>
                )}
              </div>
              <h4 className="font-display text-sm sm:text-base font-extrabold text-[#1A0F15] leading-snug">
                {!isPreviewingOther && status === 'handed_to_carrier'
                  ? language === 'fa'
                    ? 'تحویل داده شده به شرکت حمل‌ونقل'
                    : 'Handed to Carrier'
                  : !isPreviewingOther && status === 'out_for_delivery'
                  ? language === 'fa'
                    ? 'در حال توزیع توسط مأمور پست'
                    : 'Out for Delivery'
                  : language === 'fa'
                  ? activeStage.titleFa
                  : activeStage.titleEn}
              </h4>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {language === 'fa' ? activeStage.descFa : activeStage.descEn}
              </p>
            </div>
          </div>

          {trackingCode && (
            <div className="shrink-0 flex items-center justify-between sm:justify-end gap-2 rounded-xl bg-[#FAF7FA] border border-[#E27396]/20 px-3 py-2 text-xs">
              <div className="text-start">
                <p className="text-[10px] font-semibold text-[var(--text-muted)]">
                  {language === 'fa' ? 'کد رهگیری مرسوله پستی' : 'Postal Tracking Code'}
                </p>
                <p className="font-mono font-bold tabular-nums text-[#1A0F15]" dir="ltr">
                  {trackingCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(trackingCode).catch(() => {});
                  onCopyTracking?.(trackingCode);
                }}
                aria-label={language === 'fa' ? 'کپی کد رهگیری' : 'Copy tracking code'}
                className="w-8 h-8 rounded-lg bg-white border border-black/[0.06] flex items-center justify-center text-[#C8537A] hover:bg-[#FCEAF0] cursor-pointer transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* 4-Stage Connected Timeline Stepper */}
      <div className="relative pt-1">
        {/* Background & Animated Progress Track */}
        <div
          aria-hidden="true"
          className="absolute top-[19px] inset-x-[12.5%] h-[3px] rounded-full bg-[#E27396]/15 overflow-hidden"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { scaleX: 0 }}
            animate={{ scaleX: progressRatio }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className={`w-full h-full rounded-full bg-gradient-to-r from-[#DF6B92] via-[#E27396] to-emerald-500 ${
              isRtl ? 'origin-right' : 'origin-left'
            }`}
          />
        </div>

        <div className="relative grid grid-cols-4 gap-1.5 sm:gap-3">
          {STAGES.map((st, idx) => {
            const StepIcon = stageIcons[idx];
            const isCompleted = idx < liveIndex || (liveIndex === 3 && idx === 3);
            const isCurrent = idx === liveIndex && liveIndex < 3;
            const isInspected = idx === displayIndex;

            return (
              <button
                key={st.key}
                type="button"
                onClick={() => setInspectedIndex((prev) => (prev === idx ? null : idx))}
                className="group flex flex-col items-center text-center gap-1.5 cursor-pointer focus:outline-none"
              >
                <div className="relative flex items-center justify-center">
                  {isCurrent && !prefersReducedMotion && (
                    <motion.span
                      aria-hidden="true"
                      animate={{ scale: [1, 1.38], opacity: [0.45, 0] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                      className="absolute inset-0 rounded-full bg-[#E27396]/45"
                    />
                  )}
                  <div
                    className={`relative w-9 h-9 rounded-full flex items-center justify-center border transition-transform duration-150 group-hover:scale-105 ${
                      isCompleted
                        ? 'bg-emerald-500 text-white border-emerald-500 shadow-sm shadow-emerald-500/25'
                        : isCurrent
                        ? 'bg-gradient-to-br from-[#DF6B92] to-[#EE8FAD] text-white border-white shadow-md shadow-[#E27396]/35'
                        : 'bg-[#FAF7FA] text-[#5C3848]/55 border-[#E27396]/20'
                    } ${isInspected ? 'ring-2 ring-[#E27396]/45 ring-offset-2 ring-offset-white' : ''}`}
                  >
                    {isCompleted && idx < 3 ? (
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    ) : (
                      <StepIcon className="w-4 h-4" />
                    )}
                  </div>
                </div>

                <span
                  className={`text-[10.5px] sm:text-xs leading-tight font-bold transition-colors ${
                    isCurrent
                      ? 'text-[#B83D68]'
                      : isCompleted
                      ? 'text-[#1A0F15]'
                      : 'text-[var(--text-muted)]/75'
                  }`}
                >
                  {language === 'fa' ? st.shortFa : st.shortEn}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quiet Unboxed Destination & Reference Metadata Footer */}
      {(shippingDetails?.city || zarinpalRefId) && (
        <div className="pt-2.5 border-t border-[#E27396]/12 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-muted)]">
          {shippingDetails?.fullName && <span>{shippingDetails.fullName}</span>}
          {shippingDetails?.city && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {shippingDetails.city}
                {shippingDetails.address ? ` — ${shippingDetails.address}` : ''}
              </span>
            </>
          )}
          {zarinpalRefId && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums" dir="ltr">
                Ref #{zarinpalRefId}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
};
