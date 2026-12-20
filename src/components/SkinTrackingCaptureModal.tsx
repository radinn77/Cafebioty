import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { acquireScrollLock } from '../lib/scrollLock';
import { SKIN_TRACKING_COPY } from '../lib/skinTrackingSchedule';
import type { SkinCheckinSubmitResponse } from '../lib/skinTrackingApi';
import { useApp } from '../contexts/AppContext';

interface CapturedTrackingImage {
  previewUrl: string;
  base64Data: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  brightnessWarning: string | null;
}

interface SkinTrackingCaptureModalProps {
  open: boolean;
  onClose: () => void;
  source: 'home' | 'chat' | 'changes';
  hasBaseline: boolean;
  privacyConsentAccepted: boolean;
  isEarlyCheckIn: boolean;
  daysUntilNext: number;
  onSuccess?: (result: SkinCheckinSubmitResponse) => void;
}

async function processImageBlobToPayload(blobOrFile: Blob): Promise<CapturedTrackingImage> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('خواندن تصویر ناموفق بود.'));
    reader.readAsDataURL(blobOrFile);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('فایل تصویر معتبر نیست.'));
    image.src = dataUrl;
  });

  const maxSide = 1280;
  const ratio = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
  const targetW = Math.max(200, Math.round(img.width * ratio));
  const targetH = Math.max(200, Math.round(img.height * ratio));

  if (img.width < 180 || img.height < 180) {
    throw new Error('وضوح عکس خیلی پایین است. لطفاً عکس واضح‌تر و نزدیک‌تر بگیرید.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('پردازشگر تصویر در دسترس نیست.');
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Quick luminance pre-check so completely dark frames trigger an instant hint
  const sample = ctx.getImageData(
    Math.floor(targetW * 0.25),
    Math.floor(targetH * 0.2),
    Math.max(16, Math.floor(targetW * 0.5)),
    Math.max(16, Math.floor(targetH * 0.6))
  ).data;
  let lumSum = 0;
  const pixels = sample.length / 4;
  for (let i = 0; i < sample.length; i += 4) {
    lumSum += 0.299 * sample[i] + 0.587 * sample[i + 1] + 0.114 * sample[i + 2];
  }
  const avgLum = pixels > 0 ? lumSum / pixels : 120;
  if (avgLum < 22) {
    throw new Error('نور تصویر بسیار کم و تاریک است. لطفاً روبه‌روی نور طبیعی دوباره عکس بگیرید.');
  }

  const brightnessWarning =
    avgLum < 52
      ? 'نور محیط کمی ضعیف است؛ برای دقت بیشتر می‌توانید در نور روشن‌تر عکس بگیرید.'
      : null;

  const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.9);
  const base64Data = compressedDataUrl.split(',')[1] || '';

  return {
    previewUrl: compressedDataUrl,
    base64Data,
    mimeType: 'image/jpeg',
    brightnessWarning,
  };
}

