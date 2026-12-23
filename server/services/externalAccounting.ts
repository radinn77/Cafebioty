import crypto from 'crypto';
import net from 'net';

export type AccountingProvider = 'hesabfa' | 'holoo' | 'sepidar' | 'bazarjoo' | 'webhook' | 'export_only';

export interface AccountingIntegrationSettings {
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
}

export interface AccountingConnectorStatus {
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

export interface StandardizedInvoiceItem {
  sku: string;
  nameFa: string;
  nameEn: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
}

export interface StandardizedOrderInvoicePayload {
  event: 'order.invoice';
  invoiceRef: string;
  orderId: number;
  orderNumber: string;
  issuedAt: string;
  currency: 'IRT' | 'IRR';
  customer: {
    name: string;
    phone: string;
    province: string;
    city: string;
    address: string;
    postalCode: string;
  };
  paymentMethod: string;
  status: string;
  bankCode: string;
  incomeAccountCode: string;
  items: StandardizedInvoiceItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  taxPercent: number;
  taxAmount: number;
  grandTotal: number;
}

export interface StandardizedJournalEntryPayload {
  event: 'accounting.entry';
  entryRef: string;
  entryId: number;
  entryType: 'expense' | 'income';
  category: string;
  title: string;
  entryDate: string;
  currency: 'IRT' | 'IRR';
  amount: number;
  accountCode: string;
  bankCode: string;
  notes: string;
}

export interface AccountingDispatchResult {
  ok: boolean;
  status: 'synced' | 'requires_credentials' | 'failed';
  provider: AccountingProvider;
  externalDocId?: string;
  httpStatus?: number;
  requiredEnvVars?: string[];
  messageFa: string;
  messageEn: string;
}

export const DEFAULT_ACCOUNTING_INTEGRATION: AccountingIntegrationSettings = {
  provider: 'export_only',
  enabled: false,
  autoSyncOrders: false,
  autoSyncEntries: false,
  syncTriggerStatus: 'confirmed',
  invoicePrefix: 'CB',
  currencyUnit: 'toman',
  taxPercent: 0,
  defaultBankCode: '',
  defaultIncomeAccountCode: '',
  defaultExpenseAccountCode: '',
};

function getEnvValue(name: string): string | null {
  const val = (process.env[name] || '').trim();
  if (!val || val.startsWith('MY_') || val === 'YOUR_KEY_HERE') return null;
  return val;
}

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }

  const ipVersion = net.isIP(h);
  if (ipVersion === 4) {
    const parts = h.split('.').map((p) => Number(p));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true; // multicast / reserved
  }
  if (ipVersion === 6) {
    if (h === '::' || h === '::1') return true;
    if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80') || h.startsWith('ff')) {
      return true;
    }
    if (h.startsWith('::ffff:')) {
      return isPrivateOrBlockedHostname(h.slice(7));
    }
  }
  return false;
}

/**
 * Validates outbound external accounting API / webhook URLs against non-HTTP schemes,
 * embedded credentials, loopback, link-local, metadata, and private IP ranges.
 */
export function validateSafeExternalUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: 'Invalid URL format' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, reason: 'Only HTTPS/HTTP URLs are allowed' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Embedded credentials in URL are not allowed' };
  }
  if (isPrivateOrBlockedHostname(parsed.hostname)) {
    return { ok: false, reason: 'Private, loopback, or metadata hosts are blocked' };
  }
  return { ok: true, url: parsed };
}

