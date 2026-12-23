import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  MessageSquare,
  PackageMinus,
  RefreshCw,
  Save,
  Trash2,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { IRAN_PROVINCES, SHIPPING_METHODS } from '../lib/orderWorkflow';
import { useApp } from '../contexts/AppContext';
import { formatNumber } from '../i18n/translations';

interface StoreOperationalSettings {
  adminSmsEnabled: boolean;
  adminSmsPhone: string;
  defaultPackagingCostIrr: number;
  defaultActualShippingShareIrr: number;
  activeShippingMethods: string[];
  postalCarrierDefault: 'iran_post' | 'tipax' | 'manual';
  autoRestoreStockOnCancel: boolean;
  autoRestoreStockOnReturn: boolean;
}

interface CarrierStatus {
  provider: string;
  labelFa: string;
  labelEn: string;
  configured: boolean;
  mode: string;
  requiredEnvVars: string[];
  messageFa: string;
  messageEn: string;
}

interface ShippingRuleRow {
  id: number;
  nameFa: string;
  nameEn: string;
  methodCode: string;
  province: string;
  city: string;
  baseFeeIrr: number;
  perKgFeeIrr: number;
  freeThresholdIrr: number;
  estimatedDaysFa: string;
  estimatedDaysEn: string;
  isActive: boolean;
  isDefault: boolean;
}

