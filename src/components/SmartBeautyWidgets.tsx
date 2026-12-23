import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Bell, Droplets, Search, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../contexts/AppContext';
import { formatNumber } from '../i18n/translations';

interface RefillTrackerItem {
  id: number;
  productId: number;
  volumeMl: number;
  firstUsedDate: string;
  usesPerDay: number;
  doseMlPerUse: string;
  notifyBeforeDays: number;
  product: {
    id: number;
    nameFa: string;
    nameEn: string;
    imageUrl: string;
    priceIrr: number;
    stock: number;
    isAvailable: boolean;
  };
  estimate: {
    estimatedRemainingDays: number;
    totalEstimatedDays: number;
    dailyUsageMl: number;
    estimatedDepletionDate: string;
    shouldNotify: boolean;
    progressPercent: number;
    disclaimerFa: string;
    disclaimerEn: string;
  };
}

export const SmartRefillPanel: React.FC = () => {
  const { language, isAuthenticated, showToast, openProductModal } = useApp();
  const queryClient = useQueryClient();
  const isFa = language === 'fa';
  const [formOpen, setFormOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<number>(0);
  const [volumeMl, setVolumeMl] = useState<number>(50);
  const [usesPerDay, setUsesPerDay] = useState<number>(1);
  const [doseMlPerUse, setDoseMlPerUse] = useState<number>(1);
  const [notifyBeforeDays, setNotifyBeforeDays] = useState<number>(7);
  const [firstUsedDate, setFirstUsedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));

  const { data: trackers = [] } = useQuery<RefillTrackerItem[]>({
    queryKey: ['refill-trackers'],
    queryFn: () => apiFetch('/api/refill'),
    enabled: isAuthenticated,
  });

  const { data: products = [] } = useQuery<Array<{ id: number; nameFa: string; nameEn: string; volumeMl?: number }>>({
    queryKey: ['products'],
    queryFn: () => apiFetch('/api/products'),
    enabled: formOpen,
  });

  const saveRefill = useMutation({
    mutationFn: () =>
      apiFetch('/api/refill', {
        method: 'POST',
        body: JSON.stringify({
          productId: selectedProductId,
          volumeMl,
          firstUsedDate,
          usesPerDay,
          doseMlPerUse,
          notifyBeforeDays,
        }),
      }),
    onSuccess: () => {
      setFormOpen(false);
      queryClient.invalidateQueries({ queryKey: ['refill-trackers'] });
      showToast(isFa ? 'یادآور اتمام محصول ذخیره شد' : 'Refill tracker saved');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteRefill = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/refill/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['refill-trackers'] }),
  });

  const addToCartMutation = useMutation({
    mutationFn: (productId: number) =>
      apiFetch('/api/cart', {
        method: 'POST',
        body: JSON.stringify({ productId, variantLabel: 'Standard', quantity: 1 }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      showToast(isFa ? 'به سبد خرید اضافه شد' : 'Added to cart');
    },
    onError: (err: Error) => showToast(err.message),
  });

  if (!isAuthenticated) return null;

  return (
    <section className="rounded-3xl glass-panel p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Droplets className="w-5 h-5 text-[#D8668B]" />
          <div>
            <h3 className="font-display text-lg font-extrabold leading-tight">
              {isFa ? 'تخمین هوشمند زمان اتمام محصول' : 'Smart Refill Tracker'}
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              {isFa ? 'محاسبه تقریبی بر اساس حجم و میزان مصرف شما' : 'Approximate forecast based on your usage'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((v) => !v)}
          className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer"
        >
          {formOpen ? (isFa ? 'بستن' : 'Close') : isFa ? 'افزودن محصول' : 'Track Product'}
        </button>
      </div>

      {formOpen && (
        <div className="rounded-2xl glass-sub p-4 grid sm:grid-cols-2 gap-2.5 text-xs">
          <select
            value={selectedProductId}
            onChange={(e) => {
              const id = Number(e.target.value);
              setSelectedProductId(id);
              const prod = products.find((p) => p.id === id);
              if (prod?.volumeMl) setVolumeMl(prod.volumeMl);
            }}
            className="rounded-xl glass-panel px-3 py-2 outline-none sm:col-span-2"
          >
            <option value={0}>{isFa ? 'انتخاب محصول...' : 'Select product...'}</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{isFa ? p.nameFa : p.nameEn}</option>
            ))}
          </select>
          <input
            type="date"
            value={firstUsedDate}
            onChange={(e) => setFirstUsedDate(e.target.value)}
            className="rounded-xl glass-panel px-3 py-2 outline-none"
          />
          <input
            type="number"
            min={1}
            value={volumeMl}
            onChange={(e) => setVolumeMl(Number(e.target.value) || 50)}
            placeholder={isFa ? 'حجم (میلی‌لیتر)' : 'Volume (ml)'}
            className="rounded-xl glass-panel px-3 py-2 outline-none"
          />
          <input
            type="number"
            min={1}
            max={10}
            value={usesPerDay}
            onChange={(e) => setUsesPerDay(Number(e.target.value) || 1)}
            placeholder={isFa ? 'تعداد دفعات در روز' : 'Uses per day'}
            className="rounded-xl glass-panel px-3 py-2 outline-none"
          />
          <input
            type="number"
            step="0.1"
            min={0.1}
            value={doseMlPerUse}
            onChange={(e) => setDoseMlPerUse(Number(e.target.value) || 1)}
            placeholder={isFa ? 'مقدار تقریبی هر بار (ml)' : 'Dose per use (ml)'}
            className="rounded-xl glass-panel px-3 py-2 outline-none"
          />
          <input
            type="number"
            min={1}
            max={60}
            value={notifyBeforeDays}
            onChange={(e) => setNotifyBeforeDays(Number(e.target.value) || 7)}
            placeholder={isFa ? 'یادآوری چند روز قبل' : 'Alert days before'}
            className="rounded-xl glass-panel px-3 py-2 outline-none sm:col-span-2"
          />
          <button
            type="button"
            disabled={!selectedProductId || saveRefill.isPending}
            onClick={() => saveRefill.mutate()}
            className="rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold py-2 cursor-pointer disabled:opacity-50 sm:col-span-2"
          >
            {isFa ? 'ذخیره یادآور شارژ مجدد' : 'Save Refill Tracker'}
          </button>
        </div>
      )}

      {trackers.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          {isFa
            ? 'هنوز محصولی برای تخمین اتمام ثبت نکرده‌اید. می‌توانید هر محصول روتین خود را اضافه کنید.'
            : 'No refill trackers yet. Add a product to estimate when it will run low.'}
        </p>
      ) : (
        <div className="space-y-2.5">
          {trackers.map((t) => (
            <div key={t.id} className="rounded-2xl glass-sub p-3.5 space-y-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => openProductModal(t.product.id)}
                  className="w-12 h-12 rounded-xl overflow-hidden shrink-0 cursor-pointer"
                >
                  <img src={t.product.imageUrl} alt={isFa ? t.product.nameFa : t.product.nameEn} className="w-full h-full object-cover" />
                </button>
                <div className="flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => openProductModal(t.product.id)}
                    className="text-xs font-bold truncate block hover:text-[#B83D68] cursor-pointer"
                  >
                    {isFa ? t.product.nameFa : t.product.nameEn}
                  </button>
                  <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {isFa
                      ? `حدود ${formatNumber(t.estimate.estimatedRemainingDays, language)} روز باقی‌مانده (تقریبی)`
                      : `~${t.estimate.estimatedRemainingDays} days remaining (approx.)`}
                  </p>
                </div>
                {t.estimate.shouldNotify && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600">
                    <Bell className="w-3.5 h-3.5" />
                    {isFa ? 'نزدیک اتمام' : 'Running low'}
                  </span>
                )}
              </div>

              <div className="w-full h-2 rounded-full bg-[#E27396]/15 overflow-hidden">
                <div
                  className={`h-full rounded-full ${t.estimate.shouldNotify ? 'bg-amber-500' : 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD]'}`}
                  style={{ width: `${t.estimate.progressPercent}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-[var(--text-muted)]">
                  {isFa ? t.estimate.disclaimerFa : t.estimate.disclaimerEn}
                </span>
                <div className="flex items-center gap-1.5">
                  {t.product.isAvailable && t.product.stock > 0 && (
                    <button
                      type="button"
                      onClick={() => addToCartMutation.mutate(t.product.id)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#E27396]/15 text-[#B83D68] font-bold cursor-pointer"
                    >
                      <ShoppingBag className="w-3 h-3" />
                      {isFa ? 'سفارش مجدد' : 'Reorder'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteRefill.mutate(t.id)}
                    className="p-1.5 rounded-full text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export const RoutineOptimizerPanel: React.FC = () => {
  const { language, isAuthenticated, showToast, openProductModal } = useApp();
  const isFa = language === 'fa';
  const [satisfaction, setSatisfaction] = useState(3);
  const [weeksOnRoutine, setWeeksOnRoutine] = useState(2);
  const [dryness, setDryness] = useState(false);
  const [oiliness, setOiliness] = useState(false);
  const [redness, setRedness] = useState(false);
  const [sensitivity, setSensitivity] = useState(false);
  const [irritation, setIrritation] = useState(false);
  const [severeReaction, setSevereReaction] = useState(false);

  const optimizeMutation = useMutation({
    mutationFn: () =>
      apiFetch<{
        severeWarningFa: string | null;
        severeWarningEn: string | null;
        overallStatusFa: string;
        overallStatusEn: string;
        incompatiblePairs: Array<{ warningFa: string; warningEn: string }>;
        changes: Array<{ messageFa: string; messageEn: string; rationaleFa: string; rationaleEn: string }>;
        alternatives: Array<{ productId: number; nameFa: string; nameEn: string; priceIrr: number; stock: number; reasonFa: string; reasonEn: string }>;
        disclaimerFa: string;
        disclaimerEn: string;
      }>('/api/routines/optimize', {
        method: 'POST',
        body: JSON.stringify({
          satisfaction,
          weeksOnRoutine,
          dryness,
          oiliness,
          redness,
          sensitivity,
          irritation,
          severeReaction,
        }),
      }),
    onError: (err: Error) => showToast(err.message),
  });

  if (!isAuthenticated) return null;

  const result = optimizeMutation.data;

  return (
    <section className="rounded-3xl glass-panel p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-[#D8668B]" />
        <div>
          <h3 className="font-display text-lg font-extrabold leading-tight">
            {isFa ? 'بهینه‌ساز هوشمند روتین فعلی' : 'Routine Optimizer'}
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            {isFa ? 'بررسی تداخل ترکیبات، ترتیب مصرف و پیشنهاد جایگزین‌های موجود' : 'Check ingredient conflicts, step order & in-stock alternatives'}
          </p>
        </div>
      </div>

      <div className="space-y-3 text-xs">
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="font-semibold">{isFa ? `میزان رضایت: ${satisfaction} از ۵` : `Satisfaction: ${satisfaction}/5`}</span>
            <input type="range" min={1} max={5} value={satisfaction} onChange={(e) => setSatisfaction(Number(e.target.value))} className="w-full accent-[#E27396]" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">{isFa ? 'مدت استفاده (هفته)' : 'Weeks on routine'}</span>
            <input
              type="number"
              min={0}
              max={104}
              value={weeksOnRoutine}
              onChange={(e) => setWeeksOnRoutine(Number(e.target.value) || 0)}
              className="w-full rounded-xl glass-sub px-3 py-1.5 outline-none"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-3">
          {[
            { val: dryness, set: setDryness, fa: 'خشکی', en: 'Dryness' },
            { val: oiliness, set: setOiliness, fa: 'چربی', en: 'Oiliness' },
            { val: redness, set: setRedness, fa: 'قرمزی', en: 'Redness' },
            { val: sensitivity, set: setSensitivity, fa: 'حساسیت', en: 'Sensitivity' },
            { val: irritation, set: setIrritation, fa: 'سوزش / تحریک', en: 'Irritation' },
            { val: severeReaction, set: setSevereReaction, fa: 'واکنش شدید', en: 'Severe reaction' },
          ].map((item) => (
            <label key={item.en} className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={item.val} onChange={(e) => item.set(e.target.checked)} className="w-4 h-4 accent-[#E27396]" />
              <span>{isFa ? item.fa : item.en}</span>
            </label>
          ))}
        </div>

        <button
          type="button"
          disabled={optimizeMutation.isPending}
          onClick={() => optimizeMutation.mutate()}
          className="min-h-[42px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold cursor-pointer"
        >
          {optimizeMutation.isPending ? (isFa ? 'در حال بررسی...' : 'Analyzing...') : isFa ? 'تحلیل و بهینه‌سازی روتین' : 'Optimize Routine'}
        </button>
      </div>

      {result && (
        <div className="space-y-3 text-xs pt-2 border-t border-[var(--border-hairline)]">
          {(result.severeWarningFa || result.severeWarningEn) && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-rose-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>{isFa ? result.severeWarningFa : result.severeWarningEn}</p>
            </div>
          )}

          <p className="font-bold text-[#B83D68]">{isFa ? result.overallStatusFa : result.overallStatusEn}</p>

          <div className="space-y-2">
            {result.changes.map((ch, idx) => (
              <div key={idx} className="rounded-2xl glass-sub p-3 space-y-0.5">
                <p className="font-bold">{isFa ? ch.messageFa : ch.messageEn}</p>
                <p className="text-[11px] text-[var(--text-muted)]">{isFa ? ch.rationaleFa : ch.rationaleEn}</p>
              </div>
            ))}
          </div>

          {result.alternatives.length > 0 && (
            <div className="space-y-2">
              <p className="font-bold">{isFa ? 'جایگزین‌های موجود در فروشگاه:' : 'In-stock store alternatives:'}</p>
              <div className="grid sm:grid-cols-2 gap-2">
                {result.alternatives.map((alt) => (
                  <button
                    key={alt.productId}
                    type="button"
                    onClick={() => openProductModal(alt.productId)}
                    className="rounded-2xl glass-sub p-3 text-start hover:border-[#E27396]/50 cursor-pointer"
                  >
                    <p className="font-bold">{isFa ? alt.nameFa : alt.nameEn}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{isFa ? alt.reasonFa : alt.reasonEn}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="text-[11px] text-[var(--text-muted)]">{isFa ? result.disclaimerFa : result.disclaimerEn}</p>
        </div>
      )}
    </section>
  );
};

export const SmartProductFinderModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { language, showToast, openProductModal } = useApp();
  const queryClient = useQueryClient();
  const isFa = language === 'fa';
  const [skinType, setSkinType] = useState('combination');
  const [concernsText, setConcernsText] = useState('dryness');
  const [budgetMaxIrr, setBudgetMaxIrr] = useState(2500000);
  const [allergiesText, setAllergiesText] = useState('');
  const [desiredText, setDesiredText] = useState('');
  const [avoidedText, setAvoidedText] = useState('');

  const findMutation = useMutation({
    mutationFn: () =>
      apiFetch<{
        excludedOutOfStockCount: number;
        excludedSafetyCount: number;
        matches: Array<{
          productId: number;
          nameFa: string;
          nameEn: string;
          brand: string;
          imageUrl: string;
          priceIrr: number;
          stock: number;
          matchScore: number;
          keyIngredients: string[];
          reasonsFa: string[];
          reasonsEn: string[];
        }>;
      }>('/api/products/smart-find', {
        method: 'POST',
        body: JSON.stringify({
          skinType,
          concerns: concernsText.split(',').map((s) => s.trim()).filter(Boolean),
          budgetMaxIrr: budgetMaxIrr > 0 ? budgetMaxIrr : undefined,
          allergies: allergiesText.split(',').map((s) => s.trim()).filter(Boolean),
          desiredIngredients: desiredText.split(',').map((s) => s.trim()).filter(Boolean),
          avoidedIngredients: avoidedText.split(',').map((s) => s.trim()).filter(Boolean),
          limit: 6,
        }),
      }),
    onError: (err: Error) => showToast(err.message),
  });

  const addToCart = useMutation({
    mutationFn: (productId: number) =>
      apiFetch('/api/cart', {
        method: 'POST',
        body: JSON.stringify({ productId, variantLabel: 'Standard', quantity: 1 }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      showToast(isFa ? 'به سبد خرید اضافه شد' : 'Added to cart');
    },
    onError: (err: Error) => showToast(err.message),
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl glass-panel p-5 sm:p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Search className="w-5 h-5 text-[#D8668B]" />
            <h3 className="font-display text-xl font-extrabold">
              {isFa ? 'انتخابگر هوشمند محصول (فقط موجود)' : 'Smart Product Finder (In-Stock Only)'}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full glass-sub flex items-center justify-center cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <select value={skinType} onChange={(e) => setSkinType(e.target.value)} className="rounded-xl glass-sub px-3 py-2 outline-none">
            <option value="oily">{isFa ? 'پوست چرب' : 'Oily'}</option>
            <option value="dry">{isFa ? 'پوست خشک' : 'Dry'}</option>
            <option value="combination">{isFa ? 'پوست مختلط' : 'Combination'}</option>
            <option value="sensitive">{isFa ? 'پوست حساس' : 'Sensitive'}</option>
            <option value="normal">{isFa ? 'پوست نرمال' : 'Normal'}</option>
          </select>
          <input
            type="number"
            value={budgetMaxIrr}
            onChange={(e) => setBudgetMaxIrr(Number(e.target.value) || 0)}
            placeholder={isFa ? 'حداکثر بودجه (تومان)' : 'Max budget (Toman)'}
            className="rounded-xl glass-sub px-3 py-2 outline-none"
          />
          <input
            value={concernsText}
            onChange={(e) => setConcernsText(e.target.value)}
            placeholder={isFa ? 'دغدغه‌ها (مثلاً acne, dryness, dark_spots)' : 'Concerns (comma separated)'}
            className="rounded-xl glass-sub px-3 py-2 outline-none"
          />
          <input
            value={allergiesText}
            onChange={(e) => setAllergiesText(e.target.value)}
            placeholder={isFa ? 'حساسیت‌ها (مثلاً fragrance)' : 'Allergies'}
            className="rounded-xl glass-sub px-3 py-2 outline-none"
          />
          <input
            value={desiredText}
            onChange={(e) => setDesiredText(e.target.value)}
            placeholder={isFa ? 'ترکیب دلخواه (مثلاً niacinamide)' : 'Desired ingredients'}
            className="rounded-xl glass-sub px-3 py-2 outline-none"
          />
          <input
            value={avoidedText}
            onChange={(e) => setAvoidedText(e.target.value)}
            placeholder={isFa ? 'ترکیب‌های نامطلوب (مثلاً alcohol)' : 'Avoided ingredients'}
            className="rounded-xl glass-sub px-3 py-2 outline-none"
          />
        </div>

        <button
          type="button"
          disabled={findMutation.isPending}
          onClick={() => findMutation.mutate()}
          className="w-full min-h-[44px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-sm font-bold cursor-pointer"
        >
          {findMutation.isPending ? (isFa ? 'در حال جستجو...' : 'Finding...') : isFa ? 'پیدا کردن بهترین گزینه‌های موجود' : 'Find Best In-Stock Matches'}
        </button>

        {findMutation.data && (
          <div className="space-y-3 pt-2 border-t border-[var(--border-hairline)]">
            <p className="text-[11px] text-[var(--text-muted)]">
              {isFa
                ? `${findMutation.data.matches.length} محصول موجود پیشنهاد شد · ${findMutation.data.excludedOutOfStockCount} کالای ناموجود حذف شد.`
                : `${findMutation.data.matches.length} in-stock matches · ${findMutation.data.excludedOutOfStockCount} out-of-stock excluded.`}
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              {findMutation.data.matches.map((m) => (
                <div key={m.productId} className="rounded-2xl glass-sub p-3.5 space-y-2 text-xs">
                  <div className="flex gap-3">
                    <button type="button" onClick={() => openProductModal(m.productId)} className="w-14 h-14 rounded-xl overflow-hidden shrink-0 cursor-pointer">
                      <img src={m.imageUrl} alt={isFa ? m.nameFa : m.nameEn} className="w-full h-full object-cover" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <button type="button" onClick={() => openProductModal(m.productId)} className="font-bold truncate block hover:text-[#B83D68] cursor-pointer">
                        {isFa ? m.nameFa : m.nameEn}
                      </button>
                      <p className="text-[11px] text-[var(--text-muted)]">{m.brand} · {isFa ? `امتیاز تطابق ${m.matchScore}%` : `${m.matchScore}% match`}</p>
                      <p className="font-extrabold text-[#B83D68] tabular-nums mt-0.5">
                        {formatNumber(m.priceIrr, language)} {isFa ? 'تومان' : 'T'}
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">{(isFa ? m.reasonsFa : m.reasonsEn).join(' · ')}</p>
                  <button
                    type="button"
                    onClick={() => addToCart.mutate(m.productId)}
                    className="w-full py-1.5 rounded-full bg-[#E27396]/15 hover:bg-[#E27396]/25 text-[#B83D68] font-bold cursor-pointer"
                  >
                    {isFa ? 'افزودن به سبد خرید' : 'Add to Cart'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
