import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { apiFetch } from '../lib/api';
import {
  DEFAULT_AVATAR_SETTINGS,
  normalizeAvatarSettings,
  type AvatarCompressionPreset,
  type AvatarFilterTone,
  type AvatarRingStyle,
  type AvatarShape,
  type UserAvatarSettings,
} from '../lib/avatar';
import {
  AVATAR_COMPRESSION_PRESETS,
  compressAvatarImageFile,
  formatBytesCompact,
  type CompressedAvatarResult,
} from '../lib/imageCompression';
import { acquireScrollLock } from '../lib/scrollLock';
import { UserAvatar } from './UserAvatar';

interface ProfileAvatarModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfileAvatarModal: React.FC<ProfileAvatarModalProps> = ({ isOpen, onClose }) => {
  const { dbUser, language, refreshMe, showToast } = useApp();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [compressed, setCompressed] = useState<CompressedAvatarResult | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [settings, setSettings] = useState<UserAvatarSettings>(() =>
    normalizeAvatarSettings(dbUser?.avatarSettings)
  );

  useEffect(() => {
    if (!isOpen) return;
    setSourceFile(null);
    setCompressed(null);
    setSettings(normalizeAvatarSettings(dbUser?.avatarSettings));
    return acquireScrollLock();
  }, [isOpen, dbUser?.avatarSettings]);