export const SkinTrackingCaptureModal: React.FC<SkinTrackingCaptureModalProps> = ({
  open,
  onClose,
  source,
  hasBaseline,
  privacyConsentAccepted,
  isEarlyCheckIn,
  daysUntilNext,
  onSuccess,
}) => {
  const { authUid, showToast } = useApp();
  const queryClient = useQueryClient();

  const [consentChecked, setConsentChecked] = useState(privacyConsentAccepted);
  const [consentConfirmed, setConsentConfirmed] = useState(privacyConsentAccepted);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [captured, setCaptured] = useState<CapturedTrackingImage | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (privacyConsentAccepted) {
      setConsentChecked(true);
      setConsentConfirmed(true);
    }
  }, [privacyConsentAccepted]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    setLocalError(null);
    const release = acquireScrollLock();
    return () => {
      release();
      stopCamera();
    };
  }, [open, stopCamera]);

  const startCamera = async () => {
    setCameraError(null);
    setLocalError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('دوربین در این مرورگر در دسترس نیست؛ می‌توانید عکس را آپلود کنید.');
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 1280 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError('دسترسی به دوربین تایید نشد. لطفاً از بخش آپلود تصویر عکس را انتخاب کنید.');
    }
  };

  const captureFromVideo = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setLocalError('تصویر دوربین هنوز آماده نیست؛ یک لحظه صبر کنید.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Mirror horizontally to match front-camera preview feel cleanly
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
    );
    if (!blob) return;

    try {
      const payload = await processImageBlobToPayload(blob);
      setCaptured(payload);
      setLocalError(null);
      stopCamera();
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'خطا در پردازش عکس');
    }
  };

  const handleFileUpload = async (file: File) => {
    setLocalError(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setLocalError('فقط فرمت‌های JPG، PNG یا WebP پشتیبانی می‌شوند.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setLocalError('حجم فایل نباید بیشتر از ۱۲ مگابایت باشد.');
      return;
    }
    try {
      const payload = await processImageBlobToPayload(file);
      setCaptured(payload);
      stopCamera();
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'تصویر قابل خواندن نیست.');
    }
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!captured) throw new Error('ابتدا عکس را بگیرید یا آپلود کنید.');
      return apiFetch<SkinCheckinSubmitResponse>('/api/skin-tracking/checkin', {
        method: 'POST',
        body: JSON.stringify({
          base64Data: captured.base64Data,
          mimeType: captured.mimeType,
          source,
          consentAccepted: consentConfirmed,
        }),
      });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['skin-tracking-status', authUid] });
      queryClient.invalidateQueries({ queryKey: ['skin-tracking-status'] });
      if (source === 'chat') {
        queryClient.invalidateQueries({ queryKey: ['ai-chat-history', authUid] });
      }
      showToast(
        res.checkin.isBaseline
          ? SKIN_TRACKING_COPY.baselineSavedText
          : 'تحلیل پیگیری هفتگی با موفقیت ثبت شد ✨'
      );
      setCaptured(null);
      setLocalError(null);
      onSuccess?.(res);
      onClose();
    },
    onError: (err: Error) => {
      // Preserve captured photo in state so user can retry with one tap!
      setLocalError(err.message || 'تحلیل عکس با خطا مواجه شد؛ لطفاً دوباره تلاش کنید.');
    },
  });

  if (!open) return null;

  return (
    <div
      onClick={() => {
        if (!submitMutation.isPending) onClose();
      }}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-4"
      dir="rtl"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92vh] flex flex-col rounded-3xl glass-panel border border-[#E27396]/35 shadow-2xl overflow-hidden"
      >
        {/* Modal Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#DF6B92] to-[#EE8FAD] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Camera className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-extrabold truncate">
                {hasBaseline ? 'گرفتن عکس پیگیری هفتگی' : 'ثبت عکس پایه پوست'}
              </h3>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                {hasBaseline
                  ? 'مقایسه هوشمند با عکس اول و روتین فعلی'
                  : 'نقطه شروع برای مقایسه دقیق تغییرات هفتگی'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitMutation.isPending}
            onClick={onClose}
            aria-label="بستن"
            className="w-10 h-10 rounded-full glass-sub flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4">
          {/* Early check-in warning if < 7 days */}
          {isEarlyCheckIn && (
            <div className="rounded-2xl bg-amber-500/12 border border-amber-500/35 px-4 py-3 flex items-start gap-2.5 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-extrabold text-amber-800 dark:text-amber-200">
                  {SKIN_TRACKING_COPY.chatEarlyWarning}
                </p>
                <p className="text-[11px] text-amber-700/90 dark:text-amber-200/80">
                  هنوز {daysUntilNext} روز تا موعد ۷ روزه باقی مانده است، اما در صورت تمایل می‌توانید همین الان هم عکس را ارسال کنید.
                </p>
              </div>
            </div>
          )}

          {/* First-time Privacy & AES-256-GCM Encryption Gate */}
          {!consentConfirmed ? (
            <div className="rounded-3xl glass-sub border border-[#E27396]/25 p-5 space-y-4">
              <div className="flex items-center gap-2 text-[#C8537A] dark:text-[#F2A0BA]">
                <Lock className="w-4 h-4 shrink-0" />
                <h4 className="text-sm font-extrabold">حریم خصوصی و نگهداری رمزنگاری‌شده عکس‌ها</h4>
              </div>
              <ul className="space-y-2 text-xs text-[var(--text-muted)] leading-relaxed">
                <li className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>
                    عکس‌های پیگیری شما پیش از ذخیره با استاندارد رمزنگاری <strong dir="ltr">AES-256-GCM</strong> قفل می‌شوند و در مسیر عمومی وب قابل دسترس نیستند.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA] shrink-0 mt-0.5" />
                  <span>
                    تحلیل هوش مصنوعی جنبه مراقبتی و زیبایی دارد و جایگزین تشخیص پزشک نیست. هر زمان بخواهید می‌توانید هر عکس را از صفحه «تغییرات» برای همیشه حذف کنید.
                  </span>
                </li>
              </ul>

              <label className="flex items-start gap-2.5 p-3 rounded-2xl glass-panel cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#E27396]"
                />
                <span>شرایط نگهداری رمزنگاری‌شده تصاویر و تحلیل مراقبتی را می‌پذیرم.</span>
              </label>

              <button
                type="button"
                disabled={!consentChecked}
                onClick={() => {
                  setConsentConfirmed(true);
                  apiFetch('/api/skin-tracking/consent', { method: 'POST' }).catch(() => {});
                }}
                className="w-full min-h-[44px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-extrabold shadow-md shadow-[#E27396]/25 disabled:opacity-40 cursor-pointer"
              >
                تایید و ادامه به دوربین
              </button>
            </div>
          ) : (
            <>
              {/* Tip */}
              <div className="rounded-2xl bg-[#FFF6FA] dark:bg-white/[0.06] border border-[#E27396]/25 px-4 py-3 flex items-start gap-2.5 text-xs">
                <Sparkles className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA] shrink-0 mt-0.5" />
                <p className="font-bold text-[var(--text-primary)] leading-relaxed">
                  {SKIN_TRACKING_COPY.cameraTip}
                </p>
              </div>

              {/* Fixed Guidelines Checklist */}
              <div className="rounded-2xl glass-sub p-3.5 space-y-2">
                <p className="text-xs font-extrabold text-[var(--text-primary)]">
                  راهنمای ثابت عکاسی استاندارد
                </p>
                <div className="grid sm:grid-cols-2 gap-1.5">
                  {SKIN_TRACKING_COPY.cameraChecklist.map((rule) => (
                    <div
                      key={rule}
                      className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#C8537A] dark:text-[#F2A0BA] shrink-0" />
                      <span>{rule}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Camera Viewport with Guide Oval OR Captured Preview */}
              {captured ? (
                <div className="space-y-3">
                  <div className="relative rounded-3xl overflow-hidden bg-black aspect-[4/3] max-h-[340px] mx-auto">
                    <img
                      src={captured.previewUrl}
                      alt="پیش‌نمایش عکس پیگیری"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {captured.brightnessWarning && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-300 text-center font-semibold">
                      {captured.brightnessWarning}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={submitMutation.isPending}
                      onClick={() => {
                        setCaptured(null);
                        setLocalError(null);
                        void startCamera();
                      }}
                      className="min-h-[44px] px-4 rounded-full glass-sub text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>عکس دوباره</span>
                    </button>

                    <button
                      type="button"
                      disabled={submitMutation.isPending}
                      onClick={() => submitMutation.mutate()}
                      className="flex-1 min-h-[44px] px-6 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md shadow-[#E27396]/25 cursor-pointer disabled:opacity-60"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {submitMutation.isPending
                          ? 'در حال تحلیل هوشمند و مقایسه…'
                          : hasBaseline
                          ? 'ارسال و مقایسه با عکس اول'
                          : 'ذخیره عکس پایه'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : cameraActive ? (
                <div className="space-y-3">
                  <div className="relative rounded-3xl overflow-hidden bg-black aspect-[4/3] max-h-[360px]">
                    <video
                      ref={videoRef}
                      muted
                      playsInline
                      disablePictureInPicture
                      disableRemotePlayback
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                    {/* SVG Guide Alignment Frame */}
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <svg
                        viewBox="0 0 240 280"
                        className="w-52 h-60 sm:w-60 sm:h-72 drop-shadow-[0_0_8px_rgba(0,0,0,0.6)]"
                        aria-hidden="true"
                      >
                        <ellipse
                          cx="120"
                          cy="132"
                          rx="74"
                          ry="98"
                          fill="none"
                          stroke="#EE8FAD"
                          strokeWidth="2.5"
                          strokeDasharray="7 5"
                        />
                        <line
                          x1="78"
                          y1="112"
                          x2="162"
                          y2="112"
                          stroke="rgba(255,255,255,0.45)"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                        />
                        <line
                          x1="120"
                          y1="52"
                          x2="120"
                          y2="212"
                          stroke="rgba(255,255,255,0.35)"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                        />
                      </svg>
                      <span className="mt-1 px-3 py-1 rounded-full bg-black/55 text-white text-[11px] font-bold">
                        صورت را داخل کادر بیضی قرار دهید
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={captureFromVideo}
                      className="flex-1 min-h-[46px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-extrabold shadow-md shadow-[#E27396]/25 cursor-pointer"
                    >
                      ثبت تصویر
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="min-h-[46px] px-5 rounded-full glass-sub text-xs font-bold cursor-pointer"
                    >
                      انصراف
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-3xl border border-dashed border-[#E27396]/35 p-6 text-center space-y-4">
                  <div className="w-14 h-14 mx-auto rounded-full bg-[#E27396]/14 flex items-center justify-center text-[#C8537A] dark:text-[#F2A0BA]">
                    <Camera className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-extrabold">آماده ثبت عکس پیگیری</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      از دوربین جلو با کادر راهنما استفاده کنید یا تصویر استاندارد خود را آپلود کنید.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={startCamera}
                      className="min-h-[44px] px-6 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-md shadow-[#E27396]/22 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>باز کردن دوربین</span>
                    </button>
                    <label className="min-h-[44px] px-5 rounded-full glass-sub text-xs font-bold inline-flex items-center gap-2 cursor-pointer hover:border-[#E27396]/50">
                      <Upload className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />
                      <span>آپلود از گالری</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleFileUpload(file);
                          e.currentTarget.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              )}

              {cameraError && (
                <p className="text-xs text-amber-600 dark:text-amber-300 font-semibold text-center">
                  {cameraError}
                </p>
              )}

              {/* Preserved Error + Retry Control */}
              {localError && (
                <div className="rounded-2xl bg-rose-500/12 border border-rose-500/35 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <p className="text-rose-700 dark:text-rose-300 font-semibold leading-relaxed flex-1">
                    {localError}
                  </p>
                  {captured && !submitMutation.isPending && (
                    <button
                      type="button"
                      onClick={() => submitMutation.mutate()}
                      className="min-h-[36px] px-4 rounded-full bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>تلاش دوباره</span>
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