export const AdminCommercePanels: React.FC = () => {
  const { language, showToast } = useApp();
  const queryClient = useQueryClient();
  const isFa = language === 'fa';
  const [subTab, setSubTab] = useState<'profit' | 'analytics' | 'inventory' | 'shipping' | 'sms'>('profit');
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');

  const { data: settingsRes, refetch: refetchSettings } = useQuery<{
    config: StoreOperationalSettings;
    smsConfigured: boolean;
    carriers: CarrierStatus[];
  }>({
    queryKey: ['admin-store-settings'],
    queryFn: () => apiFetch('/api/admin/store-settings'),
  });

  const [settingsDraft, setSettingsDraft] = useState<StoreOperationalSettings | null>(null);
  const currentSettings = settingsDraft || settingsRes?.config || {
    adminSmsEnabled: false,
    adminSmsPhone: '',
    defaultPackagingCostIrr: 0,
    defaultActualShippingShareIrr: 0,
    activeShippingMethods: ['pishtaz', 'special', 'tipax', 'express_city'],
    postalCarrierDefault: 'iran_post' as const,
    autoRestoreStockOnCancel: true,
    autoRestoreStockOnReturn: false,
  };

  const saveSettingsMutation = useMutation({
    mutationFn: (payload: Partial<StoreOperationalSettings>) =>
      apiFetch('/api/admin/store-settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setSettingsDraft(null);
      void refetchSettings();
      showToast(isFa ? 'تنظیمات عملیاتی ذخیره شد' : 'Operational settings saved');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const { data: profitReport } = useQuery<{
    paidOrderCount: number;
    cancelledOrderCount: number;
    returnedOrderCount: number;
    totalUnitsSold: number;
    grossProductRevenueIrr: number;
    totalDiscountsIrr: number;
    shippingCollectedIrr: number;
    actualShippingCostIrr: number;
    packagingCostIrr: number;
    totalProductCostIrr: number;
    grossProfitIrr: number;
    netProfitIrr: number;
    profitMarginPercent: number;
    byCategory: Array<{ category: string; unitsSold: number; revenueIrr: number; grossProfitIrr: number }>;
    byProduct: Array<{ productNameFa: string; productNameEn: string; unitsSold: number; revenueIrr: number; grossProfitIrr: number }>;
  }>({
    queryKey: ['admin-profit', period],
    queryFn: () => apiFetch(`/api/admin/analytics/profit?period=${period}`),
    enabled: subTab === 'profit',
  });

  const { data: prodAnalytics } = useQuery<{
    bestSellers: Array<{ productId: number; nameFa: string; nameEn: string; unitsSold: number; prevUnitsSold: number; growthPercent: number | null; revenueIrr: number; profitIrr: number; stock: number }>;
    slowMovers: Array<{ productId: number; nameFa: string; nameEn: string; unitsSold: number; revenueIrr: number; stock: number }>;
    zeroSales: Array<{ productId: number; nameFa: string; nameEn: string; stock: number; category: string }>;
    popularByCategory: Array<{ category: string; topProduct: { nameFa: string; nameEn: string; unitsSold: number } }>;
  }>({
    queryKey: ['admin-prod-analytics', period],
    queryFn: () => apiFetch(`/api/admin/analytics/products?period=${period}`),
    enabled: subTab === 'analytics',
  });

  const { data: inventoryData, refetch: refetchInventory } = useQuery<{
    outOfStockCount: number;
    lowStockCount: number;
    outOfStock: Array<{ id: number; nameFa: string; nameEn: string; stock: number; lowStockThreshold: number }>;
    lowStock: Array<{ id: number; nameFa: string; nameEn: string; stock: number; lowStockThreshold: number }>;
    recentMovements: Array<{ id: number; productId: number; movementType: string; delta: number; stockBefore: number; stockAfter: number; reason: string; createdAt: string }>;
  }>({
    queryKey: ['admin-inventory-alerts'],
    queryFn: () => apiFetch('/api/admin/inventory/alerts'),
    enabled: subTab === 'inventory',
  });

  const adjustStockMutation = useMutation({
    mutationFn: (payload: { productId: number; delta: number; reason: string }) =>
      apiFetch('/api/admin/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void refetchInventory();
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      showToast(isFa ? 'موجودی انبار به‌روزرسانی شد' : 'Inventory adjusted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const { data: shippingRules = [], refetch: refetchRules } = useQuery<ShippingRuleRow[]>({
    queryKey: ['admin-shipping-rules'],
    queryFn: () => apiFetch('/api/admin/shipping-rules'),
    enabled: subTab === 'shipping',
  });

  const [newRule, setNewRule] = useState({
    nameFa: '',
    methodCode: 'pishtaz',
    province: '',
    city: '',
    baseFeeIrr: 65000,
    perKgFeeIrr: 25000,
    freeThresholdIrr: 0,
    estimatedDaysFa: '۲ تا ۴ روز کاری',
  });

  const createRuleMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/admin/shipping-rules', {
        method: 'POST',
        body: JSON.stringify({ ...newRule, nameEn: newRule.nameFa, isActive: true, isDefault: !newRule.province && !newRule.city }),
      }),
    onSuccess: () => {
      setNewRule({
        nameFa: '',
        methodCode: 'pishtaz',
        province: '',
        city: '',
        baseFeeIrr: 65000,
        perKgFeeIrr: 25000,
        freeThresholdIrr: 0,
        estimatedDaysFa: '۲ تا ۴ روز کاری',
      });
      void refetchRules();
      showToast(isFa ? 'تعرفه ارسال اضافه شد' : 'Shipping tariff added');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteRuleMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/admin/shipping-rules/${id}`, { method: 'DELETE' }),
    onSuccess: () => void refetchRules(),
    onError: (err: Error) => showToast(err.message),
  });

  const { data: smsLogsData, refetch: refetchSms } = useQuery<{
    smsConfigured: boolean;
    logs: Array<{
      id: number;
      recipientRole: string;
      recipientPhone: string;
      eventType: string;
      status: string;
      attempts: number;
      maxAttempts: number;
      lastError: string | null;
      messageBody: string;
      createdAt: string;
    }>;
  }>({
    queryKey: ['admin-sms-logs'],
    queryFn: () => apiFetch('/api/admin/sms-logs'),
    enabled: subTab === 'sms',
  });

  const retrySmsMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/admin/sms-logs/${id}/retry`, { method: 'POST' }),
    onSuccess: () => {
      void refetchSms();
      showToast(isFa ? 'ارسال مجدد پیامک انجام شد' : 'SMS retry triggered');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const fmtToman = (v: number) => `${formatNumber(Math.round(v || 0), language)} ${isFa ? 'تومان' : 'T'}`;

  const periodButtons: Array<{ id: 'daily' | 'weekly' | 'monthly' | 'yearly'; fa: string; en: string }> = [
    { id: 'daily', fa: 'روزانه', en: 'Daily' },
    { id: 'weekly', fa: 'هفتگی', en: 'Weekly' },
    { id: 'monthly', fa: 'ماهانه', en: 'Monthly' },
    { id: 'yearly', fa: 'سالانه', en: 'Yearly' },
  ];

  const subTabs: Array<{ id: typeof subTab; fa: string; en: string; icon: React.ReactNode }> = [
    { id: 'profit', fa: 'سود واقعی و مالی', en: 'Real Profit', icon: <TrendingUp className="w-3.5 h-3.5" /> },
    { id: 'analytics', fa: 'پرفروش و کم‌فروش', en: 'Sales Analytics', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'inventory', fa: 'هشدار موجودی', en: 'Inventory Alerts', icon: <PackageMinus className="w-3.5 h-3.5" /> },
    { id: 'shipping', fa: 'تعرفه ارسال و پست', en: 'Shipping & Post', icon: <Truck className="w-3.5 h-3.5" /> },
    { id: 'sms', fa: 'پیامک مدیر و صف ارسال', en: 'Admin SMS & Logs', icon: <MessageSquare className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {subTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
              subTab === t.id
                ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                : 'glass-panel text-[var(--text-primary)]'
            }`}
          >
            {t.icon}
            <span>{isFa ? t.fa : t.en}</span>
          </button>
        ))}
      </div>

      {/* Profit & Financial Reports */}
      {subTab === 'profit' && (
        <div className="rounded-3xl glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-extrabold">
              {isFa ? 'گزارش سود خالص واقعی فروشگاه' : 'Real Store Profit Report'}
            </h3>
            <div className="flex gap-1.5">
              {periodButtons.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                    period === p.id ? 'bg-[#E27396] text-white' : 'glass-sub'
                  }`}
                >
                  {isFa ? p.fa : p.en}
                </button>
              ))}
            </div>
          </div>

          {profitReport && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-2xl glass-sub p-3">
                  <p className="text-[var(--text-muted)]">{isFa ? 'فروش خالص کالا' : 'Net Product Sales'}</p>
                  <p className="text-base font-extrabold mt-1 tabular-nums">{fmtToman(profitReport.grossProductRevenueIrr)}</p>
                </div>
                <div className="rounded-2xl glass-sub p-3">
                  <p className="text-[var(--text-muted)]">{isFa ? 'سود ناخالص' : 'Gross Profit'}</p>
                  <p className="text-base font-extrabold mt-1 tabular-nums text-emerald-600">{fmtToman(profitReport.grossProfitIrr)}</p>
                </div>
                <div className="rounded-2xl glass-sub p-3">
                  <p className="text-[var(--text-muted)]">{isFa ? 'سود خالص واقعی' : 'Net Profit'}</p>
                  <p className={`text-base font-extrabold mt-1 tabular-nums ${profitReport.netProfitIrr >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {fmtToman(profitReport.netProfitIrr)}
                  </p>
                </div>
                <div className="rounded-2xl glass-sub p-3">
                  <p className="text-[var(--text-muted)]">{isFa ? 'حاشیه سود' : 'Profit Margin'}</p>
                  <p className="text-base font-extrabold mt-1 tabular-nums">{formatNumber(profitReport.profitMarginPercent, language)}%</p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="rounded-xl glass-sub p-2.5">
                  {isFa ? 'بهای خرید کالا:' : 'COGS:'} <strong className="tabular-nums">{fmtToman(profitReport.totalProductCostIrr)}</strong>
                </div>
                <div className="rounded-xl glass-sub p-2.5">
                  {isFa ? 'تخفیف‌های اعمال‌شده:' : 'Discounts:'} <strong className="tabular-nums">{fmtToman(profitReport.totalDiscountsIrr)}</strong>
                </div>
                <div className="rounded-xl glass-sub p-2.5">
                  {isFa ? 'هزینه واقعی پست + بسته‌بندی:' : 'Post + Pack:'}{' '}
                  <strong className="tabular-nums">{fmtToman(profitReport.actualShippingCostIrr + profitReport.packagingCostIrr)}</strong>
                </div>
                <div className="rounded-xl glass-sub p-2.5">
                  {isFa ? 'موفق / لغو / مرجوع:' : 'Paid/Cancel/Return:'}{' '}
                  <strong className="tabular-nums">
                    {profitReport.paidOrderCount} / {profitReport.cancelledOrderCount} / {profitReport.returnedOrderCount}
                  </strong>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-3 pt-1">
                <div className="rounded-2xl glass-sub p-3.5 space-y-2">
                  <p className="text-xs font-bold">{isFa ? 'سود به تفکیک دسته‌بندی' : 'Profit by Category'}</p>
                  {profitReport.byCategory.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)]">{isFa ? 'فروشی در این بازه ثبت نشده است.' : 'No sales in this period.'}</p>
                  ) : (
                    profitReport.byCategory.map((c) => (
                      <div key={c.category} className="flex items-center justify-between text-xs border-b border-[var(--border-hairline)] pb-1.5">
                        <span>{c.category} ({c.unitsSold})</span>
                        <span className="font-bold tabular-nums">{fmtToman(c.grossProfitIrr)}</span>
                      </div>
                    ))
                  )}
                </div>
                <div className="rounded-2xl glass-sub p-3.5 space-y-2">
                  <p className="text-xs font-bold">{isFa ? 'سود به تفکیک محصول' : 'Profit by Product'}</p>
                  {profitReport.byProduct.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)]">{isFa ? 'فروشی در این بازه ثبت نشده است.' : 'No sales in this period.'}</p>
                  ) : (
                    profitReport.byProduct.slice(0, 8).map((p, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 text-xs border-b border-[var(--border-hairline)] pb-1.5">
                        <span className="truncate">{isFa ? p.productNameFa : p.productNameEn} ({p.unitsSold})</span>
                        <span className="font-bold tabular-nums shrink-0">{fmtToman(p.grossProfitIrr)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Best / Slow / Zero-Sale Analytics */}
      {subTab === 'analytics' && (
        <div className="rounded-3xl glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-extrabold">
              {isFa ? 'تحلیل پرفروش‌ها، کم‌فروش‌ها و بدون فروش' : 'Best, Slow & Zero-Sale Products'}
            </h3>
            <div className="flex gap-1.5">
              {periodButtons.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                    period === p.id ? 'bg-[#E27396] text-white' : 'glass-sub'
                  }`}
                >
                  {isFa ? p.fa : p.en}
                </button>
              ))}
            </div>
          </div>

          {prodAnalytics && (
            <div className="grid md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-2xl glass-sub p-3.5 space-y-2">
                <p className="font-bold text-emerald-700">{isFa ? 'پرفروش‌ترین‌ها' : 'Best Sellers'}</p>
                {prodAnalytics.bestSellers.length === 0 ? (
                  <p className="text-[var(--text-muted)] text-[11px]">{isFa ? 'هنوز فروشی در این بازه ثبت نشده.' : 'No sales yet.'}</p>
                ) : (
                  prodAnalytics.bestSellers.map((p) => (
                    <div key={p.productId} className="border-b border-[var(--border-hairline)] pb-1.5 space-y-0.5">
                      <p className="font-semibold truncate">{isFa ? p.nameFa : p.nameEn}</p>
                      <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        {p.unitsSold} {isFa ? 'عدد' : 'sold'} · {fmtToman(p.revenueIrr)}
                        {p.growthPercent !== null && (
                          <span className={p.growthPercent >= 0 ? ' text-emerald-600 ms-1' : ' text-rose-500 ms-1'}>
                            ({p.growthPercent >= 0 ? '+' : ''}{p.growthPercent}%)
                          </span>
                        )}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-2xl glass-sub p-3.5 space-y-2">
                <p className="font-bold text-amber-700">{isFa ? 'کم‌فروش‌ها' : 'Slow Movers'}</p>
                {prodAnalytics.slowMovers.length === 0 ? (
                  <p className="text-[var(--text-muted)] text-[11px]">{isFa ? 'موردی ثبت نشده.' : 'None.'}</p>
                ) : (
                  prodAnalytics.slowMovers.map((p) => (
                    <div key={p.productId} className="flex justify-between gap-2 border-b border-[var(--border-hairline)] pb-1.5">
                      <span className="truncate">{isFa ? p.nameFa : p.nameEn}</span>
                      <span className="tabular-nums font-bold shrink-0">{p.unitsSold}</span>
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-2xl glass-sub p-3.5 space-y-2">
                <p className="font-bold text-rose-700">
                  {isFa ? `بدون فروش (${prodAnalytics.zeroSales.length})` : `Zero Sales (${prodAnalytics.zeroSales.length})`}
                </p>
                <div className="max-h-56 overflow-y-auto space-y-1.5">
                  {prodAnalytics.zeroSales.slice(0, 15).map((p) => (
                    <div key={p.productId} className="flex justify-between gap-2 border-b border-[var(--border-hairline)] pb-1">
                      <span className="truncate">{isFa ? p.nameFa : p.nameEn}</span>
                      <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                        {isFa ? `موجودی: ${p.stock}` : `Qty: ${p.stock}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Inventory Alerts & Ledger */}
      {subTab === 'inventory' && (
        <div className="rounded-3xl glass-panel p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-extrabold flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              {isFa ? 'هشدار موجودی و گردش انبار' : 'Inventory Alerts & Ledger'}
            </h3>
            <button type="button" onClick={() => void refetchInventory()} className="p-2 rounded-full glass-sub cursor-pointer">
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {inventoryData && (
            <>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl bg-rose-50/70 border border-rose-200 p-3">
                  <p className="text-rose-700 font-bold">{isFa ? 'ناموجود' : 'Out of Stock'}</p>
                  <p className="text-2xl font-extrabold text-rose-600 tabular-nums">{formatNumber(inventoryData.outOfStockCount, language)}</p>
                </div>
                <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-3">
                  <p className="text-amber-700 font-bold">{isFa ? 'رو به اتمام' : 'Low Stock'}</p>
                  <p className="text-2xl font-extrabold text-amber-600 tabular-nums">{formatNumber(inventoryData.lowStockCount, language)}</p>
                </div>
              </div>

              {(inventoryData.outOfStock.length > 0 || inventoryData.lowStock.length > 0) && (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {[...inventoryData.outOfStock, ...inventoryData.lowStock].map((p) => (
                    <div key={p.id} className="rounded-2xl glass-sub px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-bold">{isFa ? p.nameFa : p.nameEn}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {isFa ? `موجودی: ${p.stock} · حد هشدار: ${p.lowStockThreshold}` : `Stock: ${p.stock} · Alert: ${p.lowStockThreshold}`}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            adjustStockMutation.mutate({
                              productId: p.id,
                              delta: 10,
                              reason: 'شارژ دستی انبار از پنل مدیریت',
                            })
                          }
                          className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 font-bold cursor-pointer"
                        >
                          +10
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            adjustStockMutation.mutate({
                              productId: p.id,
                              delta: 25,
                              reason: 'شارژ دستی انبار از پنل مدیریت',
                            })
                          }
                          className="px-3 py-1 rounded-full bg-[#E27396]/15 text-[#B83D68] font-bold cursor-pointer"
                        >
                          +25
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-bold">{isFa ? 'آخرین گردش‌های انبار' : 'Recent Movements'}</p>
                <div className="max-h-52 overflow-y-auto space-y-1.5 text-[11px]">
                  {inventoryData.recentMovements.length === 0 ? (
                    <p className="text-[var(--text-muted)]">{isFa ? 'هنوز گردش انباری ثبت نشده است.' : 'No movements yet.'}</p>
                  ) : (
                    inventoryData.recentMovements.map((m) => (
                      <div key={m.id} className="rounded-xl glass-sub px-3 py-2 flex items-center justify-between gap-2">
                        <span className="truncate">{m.reason}</span>
                        <span className={`font-bold tabular-nums shrink-0 ${m.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {m.delta >= 0 ? `+${m.delta}` : m.delta} ({m.stockBefore}→{m.stockAfter})
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Shipping Rules & Postal Carrier Integration */}
      {subTab === 'shipping' && (
        <div className="rounded-3xl glass-panel p-5 space-y-4">
          <h3 className="font-display text-lg font-extrabold">{isFa ? 'تعرفه‌های هوشمند ارسال و اتصال پستی' : 'Smart Shipping Tariffs & Carriers'}</h3>

          {/* Carrier Status */}
          <div className="grid md:grid-cols-3 gap-2.5 text-xs">
            {(settingsRes?.carriers || []).map((c) => (
              <div key={c.provider} className="rounded-2xl glass-sub p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold">{isFa ? c.labelFa : c.labelEn}</span>
                  <span className={`text-[10px] font-bold ${c.configured ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {c.configured ? (isFa ? 'فعال' : 'Ready') : isFa ? 'نیازمند کلید API' : 'Needs Key'}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">{isFa ? c.messageFa : c.messageEn}</p>
              </div>
            ))}
          </div>

          {/* Add New Tariff */}
          <div className="rounded-2xl glass-sub p-4 space-y-3 text-xs">
            <p className="font-bold">{isFa ? 'افزودن تعرفه جدید بر اساس استان/شهر/وزن' : 'Add New Shipping Rule'}</p>
            <div className="grid sm:grid-cols-3 gap-2.5">
              <input
                value={newRule.nameFa}
                onChange={(e) => setNewRule({ ...newRule, nameFa: e.target.value })}
                placeholder={isFa ? 'عنوان تعرفه (مثلاً پیشتاز تهران)' : 'Rule title'}
                className="rounded-xl glass-panel px-3 py-2 outline-none"
              />
              <select
                value={newRule.methodCode}
                onChange={(e) => setNewRule({ ...newRule, methodCode: e.target.value })}
                className="rounded-xl glass-panel px-3 py-2 outline-none"
              >
                {SHIPPING_METHODS.map((m) => (
                  <option key={m.code} value={m.code}>{isFa ? m.labelFa : m.labelEn}</option>
                ))}
              </select>
              <select
                value={newRule.province}
                onChange={(e) => setNewRule({ ...newRule, province: e.target.value })}
                className="rounded-xl glass-panel px-3 py-2 outline-none"
              >
                <option value="">{isFa ? 'سراسری (همه استان‌ها)' : 'All provinces'}</option>
                {IRAN_PROVINCES.map((prov) => (
                  <option key={prov} value={prov}>{prov}</option>
                ))}
              </select>
              <input
                value={newRule.city}
                onChange={(e) => setNewRule({ ...newRule, city: e.target.value })}
                placeholder={isFa ? 'شهر خاص (اختیاری)' : 'City (optional)'}
                className="rounded-xl glass-panel px-3 py-2 outline-none"
              />
              <input
                type="number"
                value={newRule.baseFeeIrr}
                onChange={(e) => setNewRule({ ...newRule, baseFeeIrr: Number(e.target.value) || 0 })}
                placeholder={isFa ? 'هزینه پایه (تومان)' : 'Base fee'}
                className="rounded-xl glass-panel px-3 py-2 outline-none"
              />
              <input
                type="number"
                value={newRule.perKgFeeIrr}
                onChange={(e) => setNewRule({ ...newRule, perKgFeeIrr: Number(e.target.value) || 0 })}
                placeholder={isFa ? 'هزینه هر کیلو اضافه (تومان)' : 'Per-kg fee'}
                className="rounded-xl glass-panel px-3 py-2 outline-none"
              />
              <input
                type="number"
                value={newRule.freeThresholdIrr}
                onChange={(e) => setNewRule({ ...newRule, freeThresholdIrr: Number(e.target.value) || 0 })}
                placeholder={isFa ? 'حداقل ارسال رایگان (تومان)' : 'Free threshold'}
                className="rounded-xl glass-panel px-3 py-2 outline-none"
              />
              <button
                type="button"
                disabled={!newRule.nameFa.trim() || createRuleMutation.isPending}
                onClick={() => createRuleMutation.mutate()}
                className="rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold px-4 py-2 cursor-pointer disabled:opacity-50"
              >
                {isFa ? 'ثبت تعرفه' : 'Add Tariff'}
              </button>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            {shippingRules.map((r) => (
              <div key={r.id} className="rounded-2xl glass-sub px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold">
                    {isFa ? r.nameFa : r.nameEn} · <span className="text-[var(--text-muted)]">{r.methodCode}</span>
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {r.city || r.province || (isFa ? 'سراسری' : 'Nationwide')} · {isFa ? 'پایه:' : 'Base:'} {fmtToman(r.baseFeeIrr)} ·{' '}
                    {isFa ? 'هر کیلو:' : '/kg:'} {fmtToman(r.perKgFeeIrr)}
                    {r.freeThresholdIrr > 0 ? ` · ${isFa ? 'رایگان بالای' : 'Free ≥'} ${fmtToman(r.freeThresholdIrr)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteRuleMutation.mutate(r.id)}
                  className="p-2 rounded-full hover:bg-rose-500/10 text-rose-500 cursor-pointer"
                  aria-label="Delete rule"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Admin New-Order SMS Config & Delivery Logs */}
      {subTab === 'sms' && (
        <div className="rounded-3xl glass-panel p-5 space-y-4">
          <h3 className="font-display text-lg font-extrabold">
            {isFa ? 'تنظیمات پیامک سفارش جدید مدیر و هزینه‌های عملیاتی' : 'Admin New-Order SMS & Operational Settings'}
          </h3>

          <div className="rounded-2xl glass-sub p-4 space-y-3 text-xs">
            <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={currentSettings.adminSmsEnabled}
                onChange={(e) => setSettingsDraft({ ...currentSettings, adminSmsEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#E27396]"
              />
              {isFa ? 'ارسال فوری پیامک کامل به مدیر پس از تایید نهایی پرداخت' : 'Send instant admin SMS on confirmed paid order'}
            </label>

            <div className="grid sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">{isFa ? 'شماره موبایل مدیر' : 'Admin Mobile'}</label>
                <input
                  dir="ltr"
                  value={currentSettings.adminSmsPhone}
                  onChange={(e) => setSettingsDraft({ ...currentSettings, adminSmsPhone: e.target.value })}
                  placeholder="09123456789"
                  className="w-full rounded-xl glass-panel px-3 py-2 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">{isFa ? 'هزینه بسته‌بندی پیش‌فرض (تومان)' : 'Default Packaging Cost'}</label>
                <input
                  type="number"
                  value={currentSettings.defaultPackagingCostIrr}
                  onChange={(e) =>
                    setSettingsDraft({ ...currentSettings, defaultPackagingCostIrr: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-xl glass-panel px-3 py-2 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">{isFa ? 'سهم واقعی هزینه پست (تومان)' : 'Actual Shipping Share'}</label>
                <input
                  type="number"
                  value={currentSettings.defaultActualShippingShareIrr}
                  onChange={(e) =>
                    setSettingsDraft({ ...currentSettings, defaultActualShippingShareIrr: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-xl glass-panel px-3 py-2 outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentSettings.autoRestoreStockOnCancel}
                  onChange={(e) => setSettingsDraft({ ...currentSettings, autoRestoreStockOnCancel: e.target.checked })}
                  className="w-4 h-4 accent-[#E27396]"
                />
                {isFa ? 'بازگشت خودکار موجودی در لغو سفارش' : 'Auto-restore stock on cancel'}
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentSettings.autoRestoreStockOnReturn}
                  onChange={(e) => setSettingsDraft({ ...currentSettings, autoRestoreStockOnReturn: e.target.checked })}
                  className="w-4 h-4 accent-[#E27396]"
                />
                {isFa ? 'بازگشت خودکار موجودی در مرجوعی' : 'Auto-restore stock on return'}
              </label>
            </div>

            <button
              type="button"
              disabled={saveSettingsMutation.isPending}
              onClick={() => saveSettingsMutation.mutate(currentSettings)}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold px-5 py-2 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {isFa ? 'ذخیره تنظیمات' : 'Save Settings'}
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <p className="font-bold">{isFa ? 'گزارش صف و ارسال پیامک‌ها' : 'SMS Delivery Queue & Logs'}</p>
              <span className={`text-[11px] font-bold ${smsLogsData?.smsConfigured ? 'text-emerald-600' : 'text-amber-600'}`}>
                {smsLogsData?.smsConfigured
                  ? isFa ? 'کاوه‌نگار متصل است' : 'Kavenegar connected'
                  : isFa ? 'در انتظار تنظیم KAVENEGAR_API_KEY' : 'Awaiting KAVENEGAR_API_KEY'}
              </span>
            </div>
            <div className="max-h-64 overflow-y-auto space-y-2">
              {(smsLogsData?.logs || []).length === 0 ? (
                <p className="text-[11px] text-[var(--text-muted)]">{isFa ? 'هنوز پیامکی در صف ثبت نشده است.' : 'No SMS logs yet.'}</p>
              ) : (
                (smsLogsData?.logs || []).map((log) => (
                  <div key={log.id} className="rounded-2xl glass-sub p-3 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">
                        {log.recipientRole === 'admin' ? (isFa ? 'مدیر' : 'Admin') : isFa ? 'مشتری' : 'Customer'} ·{' '}
                        <span dir="ltr">{log.recipientPhone}</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold ${
                            log.status === 'sent'
                              ? 'text-emerald-600'
                              : log.status === 'failed'
                              ? 'text-rose-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {log.status} ({log.attempts}/{log.maxAttempts})
                        </span>
                        {log.status !== 'sent' && (
                          <button
                            type="button"
                            onClick={() => retrySmsMutation.mutate(log.id)}
                            className="px-2.5 py-0.5 rounded-full bg-[#E27396]/15 text-[#B83D68] text-[10px] font-bold cursor-pointer"
                          >
                            {isFa ? 'ارسال مجدد' : 'Retry'}
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] whitespace-pre-line line-clamp-3">{log.messageBody}</p>
                    {log.lastError && <p className="text-[10px] text-rose-500">{log.lastError}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
