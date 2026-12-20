export interface KavenegarSendResult {
  mode: 'kavenegar_lookup' | 'kavenegar_sms' | 'sandbox';
  messageId?: number;
}

function getKavenegarApiKey(): string | null {
  const key = (process.env.KAVENEGAR_API_KEY || process.env.SMS_API_KEY || '').trim();
  if (!key || key === 'MY_KAVENEGAR_API_KEY') return null;
  return key;
}

export function isKavenegarConfigured(): boolean {
  return Boolean(getKavenegarApiKey());
}

/**
 * Converts normalized phone (+989123456789) to Kavenegar's preferred receptor format:
 * - Iranian mobiles: 09123456789
 * - International: 00 + country code + number
 */
export function toKavenegarReceptor(normalizedPhone: string): string {
  const cleaned = normalizedPhone.trim();
  if (/^\+989\d{9}$/.test(cleaned)) {
    return `0${cleaned.slice(3)}`;
  }
  if (/^989\d{9}$/.test(cleaned)) {
    return `0${cleaned.slice(2)}`;
  }
  if (/^09\d{9}$/.test(cleaned)) {
    return cleaned;
  }
  if (cleaned.startsWith('+')) {
    return `00${cleaned.slice(1)}`;
  }
  return cleaned;
}

async function postKavenegarForm(
  apiKey: string,
  endpointPath: string,
  params: Record<string, string>
): Promise<{ messageId?: number }> {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== '') body.set(k, v);
  }

  const res = await fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/${endpointPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      Accept: 'application/json',
    },
    body: body.toString(),
  });

  const payload = (await res.json().catch(() => null)) as {
    return?: { status?: number; message?: string };
    entries?: Array<{ messageid?: number }>;
  } | null;

  const status = payload?.return?.status;
  if (!res.ok || status !== 200) {
    const apiMsg = payload?.return?.message || res.statusText || 'Kavenegar request failed';
    throw new Error(`خطای سرویس پیامک کاوه‌نگار (${status ?? res.status}): ${apiMsg}`);
  }

  return {
    messageId: payload?.entries?.[0]?.messageid,
  };
}

export async function sendKavenegarOtpSms(
  normalizedPhone: string,
  code: string
): Promise<KavenegarSendResult> {
  const apiKey = getKavenegarApiKey();
  if (!apiKey) {
    return { mode: 'sandbox' };
  }

  const receptor = toKavenegarReceptor(normalizedPhone);
  const template = (process.env.KAVENEGAR_OTP_TEMPLATE || '').trim();

  if (template) {
    const sent = await postKavenegarForm(apiKey, 'verify/lookup.json', {
      receptor,
      token: code,
      template,
      type: 'sms',
    });
    return { mode: 'kavenegar_lookup', messageId: sent.messageId };
  }

  const sender = (process.env.KAVENEGAR_SENDER || '').trim();
  const message = `کد تایید Cafe Beauty:\n${code}\nاین کد تا ۵ دقیقه معتبر است.`;
  const params: Record<string, string> = {
    receptor,
    message,
  };
  if (sender) {
    params.sender = sender;
  }

  const sent = await postKavenegarForm(apiKey, 'sms/send.json', params);
  return { mode: 'kavenegar_sms', messageId: sent.messageId };
}

export async function sendKavenegarOrderConfirmedSms(
  phone: string | null | undefined,
  orderNumber: string,
  refId?: string | null
): Promise<void> {
  const apiKey = getKavenegarApiKey();
  if (!apiKey || !phone) return;

  const receptor = toKavenegarReceptor(phone);
  const template = (process.env.KAVENEGAR_ORDER_TEMPLATE || '').trim();
  const sender = (process.env.KAVENEGAR_SENDER || '').trim();

  try {
    if (template) {
      await postKavenegarForm(apiKey, 'verify/lookup.json', {
        receptor,
        template,
        token: orderNumber,
        ...(refId ? { token2: refId } : {}),
        type: 'sms',
      });
      return;
    }
    if (sender) {
      const refText = refId ? ` | کد پیگیری: ${refId}` : '';
      await postKavenegarForm(apiKey, 'sms/send.json', {
        receptor,
        sender,
        message: `سفارش ${orderNumber} در Cafe Beauty با موفقیت ثبت و پرداخت شد.${refText}`,
      });
    }
  } catch (err) {
    console.error('Kavenegar order SMS notification failed:', err);
  }
}

const ORDER_STATUS_LABELS_FA: Record<string, string> = {
  confirmed: 'تایید شده',
  preparing: 'در حال آماده‌سازی',
  shipped: 'تحویل به پست',
  delivered: 'تحویل داده شده',
  cancelled: 'لغو شده',
};

export async function sendKavenegarOrderStatusSms(
  phone: string | null | undefined,
  orderNumber: string,
  status: string
): Promise<void> {
  const apiKey = getKavenegarApiKey();
  if (!apiKey || !phone) return;
  const labelFa = ORDER_STATUS_LABELS_FA[status];
  if (!labelFa) return;

  const receptor = toKavenegarReceptor(phone);
  const template = (process.env.KAVENEGAR_STATUS_TEMPLATE || '').trim();
  const sender = (process.env.KAVENEGAR_SENDER || '').trim();

  try {
    if (template) {
      await postKavenegarForm(apiKey, 'verify/lookup.json', {
        receptor,
        template,
        token: orderNumber,
        token2: labelFa.replace(/\s+/g, '_'),
        type: 'sms',
      });
      return;
    }
    if (sender) {
      await postKavenegarForm(apiKey, 'sms/send.json', {
        receptor,
        sender,
        message: `وضعیت سفارش ${orderNumber} در Cafe Beauty به «${labelFa}» تغییر یافت.`,
      });
    }
  } catch (err) {
    console.error('Kavenegar order status SMS failed:', err);
  }
}

export interface KavenegarStatusResult {
  configured: boolean;
  ok: boolean;
  remainCredit?: number;
  type?: string;
  expireDate?: number;
  error?: string;
}

export async function checkKavenegarAccount(): Promise<KavenegarStatusResult> {
  const apiKey = getKavenegarApiKey();
  if (!apiKey) {
    return {
      configured: false,
      ok: false,
      error: 'کلید KAVENEGAR_API_KEY در محیط سرور تنظیم نشده است (حالت آزمایشی OTP فعال است).',
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(
      `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/account/info.json`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    ).finally(() => clearTimeout(timer));

    const payload = (await res.json().catch(() => null)) as {
      return?: { status?: number; message?: string };
      entries?: { remaincredit?: number; expiredate?: number; type?: string };
    } | null;

    if (!res.ok || payload?.return?.status !== 200) {
      return {
        configured: true,
        ok: false,
        error: payload?.return?.message || `Kavenegar HTTP ${res.status}`,
      };
    }

    return {
      configured: true,
      ok: true,
      remainCredit: payload.entries?.remaincredit,
      expireDate: payload.entries?.expiredate,
      type: payload.entries?.type,
    };
  } catch (err) {
    return {
      configured: true,
      ok: false,
      error: err instanceof Error ? err.message : 'Kavenegar connection failed',
    };
  }
}

