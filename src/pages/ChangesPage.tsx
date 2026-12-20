import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  MessageSquare,
  Minus,
  Share2,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { apiFetch } from '../lib/api';
import { formatDateLocalized, formatNumber } from '../i18n/translations';
import { AuthGateCard } from '../components/Layout';
import { SkinTrackingCaptureModal } from '../components/SkinTrackingCaptureModal';
import {
  fetchDecryptedTrackingPhotoUrl,
  type SkinProgressCheckinRow,
  type SkinTrackingStatusResponse,
} from '../lib/skinTrackingApi';
import { SKIN_TRACKING_COPY } from '../lib/skinTrackingSchedule';

async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('خطا در بارگذاری تصویر برای اشتراک‌گذاری'));
    img.src = src;
  });
}

async function generateStoryShareBlob(params: {
  beforeUrl: string;
  afterUrl: string;
  scoreBefore: number;
  scoreAfter: number;
  changePercent: number;
  dateLabel: string;
  isApproximate: boolean;
}): Promise<Blob> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Background gradient matching Cafe Beauty pearl-rose theme
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#FFF6FA');
  bg.addColorStop(0.55, '#FCE7F0');
  bg.addColorStop(1, '#F9D8E6');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Decorative soft glow
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.25, 40, W * 0.5, H * 0.25, 620);
  glow.addColorStop(0, 'rgba(223, 107, 146, 0.22)');
  glow.addColorStop(1, 'rgba(223, 107, 146, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Brand header
  ctx.fillStyle = '#B83D68';
  ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('cafebioty ✨', W / 2, 140);

  ctx.fillStyle = '#4A2636';
  ctx.font = '600 32px system-ui, -apple-system, sans-serif';
  ctx.fillText('گزارش پیشرفت هفتگی پوست', W / 2, 200);

  // Overall Score Card
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.roundRect(72, 255, W - 144, 240, 44);
  ctx.fill();

  const deltaSign = params.changePercent > 0 ? '+' : '';
  const deltaColor =
    Math.abs(params.changePercent) < 3
      ? '#64748B'
      : params.changePercent > 0
      ? '#059669'
      : '#E11D48';

  ctx.fillStyle = '#1A0F15';
  ctx.font = 'bold 64px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${params.scoreBefore}  →  ${params.scoreAfter}`, W / 2, 355);

  ctx.fillStyle = deltaColor;
  ctx.font = 'bold 48px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${deltaSign}${params.changePercent}% تغییر کلی${params.isApproximate ? ' (تقریبی)' : ''}`,
    W / 2,
    435
  );

  // Side-by-side Before / After Photos
  const [beforeImg, afterImg] = await Promise.all([
    loadImageElement(params.beforeUrl),
    loadImageElement(params.afterUrl),
  ]);

  const cardTop = 550;
  const cardW = 450;
  const cardH = 820;

  const drawCroppedCard = (img: HTMLImageElement, x: number, y: number, label: string) => {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 36);
    ctx.clip();

    const imgRatio = img.width / img.height;
    const boxRatio = cardW / cardH;
    let drawW = cardW;
    let drawH = cardH;
    let offsetX = x;
    let offsetY = y;
    if (imgRatio > boxRatio) {
      drawW = cardH * imgRatio;
      offsetX = x - (drawW - cardW) / 2;
    } else {
      drawH = cardW / imgRatio;
      offsetY = y - (drawH - cardH) / 2;
    }
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

    // Label pill at bottom
    ctx.fillStyle = 'rgba(26, 15, 21, 0.72)';
    ctx.beginPath();
    ctx.roundRect(x + 24, y + cardH - 86, 160, 58, 29);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + 104, y + cardH - 47);
    ctx.restore();
  };

  drawCroppedCard(beforeImg, 72, cardTop, 'قبل');
  drawCroppedCard(afterImg, W - 72 - cardW, cardTop, 'بعد');

  // Footer
  ctx.fillStyle = '#5C3848';
  ctx.font = '600 30px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(params.dateLabel, W / 2, 1460);

  ctx.fillStyle = '#B83D68';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('پیگیری هوشمند سلامت پوست در cafebioty', W / 2, 1780);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('تولید تصویر اشتراک‌گذاری ناموفق بود'))),
      'image/png',
      0.95
    );
  });
}

