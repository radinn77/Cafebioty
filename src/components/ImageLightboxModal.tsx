import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatNumber } from '../i18n/translations';
import { resolveAssetUrl } from '../lib/api';
import { acquireScrollLock } from '../lib/scrollLock';

interface ImageLightboxModalProps {
  isOpen: boolean;
  imageUrl: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({
  isOpen,
  imageUrl,
  title,
  subtitle,
  onClose,
}) => {
  const { language } = useApp();
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const movedRef = useRef(false);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
      setIsDragging(false);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === '+' || e.key === '=') {
        setScale((s) => Math.min(MAX_SCALE, Number((s + 0.5).toFixed(2))));
      } else if (e.key === '-') {
        setScale((s) => {
          const next = Math.max(MIN_SCALE, Number((s - 0.5).toFixed(2)));
          if (next === 1) setOffset({ x: 0, y: 0 });
          return next;
        });
      }
    };

    const releaseScrollLock = acquireScrollLock();
    window.addEventListener('keydown', onKeyDown);

    return () => {
      releaseScrollLock();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !imageUrl || typeof document === 'undefined') return null;

  const clampOffset = (x: number, y: number, targetScale: number) => {
    if (targetScale <= 1) return { x: 0, y: 0 };
    const maxPan = (targetScale - 1) * 260;
    return {
      x: Math.max(-maxPan, Math.min(maxPan, x)),
      y: Math.max(-maxPan, Math.min(maxPan, y)),
    };
  };

  const applyScale = (nextRaw: number) => {
    const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Number(nextRaw.toFixed(2))));
    setScale(next);
    setOffset((prev) => clampOffset(prev.x, prev.y, next));
  };

  const resetView = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleWheel: React.WheelEventHandler<HTMLDivElement> = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    applyScale(scale + delta);
  };

  const handleTouchStart: React.TouchEventHandler<HTMLDivElement> = (e) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = { dist: Math.hypot(dx, dy), scale };
      dragStartRef.current = null;
    }
  };

  const handleTouchMove: React.TouchEventHandler<HTMLDivElement> = (e) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const ratio = Math.hypot(dx, dy) / Math.max(1, pinchStartRef.current.dist);
      applyScale(pinchStartRef.current.scale * ratio);
    }
  };

  const handleTouchEnd: React.TouchEventHandler<HTMLDivElement> = (e) => {
    if (e.touches.length < 2) {
      pinchStartRef.current = null;
    }
  };

  const handlePointerDown: React.PointerEventHandler<HTMLImageElement> = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    movedRef.current = false;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove: React.PointerEventHandler<HTMLDivElement> = (e) => {
    if (!isDragging || !dragStartRef.current || pinchStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      movedRef.current = true;
    }
    if (scale > 1) {
      setOffset(clampOffset(dragStartRef.current.origX + dx, dragStartRef.current.origY + dy, scale));
    }
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleImageClick: React.MouseEventHandler<HTMLImageElement> = (e) => {
    e.stopPropagation();
    if (movedRef.current) return;
    if (scale < 1.9) {
      applyScale(2.2);
    } else {
      resetView();
    }
  };

  const zoomPercent = Math.round(scale * 100);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="fixed inset-0 z-[100] bg-black/92 backdrop-blur-2xl flex flex-col justify-between select-none touch-none"
    >
      {/* Top Bar with Product Title & Clear X Close Button */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex items-center justify-between gap-3 px-4 sm:px-6 pt-4 pb-2"
      >
        <div className="min-w-0 text-white">
          <p className="text-sm sm:text-base font-extrabold truncate">{title}</p>
          {subtitle && (
            <p className="text-[11px] text-white/75 truncate">{subtitle}</p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={language === 'fa' ? 'بستن تصویر' : 'Close preview'}
          className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer border border-white/20"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Centered Complete Product Canvas */}
      <div className="flex-1 flex items-center justify-center overflow-hidden p-3 sm:p-6">
        <img
          src={resolveAssetUrl(imageUrl)}
          alt={title}
          referrerPolicy="no-referrer"
          draggable={false}
          onPointerDown={handlePointerDown}
          onClick={handleImageClick}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
            transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className={`max-h-[76vh] max-w-[94vw] object-contain rounded-2xl shadow-2xl ${
            scale > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
          }`}
        />
      </div>

      {/* Bottom Floating Zoom Controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex items-center justify-center px-4 pb-5 pt-2"
      >
        <div className="inline-flex items-center gap-1.5 rounded-full bg-black/80 border border-white/15 px-2.5 py-1.5 text-white backdrop-blur-xl shadow-xl">
          <button
            type="button"
            disabled={scale <= MIN_SCALE}
            onClick={() => applyScale(scale - 0.5)}
            aria-label={language === 'fa' ? 'کوچک‌نمایی' : 'Zoom out'}
            className="w-10 h-10 rounded-full hover:bg-white/15 disabled:opacity-35 flex items-center justify-center cursor-pointer transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <span className="min-w-[54px] text-center text-xs font-extrabold tabular-nums">
            {formatNumber(zoomPercent, language)}%
          </span>

          <button
            type="button"
            disabled={scale >= MAX_SCALE}
            onClick={() => applyScale(scale + 0.5)}
            aria-label={language === 'fa' ? 'بزرگ‌نمایی' : 'Zoom in'}
            className="w-10 h-10 rounded-full hover:bg-white/15 disabled:opacity-35 flex items-center justify-center cursor-pointer transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          {scale > 1 && (
            <button
              type="button"
              onClick={resetView}
              aria-label={language === 'fa' ? 'بازنشانی زوم' : 'Reset zoom'}
              className="w-10 h-10 rounded-full hover:bg-white/15 text-[#F2A0BA] flex items-center justify-center cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
