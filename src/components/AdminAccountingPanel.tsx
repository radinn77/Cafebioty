import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Coins,
  CreditCard,
  Download,
  FileSpreadsheet,
  Link2,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../contexts/AppContext';
import { formatNumber } from '../i18n/translations';
import { getOrderStatusLabelFa } from '../lib/orderWorkflow';
import { parseEnglishInt } from '../lib/digits';
import { AdminAccountingIntegration } from './AdminAccountingIntegration';

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

interface AccountingEntryRow {
  id: number;
  entryType: 'expense' | 'income';
  category: string;
  title: string;
  amountIrr: number;
  entryDate: string;
  notes: string;
  createdAt: string;
}

interface AccountingSummaryResponse {
  period: ReportPeriod;
  rangeStart: string;
  rangeEnd: string;
  paidOrderCount: number;
  cancelledOrderCount: number;
  returnedOrderCount: number;
  cancelledValueIrr: number;
  returnedValueIrr: number;
  grossProductRevenueIrr: number;
  totalDiscountsIrr: number;
  shippingCollectedIrr: number;
  totalCollectedIrr: number;
  averageOrderValueIrr: number;
  totalProductCostIrr: number;
  actualShippingCostIrr: number;
  packagingCostIrr: number;
  grossProfitIrr: number;
  netProfitIrr: number;
  profitMarginPercent: number;
  extraIncomeIrr: number;
  operatingExpensesIrr: number;
  finalNetProfitIrr: number;
  finalMarginPercent: number;
  paymentBreakdown: Array<{ method: string; orderCount: number; totalIrr: number }>;
  expenseByCategory: Array<{ category: string; amountIrr: number }>;
  timeline: Array<{
    label: string;
    revenueIrr: number;
    costIrr: number;
    profitIrr: number;
    orderCount: number;
  }>;
  orderLedger: Array<{
    id: number;
    orderNumber: string;
    createdAt: string;
    customerName: string;
    paymentMethod: string;
    status: string;
    subtotalIrr: number;
    discountIrr: number;
    shippingFeeIrr: number;
    totalIrr: number;
    cogsIrr: number;
    packagingCostIrr: number;
    actualShippingCostIrr: number;
    netProfitIrr: number;
  }>;
  entries: AccountingEntryRow[];
}

const EXPENSE_CATEGORIES = [
  { id: 'ads', fa: 'تبلیغات و بازاریابی', en: 'Ads & Marketing' },
  { id: 'packaging', fa: 'بسته‌بندی و کارتن', en: 'Packaging & Supplies' },
  { id: 'shipping', fa: 'حمل‌ونقل و پیک', en: 'Shipping & Courier' },
  { id: 'inventory', fa: 'خرید عمده کالا', en: 'Inventory Restock' },
  { id: 'rent', fa: 'اجاره و قبوض', en: 'Rent & Utilities' },
  { id: 'salary', fa: 'حقوق و دستمزد', en: 'Salaries' },
  { id: 'other', fa: 'سایر هزینه‌ها', en: 'Other Expenses' },
];

const INCOME_CATEGORIES = [
  { id: 'offline_sale', fa: 'فروش حضوری / تلفنی', en: 'Offline / Direct Sale' },
  { id: 'consultation', fa: 'مشاوره پوست', en: 'Skin Consultation' },
  { id: 'other_income', fa: 'سایر درآمدها', en: 'Other Income' },
];

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadUtf8Csv(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const lines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function categoryLabel(id: string, isFa: boolean): string {
  const all = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];
  const hit = all.find((c) => c.id === id);
  return hit ? (isFa ? hit.fa : hit.en) : id;
}

