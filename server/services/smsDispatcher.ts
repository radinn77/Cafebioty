import { and, asc, eq, isNull, lte, or } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { OrderItemRecord, smsDeliveryLogs } from '../../src/db/schema.ts';
import { getOrderStatusLabelFa } from '../../src/lib/orderWorkflow.ts';
import { isKavenegarConfigured, toKavenegarReceptor } from './kavenegar.ts';

export interface AdminOrderSmsInput {
  orderId: number;
  orderNumber: string;
  createdAt: Date | string;
  customerName: string;
  customerPhone: string;
  province: string;
  city: string;
  address: string;
  postalCode: string;
  items: OrderItemRecord[];
  subtotalIrr: number;
  shippingFeeIrr: number;
  discountIrr: number;
  totalIrr: number;
  paymentMethod: string;
  adminPhone: string;
  enabled: boolean;
}

function fmtToman(value: number): string {
  return `${Math.max(0, Math.round(value || 0)).toLocaleString('fa-IR')} تومان`;
}

function fmtPaymentMethodFa(method: string): string {
  switch ((method || '').toLowerCase()) {
    case 'wallet':
      return 'کیف پول';
    case 'zarinpal':
      return 'درگاه زرین‌پال';
    default:
      return method || 'آنلاین';
  }
}

export function formatAdminNewOrderSms(input: Omit<AdminOrderSmsInput, 'adminPhone' | 'enabled' | 'orderId'>): string {
  const dt = input.createdAt instanceof Date ? input.createdAt : new Date(input.createdAt);
  let dateStr = '';
  try {
    dateStr = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(dt);
  } catch {
    dateStr = dt.toISOString();
  }

  const lines = input.items.map((item) => {
    const unit = item.unitPriceIrr > 0 ? item.unitPriceIrr : Math.round((item.unitPriceUsd || 0) * 680);
    return `• ${item.nameFa || item.nameEn} (${item.variantLabel || 'استاندارد'}) × ${item.quantity} — ${fmtToman(unit)}`;
  });

  return [
    `🛍 سفارش جدید cafebioty`,
    `شماره سفارش: ${input.orderNumber}`,
    `تاریخ و ساعت: ${dateStr}`,
    `نام مشتری: ${input.customerName}`,
    `تلفن مشتری: ${input.customerPhone}`,
    `استان: ${input.province || 'ثبت نشده'}`,
    `شهر: ${input.city}`,
    `آدرس: ${input.address}`,
    `کد پستی: ${input.postalCode}`,
    `اقلام سفارش:`,
    ...lines,
    `جمع محصولات: ${fmtToman(input.subtotalIrr)}`,
    `هزینه ارسال: ${fmtToman(input.shippingFeeIrr)}`,
    `تخفیف: ${fmtToman(input.discountIrr)}`,
    `مبلغ نهایی پرداخت‌شده: ${fmtToman(input.totalIrr)}`,
    `روش پرداخت: ${fmtPaymentMethodFa(input.paymentMethod)}`,
  ].join('\n');
}

export function formatCustomerOrderSms(params: {
  orderNumber: string;
  eventType: 'order_confirmed' | 'status_change' | 'tracking_code';
  status?: string;
  trackingCode?: string;
  refId?: string | null;
}): string {
  if (params.eventType === 'order_confirmed') {
    const refPart = params.refId ? `\nکد پیگیری پرداخت: ${params.refId}` : '';
    return `مشتری گرامی، سفارش ${params.orderNumber} در cafebioty با موفقیت ثبت و پرداخت شد.${refPart}`;
  }
  if (params.eventType === 'tracking_code' && params.trackingCode) {
    return `کد رهگیری مرسوله سفارش ${params.orderNumber} در cafebioty:\n${params.trackingCode}\nبا تشکر از خرید شما.`;
  }
  const labelFa = getOrderStatusLabelFa(params.status || '');
  const trackingPart = params.trackingCode ? `\nکد رهگیری: ${params.trackingCode}` : '';
  return `وضعیت سفارش ${params.orderNumber} در cafebioty به «${labelFa}» تغییر یافت.${trackingPart}`;
}

async function sendRawKavenegarText(phone: string, message: string): Promise<{ messageId?: string }> {
  const apiKey = (process.env.KAVENEGAR_API_KEY || process.env.SMS_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_KAVENEGAR_API_KEY') {
    throw new Error('KAVENEGAR_API_KEY تنظیم نشده است.');
  }
  const receptor = toKavenegarReceptor(phone);
  const sender = (process.env.KAVENEGAR_SENDER || '').trim();

  const body = new URLSearchParams();
  body.set('receptor', receptor);
  body.set('message', message);
  if (sender) body.set('sender', sender);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  const res = await fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/sms/send.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      Accept: 'application/json',
    },
    body: body.toString(),
    signal: controller.signal,
  }).finally(() => clearTimeout(timer));

  const payload = (await res.json().catch(() => null)) as {
    return?: { status?: number; message?: string };
    entries?: Array<{ messageid?: number }>;
  } | null;

  if (!res.ok || payload?.return?.status !== 200) {
    throw new Error(
      `خطای کاوه‌نگار (${payload?.return?.status ?? res.status}): ${payload?.return?.message || res.statusText}`
    );
  }
  return {
    messageId: payload?.entries?.[0]?.messageid ? String(payload.entries[0].messageid) : undefined,
  };
}

/**
 * Attempts to deliver a single persisted SMS log row with retry/backoff.
 * Never throws so order/payment flows are never impacted by SMS outages.
 */
