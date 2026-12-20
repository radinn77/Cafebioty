import type { AvatarCompressionPreset } from './avatar';

export interface CompressedAvatarResult {
  dataUrl: string;
  mimeType: 'image/webp' | 'image/jpeg';
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  savingsPercent: number;
  preset: AvatarCompressionPreset;
}

export const AVATAR_COMPRESSION_PRESETS: Record<
  AvatarCompressionPreset,
  {
    maxDimension: number;
    targetMaxBytes: number;
    startQuality: number;
    minQuality: number;
    labelFa: string;
    labelEn: string;
    hintFa: string;
    hintEn: string;
  }
> = {
  ultra: {
    maxDimension: 192,
    targetMaxBytes: 28 * 1024,
    startQuality: 0.72,
    minQuality: 0.42,
    labelFa: 'فوق‌فشرده',
    labelEn: 'Ultra Light',
    hintFa: 'تا ۲۸ کیلوبایت · بارگذاری آنی',
    hintEn: 'Up to 28 KB · Instant load',
  },
  balanced: {
    maxDimension: 280,
    targetMaxBytes: 55 * 1024,
    startQuality: 0.82,
    minQuality: 0.48,
    labelFa: 'متعادل (پیشنهادی)',
    labelEn: 'Balanced',
    hintFa: 'تا ۵۵ کیلوبایت · کیفیت و سرعت عالی',
    hintEn: 'Up to 55 KB · Optimal quality',
  },
  hd: {
    maxDimension: 400,
    targetMaxBytes: 110 * 1024,
    startQuality: 0.88,
    minQuality: 0.56,
    labelFa: 'کیفیت بالا',
    labelEn: 'High Clarity',
    hintFa: 'تا ۱۱۰ کیلوبایت · جزئیات بیشتر',
    hintEn: 'Up to 110 KB · Crisp detail',
  },
};

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

function loadBitmapOrImage(
  file: Blob
): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file)
      .then((bmp) => ({
        width: bmp.width,
        height: bmp.height,
        draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => ctx.drawImage(bmp, 0, 0, w, h),
        cleanup: () => {
          try {
            bmp.close();
          } catch {
            // ignore
          }
        },
      }))
      .catch(() => loadViaHtmlImage(file));
  }
  return loadViaHtmlImage(file);
}

function loadViaHtmlImage(
  file: Blob
): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unsupported or unreadable image file'));
    };
    img.src = objectUrl;
  });
}

function supportsCanvasWebp(): boolean {
  try {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 4;
    return c.toDataURL('image/webp', 0.8).startsWith('data:image/webp');
  } catch {
    return false;
  }
}

export async function compressAvatarImageFile(
  file: File,
  preset: AvatarCompressionPreset = 'balanced'
): Promise<CompressedAvatarResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Selected image exceeds 20 MB limit.');
  }

  const cfg = AVATAR_COMPRESSION_PRESETS[preset];
  const decoded = await loadBitmapOrImage(file);

  try {
    const srcW = Math.max(1, decoded.width);
    const srcH = Math.max(1, decoded.height);
    const longSide = Math.max(srcW, srcH);
    const scale = longSide > cfg.maxDimension ? cfg.maxDimension / longSide : 1;

    let targetW = Math.max(64, Math.round(srcW * scale));
    let targetH = Math.max(64, Math.round(srcH * scale));

    const preferredMime: 'image/webp' | 'image/jpeg' = supportsCanvasWebp()
      ? 'image/webp'
      : 'image/jpeg';

    const render = (w: number, h: number, quality: number): string => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas compression is unavailable in this browser.');
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      decoded.draw(ctx, w, h);
      return canvas.toDataURL(preferredMime, quality);
    };

    let quality = cfg.startQuality;
    let dataUrl = render(targetW, targetH, quality);
    let compressedBytes = estimateDataUrlBytes(dataUrl);

    while (compressedBytes > cfg.targetMaxBytes && quality > cfg.minQuality) {
      quality = Math.max(cfg.minQuality, Math.round((quality - 0.08) * 100) / 100);
      dataUrl = render(targetW, targetH, quality);
      compressedBytes = estimateDataUrlBytes(dataUrl);
    }

    if (compressedBytes > cfg.targetMaxBytes && Math.max(targetW, targetH) > 160) {
      const downScale = 0.78;
      targetW = Math.max(64, Math.round(targetW * downScale));
      targetH = Math.max(64, Math.round(targetH * downScale));
      dataUrl = render(targetW, targetH, cfg.minQuality);
      compressedBytes = estimateDataUrlBytes(dataUrl);
    }

    const originalBytes = Math.max(1, file.size);
    const savingsPercent =
      originalBytes > compressedBytes
        ? Math.max(0, Math.min(99, Math.round(((originalBytes - compressedBytes) / originalBytes) * 100)))
        : 0;

    return {
      dataUrl,
      mimeType: preferredMime,
      originalBytes,
      compressedBytes,
      width: targetW,
      height: targetH,
      savingsPercent,
      preset,
    };
  } finally {
    decoded.cleanup();
  }
}

export function formatBytesCompact(bytes: number, language: 'fa' | 'en'): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    const mb = (bytes / (1024 * 1024)).toFixed(1);
    return language === 'fa' ? `${mb} مگابایت` : `${mb} MB`;
  }
  const kb = Math.max(1, Math.round(bytes / 1024));
  return language === 'fa' ? `${kb} کیلوبایت` : `${kb} KB`;
}