export function signAccountingWebhookPayload(secret: string, timestamp: string, body: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

export function getAccountingConnectorStatuses(): AccountingConnectorStatus[] {
  const hesabfaKey = getEnvValue('HESABFA_API_KEY');
  const hesabfaToken = getEnvValue('HESABFA_LOGIN_TOKEN');
  const hesabfaConfigured = Boolean(hesabfaKey && hesabfaToken);

  const holooUrl = getEnvValue('HOLOO_API_URL');
  const holooToken = getEnvValue('HOLOO_API_TOKEN');
  const holooConfigured = Boolean(holooUrl && holooToken);

  const sepidarUrl = getEnvValue('SEPIDAR_API_URL');
  const sepidarToken = getEnvValue('SEPIDAR_API_TOKEN');
  const sepidarConfigured = Boolean(sepidarUrl && sepidarToken);

  const bazarjooKey = getEnvValue('BAZARJOO_API_KEY');
  const bazarjooUrl = getEnvValue('BAZARJOO_API_URL');
  const bazarjooUrlValid = bazarjooUrl ? validateSafeExternalUrl(bazarjooUrl).ok : true;
  const bazarjooConfigured = Boolean(bazarjooKey && bazarjooUrlValid);

  const webhookUrl = getEnvValue('ACCOUNTING_WEBHOOK_URL');
  const webhookUrlValid = webhookUrl ? validateSafeExternalUrl(webhookUrl).ok : false;
  const webhookConfigured = Boolean(webhookUrl && webhookUrlValid);

  return [
    {
      provider: 'hesabfa',
      labelFa: 'حسابداری ابری حسابفا',
      labelEn: 'Hesabfa Cloud API',
      descriptionFa: 'ارسال خودکار فاکتور فروش و اسناد هزینه/درآمد به حسابفا با کلید API رسمی',
      descriptionEn: 'Push sales invoices and expense/income vouchers to Hesabfa via API key',
      configured: hesabfaConfigured,
      mode: hesabfaConfigured ? 'live_api' : 'requires_credentials',
      requiredEnvVars: ['HESABFA_API_KEY', 'HESABFA_LOGIN_TOKEN'],
      optionalEnvVars: ['HESABFA_API_URL'],
      messageFa: hesabfaConfigured
        ? 'کلیدهای حسابفا روی سرور تنظیم شده‌اند و اتصال آماده است.'
        : 'برای اتصال زنده به حسابفا، متغیرهای HESABFA_API_KEY و HESABFA_LOGIN_TOKEN را در تنظیمات Secrets سرور قرار دهید.',
      messageEn: hesabfaConfigured
        ? 'Hesabfa API credentials are configured on the server.'
        : 'Set HESABFA_API_KEY and HESABFA_LOGIN_TOKEN in server Secrets to enable live Hesabfa sync.',
    },
    {
      provider: 'holoo',
      labelFa: 'نرم‌افزار حسابداری هلو',
      labelEn: 'Holoo Web Service',
      descriptionFa: 'اتصال به وب‌سرویس رسمی هلو برای صدور فاکتور فروش و ثبت اسناد',
      descriptionEn: 'Connect to Holoo REST Web Service for sales invoice dispatch',
      configured: holooConfigured,
      mode: holooConfigured ? 'live_api' : 'requires_credentials',
      requiredEnvVars: ['HOLOO_API_URL', 'HOLOO_API_TOKEN'],
      optionalEnvVars: [],
      messageFa: holooConfigured
        ? 'آدرس و توکن وب‌سرویس هلو روی سرور تنظیم شده‌اند.'
        : 'برای اتصال زنده به هلو، متغیرهای HOLOO_API_URL و HOLOO_API_TOKEN را در سرور تنظیم کنید.',
      messageEn: holooConfigured
        ? 'Holoo web service credentials are configured.'
        : 'Set HOLOO_API_URL and HOLOO_API_TOKEN in server Secrets to connect Holoo.',
    },
    {
      provider: 'sepidar',
      labelFa: 'سپیدار همکاران سیستم',
      labelEn: 'Sepidar System API',
      descriptionFa: 'اتصال به API سپیدار برای ارسال فاکتورهای پرداخت‌شده و کد حساب‌ها',
      descriptionEn: 'Sync paid orders and account codes to Sepidar API',
      configured: sepidarConfigured,
      mode: sepidarConfigured ? 'live_api' : 'requires_credentials',
      requiredEnvVars: ['SEPIDAR_API_URL', 'SEPIDAR_API_TOKEN'],
      optionalEnvVars: [],
      messageFa: sepidarConfigured
        ? 'آدرس و توکن API سپیدار روی سرور تنظیم شده‌اند.'
        : 'برای اتصال زنده به سپیدار، متغیرهای SEPIDAR_API_URL و SEPIDAR_API_TOKEN را در سرور تنظیم کنید.',
      messageEn: sepidarConfigured
        ? 'Sepidar API credentials are configured.'
        : 'Set SEPIDAR_API_URL and SEPIDAR_API_TOKEN in server Secrets to connect Sepidar.',
    },
    {
      provider: 'bazarjoo',
      labelFa: 'حسابداری ابری بازارجو (تراز / مدار)',
      labelEn: 'Bazarjoo Cloud Accounting',
      descriptionFa: 'ارسال خودکار فاکتور فروش، اسناد هزینه و همگام‌سازی مالی با سامانه بازارجو',
      descriptionEn: 'Push sales invoices and accounting vouchers to Bazarjoo cloud API',
      configured: bazarjooConfigured,
      mode: bazarjooConfigured ? 'live_api' : 'requires_credentials',
      requiredEnvVars: ['BAZARJOO_API_KEY'],
      optionalEnvVars: ['BAZARJOO_API_URL', 'BAZARJOO_BUSINESS_ID'],
      messageFa: bazarjooConfigured
        ? 'کلید API بازارجو روی سرور تنظیم شده است و اتصال آماده است.'
        : bazarjooUrl && !bazarjooUrlValid
        ? 'آدرس BAZARJOO_API_URL معتبر یا امن نیست (فقط آدرس عمومی HTTP/HTTPS مجاز است).'
        : 'برای اتصال زنده به حسابداری بازارجو (تراز)، متغیر BAZARJOO_API_KEY (و در صورت نیاز BAZARJOO_API_URL و BAZARJOO_BUSINESS_ID) را در تنظیمات Secrets سرور قرار دهید.',
      messageEn: bazarjooConfigured
        ? 'Bazarjoo API key is configured on the server.'
        : bazarjooUrl && !bazarjooUrlValid
        ? 'BAZARJOO_API_URL is invalid or points to a blocked private address.'
        : 'Set BAZARJOO_API_KEY (and optionally BAZARJOO_API_URL, BAZARJOO_BUSINESS_ID) in server Secrets.',
    },
    {
      provider: 'webhook',
      labelFa: 'وب‌هوک / API اختصاصی (محک، پارسیان، نوین، n8n)',
      labelEn: 'Signed Custom Webhook / REST API',
      descriptionFa: 'ارسال امضاشده JSON (HMAC-SHA256) به هر نرم‌افزار حسابداری یا سرویس واسط دلخواه',
      descriptionEn: 'Send HMAC-SHA256 signed JSON payloads to any external accounting endpoint',
      configured: webhookConfigured,
      mode: webhookConfigured ? 'live_api' : 'requires_credentials',
      requiredEnvVars: ['ACCOUNTING_WEBHOOK_URL'],
      optionalEnvVars: ['ACCOUNTING_WEBHOOK_SECRET', 'ACCOUNTING_WEBHOOK_API_KEY'],
      messageFa: webhookConfigured
        ? 'آدرس وب‌هوک حسابداری روی سرور تنظیم و اعتبارسنجی شده است.'
        : webhookUrl && !webhookUrlValid
        ? 'آدرس ACCOUNTING_WEBHOOK_URL معتبر یا امن نیست (فقط آدرس عمومی HTTP/HTTPS مجاز است).'
        : 'برای ارسال خودکار به سیستم حسابداری دلخواه، ACCOUNTING_WEBHOOK_URL (و برای امنیت بیشتر ACCOUNTING_WEBHOOK_SECRET) را در سرور تنظیم کنید.',
      messageEn: webhookConfigured
        ? 'Accounting webhook URL is configured and validated.'
        : webhookUrl && !webhookUrlValid
        ? 'ACCOUNTING_WEBHOOK_URL is invalid or points to a blocked private address.'
        : 'Set ACCOUNTING_WEBHOOK_URL (and optionally ACCOUNTING_WEBHOOK_SECRET) in server Secrets.',
    },
    {
      provider: 'export_only',
      labelFa: 'خروجی استاندارد JSON / CSV (بدون نیاز به API)',
      labelEn: 'Standard JSON / CSV Export',
      descriptionFa: 'دریافت فایل استاندارد فاکتورها و اسناد حسابداری برای ورود دستی در هر نرم‌افزاری',
      descriptionEn: 'Export standardized invoices & journal entries with zero external credentials',
      configured: true,
      mode: 'export_only',
      requiredEnvVars: [],
      optionalEnvVars: [],
      messageFa: 'خروجی استاندارد همیشه فعال است و نیاز به هیچ کلید API ندارد.',
      messageEn: 'Standardized export is always ready with no external API keys required.',
    },
  ];
}

export function buildOrderAccountingPayload(params: {
  settings: AccountingIntegrationSettings;
  order: {
    id: number;
    orderNumber: string;
    status: string;
    paymentMethod: string;
    subtotalIrr: number;
    discountIrr: number;
    shippingFeeIrr: number;
    totalIrr: number;
    items: Array<{
      productId?: number;
      sku?: string;
      nameFa?: string;
      nameEn?: string;
      quantity: number;
      unitPriceIrr?: number;
    }>;
    shippingDetails?: {
      fullName?: string;
      phone?: string;
      province?: string;
      city?: string;
      address?: string;
      postalCode?: string;
    } | null;
    createdAt: Date | string;
  };
}): StandardizedOrderInvoicePayload {
  const { settings, order } = params;
  const multiplier = settings.currencyUnit === 'rial' ? 10 : 1;
  const taxPct = Math.max(0, Math.min(25, Math.round(settings.taxPercent || 0)));

  const items: StandardizedInvoiceItem[] = (order.items || []).map((it, idx) => {
    const qty = Math.max(1, Number(it.quantity) || 1);
    const unitPrice = Math.max(0, Math.round((it.unitPriceIrr || 0) * multiplier));
    return {
      sku: String(it.sku || `ITEM-${it.productId ?? idx + 1}`),
      nameFa: String(it.nameFa || it.nameEn || `کالا ${idx + 1}`),
      nameEn: String(it.nameEn || it.nameFa || `Item ${idx + 1}`),
      quantity: qty,
      unitPrice,
      discount: 0,
      lineTotal: unitPrice * qty,
    };
  });

  const subtotal = Math.max(0, Math.round((order.subtotalIrr || 0) * multiplier));
  const discount = Math.max(0, Math.round((order.discountIrr || 0) * multiplier));
  const shippingFee = Math.max(0, Math.round((order.shippingFeeIrr || 0) * multiplier));
  const taxableBase = Math.max(0, subtotal - discount);
  const taxAmount = taxPct > 0 ? Math.round((taxableBase * taxPct) / 100) : 0;
  const grandTotal = Math.max(0, Math.round((order.totalIrr || 0) * multiplier) + taxAmount);
  const prefix = (settings.invoicePrefix || 'CB').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12) || 'CB';

  return {
    event: 'order.invoice',
    invoiceRef: `${prefix}-${order.orderNumber}`,
    orderId: order.id,
    orderNumber: order.orderNumber,
    issuedAt: (order.createdAt instanceof Date ? order.createdAt : new Date(order.createdAt)).toISOString(),
    currency: settings.currencyUnit === 'rial' ? 'IRR' : 'IRT',
    customer: {
      name: String(order.shippingDetails?.fullName || ''),
      phone: String(order.shippingDetails?.phone || ''),
      province: String(order.shippingDetails?.province || ''),
      city: String(order.shippingDetails?.city || ''),
      address: String(order.shippingDetails?.address || ''),
      postalCode: String(order.shippingDetails?.postalCode || ''),
    },
    paymentMethod: order.paymentMethod || 'zarinpal',
    status: order.status,
    bankCode: settings.defaultBankCode || '',
    incomeAccountCode: settings.defaultIncomeAccountCode || '',
    items,
    subtotal,
    discount,
    shippingFee,
    taxPercent: taxPct,
    taxAmount,
    grandTotal,
  };
}