  const handleCompressFile = async (file: File, preset: AvatarCompressionPreset) => {
    setCompressing(true);
    try {
      const result = await compressAvatarImageFile(file, preset);
      setCompressed(result);
      setSettings((prev) => ({
        ...prev,
        preset,
        compressedBytes: result.compressedBytes,
        originalBytes: result.originalBytes,
      }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to compress image');
    } finally {
      setCompressing(false);
    }
  };

  const handlePresetChange = (nextPreset: AvatarCompressionPreset) => {
    setSettings((prev) => ({ ...prev, preset: nextPreset }));
    if (sourceFile) {
      void handleCompressFile(sourceFile, nextPreset);
    }
  };

  const invalidateAvatarConsumers = () => {
    queryClient.invalidateQueries({ queryKey: ['product-reviews'] });
    queryClient.invalidateQueries({ queryKey: ['product-topics'] });
    queryClient.invalidateQueries({ queryKey: ['community-topics'] });
  };

  const saveAvatarMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/me/avatar', {
        method: 'PUT',
        body: JSON.stringify({
          ...(compressed ? { imageDataUrl: compressed.dataUrl } : {}),
          settings: {
            zoom: settings.zoom,
            offsetX: settings.offsetX,
            offsetY: settings.offsetY,
            shape: settings.shape,
            ringStyle: settings.ringStyle,
            filter: settings.filter,
            showInCommunity: settings.showInCommunity,
            preset: settings.preset || 'balanced',
            ...(compressed?.originalBytes ? { originalBytes: compressed.originalBytes } : {}),
          },
        }),
      }),
    onSuccess: async () => {
      await refreshMe(true);
      invalidateAvatarConsumers();
      showToast(
        language === 'fa'
          ? 'عکس پروفایل و تنظیمات ذخیره شد'
          : 'Profile photo & settings saved'
      );
      onClose();
    },
    onError: (err: Error) => showToast(err.message),
  });

  const resetAvatarMutation = useMutation({
    mutationFn: () => apiFetch('/api/me/avatar', { method: 'DELETE' }),
    onSuccess: async () => {
      setSourceFile(null);
      setCompressed(null);
      setSettings((prev) => ({
        ...DEFAULT_AVATAR_SETTINGS,
        shape: prev.shape,
        ringStyle: prev.ringStyle,
        showInCommunity: prev.showInCommunity,
      }));
      await refreshMe(true);
      invalidateAvatarConsumers();
      showToast(
        language === 'fa'
          ? 'پروفایل به لوگوی اصلی CB بازگردانده شد'
          : 'Profile reverted to CB brand logo'
      );
      onClose();
    },
    onError: (err: Error) => showToast(err.message),
  });

  const hasCustomImage = Boolean(compressed?.dataUrl || dbUser?.avatarUrl);
  const activePreset = settings.preset || 'balanced';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[88] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-md p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl glass-panel border border-white/75 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)] shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#E27396]/15 text-[#C8537A] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-extrabold leading-tight">
                    {language === 'fa'
                      ? 'استودیو عکس پروفایل و فشرده‌سازی'
                      : 'Profile Photo & Compression Studio'}
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {language === 'fa'
                      ? 'در صورت نداشتن عکس شخصی، لوگوی CB به‌طور پیش‌فرض نمایش داده می‌شود.'
                      : 'If no photo is selected, the CB brand logo is used automatically.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={language === 'fa' ? 'بستن' : 'Close'}
                className="w-9 h-9 rounded-full glass-sub flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Live Preview + File Actions */}
              <div className="rounded-3xl glass-sub p-4 flex flex-col items-center text-center gap-3.5">
                <UserAvatar
                  avatarUrl={dbUser?.avatarUrl}
                  previewDataUrl={compressed?.dataUrl || null}
                  settings={settings}
                  alt={dbUser?.displayName || 'cafebioty'}
                  size="studio"
                />

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setSourceFile(file);
                    void handleCompressFile(file, activePreset);
                    e.target.value = '';
                  }}
                />

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={compressing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-sm shadow-[#E27396]/25 cursor-pointer disabled:opacity-50"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>
                      {compressing
                        ? language === 'fa'
                          ? 'در حال فشرده‌سازی…'
                          : 'Compressing…'
                        : hasCustomImage
                        ? language === 'fa'
                          ? 'انتخاب عکس جدید'
                          : 'Choose New Photo'
                        : language === 'fa'
                        ? 'انتخاب عکس پروفایل'
                        : 'Select Profile Photo'}
                    </span>
                  </button>

                  {dbUser?.avatarUrl && (
                    <button
                      type="button"
                      disabled={resetAvatarMutation.isPending}
                      onClick={() => resetAvatarMutation.mutate()}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full glass-panel text-xs font-bold text-rose-500 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {language === 'fa' ? 'حذف و استفاده از لوگوی CB' : 'Reset to CB Logo'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Compression Savings Summary */}
                {(compressed || dbUser?.avatarSettings?.compressedBytes) && (
                  <div className="w-full rounded-2xl bg-white/75 border border-[#E27396]/20 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                    <span className="font-bold text-[#B83D68]">
                      {language === 'fa' ? 'فشرده‌سازی هوشمند فعال' : 'Smart Compression Active'}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {compressed ? (
                        <>
                          {formatBytesCompact(compressed.originalBytes, language)} ←{' '}
                          <strong className="text-emerald-700">
                            {formatBytesCompact(compressed.compressedBytes, language)}
                          </strong>{' '}
                          ({compressed.savingsPercent}%{' '}
                          {language === 'fa' ? 'کاهش حجم' : 'smaller'})
                        </>
                      ) : (
                        <>
                          <strong className="text-emerald-700">
                            {formatBytesCompact(dbUser!.avatarSettings!.compressedBytes!, language)}
                          </strong>
                          {dbUser?.avatarSettings?.originalBytes
                            ? ` (${language === 'fa' ? 'حجم اصلی' : 'from'} ${formatBytesCompact(
                                dbUser.avatarSettings.originalBytes,
                                language
                              )})`
                            : ''}
                        </>
                      )}
                    </span>
                  </div>
                )}
              </div>

              {/* Compression Preset Level */}
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-extrabold">
                  <Sliders className="w-3.5 h-3.5 text-[#C8537A]" />
                  <span>
                    {language === 'fa' ? 'سطح فشرده‌سازی خودکار عکس' : 'Auto Image Compression Preset'}
                  </span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['ultra', 'balanced', 'hd'] as const).map((presetKey) => {
                    const presetMeta = AVATAR_COMPRESSION_PRESETS[presetKey];
                    const active = activePreset === presetKey;
                    return (
                      <button
                        key={presetKey}
                        type="button"
                        onClick={() => handlePresetChange(presetKey)}
                        className={`rounded-2xl p-2.5 text-start border transition-all cursor-pointer ${
                          active
                            ? 'bg-gradient-to-br from-[#DF6B92]/14 to-[#EE8FAD]/14 border-[#E27396] shadow-sm'
                            : 'glass-sub border-[var(--border-hairline)]'
                        }`}
                      >
                        <p className="text-xs font-bold text-[#1A0F15]">
                          {language === 'fa' ? presetMeta.labelFa : presetMeta.labelEn}
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)] mt-0.5 leading-snug">
                          {language === 'fa' ? presetMeta.hintFa : presetMeta.hintEn}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Crop & Position Controls (active when user has a custom photo) */}
              {hasCustomImage && (
                <div className="rounded-2xl glass-sub p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold">
                      {language === 'fa' ? 'تنظیم کادر و بزرگ‌نمایی' : 'Framing & Position'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          zoom: 1,
                          offsetX: 50,
                          offsetY: 50,
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C8537A] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{language === 'fa' ? 'بازنشانی کادر' : 'Center'}</span>
                    </button>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                        <span>{language === 'fa' ? 'بزرگ‌نمایی (Zoom)' : 'Zoom'}</span>
                        <span>{settings.zoom.toFixed(2)}×</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={2.5}
                        step={0.05}
                        value={settings.zoom}
                        onChange={(e) =>
                          setSettings((prev) => ({ ...prev, zoom: Number(e.target.value) }))
                        }
                        className="w-full accent-[#E27396] cursor-pointer"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                          <span>{language === 'fa' ? 'تنظیم افقی' : 'Horizontal'}</span>
                          <span>{Math.round(settings.offsetX)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={settings.offsetX}
                          onChange={(e) =>
                            setSettings((prev) => ({ ...prev, offsetX: Number(e.target.value) }))
                          }
                          className="w-full accent-[#E27396] cursor-pointer"
                        />
                      </label>
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                          <span>{language === 'fa' ? 'تنظیم عمودی' : 'Vertical'}</span>
                          <span>{Math.round(settings.offsetY)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={settings.offsetY}
                          onChange={(e) =>
                            setSettings((prev) => ({ ...prev, offsetY: Number(e.target.value) }))
                          }
                          className="w-full accent-[#E27396] cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Shape, Frame Ring & Filter Tone */}
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="rounded-2xl glass-sub p-3 space-y-2">
                  <p className="text-[11px] font-bold text-[var(--text-muted)]">
                    {language === 'fa' ? 'فرم قاب' : 'Frame Shape'}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'circle', fa: 'دایره', en: 'Circle' },
                        { id: 'squircle', fa: 'مربع نرم', en: 'Squircle' },
                      ] as Array<{ id: AvatarShape; fa: string; en: string }>
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSettings((prev) => ({ ...prev, shape: item.id }))}
                        className={`min-h-[32px] rounded-full text-[11px] font-bold cursor-pointer ${
                          settings.shape === item.id
                            ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                            : 'glass-panel text-[var(--text-primary)]'
                        }`}
                      >
                        {language === 'fa' ? item.fa : item.en}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl glass-sub p-3 space-y-2">
                  <p className="text-[11px] font-bold text-[var(--text-muted)]">
                    {language === 'fa' ? 'حاشیه قاب' : 'Ring Accent'}
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'rose', fa: 'رز', en: 'Rose' },
                        { id: 'pearl', fa: 'مروارید', en: 'Pearl' },
                        { id: 'minimal', fa: 'ساده', en: 'Clean' },
                      ] as Array<{ id: AvatarRingStyle; fa: string; en: string }>
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSettings((prev) => ({ ...prev, ringStyle: item.id }))}
                        className={`min-h-[32px] rounded-full text-[10px] font-bold cursor-pointer ${
                          settings.ringStyle === item.id
                            ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                            : 'glass-panel text-[var(--text-primary)]'
                        }`}
                      >
                        {language === 'fa' ? item.fa : item.en}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl glass-sub p-3 space-y-2">
                  <p className="text-[11px] font-bold text-[var(--text-muted)]">
                    {language === 'fa' ? 'فیلتر رنگ' : 'Color Tone'}
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'natural', fa: 'طبیعی', en: 'Natural' },
                        { id: 'warm', fa: 'گرم', en: 'Warm' },
                        { id: 'mono', fa: 'سیاه سفید', en: 'Mono' },
                      ] as Array<{ id: AvatarFilterTone; fa: string; en: string }>
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSettings((prev) => ({ ...prev, filter: item.id }))}
                        className={`min-h-[32px] rounded-full text-[10px] font-bold cursor-pointer ${
                          settings.filter === item.id
                            ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                            : 'glass-panel text-[var(--text-primary)]'
                        }`}
                      >
                        {language === 'fa' ? item.fa : item.en}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Community Privacy Toggle */}
              <button
                type="button"
                onClick={() =>
                  setSettings((prev) => ({ ...prev, showInCommunity: !prev.showInCommunity }))
                }
                className="w-full rounded-2xl glass-sub p-3.5 flex items-center justify-between gap-3 text-start cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {settings.showInCommunity ? (
                    <Eye className="w-4 h-4 text-[#C8537A] shrink-0" />
                  ) : (
                    <EyeOff className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold">
                      {language === 'fa'
                        ? 'نمایش عکس پروفایل در نظرات و تاپیک‌ها'
                        : 'Show my photo in reviews & community Q&A'}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {settings.showInCommunity
                        ? language === 'fa'
                          ? 'کاربران دیگر تصویر پروفایل شما را کنار دیدگاه‌ها می‌بینند.'
                          : 'Other members see your photo beside your reviews and posts.'
                        : language === 'fa'
                        ? 'در بخش نظرات و تاپیک‌ها به‌جای عکس شما لوگوی CB نمایش داده می‌شود.'
                        : 'Your public reviews and topics display the CB brand logo instead.'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                    settings.showInCommunity
                      ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                      : 'glass-panel text-[var(--text-muted)]'
                  }`}
                >
                  {settings.showInCommunity
                    ? language === 'fa'
                      ? 'فعال'
                      : 'Public'
                    : language === 'fa'
                    ? 'مخفی'
                    : 'Private'}
                </span>
              </button>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-[var(--border-hairline)] shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-full glass-sub text-xs font-bold cursor-pointer"
              >
                {language === 'fa' ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={compressing || saveAvatarMutation.isPending}
                onClick={() => saveAvatarMutation.mutate()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-md shadow-[#E27396]/25 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>
                  {saveAvatarMutation.isPending
                    ? language === 'fa'
                      ? 'در حال ذخیره…'
                      : 'Saving…'
                    : language === 'fa'
                    ? 'ذخیره پروفایل'
                    : 'Save Profile Photo'}
                </span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