function paymentLabel(method: string, isFa: boolean): string {
  const m = (method || '').toLowerCase();
  if (m === 'wallet') return isFa ? 'کیف پول' : 'Wallet';
  if (m === 'zarinpal') return isFa ? 'درگاه زرین‌پال' : 'Zarinpal';
  return method || (isFa ? 'آنلاین' : 'Online');
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const AdminAccountingPanel: React.FC = () => {
  const { language, showToast } = useApp();
  const queryClient = useQueryClient();
  const isFa = language === 'fa';

  const [subTab, setSubTab] = useState<'overview' | 'integration'>('overview');
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [entryType, setEntryType] = useState<'expense' | 'income'>('expense');
  const [category, setCategory] = useState('ads');
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [entryDate, setEntryDate] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const syncOrderMutation = useMutation({
    mutationFn: (orderId: number) =>
      apiFetch<{ ok: boolean; messageFa: string; messageEn: string }>(
        `/api/admin/accounting/integration/sync-order/${orderId}`,
        { method: 'POST', body: JSON.stringify({}) }
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-accounting-integration'] });
      showToast(isFa ? res.messageFa : res.messageEn);
    },
    onError: (err: Error) => showToast(err.message),
  });

  const syncEntryMutation = useMutation({
    mutationFn: (entryId: number) =>
      apiFetch<{ ok: boolean; messageFa: string; messageEn: string }>(
        `/api/admin/accounting/integration/sync-entry/${entryId}`,
        { method: 'POST', body: JSON.stringify({}) }
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-accounting-integration'] });
      showToast(isFa ? res.messageFa : res.messageEn);
    },
    onError: (err: Error) => showToast(err.message),
  });

  const queryParams = useMemo(() => {
    const sp = new URLSearchParams({ period });
    if (fromDate) sp.set('from', fromDate);
    if (toDate) sp.set('to', toDate);
    return sp.toString();
  }, [period, fromDate, toDate]);

  const { data, isLoading, isFetching, refetch } = useQuery<AccountingSummaryResponse>({
    queryKey: ['admin-accounting-summary', period, fromDate, toDate],
    queryFn: () => apiFetch(`/api/admin/accounting/summary?${queryParams}`),
  });

  const addEntryMutation = useMutation({
    mutationFn: () => {
      const amountIrr = parseEnglishInt(amountInput, 0);
      return apiFetch<AccountingEntryRow>('/api/admin/accounting/entries', {
        method: 'POST',
        body: JSON.stringify({
          entryType,
          category,
          title: title.trim(),
          amountIrr,
          entryDate: entryDate || todayIso(),
          notes: notes.trim(),
        }),
      });
    },
    onSuccess: () => {
      setTitle('');
      setAmountInput('');
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['admin-accounting-summary'] });
      showToast(isFa ? 'سند حسابداری ثبت شد' : 'Accounting entry saved');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteEntryMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/admin/accounting/entries/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setConfirmDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ['admin-accounting-summary'] });
      showToast(isFa ? 'سند حسابداری حذف شد' : 'Accounting entry deleted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const money = (irr: number) => `${formatNumber(Math.round(irr || 0), language)} ${isFa ? 'تومان' : 'T'}`;

  const maxTimelineVal = useMemo(() => {
    if (!data?.timeline?.length) return 1;
    return Math.max(
      1,
      ...data.timeline.map((t) => Math.max(t.revenueIrr, t.costIrr, Math.abs(t.profitIrr)))
    );
  }, [data?.timeline]);

  const maxExpenseCat = useMemo(() => {
    if (!data?.expenseByCategory?.length) return 1;
    return Math.max(1, ...data.expenseByCategory.map((e) => e.amountIrr));
  }, [data?.expenseByCategory]);

  const totalPayAmount = useMemo(() => {
    if (!data?.paymentBreakdown?.length) return 1;
    return Math.max(1, data.paymentBreakdown.reduce((s, p) => s + p.totalIrr, 0));
  }, [data?.paymentBreakdown]);

  const handleExportOrdersCsv = () => {
    if (!data?.orderLedger?.length) {
      showToast(isFa ? 'سفارشی در این بازه وجود ندارد' : 'No orders to export');
      return;
    }
    downloadUtf8Csv(
      `cafebioty-sales-ledger-${period}-${todayIso()}.csv`,
      [
        'شماره سفارش',
        'تاریخ',
        'مشتری',
        'روش پرداخت',
        'وضعیت',
        'جمع محصولات',
        'تخفیف',
        'هزینه ارسال دریافتی',
        'مبلغ کل',
        'بهای تمام‌شده',
        'هزینه بسته‌بندی',
        'هزینه واقعی پست',
        'سود خالص سفارش',
      ],
      data.orderLedger.map((o) => [
        o.orderNumber,
        o.createdAt.slice(0, 10),
        o.customerName,
        paymentLabel(o.paymentMethod, true),
        getOrderStatusLabelFa(o.status),
        o.subtotalIrr,
        o.discountIrr,
        o.shippingFeeIrr,
        o.totalIrr,
        o.cogsIrr,
        o.packagingCostIrr,
        o.actualShippingCostIrr,
        o.netProfitIrr,
      ])
    );
  };

  const handleExportJournalCsv = () => {
    if (!data?.entries?.length) {
      showToast(isFa ? 'سندی در این بازه ثبت نشده' : 'No journal entries to export');
      return;
    }
    downloadUtf8Csv(
      `cafebioty-accounting-journal-${period}-${todayIso()}.csv`,
      ['شناسه', 'تاریخ', 'نوع سند', 'دسته‌بندی', 'عنوان', 'مبلغ', 'یادداشت'],
      data.entries.map((e) => [
        e.id,
        e.entryDate,
        e.entryType === 'income' ? 'درآمد جانبی' : 'هزینه',
        categoryLabel(e.category, true),
        e.title,
        e.amountIrr,
        e.notes,
      ])
    );
  };

  const categoriesForType = entryType === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const parsedAmount = parseEnglishInt(amountInput, 0);

  return (
    <div className="space-y-5">
      {/* Sub-navigation: Overview vs External Integration */}
      <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full glass-panel p-1.5">
        <button
          type="button"
          onClick={() => setSubTab('overview')}
          className={`min-h-[36px] px-4 rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
            subTab === 'overview'
              ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
              : 'text-[var(--text-primary)] hover:opacity-80'
          }`}
        >
          <Coins className="w-3.5 h-3.5" />
          {isFa ? 'گزارش فروش و دفتر کل' : 'Overview & Ledger'}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('integration')}
          className={`min-h-[36px] px-4 rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
            subTab === 'integration'
              ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
              : 'text-[var(--text-primary)] hover:opacity-80'
          }`}
        >
          <Link2 className="w-3.5 h-3.5" />
          {isFa ? 'اتصال حسابداری خارجی' : 'External Accounting'}
        </button>
      </div>

      {subTab === 'integration' ? (
        <AdminAccountingIntegration />
      ) : (
        <>
      {/* Header & Filters */}
      <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#DF6B92] to-[#EE8FAD] text-white flex items-center justify-center shadow-md shadow-[#E27396]/25">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold">
                {isFa ? 'حسابداری فروش، درآمد و سود خالص' : 'Sales, Revenue & Accounting'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {isFa
                  ? 'محاسبه دقیق سود واقعی بر اساس سفارش‌های پرداخت‌شده، بهای تمام‌شده و دفتر هزینه‌ها'
                  : 'Real profit & ledger from paid orders, product COGS, and expense/income journal'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportOrdersCsv}
              className="min-h-[38px] px-3.5 rounded-full glass-sub text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
              {isFa ? 'خروجی اکسل فروش' : 'Export Sales CSV'}
            </button>
            <button
              type="button"
              onClick={handleExportJournalCsv}
              className="min-h-[38px] px-3.5 rounded-full glass-sub text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90"
            >
              <Download className="w-3.5 h-3.5 text-[#C8537A] dark:text-[#F2A0BA]" />
              {isFa ? 'خروجی اسناد هزینه' : 'Export Journal CSV'}
            </button>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="w-9 h-9 rounded-full glass-sub flex items-center justify-center cursor-pointer disabled:opacity-50"
              title={isFa ? 'به‌روزرسانی' : 'Refresh'}
            >
              <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--border-hairline)]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'daily', fa: 'امروز', en: 'Today' },
                { id: 'weekly', fa: 'هفتگی', en: 'Weekly' },
                { id: 'monthly', fa: 'ماهانه', en: 'Monthly' },
                { id: 'yearly', fa: 'سالانه', en: 'Yearly' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPeriod(p.id);
                  setFromDate('');
                  setToDate('');
                }}
                className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold cursor-pointer transition-all ${
                  period === p.id && !fromDate && !toDate
                    ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                    : 'glass-sub text-[var(--text-primary)]'
                }`}
              >
                {isFa ? p.fa : p.en}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              dir="ltr"
              aria-label={isFa ? 'از تاریخ' : 'From date'}
              className="rounded-full glass-sub px-3 py-1.5 text-[11px] outline-none"
            />
            <span className="text-[var(--text-muted)]">{isFa ? 'تا' : 'to'}</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              dir="ltr"
              aria-label={isFa ? 'تا تاریخ' : 'To date'}
              className="rounded-full glass-sub px-3 py-1.5 text-[11px] outline-none"
            />
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                }}
                className="w-7 h-7 rounded-full glass-sub flex items-center justify-center cursor-pointer text-[var(--text-muted)]"
                title={isFa ? 'پاک کردن فیلتر تاریخ' : 'Clear custom range'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {isLoading || !data ? (
        <div className="rounded-3xl glass-panel p-10 text-center text-xs text-[var(--text-muted)]">
          {isFa ? 'در حال محاسبه اطلاعات حسابداری...' : 'Calculating accounting summary...'}
        </div>
      ) : (
        <>
          {/* Final Net Profit Hero Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div
              className={`rounded-3xl p-5 border shadow-sm lg:col-span-1 ${
                data.finalNetProfitIrr >= 0
                  ? 'bg-gradient-to-br from-emerald-500/15 to-teal-500/5 border-emerald-500/30'
                  : 'bg-gradient-to-br from-rose-500/15 to-pink-500/5 border-rose-500/30'
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[var(--text-muted)]">
                  {isFa ? 'سود خالص نهایی (پس از کسر هزینه‌ها)' : 'Final Net Profit'}
                </p>
                {data.finalNetProfitIrr >= 0 ? (
                  <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
                ) : (
                  <TrendingDown className="w-4 h-4 text-rose-600 dark:text-rose-300" />
                )}
              </div>
              <p
                className={`text-2xl font-extrabold mt-2 tabular-nums ${
                  data.finalNetProfitIrr >= 0
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-rose-700 dark:text-rose-300'
                }`}
              >
                {money(data.finalNetProfitIrr)}
              </p>
              <p className="text-[11px] font-bold text-[var(--text-muted)] mt-1.5 tabular-nums">
                {isFa
                  ? `حاشیه سود نهایی: ${formatNumber(data.finalMarginPercent, language)}٪`
                  : `Final Margin: ${data.finalMarginPercent}%`}
              </p>
            </div>

            <div className="rounded-3xl glass-panel p-5 lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  label: isFa ? 'فروش خالص کالا' : 'Net Product Sales',
                  val: money(data.grossProductRevenueIrr),
                  sub: isFa
                    ? `${formatNumber(data.paidOrderCount, language)} سفارش موفق`
                    : `${data.paidOrderCount} paid orders`,
                },
                {
                  label: isFa ? 'جمع دریافتی کل' : 'Total Collected',
                  val: money(data.totalCollectedIrr),
                  sub: isFa
                    ? `میانگین سبد: ${money(data.averageOrderValueIrr)}`
                    : `AOV: ${money(data.averageOrderValueIrr)}`,
                },
                {
                  label: isFa ? 'بهای تمام‌شده (COGS)' : 'Cost of Goods',
                  val: money(data.totalProductCostIrr),
                  sub: isFa
                    ? `تخفیف داده‌شده: ${money(data.totalDiscountsIrr)}`
                    : `Discounts: ${money(data.totalDiscountsIrr)}`,
                },
                {
                  label: isFa ? 'درآمد جانبی' : 'Extra Income',
                  val: money(data.extraIncomeIrr),
                  sub: isFa
                    ? `هزینه ارسال دریافتی: ${money(data.shippingCollectedIrr)}`
                    : `Shipping in: ${money(data.shippingCollectedIrr)}`,
                },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-2xl glass-sub p-3">
                  <p className="text-[10px] font-bold text-[var(--text-muted)]">{kpi.label}</p>
                  <p className="text-sm font-extrabold mt-1 tabular-nums">{kpi.val}</p>
                  <p className="text-[10px] text-[var(--text-muted)] mt-1 tabular-nums">{kpi.sub}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Secondary Cost & Status KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl glass-panel p-3.5">
              <p className="text-[11px] font-bold text-[var(--text-muted)]">
                {isFa ? 'بسته‌بندی و پست واقعی' : 'Packaging & Real Post'}
              </p>
              <p className="text-base font-extrabold mt-1 tabular-nums">
                {money(data.packagingCostIrr + data.actualShippingCostIrr)}
              </p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                {isFa
                  ? `بسته‌بندی ${formatNumber(data.packagingCostIrr, language)} • پست ${formatNumber(data.actualShippingCostIrr, language)}`
                  : `Pkg ${data.packagingCostIrr} • Post ${data.actualShippingCostIrr}`}
              </p>
            </div>
            <div className="rounded-2xl glass-panel p-3.5">
              <p className="text-[11px] font-bold text-[var(--text-muted)]">
                {isFa ? 'هزینه‌های عملیاتی ثبت‌شده' : 'Operating Expenses'}
              </p>
              <p className="text-base font-extrabold mt-1 text-rose-600 dark:text-rose-300 tabular-nums">
                {money(data.operatingExpensesIrr)}
              </p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                {isFa
                  ? `${formatNumber(data.entries.filter((e) => e.entryType === 'expense').length, language)} سند هزینه`
                  : `${data.entries.filter((e) => e.entryType === 'expense').length} expense entries`}
              </p>
            </div>
            <div className="rounded-2xl glass-panel p-3.5">
              <p className="text-[11px] font-bold text-[var(--text-muted)]">
                {isFa ? 'سفارش‌های لغوشده' : 'Cancelled Orders'}
              </p>
              <p className="text-base font-extrabold mt-1 tabular-nums">
                {formatNumber(data.cancelledOrderCount, language)}
              </p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                {money(data.cancelledValueIrr)}
              </p>
            </div>
            <div className="rounded-2xl glass-panel p-3.5">
              <p className="text-[11px] font-bold text-[var(--text-muted)]">
                {isFa ? 'سفارش‌های مرجوع‌شده' : 'Returned Orders'}
              </p>
              <p className="text-base font-extrabold mt-1 tabular-nums">
                {formatNumber(data.returnedOrderCount, language)}
              </p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                {money(data.returnedValueIrr)}
              </p>
            </div>
          </div>

          {/* Timeline Chart + Breakdowns */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className="rounded-3xl glass-panel p-5 lg:col-span-2 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-extrabold text-sm">
                  {isFa ? 'نمودار فروش، هزینه و سود در بازه انتخابی' : 'Revenue, Cost & Profit Timeline'}
                </h3>
                <div className="flex items-center gap-3 text-[10px] font-bold text-[var(--text-muted)]">
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#DF6B92]" />
                    {isFa ? 'فروش' : 'Revenue'}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    {isFa ? 'هزینه' : 'Cost'}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    {isFa ? 'سود' : 'Profit'}
                  </span>
                </div>
              </div>
              {data.timeline.length === 0 ? (
                <div className="h-44 flex items-center justify-center text-xs text-[var(--text-muted)] rounded-2xl glass-sub">
                  {isFa ? 'در این بازه زمانی فروش ثبت‌شده‌ای وجود ندارد.' : 'No paid orders in this period.'}
                </div>
              ) : (
                <div className="overflow-x-auto pb-2">
                  <div className="flex items-end gap-2.5 min-w-max h-48 pt-4 px-2">
                    {data.timeline.map((bucket) => {
                      const revH = Math.max(4, Math.round((bucket.revenueIrr / maxTimelineVal) * 140));
                      const costH = Math.max(4, Math.round((bucket.costIrr / maxTimelineVal) * 140));
                      const profH = Math.max(4, Math.round((Math.abs(bucket.profitIrr) / maxTimelineVal) * 140));
                      return (
                        <div
                          key={bucket.label}
                          className="flex flex-col items-center gap-1.5 min-w-[54px]"
                          title={`${bucket.label} | فروش: ${money(bucket.revenueIrr)} | هزینه: ${money(bucket.costIrr)} | سود: ${money(bucket.profitIrr)}`}
                        >
                          <div className="flex items-end gap-1 h-[144px]">
                            <div
                              style={{ height: `${revH}px` }}
                              className="w-3 rounded-t-md bg-gradient-to-t from-[#DF6B92] to-[#EE8FAD] transition-all"
                            />
                            <div
                              style={{ height: `${costH}px` }}
                              className="w-3 rounded-t-md bg-amber-400/90 transition-all"
                            />
                            <div
                              style={{ height: `${profH}px` }}
                              className={`w-3 rounded-t-md transition-all ${
                                bucket.profitIrr >= 0 ? 'bg-emerald-500/90' : 'bg-rose-500/90'
                              }`}
                            />
                          </div>
                          <span className="text-[10px] font-mono text-[var(--text-muted)]" dir="ltr">
                            {bucket.label.length === 10 ? bucket.label.slice(5) : bucket.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-3xl glass-panel p-5 space-y-4">
              <div className="space-y-2.5">
                <h3 className="font-extrabold text-sm flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />
                  {isFa ? 'تفکیک روش پرداخت' : 'Payment Breakdown'}
                </h3>
                {data.paymentBreakdown.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {isFa ? 'تراکنشی ثبت نشده است.' : 'No transactions yet.'}
                  </p>
                ) : (
                  data.paymentBreakdown.map((pm) => {
                    const pct = Math.round((pm.totalIrr / totalPayAmount) * 100);
                    return (
                      <div key={pm.method} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold flex items-center gap-1.5">
                            {pm.method === 'wallet' ? (
                              <Wallet className="w-3.5 h-3.5 text-[#C8537A]" />
                            ) : (
                              <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                            {paymentLabel(pm.method, isFa)} ({formatNumber(pm.orderCount, language)})
                          </span>
                          <span className="tabular-nums font-bold">{money(pm.totalIrr)}</span>
                        </div>
                        <div className="h-2 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD]"
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="space-y-2.5 pt-3 border-t border-[var(--border-hairline)]">
                <h3 className="font-extrabold text-sm">
                  {isFa ? 'تفکیک هزینه‌ها' : 'Expenses by Category'}
                </h3>
                {data.expenseByCategory.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {isFa ? 'هزینه‌ای در این بازه ثبت نشده است.' : 'No expenses recorded in this period.'}
                  </p>
                ) : (
                  data.expenseByCategory.map((ec) => {
                    const pct = Math.round((ec.amountIrr / maxExpenseCat) * 100);
                    return (
                      <div key={ec.category} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold truncate">{categoryLabel(ec.category, isFa)}</span>
                          <span className="tabular-nums font-bold text-rose-600 dark:text-rose-300">
                            {money(ec.amountIrr)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-rose-400"
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>

          {/* Manual Expense & Income Journal */}
          <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-extrabold text-base">
                  {isFa ? 'دفتر ثبت هزینه‌ها و درآمدهای جانبی' : 'Expense & Extra Income Journal'}
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {isFa
                    ? 'تبلیغات، بسته‌بندی، خرید عمده، حقوق یا فروش حضوری را ثبت کنید تا سود خالص واقعی محاسبه شود.'
                    : 'Log ads, packaging, restocks, salaries, or offline sales for accurate net profit.'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 rounded-full glass-sub p-1">
                <button
                  type="button"
                  onClick={() => {
                    setEntryType('expense');
                    setCategory('ads');
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition-all ${
                    entryType === 'expense'
                      ? 'bg-rose-500 text-white shadow-sm'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {isFa ? 'ثبت هزینه' : 'Expense'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEntryType('income');
                    setCategory('offline_sale');
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition-all ${
                    entryType === 'income'
                      ? 'bg-emerald-500 text-white shadow-sm'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {isFa ? 'ثبت درآمد جانبی' : 'Extra Income'}
                </button>
              </div>
            </div>

            <div className="rounded-2xl glass-sub p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs items-end">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-[var(--text-muted)]">
                  {isFa ? 'دسته‌بندی' : 'Category'}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-full glass-panel px-3 py-2 outline-none font-bold"
                >
                  {categoriesForType.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isFa ? c.fa : c.en}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 lg:col-span-2">
                <label className="text-[10px] font-bold text-[var(--text-muted)]">
                  {isFa ? 'عنوان سند' : 'Title'}
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    entryType === 'expense'
                      ? isFa
                        ? 'مثلاً تبلیغات اینستاگرام'
                        : 'e.g. Instagram ad campaign'
                      : isFa
                      ? 'مثلاً فروش مستقیم تلفنی'
                      : 'e.g. Direct phone order'
                  }
                  className="w-full rounded-full glass-panel px-3 py-2 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-[var(--text-muted)]">
                  {isFa ? 'مبلغ (تومان)' : 'Amount'}
                </label>
                <input
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  dir="ltr"
                  inputMode="numeric"
                  placeholder="250000"
                  className="w-full rounded-full glass-panel px-3 py-2 outline-none tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-[var(--text-muted)]">
                  {isFa ? 'تاریخ' : 'Date'}
                </label>
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  dir="ltr"
                  className="w-full rounded-full glass-panel px-3 py-2 outline-none"
                />
              </div>
              <button
                type="button"
                disabled={addEntryMutation.isPending || !title.trim() || parsedAmount <= 0}
                onClick={() => addEntryMutation.mutate()}
                className="min-h-[38px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <Plus className="w-4 h-4" />
                {isFa ? 'افزودن' : 'Add Entry'}
              </button>
              <div className="sm:col-span-2 lg:col-span-6 space-y-1">
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={isFa ? 'توضیحات یا شماره فاکتور (اختیاری)' : 'Notes or receipt # (optional)'}
                  className="w-full rounded-full glass-panel px-3 py-1.5 outline-none text-[11px]"
                />
              </div>
            </div>

            {data.entries.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-4">
                {isFa
                  ? 'هنوز هزینه یا درآمد جانبی در این بازه ثبت نشده است.'
                  : 'No manual expense or income entries in this period.'}
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pe-1">
                {data.entries.map((e) => (
                  <div
                    key={e.id}
                    className="rounded-2xl glass-sub px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          e.entryType === 'income'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {e.entryType === 'income' ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : (
                          <ArrowDownRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold truncate">{e.title}</p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          {categoryLabel(e.category, isFa)} • <span dir="ltr">{e.entryDate}</span>
                          {e.notes ? ` • ${e.notes}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`font-extrabold tabular-nums ${
                          e.entryType === 'income'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {e.entryType === 'income' ? '+' : '-'} {money(e.amountIrr)}
                      </span>
                      <button
                        type="button"
                        disabled={syncEntryMutation.isPending}
                        onClick={() => syncEntryMutation.mutate(e.id)}
                        className="w-7 h-7 rounded-full glass-panel text-[#C8537A] dark:text-[#F2A0BA] flex items-center justify-center cursor-pointer disabled:opacity-45"
                        title={isFa ? 'ارسال به حسابداری خارجی' : 'Push to external accounting'}
                      >
                        <Send className="w-3 h-3" />
                      </button>
                      {confirmDeleteId === e.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deleteEntryMutation.isPending}
                            onClick={() => deleteEntryMutation.mutate(e.id)}
                            className="px-2 py-1 rounded-full bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                          >
                            {isFa ? 'تأیید حذف' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-full glass-panel text-[10px] font-bold cursor-pointer"
                          >
                            {isFa ? 'لغو' : 'Cancel'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(e.id)}
                          className="w-7 h-7 rounded-full glass-panel text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                          title={isFa ? 'حذف سند' : 'Delete entry'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Per-Order Sales Ledger */}
          <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold text-base">
                {isFa ? 'دفتر کل سفارش‌ها و سود هر سفارش' : 'Order-by-Order Sales & Profit Ledger'}
              </h3>
              <span className="text-[11px] font-bold text-[var(--text-muted)] tabular-nums">
                {isFa
                  ? `${formatNumber(data.orderLedger.length, language)} سفارش در این بازه`
                  : `${data.orderLedger.length} orders shown`}
              </span>
            </div>
            {data.orderLedger.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-6">
                {isFa ? 'سفارشی در این بازه زمانی یافت نشد.' : 'No orders in this date range.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start border-collapse min-w-[780px]">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                      <th className="py-2.5 px-2 text-start font-bold">{isFa ? 'سفارش' : 'Order'}</th>
                      <th className="py-2.5 px-2 text-start font-bold">{isFa ? 'تاریخ' : 'Date'}</th>
                      <th className="py-2.5 px-2 text-start font-bold">{isFa ? 'مشتری' : 'Customer'}</th>
                      <th className="py-2.5 px-2 text-start font-bold">{isFa ? 'پرداخت' : 'Payment'}</th>
                      <th className="py-2.5 px-2 text-start font-bold">{isFa ? 'وضعیت' : 'Status'}</th>
                      <th className="py-2.5 px-2 text-end font-bold">{isFa ? 'مبلغ کل' : 'Total'}</th>
                      <th className="py-2.5 px-2 text-end font-bold">{isFa ? 'تخفیف' : 'Discount'}</th>
                      <th className="py-2.5 px-2 text-end font-bold">{isFa ? 'بهای کالا' : 'COGS'}</th>
                      <th className="py-2.5 px-2 text-end font-bold">{isFa ? 'پست/بسته‌بندی' : 'Ship/Pkg'}</th>
                      <th className="py-2.5 px-2 text-end font-bold">{isFa ? 'سود خالص' : 'Net Profit'}</th>
                      <th className="py-2.5 px-2 text-center font-bold">{isFa ? 'ارسال' : 'Sync'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.orderLedger.map((o) => (
                      <tr
                        key={o.id}
                        className="border-b border-[var(--border-hairline)]/60 hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      >
                        <td className="py-2.5 px-2 font-mono font-bold" dir="ltr">
                          #{o.orderNumber}
                        </td>
                        <td className="py-2.5 px-2 font-mono text-[11px]" dir="ltr">
                          {o.createdAt.slice(0, 10)}
                        </td>
                        <td className="py-2.5 px-2 truncate max-w-[140px]">{o.customerName}</td>
                        <td className="py-2.5 px-2">{paymentLabel(o.paymentMethod, isFa)}</td>
                        <td className="py-2.5 px-2 text-[11px]">
                          {isFa ? getOrderStatusLabelFa(o.status) : o.status}
                        </td>
                        <td className="py-2.5 px-2 text-end tabular-nums font-bold">
                          {formatNumber(o.totalIrr, language)}
                        </td>
                        <td className="py-2.5 px-2 text-end tabular-nums text-[var(--text-muted)]">
                          {formatNumber(o.discountIrr, language)}
                        </td>
                        <td className="py-2.5 px-2 text-end tabular-nums text-[var(--text-muted)]">
                          {formatNumber(o.cogsIrr, language)}
                        </td>
                        <td className="py-2.5 px-2 text-end tabular-nums text-[var(--text-muted)]">
                          {formatNumber(o.packagingCostIrr + o.actualShippingCostIrr, language)}
                        </td>
                        <td
                          className={`py-2.5 px-2 text-end tabular-nums font-extrabold ${
                            o.netProfitIrr > 0
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : o.netProfitIrr < 0
                              ? 'text-rose-600 dark:text-rose-300'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {formatNumber(o.netProfitIrr, language)}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <button
                            type="button"
                            disabled={syncOrderMutation.isPending}
                            onClick={() => syncOrderMutation.mutate(o.id)}
                            title={isFa ? 'ارسال فاکتور به حسابداری خارجی' : 'Sync invoice'}
                            className="w-7 h-7 rounded-full glass-sub text-[#C8537A] dark:text-[#F2A0BA] inline-flex items-center justify-center cursor-pointer disabled:opacity-45"
                          >
                            <Send className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
        </>
      )}
    </div>
  );
};