export function buildEntryAccountingPayload(params: {
  settings: AccountingIntegrationSettings;
  entry: {
    id: number;
    entryType: string;
    category: string;
    title: string;
    amountIrr: number;
    entryDate: string;
    notes: string;
  };
}): StandardizedJournalEntryPayload {
  const { settings, entry } = params;
  const multiplier = settings.currencyUnit === 'rial' ? 10 : 1;
  const isIncome = entry.entryType === 'income';
  const prefix = (settings.invoicePrefix || 'CB').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12) || 'CB';
  return {
    event: 'accounting.entry',
    entryRef: `${prefix}-JRN-${entry.id}`,
    entryId: entry.id,
    entryType: isIncome ? 'income' : 'expense',
    category: entry.category || 'other',
    title: entry.title,
    entryDate: entry.entryDate,
    currency: settings.currencyUnit === 'rial' ? 'IRR' : 'IRT',
    amount: Math.max(0, Math.round((entry.amountIrr || 0) * multiplier)),
    accountCode: isIncome ? settings.defaultIncomeAccountCode || '' : settings.defaultExpenseAccountCode || '',
    bankCode: settings.defaultBankCode || '',
    notes: entry.notes || '',
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 10_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, redirect: 'error' });
  } finally {
    clearTimeout(timer);
  }
}

