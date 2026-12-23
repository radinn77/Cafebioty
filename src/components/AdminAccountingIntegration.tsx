import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Link2,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { apiFetch, getAdminSessionToken } from '../lib/api';
import { useApp } from '../contexts/AppContext';
import { formatNumber } from '../i18n/translations';

type AccountingProvider = 'hesabfa' | 'holoo' | 'sepidar' | 'bazarjoo' | 'webhook' | 'export_only';

interface IntegrationConfig {
  provider: AccountingProvider;
  enabled: boolean;
  autoSyncOrders: boolean;
  autoSyncEntries: boolean;
  syncTriggerStatus: 'confirmed' | 'delivered';
  invoicePrefix: string;
  currencyUnit: 'toman' | 'rial';
  taxPercent: number;
  defaultBankCode: string;
  defaultIncomeAccountCode: string;
  defaultExpenseAccountCode: string;
  lastTestedAt: string | null;
  lastTestStatus: string | null;
  lastTestMessage: string | null;
  updatedAt: string | null;
}

interface ConnectorStatus {
  provider: AccountingProvider;
  labelFa: string;
  labelEn: string;
  descriptionFa: string;
  descriptionEn: string;
  configured: boolean;
  mode: 'live_api' | 'requires_credentials' | 'export_only';
  requiredEnvVars: string[];
  optionalEnvVars: string[];
  messageFa: string;
  messageEn: string;
}

interface SyncLogRow {
  id: number;
  provider: string;
  entityType: string;
  entityId: number | null;
  entityRef: string;
  externalDocId: string | null;
  status: string;
  httpStatus: number | null;
  message: string;
  createdAt: string;
}

interface IntegrationResponse {
  config: IntegrationConfig;
  connectors: ConnectorStatus[];
  stats: {
    pendingOrdersCount: number;
    syncedOrdersTotal: number;
    recentSyncedCount: number;
    recentFailedCount: number;
  };
  logs: SyncLogRow[];
}