export async function attemptSendSmsLog(logId: number): Promise<{ status: string; error?: string }> {
  try {
    const [row] = await db.select().from(smsDeliveryLogs).where(eq(smsDeliveryLogs.id, logId)).limit(1);
    if (!row) return { status: 'missing' };
    if (row.status === 'sent' || row.status === 'skipped') return { status: row.status };

    const nextAttempt = row.attempts + 1;
    if (!isKavenegarConfigured()) {
      await db
        .update(smsDeliveryLogs)
        .set({
          status: 'skipped',
          attempts: nextAttempt,
          lastError: 'KAVENEGAR_API_KEY در محیط سرور تنظیم نشده است (ذخیره در صف آماده ارسال واقعی).',
          nextRetryAt: null,
        })
        .where(eq(smsDeliveryLogs.id, logId));
      return { status: 'skipped', error: 'KAVENEGAR_API_KEY not configured' };
    }

    try {
      const sent = await sendRawKavenegarText(row.recipientPhone, row.messageBody);
      await db
        .update(smsDeliveryLogs)
        .set({
          status: 'sent',
          attempts: nextAttempt,
          providerMessageId: sent.messageId || null,
          lastError: null,
          sentAt: new Date(),
          nextRetryAt: null,
        })
        .where(eq(smsDeliveryLogs.id, logId));
      return { status: 'sent' };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'SMS send failed';
      const exhausted = nextAttempt >= row.maxAttempts;
      // Exponential backoff: 2m, 10m, 30m
      const backoffMs = nextAttempt === 1 ? 2 * 60_000 : nextAttempt === 2 ? 10 * 60_000 : 30 * 60_000;
      await db
        .update(smsDeliveryLogs)
        .set({
          status: 'failed',
          attempts: nextAttempt,
          lastError: errMsg.slice(0, 500),
          nextRetryAt: exhausted ? null : new Date(Date.now() + backoffMs),
        })
        .where(eq(smsDeliveryLogs.id, logId));
      return { status: 'failed', error: errMsg };
    }
  } catch (err) {
    console.error('SMS dispatcher unexpected error:', err);
    return { status: 'failed', error: err instanceof Error ? err.message : 'unexpected' };
  }
}

export async function enqueueAdminNewOrderSms(input: AdminOrderSmsInput): Promise<void> {
  try {
    const cleanPhone = (input.adminPhone || '').trim();
    if (!input.enabled || !cleanPhone) return;

    const dedupeKey = `admin:order_confirmed:${input.orderId}`;
    const messageBody = formatAdminNewOrderSms(input);

    const inserted = await db
      .insert(smsDeliveryLogs)
      .values({
        dedupeKey,
        orderId: input.orderId,
        recipientRole: 'admin',
        recipientPhone: cleanPhone,
        eventType: 'order_confirmed',
        messageBody,
        status: 'pending',
        attempts: 0,
        maxAttempts: 3,
      })
      .onConflictDoNothing({ target: smsDeliveryLogs.dedupeKey })
      .returning({ id: smsDeliveryLogs.id });

    if (inserted[0]?.id) {
      // Non-blocking background dispatch so checkout responds instantaneously
      void attemptSendSmsLog(inserted[0].id);
    }
  } catch (err) {
    console.error('Failed to enqueue admin new order SMS:', err);
  }
}

export async function enqueueCustomerOrderSms(params: {
  orderId: number;
  orderNumber: string;
  phone: string | null | undefined;
  eventType: 'order_confirmed' | 'status_change' | 'tracking_code';
  status?: string;
  trackingCode?: string;
  refId?: string | null;
  dedupeSuffix?: string;
}): Promise<void> {
  try {
    const cleanPhone = (params.phone || '').trim();
    if (!cleanPhone) return;

    const suffix = params.dedupeSuffix || params.status || params.trackingCode || 'once';
    const dedupeKey = `customer:${params.eventType}:${params.orderId}:${suffix}`;
    const messageBody = formatCustomerOrderSms({
      orderNumber: params.orderNumber,
      eventType: params.eventType,
      status: params.status,
      trackingCode: params.trackingCode,
      refId: params.refId,
    });

    const inserted = await db
      .insert(smsDeliveryLogs)
      .values({
        dedupeKey,
        orderId: params.orderId,
        recipientRole: 'customer',
        recipientPhone: cleanPhone,
        eventType: params.eventType,
        messageBody,
        status: 'pending',
        attempts: 0,
        maxAttempts: 3,
      })
      .onConflictDoNothing({ target: smsDeliveryLogs.dedupeKey })
      .returning({ id: smsDeliveryLogs.id });

    if (inserted[0]?.id) {
      void attemptSendSmsLog(inserted[0].id);
    }
  } catch (err) {
    console.error('Failed to enqueue customer order SMS:', err);
  }
}

export async function retryDueSmsLogs(limit = 20): Promise<number> {
  try {
    if (!isKavenegarConfigured()) return 0;
    const now = new Date();
    const dueRows = await db
      .select({ id: smsDeliveryLogs.id, attempts: smsDeliveryLogs.attempts, maxAttempts: smsDeliveryLogs.maxAttempts })
      .from(smsDeliveryLogs)
      .where(
        and(
          or(eq(smsDeliveryLogs.status, 'pending'), eq(smsDeliveryLogs.status, 'failed')),
          or(isNull(smsDeliveryLogs.nextRetryAt), lte(smsDeliveryLogs.nextRetryAt, now))
        )
      )
      .orderBy(asc(smsDeliveryLogs.createdAt))
      .limit(limit);

    let processed = 0;
    for (const row of dueRows) {
      if (row.attempts >= row.maxAttempts) continue;
      await attemptSendSmsLog(row.id);
      processed += 1;
    }
    return processed;
  } catch (err) {
    console.error('SMS retry sweep failed:', err);
    return 0;
  }
}