export const ChangesPage: React.FC = () => {
  const { isAuthenticated, authUid, language, showToast } = useApp();
  const queryClient = useQueryClient();

  const [captureOpen, setCaptureOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [compareWith, setCompareWith] = useState<'first' | 'previous'>('first');
  const [sliderPercent, setSliderPercent] = useState(50);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [sharing, setSharing] = useState(false);

  const [beforeBlobUrl, setBeforeBlobUrl] = useState<string | null>(null);
  const [afterBlobUrl, setAfterBlobUrl] = useState<string | null>(null);
  const [photoLoading, setPhotoLoading] = useState(false);

  const { data: statusData, isLoading } = useQuery<SkinTrackingStatusResponse>({
    queryKey: ['skin-tracking-status', authUid],
    queryFn: () => apiFetch<SkinTrackingStatusResponse>('/api/skin-tracking/status'),
    enabled: Boolean(isAuthenticated),
  });

  const checkins = useMemo(() => statusData?.checkins || [], [statusData]);

  const activeCheckin: SkinProgressCheckinRow | null = useMemo(() => {
    if (checkins.length === 0) return null;
    if (selectedId) {
      const found = checkins.find((c) => c.id === selectedId);
      if (found) return found;
    }
    return checkins[checkins.length - 1];
  }, [checkins, selectedId]);

  const baselineCheckin = checkins[0] || null;

  const comparisonTargetCheckin: SkinProgressCheckinRow | null = useMemo(() => {
    if (!activeCheckin || checkins.length < 2) return null;
    const idx = checkins.findIndex((c) => c.id === activeCheckin.id);
    if (idx <= 0) return null;
    if (compareWith === 'previous') {
      return checkins[idx - 1];
    }
    return baselineCheckin;
  }, [activeCheckin, baselineCheckin, checkins, compareWith]);

  // Load authenticated encrypted photos via Blob ObjectURLs (never exposing JWTs in URLs)
  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    async function loadPair() {
      if (!activeCheckin) {
        setBeforeBlobUrl(null);
        setAfterBlobUrl(null);
        return;
      }
      setPhotoLoading(true);
      try {
        const afterUrl = await fetchDecryptedTrackingPhotoUrl(activeCheckin.photoEndpoint);
        createdUrls.push(afterUrl);
        let beforeUrl: string | null = null;
        if (comparisonTargetCheckin) {
          beforeUrl = await fetchDecryptedTrackingPhotoUrl(comparisonTargetCheckin.photoEndpoint);
          createdUrls.push(beforeUrl);
        }
        if (active) {
          setAfterBlobUrl(afterUrl);
          setBeforeBlobUrl(beforeUrl);
        }
      } catch {
        if (active) {
          setAfterBlobUrl(null);
          setBeforeBlobUrl(null);
        }
      } finally {
        if (active) setPhotoLoading(false);
      }
    }

    void loadPair();

    return () => {
      active = false;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [activeCheckin, comparisonTargetCheckin]);

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/skin-tracking/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setConfirmDeleteId(null);
      setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ['skin-tracking-status', authUid] });
      queryClient.invalidateQueries({ queryKey: ['skin-tracking-status'] });
      showToast('عکس و تحلیل پیگیری با موفقیت حذف شد');
    },
    onError: (err: Error) => showToast(err.message),
  });

  if (!isAuthenticated) return <AuthGateCard />;

  const overallBefore =
    comparisonTargetCheckin?.overallScoreAfter ??
    activeCheckin?.overallScoreBefore ??
    activeCheckin?.overallScoreAfter ??
    0;
  const overallAfter = activeCheckin?.overallScoreAfter ?? 0;
  const overallDelta = activeCheckin
    ? activeCheckin.isBaseline
      ? 0
      : comparisonTargetCheckin && compareWith === 'previous'
      ? overallAfter - comparisonTargetCheckin.overallScoreAfter
      : activeCheckin.overallChangePercent
    : 0;

  const overallDirection =
    Math.abs(overallDelta) < 3
      ? 'unchanged'
      : overallDelta > 0
      ? 'improved'
      : 'worsened';

  const positiveMetrics = (activeCheckin?.metrics || []).filter(
    (m) => m.direction === 'improved'
  );
  const attentionMetrics = (activeCheckin?.metrics || []).filter(
    (m) => m.direction === 'worsened'
  );

  const handleShareStory = async () => {
    if (!activeCheckin || !afterBlobUrl) return;
    setSharing(true);
    try {
      const blob = await generateStoryShareBlob({
        beforeUrl: beforeBlobUrl || afterBlobUrl,
        afterUrl: afterBlobUrl,
        scoreBefore: overallBefore,
        scoreAfter: overallAfter,
        changePercent: overallDelta,
        dateLabel: formatDateLocalized(activeCheckin.createdAt, 'fa'),
        isApproximate: activeCheckin.isApproximate,
      });

      const file = new File([blob], `cafebioty-skin-progress-${activeCheckin.sequenceNumber}.png`, {
        type: 'image/png',
      });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'گزارش تغییرات پوست در cafebioty',
          text: `امتیاز سلامت ظاهری پوستم از ${overallBefore} به ${overallAfter} رسید ✨`,
          files: [file],
        });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `cafebioty-skin-progress-week-${activeCheckin.sequenceNumber}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast('تصویر استوری (۹:۱۶) آماده و دانلود شد ✨');
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        showToast(err instanceof Error ? err.message : 'ساخت تصویر اشتراک‌گذاری ناموفق بود');
      }
    } finally {
      setSharing(false);
    }
  };

  // Trend chart SVG geometry
  const trendPoints = checkins.map((c, idx) => {
    const x =
      checkins.length === 1
        ? 160
        : 24 + (idx / Math.max(1, checkins.length - 1)) * 272;
    const y = 120 - (Math.min(100, Math.max(0, c.overallScoreAfter)) / 100) * 96;
    return { x, y, checkin: c };
  });

  const polylinePoints = trendPoints.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="space-y-5 max-w-4xl mx-auto" dir="rtl">
      {/* Header */}
      <section className="rounded-3xl glass-panel border !border-[#E27396]/35 dark:!border-[#E88AA8]/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA]">
            <TrendingUp className="w-4 h-4" />
            <span>پیگیری هفتگی تغییرات پوست</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">
            تغییرات
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            مقایسه تصویری هفته‌به‌هفته و تحلیل شاخص‌های پوستی بر اساس روتین فعال شما
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeCheckin && afterBlobUrl && (
            <button
              type="button"
              disabled={sharing}
              onClick={handleShareStory}
              className="min-h-[42px] px-4 rounded-full glass-sub border border-[#E27396]/30 text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Share2 className="w-4 h-4" />
              <span>{sharing ? 'در حال آماده‌سازی…' : 'اشتراک‌گذاری نتیجه'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCaptureOpen(true)}
            className="min-h-[42px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-md shadow-[#E27396]/25 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>گرفتن عکس پیگیری</span>
          </button>
        </div>
      </section>

      {isLoading ? (
        <div className="space-y-4">
          <div className="h-36 rounded-3xl glass-panel animate-pulse" />
          <div className="h-72 rounded-3xl glass-panel animate-pulse" />
        </div>
      ) : checkins.length === 0 ? (
        <section className="rounded-3xl glass-panel p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-[#E27396]/14 flex items-center justify-center text-[#C8537A] dark:text-[#F2A0BA]">
            <Camera className="w-8 h-8" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="font-display text-xl font-extrabold">
              هنوز عکس پیگیری ثبت نکرده‌اید
            </h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {SKIN_TRACKING_COPY.chatNoBaselineText}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCaptureOpen(true)}
            className="min-h-[44px] px-6 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-md shadow-[#E27396]/25 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>ثبت اولین عکس پایه</span>
          </button>
        </section>
      ) : (
        activeCheckin && (
          <>
            {/* Top Overall Score Before / After Card */}
            <section className="rounded-3xl glass-panel p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-extrabold text-[var(--text-muted)] tabular-nums">
                    نوبت {formatNumber(activeCheckin.sequenceNumber, 'fa')} ·{' '}
                    {formatDateLocalized(activeCheckin.createdAt, 'fa')}
                  </span>
                  {activeCheckin.isApproximate && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                      <AlertTriangle className="w-3 h-3" />
                      {SKIN_TRACKING_COPY.approximateBadge}
                    </span>
                  )}
                  {activeCheckin.earlyCheckinWarning && (
                    <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                      · {SKIN_TRACKING_COPY.chatEarlyWarning}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {confirmDeleteId === activeCheckin.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(activeCheckin.id)}
                        className="min-h-[32px] px-3 rounded-full bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        تایید حذف عکس
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[32px] px-3 rounded-full glass-sub text-[11px] font-bold cursor-pointer"
                      >
                        انصراف
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(activeCheckin.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف این عکس</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4 items-center">
                <div className="rounded-2xl glass-sub p-4 text-center space-y-1">
                  <p className="text-[11px] font-bold text-[var(--text-muted)]">
                    {activeCheckin.isBaseline
                      ? 'امتیاز پایه اولیه'
                      : compareWith === 'previous'
                      ? 'امتیاز نوبت قبلی'
                      : 'امتیاز عکس اول'}
                  </p>
                  <p className="font-display text-3xl font-extrabold tabular-nums">
                    {formatNumber(overallBefore, 'fa')}
                    <span className="text-sm font-semibold text-[var(--text-muted)]"> / ۱۰۰</span>
                  </p>
                </div>

                <div className="rounded-2xl glass-sub p-4 text-center space-y-1">
                  <p className="text-[11px] font-bold text-[var(--text-muted)]">تغییر کلی</p>
                  <div
                    className={`inline-flex items-center justify-center gap-1.5 font-display text-2xl font-extrabold tabular-nums ${
                      overallDirection === 'improved'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : overallDirection === 'worsened'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {overallDirection === 'improved' ? (
                      <ArrowUpRight className="w-6 h-6" />
                    ) : overallDirection === 'worsened' ? (
                      <ArrowDownRight className="w-6 h-6" />
                    ) : (
                      <Minus className="w-5 h-5" />
                    )}
                    <span dir="ltr">
                      {overallDelta > 0 ? `+${overallDelta}%` : `${overallDelta}%`}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {activeCheckin.isBaseline
                      ? 'نقطه شروع ثبت شد'
                      : overallDirection === 'improved'
                      ? 'روند رو به بهبود'
                      : overallDirection === 'worsened'
                      ? 'نیازمند توجه در روتین'
                      : 'وضعیت پایدار و ثابت'}
                  </p>
                </div>

                <div className="rounded-2xl glass-sub border border-[#E27396]/25 p-4 text-center space-y-1">
                  <p className="text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA]">
                    امتیاز فعلی پوست
                  </p>
                  <p className="font-display text-3xl font-extrabold text-[#B83D68] dark:text-[#F7B3C9] tabular-nums">
                    {formatNumber(overallAfter, 'fa')}
                    <span className="text-sm font-semibold text-[var(--text-muted)]"> / ۱۰۰</span>
                  </p>
                </div>
              </div>

              {activeCheckin.qualityWarning && (
                <div className="rounded-2xl bg-amber-500/12 border border-amber-500/30 px-4 py-3 flex items-start gap-2.5 text-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
                  <p className="text-amber-800 dark:text-amber-200 leading-relaxed">
                    {activeCheckin.qualityWarning}
                  </p>
                </div>
              )}
            </section>

            {/* Interactive Before / After Slider */}
            <section className="rounded-3xl glass-panel p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />
                  <h2 className="font-display text-lg font-extrabold">
                    {comparisonTargetCheckin ? 'اسلایدر مقایسه قبل و بعد' : 'عکس پایه ثبت‌شده'}
                  </h2>
                </div>

                {checkins.length >= 2 && activeCheckin.id !== baselineCheckin?.id && (
                  <div className="inline-flex p-1 rounded-full glass-sub gap-1">
                    <button
                      type="button"
                      onClick={() => setCompareWith('first')}
                      className={`min-h-[32px] px-3 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
                        compareWith === 'first'
                          ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      مقایسه با عکس اول
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompareWith('previous')}
                      className={`min-h-[32px] px-3 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
                        compareWith === 'previous'
                          ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      مقایسه با عکس قبلی
                    </button>
                  </div>
                )}
              </div>

              {photoLoading ? (
                <div className="h-72 rounded-3xl glass-sub animate-pulse" />
              ) : comparisonTargetCheckin && beforeBlobUrl && afterBlobUrl ? (
                <div className="space-y-3">
                  <div
                    className="relative w-full max-w-lg mx-auto aspect-[4/3] rounded-3xl overflow-hidden bg-black select-none touch-pan-y"
                    dir="ltr"
                  >
                    {/* Base After Image */}
                    <img
                      src={afterBlobUrl}
                      alt="عکس جدید پوست"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                    {/* Clipped Before Image */}
                    <div
                      className="absolute inset-y-0 left-0 overflow-hidden"
                      style={{ width: `${sliderPercent}%` }}
                    >
                      <img
                        src={beforeBlobUrl}
                        alt="عکس قبل پوست"
                        className="absolute inset-0 w-full h-full object-cover max-w-none"
                        style={{
                          width: sliderPercent > 0 ? `${(100 / sliderPercent) * 100}%` : '100%',
                        }}
                      />
                    </div>
                    {/* Divider Line */}
                    <div
                      className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.6)] pointer-events-none"
                      style={{ left: `${sliderPercent}%` }}
                    >
                      <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-white text-[#B83D68] shadow-lg flex items-center justify-center">
                        <ArrowLeftRight className="w-4 h-4" />
                      </div>
                    </div>

                    <span className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/60 text-white text-[11px] font-bold">
                      قبل ({formatDateLocalized(comparisonTargetCheckin.createdAt, 'fa')})
                    </span>
                    <span className="absolute bottom-3 right-3 px-3 py-1 rounded-full bg-[#DF6B92]/90 text-white text-[11px] font-bold">
                      بعد ({formatDateLocalized(activeCheckin.createdAt, 'fa')})
                    </span>

                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={sliderPercent}
                      onChange={(e) => setSliderPercent(Number(e.target.value))}
                      aria-label="اسلایدر مقایسه عکس قبل و بعد"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                    />
                  </div>
                  <p className="text-center text-[11px] text-[var(--text-muted)]">
                    اسلایدر را به چپ یا راست بکشید تا تغییرات جزئی صورت را دقیق ببینید.
                  </p>
                </div>
              ) : afterBlobUrl ? (
                <div className="max-w-md mx-auto space-y-2.5 text-center">
                  <div className="relative aspect-[4/3] rounded-3xl overflow-hidden bg-black">
                    <img
                      src={afterBlobUrl}
                      alt="عکس پایه پوست"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    هفته بعد با گرفتن عکس جدید، اسلایدر مقایسه قبل و بعد اینجا فعال می‌شود.
                  </p>
                </div>
              ) : null}
            </section>

            {/* AI Summary & Routine Suggestion */}
            <section className="rounded-3xl glass-panel p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#C8537A] dark:text-[#F2A0BA]">
                  <Sparkles className="w-4 h-4" />
                  <h2 className="font-display text-lg font-extrabold">
                    خلاصه تحلیل و پیشنهاد اصلاح روتین
                  </h2>
                </div>
                <Link
                  to="/ai-skin?tab=chat"
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full glass-sub text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA]"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>گفتگو در مشاوره</span>
                </Link>
              </div>
              <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                {activeCheckin.summaryFa}
              </p>
              {activeCheckin.routineSuggestionFa && (
                <div className="rounded-2xl bg-[#FFF6FA] dark:bg-white/[0.06] border border-[#E27396]/25 p-3.5 space-y-1">
                  <p className="text-xs font-extrabold text-[#B83D68] dark:text-[#F7B3C9]">
                    پیشنهاد تنظیم روتین:
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                    {activeCheckin.routineSuggestionFa}
                  </p>
                </div>
              )}
              {activeCheckin.routineSnapshot && activeCheckin.routineSnapshot.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-hairline)]">
                  <p className="text-[11px] font-bold text-[var(--text-muted)] mb-1.5">
                    محصولات روتین فعال در زمان ثبت این عکس:
                  </p>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {activeCheckin.routineSnapshot.map((s) => s.nameFa).join(' · ')}
                  </p>
                </div>
              )}
            </section>

            {/* Split Highlights: Positive Changes & Needs Attention */}
            {!activeCheckin.isBaseline && (
              <section className="grid md:grid-cols-2 gap-4">
                <div className="rounded-3xl glass-panel border border-emerald-500/25 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    <h2 className="font-display text-base font-extrabold">تغییرات مثبت</h2>
                  </div>
                  {positiveMetrics.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      در این نوبت تغییر افزایشی بالای ۳٪ ثبت نشده و وضعیت کلی پایدار بوده است.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {positiveMetrics.map((m) => (
                        <div key={m.key} className="rounded-2xl glass-sub p-3 space-y-1">
                          <div className="flex items-center justify-between text-xs font-extrabold">
                            <span>{m.label_fa}</span>
                            <span className="text-emerald-600 dark:text-emerald-400 tabular-nums" dir="ltr">
                              +{m.change_percent}%
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)]">{m.note_fa}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-3xl glass-panel border border-rose-500/25 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                    <AlertTriangle className="w-4 h-4" />
                    <h2 className="font-display text-base font-extrabold">نیازمند توجه</h2>
                  </div>
                  {attentionMetrics.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      نکته منفی یا افت محسوسی در این دوره مشاهده نشد. روتین ملایم خود را ادامه دهید.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {attentionMetrics.map((m) => (
                        <div key={m.key} className="rounded-2xl glass-sub p-3 space-y-1">
                          <div className="flex items-center justify-between text-xs font-extrabold">
                            <span>{m.label_fa}</span>
                            <span className="text-rose-600 dark:text-rose-400 tabular-nums" dir="ltr">
                              {m.change_percent}%
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)]">{m.note_fa}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* 8 Metrics Detailed Progress List */}
            <section className="rounded-3xl glass-panel p-5 space-y-4">
              <h2 className="font-display text-lg font-extrabold">جزئیات شاخص‌های پوستی</h2>
              <div className="grid sm:grid-cols-2 gap-3.5">
                {activeCheckin.metrics.map((m) => {
                  const isPos = m.direction === 'improved';
                  const isNeg = m.direction === 'worsened';
                  return (
                    <div key={m.key} className="rounded-2xl glass-sub p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold">{m.label_fa}</span>
                        <div className="flex items-center gap-2 tabular-nums text-xs">
                          <span className="text-[var(--text-muted)]">
                            {formatNumber(m.score_after, 'fa')}/۱۰۰
                          </span>
                          <span
                            dir="ltr"
                            className={`inline-flex items-center gap-0.5 font-extrabold ${
                              isPos
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : isNeg
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {isPos ? (
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            ) : isNeg ? (
                              <ArrowDownRight className="w-3.5 h-3.5" />
                            ) : (
                              <Minus className="w-3 h-3" />
                            )}
                            {m.change_percent > 0 ? `+${m.change_percent}%` : `${m.change_percent}%`}
                          </span>
                        </div>
                      </div>

                      <div className="h-2 rounded-full bg-black/[0.06] dark:bg-white/[0.1] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isPos
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                              : isNeg
                              ? 'bg-gradient-to-r from-rose-500 to-pink-500'
                              : 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD]'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(4, m.score_after))}%` }}
                        />
                      </div>

                      <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                        {m.note_fa}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Weekly Overall Score Line Chart */}
            <section className="rounded-3xl glass-panel p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold">
                  نمودار روند امتیاز کلی در هفته‌های مختلف
                </h2>
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  {formatNumber(checkins.length, language)} نوبت ثبت‌شده
                </span>
              </div>

              <div className="rounded-2xl glass-sub p-4">
                <svg viewBox="0 0 320 145" className="w-full h-44 overflow-visible">
                  {[25, 50, 75, 100].map((v) => {
                    const y = 120 - (v / 100) * 96;
                    return (
                      <g key={v}>
                        <line
                          x1="20"
                          y1={y}
                          x2="302"
                          y2={y}
                          stroke="currentColor"
                          strokeOpacity="0.1"
                          strokeDasharray="3 3"
                        />
                        <text
                          x="14"
                          y={y + 3}
                          textAnchor="end"
                          fontSize="9"
                          fill="currentColor"
                          opacity="0.55"
                        >
                          {v}
                        </text>
                      </g>
                    );
                  })}

                  {trendPoints.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#DF6B92"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={polylinePoints}
                    />
                  )}

                  {trendPoints.map((pt) => {
                    const isSelected = pt.checkin.id === activeCheckin.id;
                    return (
                      <g
                        key={pt.checkin.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedId(pt.checkin.id)}
                      >
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isSelected ? 7 : 5}
                          fill={isSelected ? '#B83D68' : '#DF6B92'}
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />
                        <text
                          x={pt.x}
                          y={pt.y - 10}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="bold"
                          fill="currentColor"
                        >
                          {pt.checkin.overallScoreAfter}
                        </text>
                        <text
                          x={pt.x}
                          y="138"
                          textAnchor="middle"
                          fontSize="9"
                          fill="currentColor"
                          opacity="0.7"
                        >
                          نوبت {pt.checkin.sequenceNumber}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </section>
          </>
        )
      )}

      <SkinTrackingCaptureModal
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        source="changes"
        hasBaseline={Boolean(statusData?.hasBaseline)}
        privacyConsentAccepted={Boolean(statusData?.privacyConsentAccepted)}
        isEarlyCheckIn={Boolean(statusData?.schedule?.isEarlyCheckIn)}
        daysUntilNext={statusData?.schedule?.daysUntilNext ?? 7}
        onSuccess={(res) => setSelectedId(res.checkin.id)}
      />
    </div>
  );
};