export async function testAccountingConnection(
  provider: AccountingProvider
): Promise<AccountingDispatchResult> {
  if (provider === 'export_only') {
    return {
      ok: true,
      status: 'synced',
      provider,
      externalDocId: 'EXPORT-READY',
      messageFa: 'حالت خروجی استاندارد JSON/CSV بدون نیاز به اتصال خارجی آماده استفاده است.',
      messageEn: 'Standard JSON/CSV export mode is ready without external credentials.',
    };
  }

  if (provider === 'hesabfa') {
    const apiKey = getEnvValue('HESABFA_API_KEY');
    const loginToken = getEnvValue('HESABFA_LOGIN_TOKEN');
    const baseUrl = getEnvValue('HESABFA_API_URL') || 'https://api.hesabfa.com/v1';
    if (!apiKey || !loginToken) {
      return {
        ok: false,
        status: 'requires_credentials',
        provider,
        requiredEnvVars: ['HESABFA_API_KEY', 'HESABFA_LOGIN_TOKEN'],
        messageFa: 'کلیدهای HESABFA_API_KEY و HESABFA_LOGIN_TOKEN در سرور تنظیم نشده‌اند.',
        messageEn: 'HESABFA_API_KEY and HESABFA_LOGIN_TOKEN are not configured.',
      };
    }
    const safeUrl = validateSafeExternalUrl(baseUrl);
    if (!safeUrl.ok) {
      return {
        ok: false,
        status: 'failed',
        provider,
        messageFa: `آدرس حسابفا نامعتبر است: ${safeUrl.reason}`,
        messageEn: `Invalid Hesabfa URL: ${safeUrl.reason}`,
      };
    }
    try {
      const res = await fetchWithTimeout(`${safeUrl.url.origin}${safeUrl.url.pathname.replace(/\/$/, '')}/setting/getBusinessInfo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ apiKey, loginToken }),
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const ok = res.ok && json?.Success !== false;
      return {
        ok,
        status: ok ? 'synced' : 'failed',
        provider,
        httpStatus: res.status,
        messageFa: ok
          ? 'اتصال زنده به حسابفا با موفقیت تأیید شد.'
          : `پاسخ ناموفق از حسابفا (${res.status}). لطفاً کلید API را بررسی کنید.`,
        messageEn: ok ? 'Hesabfa connection verified.' : `Hesabfa test failed (${res.status}).`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'failed',
        provider,
        messageFa: `خطا در ارتباط با سرور حسابفا: ${err instanceof Error ? err.message : 'خطای شبکه'}`,
        messageEn: `Hesabfa network error: ${err instanceof Error ? err.message : 'network error'}`,
      };
    }
  }

  if (provider === 'holoo' || provider === 'sepidar' || provider === 'bazarjoo') {
    const isHoloo = provider === 'holoo';
    const isBazarjoo = provider === 'bazarjoo';
    const urlVar = isHoloo ? 'HOLOO_API_URL' : isBazarjoo ? 'BAZARJOO_API_URL' : 'SEPIDAR_API_URL';
    const tokenVar = isHoloo ? 'HOLOO_API_TOKEN' : isBazarjoo ? 'BAZARJOO_API_KEY' : 'SEPIDAR_API_TOKEN';
    const baseUrl = getEnvValue(urlVar) || (isBazarjoo ? 'https://api.bazarjoo.com/v1' : null);
    const token = getEnvValue(tokenVar);
    const businessId = isBazarjoo ? getEnvValue('BAZARJOO_BUSINESS_ID') : null;
    const labelFa = isHoloo ? 'هلو' : isBazarjoo ? 'بازارجو' : 'سپیدار';
    const requiredVars = isBazarjoo ? ['BAZARJOO_API_KEY'] : [urlVar, tokenVar];
    if (!baseUrl || !token) {
      return {
        ok: false,
        status: 'requires_credentials',
        provider,
        requiredEnvVars: requiredVars,
        messageFa: isBazarjoo
          ? 'کلید BAZARJOO_API_KEY در سرور تنظیم نشده است.'
          : `متغیرهای ${urlVar} و ${tokenVar} در سرور تنظیم نشده‌اند.`,
        messageEn: `${requiredVars.join(' and ')} ${requiredVars.length > 1 ? 'are' : 'is'} not configured.`,
      };
    }
    const safeUrl = validateSafeExternalUrl(baseUrl);
    if (!safeUrl.ok) {
      return {
        ok: false,
        status: 'failed',
        provider,
        messageFa: `آدرس وب‌سرویس ${labelFa} نامعتبر است: ${safeUrl.reason}`,
        messageEn: `Invalid ${provider} URL: ${safeUrl.reason}`,
      };
    }
    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      };
      if (isBazarjoo) headers['X-API-Key'] = token;
      if (businessId) headers['X-Business-Id'] = businessId;
      const res = await fetchWithTimeout(`${baseUrl.replace(/\/$/, '')}/health`, {
        method: 'GET',
        headers,
      });
      const ok = res.ok;
      return {
        ok,
        status: ok ? 'synced' : 'failed',
        provider,
        httpStatus: res.status,
        messageFa: ok
          ? `اتصال به وب‌سرویس ${labelFa} با موفقیت تأیید شد.`
          : `سرور ${labelFa} پاسخ ${res.status} برگرداند.`,
        messageEn: ok ? `${provider} connection verified.` : `${provider} returned HTTP ${res.status}.`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'failed',
        provider,
        messageFa: `خطا در ارتباط با ${labelFa}: ${err instanceof Error ? err.message : 'خطای شبکه'}`,
        messageEn: `${provider} network error: ${err instanceof Error ? err.message : 'network error'}`,
      };
    }
  }

  // Signed custom webhook
  const webhookUrl = getEnvValue('ACCOUNTING_WEBHOOK_URL');
  if (!webhookUrl) {
    return {
      ok: false,
      status: 'requires_credentials',
      provider: 'webhook',
      requiredEnvVars: ['ACCOUNTING_WEBHOOK_URL'],
      messageFa: 'متغیر ACCOUNTING_WEBHOOK_URL روی سرور تنظیم نشده است.',
      messageEn: 'ACCOUNTING_WEBHOOK_URL is not configured.',
    };
  }
  const safeUrl = validateSafeExternalUrl(webhookUrl);
  if (!safeUrl.ok) {
    return {
      ok: false,
      status: 'failed',
      provider: 'webhook',
      messageFa: `آدرس وب‌هوک نامعتبر یا غیرمجاز است: ${safeUrl.reason}`,
      messageEn: `Webhook URL rejected: ${safeUrl.reason}`,
    };
  }
  const body = JSON.stringify({
    event: 'connection.test',
    source: 'cafebioty',
    timestamp: new Date().toISOString(),
  });
  const ts = Math.floor(Date.now() / 1000).toString();
  const secret = getEnvValue('ACCOUNTING_WEBHOOK_SECRET');
  const apiKey = getEnvValue('ACCOUNTING_WEBHOOK_API_KEY');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Cafebioty-Event': 'connection.test',
    'X-Cafebioty-Timestamp': ts,
  };
  if (secret) headers['X-Cafebioty-Signature'] = signAccountingWebhookPayload(secret, ts, body);
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  try {
    const res = await fetchWithTimeout(safeUrl.url.toString(), { method: 'POST', headers, body });
    const ok = res.ok;
    return {
      ok,
      status: ok ? 'synced' : 'failed',
      provider: 'webhook',
      httpStatus: res.status,
      messageFa: ok
        ? `تست وب‌هوک حسابداری موفق بود (کد ${res.status}).`
        : `وب‌هوک حسابداری پاسخ خطا برگرداند (کد ${res.status}).`,
      messageEn: ok ? `Webhook test succeeded (${res.status}).` : `Webhook test failed (${res.status}).`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'failed',
      provider: 'webhook',
      messageFa: `خطا در ارسال تست به وب‌هوک: ${err instanceof Error ? err.message : 'خطای شبکه'}`,
      messageEn: `Webhook test error: ${err instanceof Error ? err.message : 'network error'}`,
    };
  }
}

async function dispatchJsonToProvider(
  provider: AccountingProvider,
  eventName: 'order.invoice' | 'accounting.entry',
  payload: StandardizedOrderInvoicePayload | StandardizedJournalEntryPayload
): Promise<AccountingDispatchResult> {
  if (provider === 'export_only') {
    return {
      ok: false,
      status: 'requires_credentials',
      provider,
      messageFa: 'حالت فعلی فقط خروجی فایل است. برای ارسال خودکار، یکی از سرویس‌های حسابفا، هلو، سپیدار یا وب‌هوک را انتخاب و کلید آن را روی سرور تنظیم کنید.',
      messageEn: 'Current mode is export-only. Select a live provider and configure server credentials to push records.',
    };
  }

  if (provider === 'hesabfa') {
    const apiKey = getEnvValue('HESABFA_API_KEY');
    const loginToken = getEnvValue('HESABFA_LOGIN_TOKEN');
    const baseUrl = getEnvValue('HESABFA_API_URL') || 'https://api.hesabfa.com/v1';
    if (!apiKey || !loginToken) {
      return {
        ok: false,
        status: 'requires_credentials',
        provider,
        requiredEnvVars: ['HESABFA_API_KEY', 'HESABFA_LOGIN_TOKEN'],
        messageFa: 'کلیدهای HESABFA_API_KEY و HESABFA_LOGIN_TOKEN روی سرور تنظیم نشده‌اند.',
        messageEn: 'HESABFA_API_KEY and HESABFA_LOGIN_TOKEN are required on the server.',
      };
    }
    const safeUrl = validateSafeExternalUrl(baseUrl);
    if (!safeUrl.ok) {
      return { ok: false, status: 'failed', provider, messageFa: `آدرس حسابفا نامعتبر است: ${safeUrl.reason}`, messageEn: safeUrl.reason };
    }
    const endpoint = eventName === 'order.invoice' ? '/invoice/save' : '/accounting/save';
    try {
      const res = await fetchWithTimeout(`${baseUrl.replace(/\/$/, '')}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ apiKey, loginToken, data: payload }),
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const resultObj = (json?.Result as Record<string, unknown> | undefined) || json;
      const docId = String(resultObj?.Number || resultObj?.Reference || resultObj?.Id || '').trim();
      const ok = res.ok && json?.Success !== false;
      return {
        ok,
        status: ok ? 'synced' : 'failed',
        provider,
        httpStatus: res.status,
        externalDocId: docId || undefined,
        messageFa: ok
          ? `سند با موفقیت در حسابفا ثبت شد${docId ? ` (شماره ${docId})` : ''}.`
          : `ثبت در حسابفا ناموفق بود (${res.status}).`,
        messageEn: ok ? `Synced to Hesabfa${docId ? ` (#${docId})` : ''}.` : `Hesabfa rejected request (${res.status}).`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'failed',
        provider,
        messageFa: `خطا در ارسال به حسابفا: ${err instanceof Error ? err.message : 'خطای شبکه'}`,
        messageEn: `Hesabfa dispatch error: ${err instanceof Error ? err.message : 'network error'}`,
      };
    }
  }

  if (provider === 'holoo' || provider === 'sepidar' || provider === 'bazarjoo') {
    const isHoloo = provider === 'holoo';
    const isBazarjoo = provider === 'bazarjoo';
    const urlVar = isHoloo ? 'HOLOO_API_URL' : isBazarjoo ? 'BAZARJOO_API_URL' : 'SEPIDAR_API_URL';
    const tokenVar = isHoloo ? 'HOLOO_API_TOKEN' : isBazarjoo ? 'BAZARJOO_API_KEY' : 'SEPIDAR_API_TOKEN';
    const baseUrl = getEnvValue(urlVar) || (isBazarjoo ? 'https://api.bazarjoo.com/v1' : null);
    const token = getEnvValue(tokenVar);
    const businessId = isBazarjoo ? getEnvValue('BAZARJOO_BUSINESS_ID') : null;
    const labelFa = isHoloo ? 'هلو' : isBazarjoo ? 'بازارجو' : 'سپیدار';
    const requiredVars = isBazarjoo ? ['BAZARJOO_API_KEY'] : [urlVar, tokenVar];
    if (!baseUrl || !token) {
      return {
        ok: false,
        status: 'requires_credentials',
        provider,
        requiredEnvVars: requiredVars,
        messageFa: isBazarjoo
          ? 'کلید BAZARJOO_API_KEY روی سرور تنظیم نشده است.'
          : `متغیرهای ${urlVar} و ${tokenVar} روی سرور تنظیم نشده‌اند.`,
        messageEn: `${requiredVars.join(' and ')} ${requiredVars.length > 1 ? 'are' : 'is'} required on the server.`,
      };
    }
    const safeUrl = validateSafeExternalUrl(baseUrl);
    if (!safeUrl.ok) {
      return { ok: false, status: 'failed', provider, messageFa: `آدرس ${labelFa} نامعتبر است: ${safeUrl.reason}`, messageEn: safeUrl.reason };
    }
    const endpoint = eventName === 'order.invoice' ? '/invoices' : '/vouchers';
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      };
      if (isBazarjoo) headers['X-API-Key'] = token;
      if (businessId) headers['X-Business-Id'] = businessId;
      const res = await fetchWithTimeout(`${baseUrl.replace(/\/$/, '')}${endpoint}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const docId = String(json?.invoiceNumber || json?.docNumber || json?.reference || json?.id || json?.code || '').trim();
      return {
        ok: res.ok,
        status: res.ok ? 'synced' : 'failed',
        provider,
        httpStatus: res.status,
        externalDocId: docId || undefined,
        messageFa: res.ok
          ? `سند با موفقیت در ${labelFa} ثبت شد${docId ? ` (کد ${docId})` : ''}.`
          : `ارسال به ${labelFa} ناموفق بود (${res.status}).`,
        messageEn: res.ok ? `Synced to ${provider}.` : `${provider} rejected request (${res.status}).`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'failed',
        provider,
        messageFa: `خطا در ارسال به ${labelFa}: ${err instanceof Error ? err.message : 'خطای شبکه'}`,
        messageEn: `${provider} dispatch error: ${err instanceof Error ? err.message : 'network error'}`,
      };
    }
  }

  // Signed webhook
  const webhookUrl = getEnvValue('ACCOUNTING_WEBHOOK_URL');
  if (!webhookUrl) {
    return {
      ok: false,
      status: 'requires_credentials',
      provider: 'webhook',
      requiredEnvVars: ['ACCOUNTING_WEBHOOK_URL'],
      messageFa: 'متغیر ACCOUNTING_WEBHOOK_URL روی سرور تنظیم نشده است.',
      messageEn: 'ACCOUNTING_WEBHOOK_URL is not configured.',
    };
  }
  const safeUrl = validateSafeExternalUrl(webhookUrl);
  if (!safeUrl.ok) {
    return { ok: false, status: 'failed', provider: 'webhook', messageFa: `آدرس وب‌هوک نامعتبر است: ${safeUrl.reason}`, messageEn: safeUrl.reason };
  }
  const body = JSON.stringify(payload);
  const ts = Math.floor(Date.now() / 1000).toString();
  const secret = getEnvValue('ACCOUNTING_WEBHOOK_SECRET');
  const apiKey = getEnvValue('ACCOUNTING_WEBHOOK_API_KEY');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Cafebioty-Event': eventName,
    'X-Cafebioty-Timestamp': ts,
  };
  if (secret) headers['X-Cafebioty-Signature'] = signAccountingWebhookPayload(secret, ts, body);
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  try {
    const res = await fetchWithTimeout(safeUrl.url.toString(), { method: 'POST', headers, body });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    const docId = String(json?.externalDocId || json?.invoiceNumber || json?.docId || json?.id || '').trim();
    return {
      ok: res.ok,
      status: res.ok ? 'synced' : 'failed',
      provider: 'webhook',
      httpStatus: res.status,
      externalDocId: docId || undefined,
      messageFa: res.ok
        ? `سند با موفقیت به وب‌هوک حسابداری ارسال شد${docId ? ` (کد ${docId})` : ''}.`
        : `وب‌هوک حسابداری پاسخ خطا داد (${res.status}).`,
      messageEn: res.ok ? 'Payload delivered to accounting webhook.' : `Webhook returned HTTP ${res.status}.`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'failed',
      provider: 'webhook',
      messageFa: `خطا در ارسال به وب‌هوک حسابداری: ${err instanceof Error ? err.message : 'خطای شبکه'}`,
      messageEn: `Webhook delivery failed: ${err instanceof Error ? err.message : 'network error'}`,
    };
  }
}

export async function pushOrderToExternalAccounting(
  provider: AccountingProvider,
  payload: StandardizedOrderInvoicePayload
): Promise<AccountingDispatchResult> {
  return dispatchJsonToProvider(provider, 'order.invoice', payload);
}

export async function pushEntryToExternalAccounting(
  provider: AccountingProvider,
  payload: StandardizedJournalEntryPayload
): Promise<AccountingDispatchResult> {
  return dispatchJsonToProvider(provider, 'accounting.entry', payload);
}