export const AdminAccountingIntegration: React.FC = () => {
  const { language, showToast } = useApp();
  const queryClient = useQueryClient();
  const isFa = language === 'fa';

  const { data, isLoading, isFetching, refetch } = useQuery<IntegrationResponse>({
    queryKey: ['admin-accounting-integration'],
    queryFn: () => apiFetch('/api/admin/accounting/integration'),
  });

  const [draft, setDraft] = useState<IntegrationConfig | null>(null);
  const [exportingJson, setExportingJson] = useState(false);

  useEffect(() => {
    if (data?.config && !draft) {
      setDraft(data.config);
    }
  }, [data?.config, draft]);

  const current = draft || data?.config;

  const saveMutation = useMutation({
    mutationFn: (payload: IntegrationConfig) =>
      apiFetch<{ config: IntegrationConfig; connectors: ConnectorStatus[] }>(
        '/api/admin/accounting/integration',
        {
          method: 'PUT',
          body: JSON.stringify({
            provider: payload.provider,
            enabled: payload.enabled,
            autoSyncOrders: payload.autoSyncOrders,
            autoSyncEntries: payload.autoSyncEntries,
            syncTriggerStatus: payload.syncTriggerStatus,
            invoicePrefix: payload.invoicePrefix,
            currencyUnit: payload.currencyUnit,
            taxPercent: payload.taxPercent,
            defaultBankCode: payload.defaultBankCode,
            defaultIncomeAccountCode: payload.defaultIncomeAccountCode,
            defaultExpenseAccountCode: payload.defaultExpenseAccountCode,
          }),
        }
      ),
    onSuccess: (res) => {
      setDraft(res.config);
      queryClient.invalidateQueries({ queryKey: ['admin-accounting-integration'] });
      showToast(isFa ? 'تنظیمات اتصال حسابداری ذخیره شد' : 'Integration settings saved');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const testMutation = useMutation({
    mutationFn: (provider: AccountingProvider) =>
      apiFetch<{ ok: boolean; messageFa: string; messageEn: string }>(
        '/api/admin/accounting/integration/test',
        {
          method: 'POST',
          body: JSON.stringify({ provider }),
        }
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-accounting-integration'] });
      showToast(isFa ? res.messageFa : res.messageEn);
    },
    onError: (err: Error) => showToast(err.message),
  });

  const syncPendingMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean; messageFa: string; synced: number; failed: number }>(
        '/api/admin/accounting/integration/sync-pending',
        { method: 'POST' }
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-accounting-integration'] });
      showToast(res.messageFa);
    },
    onError: (err: Error) => showToast(err.message),
  });

  const handleCopyEnv = (envName: string) => {
    void navigator.clipboard?.writeText(envName).then(() => {
      showToast(isFa ? `نام متغیر ${envName} کپی شد` : `Copied ${envName}`);
    });
  };

  const handleExportJson = async () => {
    setExportingJson(true);
    try {
      const token = getAdminSessionToken();
      const headers: Record<string, string> = {};
      if (token) headers['X-Admin-Session'] = token;
      const res = await fetch('/api/admin/accounting/integration/export-json', {
        credentials: 'include',
        headers,
      });
      if (!res.ok) throw new Error(isFa ? 'دانلود فایل حسابداری ناموفق بود' : 'Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cafebioty-accounting-bundle-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(isFa ? 'بسته استاندارد حسابداری دانلود شد' : 'Accounting JSON bundle downloaded');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export error');
    } finally {
      setExportingJson(false);
    }
  };

  if (isLoading || !data || !current) {
    return (
      <div className="rounded-3xl glass-panel p-8 text-center text-xs text-[var(--text-muted)]">
        {isFa ? 'در حال بارگذاری تنظیمات اتصال حسابداری...' : 'Loading accounting integrations...'}
      </div>
    );
  }

  const selectedConnector =
    data.connectors.find((c) => c.provider === current.provider) || data.connectors[0];

  const statusBadge = (status: string) => {
    if (status === 'synced') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
          <CheckCircle2 className="w-3 h-3" />
          {isFa ? 'موفق' : 'Synced'}
        </span>
      );
    }
    if (status === 'requires_credentials') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
          <KeyRound className="w-3 h-3" />
          {isFa ? 'نیازمند کلید سرور' : 'Needs Keys'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
        <AlertCircle className="w-3 h-3" />
        {isFa ? 'ناموفق' : 'Failed'}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Sync Stats */}
      <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#DF6B92] to-[#EE8FAD] text-white flex items-center justify-center shadow-md shadow-[#E27396]/25">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold">
                {isFa ? 'اتصال به سیستم‌های حسابداری خارجی' : 'External Accounting Integrations'}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {isFa
                  ? 'حسابفا، هلو، سپیدار، بازارجو (تراز / مدار)، وب‌هوک امضاشده (محک، پارسیان، نوین، n8n) و خروجی استاندارد JSON'
                  : 'Hesabfa, Holoo, Sepidar, Bazarjoo, HMAC-signed webhooks, and standardized JSON export'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              disabled={exportingJson}
              className="min-h-[36px] px-3.5 rounded-full glass-sub text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#C8537A] dark:text-[#F2A0BA]" />
              {isFa ? 'دانلود بسته JSON' : 'Export JSON'}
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

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--border-hairline)]">
          <div className="rounded-2xl glass-sub p-3">
            <p className="text-[10px] font-bold text-[var(--text-muted)]">
              {isFa ? 'سفارش‌های در انتظار ارسال' : 'Pending Orders'}
            </p>
            <p className="text-lg font-extrabold mt-0.5 tabular-nums">
              {formatNumber(data.stats.pendingOrdersCount, language)}
            </p>
          </div>
          <div className="rounded-2xl glass-sub p-3">
            <p className="text-[10px] font-bold text-[var(--text-muted)]">
              {isFa ? 'کل سفارش‌های ارسال‌شده' : 'Total Synced Orders'}
            </p>
            <p className="text-lg font-extrabold mt-0.5 text-emerald-600 dark:text-emerald-300 tabular-nums">
              {formatNumber(data.stats.syncedOrdersTotal, language)}
            </p>
          </div>
          <div className="rounded-2xl glass-sub p-3">
            <p className="text-[10px] font-bold text-[var(--text-muted)]">
              {isFa ? 'ارسال‌های موفق اخیر' : 'Recent Synced'}
            </p>
            <p className="text-lg font-extrabold mt-0.5 tabular-nums">
              {formatNumber(data.stats.recentSyncedCount, language)}
            </p>
          </div>
          <div className="rounded-2xl glass-sub p-3">
            <p className="text-[10px] font-bold text-[var(--text-muted)]">
              {isFa ? 'نیازمند بررسی / خطا' : 'Failed / Needs Keys'}
            </p>
            <p className="text-lg font-extrabold mt-0.5 text-amber-600 dark:text-amber-300 tabular-nums">
              {formatNumber(data.stats.recentFailedCount, language)}
            </p>
          </div>
        </div>
      </section>

      {/* Connector Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {data.connectors.map((c) => {
          const active = current.provider === c.provider;
          return (
            <button
              key={c.provider}
              type="button"
              onClick={() => setDraft({ ...current, provider: c.provider })}
              className={`text-start rounded-3xl p-4 border transition-all cursor-pointer space-y-2 ${
                active
                  ? 'glass-panel border-[#DF6B92] ring-2 ring-[#DF6B92]/25'
                  : 'glass-panel border-[var(--border-hairline)] hover:opacity-95'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-extrabold text-sm">{isFa ? c.labelFa : c.labelEn}</p>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    c.mode === 'live_api'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : c.mode === 'export_only'
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {c.mode === 'live_api'
                    ? isFa
                      ? 'آماده اتصال'
                      : 'Ready'
                    : c.mode === 'export_only'
                    ? isFa
                      ? 'همیشه فعال'
                      : 'Always Ready'
                    : isFa
                    ? 'نیازمند کلید'
                    : 'Needs Key'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                {isFa ? c.descriptionFa : c.descriptionEn}
              </p>
            </button>
          );
        })}
      </section>

      {/* Server Credential Guide (No secrets in client UI!) */}
      {selectedConnector && (
        <section className="rounded-3xl glass-panel p-5 space-y-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#C8537A] dark:text-[#F2A0BA] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <p className="font-extrabold">
                {isFa
                  ? `وضعیت اتصال: ${selectedConnector.labelFa}`
                  : `Connector Status: ${selectedConnector.labelEn}`}
              </p>
              <p className="text-[var(--text-muted)]">
                {isFa ? selectedConnector.messageFa : selectedConnector.messageEn}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {isFa
                  ? 'برای امنیت کامل، کلیدهای API و توکن‌ها فقط در متغیرهای محیطی سرور (Secrets / .env) نگهداری می‌شوند و هرگز در مرورگر نمایش داده نمی‌شوند.'
                  : 'For security, API keys and tokens are stored strictly in server environment variables (Secrets / .env).'}
              </p>
            </div>
          </div>

          {(selectedConnector.requiredEnvVars.length > 0 ||
            selectedConnector.optionalEnvVars.length > 0) && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-hairline)]">
              {selectedConnector.requiredEnvVars.map((env) => (
                <button
                  key={env}
                  type="button"
                  onClick={() => handleCopyEnv(env)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-sub text-[11px] font-mono font-bold cursor-pointer hover:opacity-90"
                  dir="ltr"
                  title={isFa ? 'کپی نام متغیر' : 'Copy variable name'}
                >
                  <KeyRound className="w-3 h-3 text-amber-600 dark:text-amber-300" />
                  {env}
                  <Copy className="w-3 h-3 text-[var(--text-muted)]" />
                </button>
              ))}
              {selectedConnector.optionalEnvVars.map((env) => (
                <button
                  key={env}
                  type="button"
                  onClick={() => handleCopyEnv(env)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-sub text-[11px] font-mono cursor-pointer opacity-80 hover:opacity-100"
                  dir="ltr"
                  title={isFa ? 'متغیر اختیاری - کپی' : 'Optional variable - copy'}
                >
                  {env} ({isFa ? 'اختیاری' : 'opt'})
                  <Copy className="w-3 h-3 text-[var(--text-muted)]" />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Sync Rules & Account Codes Form */}
      <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-extrabold text-sm">
            {isFa ? 'تنظیمات ارسال، مالیات و کد حساب‌ها' : 'Sync Rules, Tax & Account Codes'}
          </h3>
          {current.lastTestedAt && (
            <span className="text-[10px] text-[var(--text-muted)]">
              {isFa ? 'آخرین تست: ' : 'Last test: '}
              <span dir="ltr">{current.lastTestedAt.slice(0, 16).replace('T', ' ')}</span>
              {current.lastTestMessage ? ` — ${current.lastTestMessage}` : ''}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <label className="rounded-2xl glass-sub p-3 flex items-center justify-between gap-2 cursor-pointer">
            <span className="font-bold">
              {isFa ? 'فعال‌سازی اتصال خارجی' : 'Enable External Sync'}
            </span>
            <input
              type="checkbox"
              checked={current.enabled}
              onChange={(e) => setDraft({ ...current, enabled: e.target.checked })}
              className="w-4 h-4 accent-[#DF6B92]"
            />
          </label>
          <label className="rounded-2xl glass-sub p-3 flex items-center justify-between gap-2 cursor-pointer">
            <span className="font-bold">
              {isFa ? 'ارسال خودکار فاکتور سفارش' : 'Auto-Sync Orders'}
            </span>
            <input
              type="checkbox"
              checked={current.autoSyncOrders}
              onChange={(e) => setDraft({ ...current, autoSyncOrders: e.target.checked })}
              className="w-4 h-4 accent-[#DF6B92]"
            />
          </label>
          <label className="rounded-2xl glass-sub p-3 flex items-center justify-between gap-2 cursor-pointer">
            <span className="font-bold">
              {isFa ? 'ارسال خودکار هزینه‌ها و درآمدها' : 'Auto-Sync Journal Entries'}
            </span>
            <input
              type="checkbox"
              checked={current.autoSyncEntries}
              onChange={(e) => setDraft({ ...current, autoSyncEntries: e.target.checked })}
              className="w-4 h-4 accent-[#DF6B92]"
            />
          </label>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-[var(--text-muted)]">
              {isFa ? 'زمان ارسال فاکتور سفارش' : 'Order Sync Trigger'}
            </label>
            <select
              value={current.syncTriggerStatus}
              onChange={(e) =>
                setDraft({
                  ...current,
                  syncTriggerStatus: e.target.value === 'delivered' ? 'delivered' : 'confirmed',
                })
              }
              className="w-full rounded-full glass-sub px-3 py-2 outline-none font-bold"
            >
              <option value="confirmed">
                {isFa ? 'بلافاصله پس از تأیید پرداخت' : 'On Payment Confirmed'}
              </option>
              <option value="delivered">
                {isFa ? 'پس از تحویل به مشتری' : 'On Order Delivered'}
              </option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-[var(--text-muted)]">
              {isFa ? 'واحد پول خروجی' : 'Export Currency Unit'}
            </label>
            <select
              value={current.currencyUnit}
              onChange={(e) =>
                setDraft({
                  ...current,
                  currencyUnit: e.target.value === 'rial' ? 'rial' : 'toman',
                })
              }
              className="w-full rounded-full glass-sub px-3 py-2 outline-none font-bold"
            >
              <option value="toman">{isFa ? 'تومان (IRT)' : 'Toman (IRT)'}</option>
              <option value="rial">{isFa ? 'ریال (تبدیل ×۱۰ - IRR)' : 'Rial (×10 - IRR)'}</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-[var(--text-muted)]">
                {isFa ? 'پیشوند فاکتور' : 'Invoice Prefix'}
              </label>
              <input
                value={current.invoicePrefix}
                onChange={(e) => setDraft({ ...current, invoicePrefix: e.target.value })}
                dir="ltr"
                maxLength={12}
                placeholder="CB"
                className="w-full rounded-full glass-sub px-3 py-2 outline-none font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-[var(--text-muted)]">
                {isFa ? 'ارزش افزوده (٪)' : 'VAT (%)'}
              </label>
              <input
                type="number"
                min={0}
                max={25}
                value={current.taxPercent}
                onChange={(e) =>
                  setDraft({
                    ...current,
                    taxPercent: Math.max(0, Math.min(25, Number(e.target.value) || 0)),
                  })
                }
                dir="ltr"
                className="w-full rounded-full glass-sub px-3 py-2 outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-[var(--text-muted)]">
              {isFa ? 'کد حساب بانک / صندوق' : 'Bank / Cash Account Code'}
            </label>
            <input
              value={current.defaultBankCode}
              onChange={(e) => setDraft({ ...current, defaultBankCode: e.target.value })}
              dir="ltr"
              placeholder="1101"
              className="w-full rounded-full glass-sub px-3 py-2 outline-none font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-[var(--text-muted)]">
              {isFa ? 'کد حساب درآمد فروش' : 'Sales Income Account Code'}
            </label>
            <input
              value={current.defaultIncomeAccountCode}
              onChange={(e) => setDraft({ ...current, defaultIncomeAccountCode: e.target.value })}
              dir="ltr"
              placeholder="4101"
              className="w-full rounded-full glass-sub px-3 py-2 outline-none font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-[var(--text-muted)]">
              {isFa ? 'کد حساب هزینه‌ها' : 'Expenses Account Code'}
            </label>
            <input
              value={current.defaultExpenseAccountCode}
              onChange={(e) => setDraft({ ...current, defaultExpenseAccountCode: e.target.value })}
              dir="ltr"
              placeholder="5101"
              className="w-full rounded-full glass-sub px-3 py-2 outline-none font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[var(--border-hairline)]">
          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate(current)}
            className="min-h-[40px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md shadow-[#E27396]/25 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {isFa ? 'ذخیره تنظیمات' : 'Save Settings'}
          </button>
          <button
            type="button"
            disabled={testMutation.isPending}
            onClick={() => testMutation.mutate(current.provider)}
            className="min-h-[40px] px-4 rounded-full glass-sub text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Zap className="w-4 h-4 text-amber-500" />
            {isFa ? 'تست اتصال زنده' : 'Test Connection'}
          </button>
          <button
            type="button"
            disabled={syncPendingMutation.isPending || current.provider === 'export_only'}
            onClick={() => syncPendingMutation.mutate()}
            className="min-h-[40px] px-4 rounded-full glass-sub text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <Send className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
            {isFa
              ? `همگام‌سازی سفارش‌های در انتظار (${formatNumber(data.stats.pendingOrdersCount, language)})`
              : `Sync Pending (${data.stats.pendingOrdersCount})`}
          </button>
        </div>
      </section>

      {/* Sync Logs */}
      <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-3">
        <h3 className="font-extrabold text-sm">
          {isFa ? 'تاریخچه ارسال و همگام‌سازی' : 'Sync Activity Log'}
        </h3>
        {data.logs.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] text-center py-4">
            {isFa ? 'هنوز هیچ لاگ همگام‌سازی ثبت نشده است.' : 'No sync activity recorded yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                  <th className="py-2 px-2 text-start font-bold">{isFa ? 'زمان' : 'Time'}</th>
                  <th className="py-2 px-2 text-start font-bold">{isFa ? 'سرویس' : 'Provider'}</th>
                  <th className="py-2 px-2 text-start font-bold">{isFa ? 'نوع / مرجع' : 'Type / Ref'}</th>
                  <th className="py-2 px-2 text-start font-bold">{isFa ? 'وضعیت' : 'Status'}</th>
                  <th className="py-2 px-2 text-start font-bold">{isFa ? 'کد فاکتور خارجی' : 'External Doc'}</th>
                  <th className="py-2 px-2 text-start font-bold">{isFa ? 'پیام' : 'Message'}</th>
                </tr>
              </thead>
              <tbody>
                {data.logs.map((log) => (
                  <tr
                    key={log.id}
                    className="border-b border-[var(--border-hairline)]/60"
                  >
                    <td className="py-2 px-2 font-mono text-[10px]" dir="ltr">
                      {log.createdAt.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="py-2 px-2 font-bold">{log.provider}</td>
                    <td className="py-2 px-2 font-mono text-[11px]" dir="ltr">
                      {log.entityType}:{log.entityRef || '-'}
                    </td>
                    <td className="py-2 px-2">{statusBadge(log.status)}</td>
                    <td className="py-2 px-2 font-mono text-[11px]" dir="ltr">
                      {log.externalDocId || '—'}
                    </td>
                    <td className="py-2 px-2 text-[11px] text-[var(--text-muted)]">
                      {log.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
