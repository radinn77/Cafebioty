export type CarrierProvider = 'iran_post' | 'tipax' | 'manual';

export interface CarrierConfigStatus {
  provider: CarrierProvider;
  labelFa: string;
  labelEn: string;
  configured: boolean;
  mode: 'live_api' | 'requires_credentials' | 'manual';
  requiredEnvVars: string[];
  messageFa: string;
  messageEn: string;
}

export interface CarrierSubmitRequest {
  provider: CarrierProvider;
  orderNumber: string;
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  senderPostalCode: string;
  recipientName: string;
  recipientPhone: string;
  recipientProvince: string;
  recipientCity: string;
  recipientAddress: string;
  recipientPostalCode: string;
  weightGrams: number;
  declaredValueIrr: number;
  manualTrackingCode?: string;
}

export interface CarrierSubmitResult {
  ok: boolean;
  status: 'submitted' | 'manual_recorded' | 'requires_credentials' | 'error';
  provider: CarrierProvider;
  trackingCode?: string;
  carrierStatus: string;
  suggestedOrderStatus?: 'handed_to_carrier' | 'shipped';
  requiredEnvVars?: string[];
  messageFa: string;
  messageEn: string;
}

export interface CarrierSyncResult {
  ok: boolean;
  status: 'synced' | 'requires_credentials' | 'manual_only' | 'error';
  provider: CarrierProvider;
  trackingCode: string;
  carrierStatus: string;
  mappedOrderStatus?: 'handed_to_carrier' | 'shipped' | 'out_for_delivery' | 'delivered' | 'returned';
  messageFa: string;
  messageEn: string;
}

function getEnvValue(name: string): string | null {
  const val = (process.env[name] || '').trim();
  if (!val || val.startsWith('MY_') || val === 'YOUR_KEY_HERE') return null;
  return val;
}

export function getCarrierStatuses(): CarrierConfigStatus[] {
  const iranPostKey = getEnvValue('IRAN_POST_API_KEY');
  const iranPostClientId = getEnvValue('IRAN_POST_CLIENT_ID');
  const iranPostConfigured = Boolean(iranPostKey && iranPostClientId);

  const tipaxKey = getEnvValue('TIPAX_API_KEY');
  const tipaxConfigured = Boolean(tipaxKey);

  return [
    {
      provider: 'iran_post',
      labelFa: 'پست جمهوری اسلامی ایران (پیشتاز/ویژه)',
      labelEn: 'Iran Post (Pishtaz / Special)',
      configured: iranPostConfigured,
      mode: iranPostConfigured ? 'live_api' : 'requires_credentials',
      requiredEnvVars: ['IRAN_POST_API_KEY', 'IRAN_POST_CLIENT_ID'],
      messageFa: iranPostConfigured
        ? 'کلیدهای وب‌سرویس پست ایران تنظیم شده است.'
        : 'برای ثبت خودکار مرسوله و دریافت بارکد رسمی از اداره پست، متغیرهای IRAN_POST_API_KEY و IRAN_POST_CLIENT_ID باید تنظیم شوند. فعلاً می‌توانید کد رهگیری واقعی را به صورت دستی ثبت کنید.',
      messageEn: iranPostConfigured
        ? 'Iran Post API credentials are configured.'
        : 'Set IRAN_POST_API_KEY and IRAN_POST_CLIENT_ID to enable automated Iran Post dispatch. You can record real tracking codes manually in the meantime.',
    },
    {
      provider: 'tipax',
      labelFa: 'تیپاکس',
      labelEn: 'Tipax Courier',
      configured: tipaxConfigured,
      mode: tipaxConfigured ? 'live_api' : 'requires_credentials',
      requiredEnvVars: ['TIPAX_API_KEY'],
      messageFa: tipaxConfigured
        ? 'کلید وب‌سرویس تیپاکس تنظیم شده است.'
        : 'برای ثبت خودکار و رهگیری لحظه‌ای تیپاکس، متغیر TIPAX_API_KEY باید تنظیم شود. فعلاً می‌توانید کد رهگیری واقعی را دستی وارد کنید.',
      messageEn: tipaxConfigured
        ? 'Tipax API key is configured.'
        : 'Set TIPAX_API_KEY to enable automated Tipax integration. Manual tracking entry remains available.',
    },
    {
      provider: 'manual',
      labelFa: 'ثبت دستی کد رهگیری / پیک شهری',
      labelEn: 'Manual Tracking / Local Courier',
      configured: true,
      mode: 'manual',
      requiredEnvVars: [],
      messageFa: 'ثبت دستی کد رهگیری واقعی پست یا پیک بدون نیاز به کلید API فعال است.',
      messageEn: 'Manual real tracking code entry works with zero external credentials.',
    },
  ];
}

function mapExternalStatusToOrderStatus(
  rawStatus: string
): 'handed_to_carrier' | 'shipped' | 'out_for_delivery' | 'delivered' | 'returned' | undefined {
  const s = rawStatus.toLowerCase();
  if (s.includes('deliver') && !s.includes('out')) return 'delivered';
  if (s.includes('تحویل شده') || s.includes('تحویل به گیرنده')) return 'delivered';
  if (s.includes('out_for_delivery') || s.includes('توزیع') || s.includes('مامور')) return 'out_for_delivery';
  if (s.includes('return') || s.includes('مرجوع') || s.includes('عودت')) return 'returned';
  if (s.includes('transit') || s.includes('رهسپار') || s.includes('ارسال')) return 'shipped';
  if (s.includes('accepted') || s.includes('قبول') || s.includes('picked')) return 'handed_to_carrier';
  return undefined;
}

/**
 * Modular carrier shipment creator.
 * Never fabricates tracking codes — returns `requires_credentials` if official API keys are missing.
 */
export async function submitShipmentToCarrier(req: CarrierSubmitRequest): Promise<CarrierSubmitResult> {
  const manualCode = (req.manualTrackingCode || '').trim();

  if (req.provider === 'manual' || manualCode) {
    if (!manualCode) {
      return {
        ok: false,
        status: 'error',
        provider: req.provider,
        carrierStatus: 'missing_tracking_code',
        messageFa: 'برای ثبت دستی مرسوله، کد رهگیری واقعی پست یا پیک را وارد کنید.',
        messageEn: 'Enter a real tracking code to record a manual shipment.',
      };
    }
    if (manualCode.length < 4 || manualCode.length > 64) {
      return {
        ok: false,
        status: 'error',
        provider: req.provider,
        carrierStatus: 'invalid_tracking_code',
        messageFa: 'کد رهگیری واردشده معتبر نیست (باید بین ۴ تا ۶۴ کاراکتر باشد).',
        messageEn: 'Tracking code must be between 4 and 64 characters.',
      };
    }
    return {
      ok: true,
      status: 'manual_recorded',
      provider: req.provider,
      trackingCode: manualCode,
      carrierStatus: 'handed_to_carrier',
      suggestedOrderStatus: 'handed_to_carrier',
      messageFa: 'کد رهگیری واقعی مرسوله با موفقیت ثبت شد.',
      messageEn: 'Real carrier tracking code recorded successfully.',
    };
  }

  if (req.provider === 'iran_post') {
    const apiKey = getEnvValue('IRAN_POST_API_KEY');
    const clientId = getEnvValue('IRAN_POST_CLIENT_ID');
    const baseUrl = getEnvValue('IRAN_POST_API_URL') || 'https://api.post.ir/v1';

    if (!apiKey || !clientId) {
      return {
        ok: false,
        status: 'requires_credentials',
        provider: 'iran_post',
        carrierStatus: 'requires_credentials',
        requiredEnvVars: ['IRAN_POST_API_KEY', 'IRAN_POST_CLIENT_ID'],
        messageFa:
          'اتصال مستقیم به وب‌سرویس پست ایران نیازمند تنظیم IRAN_POST_API_KEY و IRAN_POST_CLIENT_ID در سرور است. هیچ کد رهگیری نمایشی تولید نمی‌شود؛ می‌توانید کد رهگیری واقعی رسید پستی را به صورت دستی ثبت کنید.',
        messageEn:
          'Iran Post API requires IRAN_POST_API_KEY and IRAN_POST_CLIENT_ID on the server. No fake tracking code was generated; record the real receipt tracking code manually.',
      };
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(`${baseUrl.replace(/\/$/, '')}/shipments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-API-Key': apiKey,
          'X-Client-Id': clientId,
        },
        body: JSON.stringify({
          reference: req.orderNumber,
          weightGrams: Math.max(50, req.weightGrams),
          valueIrr: Math.max(0, req.declaredValueIrr),
          sender: {
            name: req.senderName,
            phone: req.senderPhone,
            address: req.senderAddress,
            postalCode: req.senderPostalCode,
          },
          recipient: {
            name: req.recipientName,
            phone: req.recipientPhone,
            province: req.recipientProvince,
            city: req.recipientCity,
            address: req.recipientAddress,
            postalCode: req.recipientPostalCode,
          },
        }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const trackingCode = String(data?.trackingCode || data?.barcode || data?.parcelCode || '').trim();
      if (!res.ok || !trackingCode) {
        return {
          ok: false,
          status: 'error',
          provider: 'iran_post',
          carrierStatus: 'api_error',
          messageFa: `پاسخ نامعتبر از سرویس پست ایران (${res.status}). لطفاً تنظیمات قرارداد پستی یا ثبت دستی را بررسی کنید.`,
          messageEn: `Iran Post API rejected the shipment (${res.status}).`,
        };
      }

      return {
        ok: true,
        status: 'submitted',
        provider: 'iran_post',
        trackingCode,
        carrierStatus: String(data?.status || 'accepted'),
        suggestedOrderStatus: 'handed_to_carrier',
        messageFa: 'مرسوله در وب‌سرویس پست ایران ثبت و بارکد رسمی دریافت شد.',
        messageEn: 'Shipment submitted to Iran Post and official barcode received.',
      };
    } catch (err) {
      return {
        ok: false,
        status: 'error',
        provider: 'iran_post',
        carrierStatus: 'network_error',
        messageFa: `خطا در ارتباط با سرور پست ایران: ${err instanceof Error ? err.message : 'خطای شبکه'}`,
        messageEn: `Failed to reach Iran Post API: ${err instanceof Error ? err.message : 'network error'}`,
      };
    }
  }

  // Tipax adapter
  const tipaxKey = getEnvValue('TIPAX_API_KEY');
  const tipaxBaseUrl = getEnvValue('TIPAX_API_URL') || 'https://api.tipaxco.com/api/v2';
  if (!tipaxKey) {
    return {
      ok: false,
      status: 'requires_credentials',
      provider: 'tipax',
      carrierStatus: 'requires_credentials',
      requiredEnvVars: ['TIPAX_API_KEY'],
      messageFa:
        'اتصال مستقیم به وب‌سرویس تیپاکس نیازمند تنظیم TIPAX_API_KEY در سرور است. هیچ کد رهگیری نمایشی تولید نمی‌شود؛ می‌توانید کد رهگیری واقعی را دستی ثبت کنید.',
      messageEn:
        'Tipax API requires TIPAX_API_KEY on the server. No fake tracking code was generated; record the real code manually.',
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(`${tipaxBaseUrl.replace(/\/$/, '')}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${tipaxKey}`,
      },
      body: JSON.stringify({
        orderReference: req.orderNumber,
        weightKg: Math.max(0.1, Number((req.weightGrams / 1000).toFixed(2))),
        declaredValueIrr: req.declaredValueIrr,
        sender: {
          name: req.senderName,
          phone: req.senderPhone,
          address: req.senderAddress,
          postalCode: req.senderPostalCode,
        },
        receiver: {
          name: req.recipientName,
          phone: req.recipientPhone,
          province: req.recipientProvince,
          city: req.recipientCity,
          address: req.recipientAddress,
          postalCode: req.recipientPostalCode,
        },
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    const trackingCode = String(data?.trackingCode || data?.contractNumber || data?.barcode || '').trim();
    if (!res.ok || !trackingCode) {
      return {
        ok: false,
        status: 'error',
        provider: 'tipax',
        carrierStatus: 'api_error',
        messageFa: `پاسخ نامعتبر از سرویس تیپاکس (${res.status}).`,
        messageEn: `Tipax API rejected the shipment (${res.status}).`,
      };
    }

    return {
      ok: true,
      status: 'submitted',
      provider: 'tipax',
      trackingCode,
      carrierStatus: String(data?.status || 'accepted'),
      suggestedOrderStatus: 'handed_to_carrier',
      messageFa: 'مرسوله در سرویس تیپاکس ثبت و کد رهگیری رسمی دریافت شد.',
      messageEn: 'Shipment submitted to Tipax successfully.',
    };
  } catch (err) {
    return {
      ok: false,
      status: 'error',
      provider: 'tipax',
      carrierStatus: 'network_error',
      messageFa: `خطا در ارتباط با تیپاکس: ${err instanceof Error ? err.message : 'خطای شبکه'}`,
      messageEn: `Failed to reach Tipax API: ${err instanceof Error ? err.message : 'network error'}`,
    };
  }
}

export async function syncShipmentStatusFromCarrier(params: {
  provider: CarrierProvider;
  trackingCode: string;
}): Promise<CarrierSyncResult> {
  const code = params.trackingCode.trim();
  if (!code) {
    return {
      ok: false,
      status: 'error',
      provider: params.provider,
      trackingCode: '',
      carrierStatus: 'missing_tracking_code',
      messageFa: 'کد رهگیری برای استعلام وضعیت ثبت نشده است.',
      messageEn: 'No tracking code recorded for this order.',
    };
  }

  if (params.provider === 'manual') {
    return {
      ok: false,
      status: 'manual_only',
      provider: 'manual',
      trackingCode: code,
      carrierStatus: 'manual_tracking',
      messageFa: 'این سفارش به صورت دستی ثبت شده است؛ وضعیت آن را از بخش مدیریت سفارش به‌روزرسانی کنید.',
      messageEn: 'This shipment uses manual tracking; update its order status manually.',
    };
  }

  if (params.provider === 'iran_post') {
    const apiKey = getEnvValue('IRAN_POST_API_KEY');
    const clientId = getEnvValue('IRAN_POST_CLIENT_ID');
    const baseUrl = getEnvValue('IRAN_POST_API_URL') || 'https://api.post.ir/v1';
    if (!apiKey || !clientId) {
      return {
        ok: false,
        status: 'requires_credentials',
        provider: 'iran_post',
        trackingCode: code,
        carrierStatus: 'requires_credentials',
        messageFa: 'برای استعلام خودکار وضعیت از پست ایران، IRAN_POST_API_KEY و IRAN_POST_CLIENT_ID باید تنظیم شوند.',
        messageEn: 'Set IRAN_POST_API_KEY and IRAN_POST_CLIENT_ID to sync Iran Post tracking status.',
      };
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(`${baseUrl.replace(/\/$/, '')}/tracking/${encodeURIComponent(code)}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-API-Key': apiKey,
          'X-Client-Id': clientId,
        },
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const rawStatus = String(data?.status || data?.lastEvent || '').trim();
      if (!res.ok || !rawStatus) {
        return {
          ok: false,
          status: 'error',
          provider: 'iran_post',
          trackingCode: code,
          carrierStatus: 'sync_failed',
          messageFa: `استعلام از پست ایران ناموفق بود (${res.status}).`,
          messageEn: `Iran Post tracking query failed (${res.status}).`,
        };
      }
      return {
        ok: true,
        status: 'synced',
        provider: 'iran_post',
        trackingCode: code,
        carrierStatus: rawStatus,
        mappedOrderStatus: mapExternalStatusToOrderStatus(rawStatus),
        messageFa: `آخرین وضعیت پست: ${rawStatus}`,
        messageEn: `Latest Iran Post status: ${rawStatus}`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'error',
        provider: 'iran_post',
        trackingCode: code,
        carrierStatus: 'network_error',
        messageFa: `خطا در استعلام وضعیت پست: ${err instanceof Error ? err.message : 'خطای شبکه'}`,
        messageEn: `Tracking sync failed: ${err instanceof Error ? err.message : 'network error'}`,
      };
    }
  }

  const tipaxKey = getEnvValue('TIPAX_API_KEY');
  const tipaxBaseUrl = getEnvValue('TIPAX_API_URL') || 'https://api.tipaxco.com/api/v2';
  if (!tipaxKey) {
    return {
      ok: false,
      status: 'requires_credentials',
      provider: 'tipax',
      trackingCode: code,
      carrierStatus: 'requires_credentials',
      messageFa: 'برای استعلام خودکار تیپاکس، TIPAX_API_KEY باید تنظیم شود.',
      messageEn: 'Set TIPAX_API_KEY to sync Tipax status.',
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(`${tipaxBaseUrl.replace(/\/$/, '')}/tracking/${encodeURIComponent(code)}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${tipaxKey}`,
      },
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    const rawStatus = String(data?.status || data?.state || '').trim();
    if (!res.ok || !rawStatus) {
      return {
        ok: false,
        status: 'error',
        provider: 'tipax',
        trackingCode: code,
        carrierStatus: 'sync_failed',
        messageFa: `استعلام از تیپاکس ناموفق بود (${res.status}).`,
        messageEn: `Tipax tracking query failed (${res.status}).`,
      };
    }
    return {
      ok: true,
      status: 'synced',
      provider: 'tipax',
      trackingCode: code,
      carrierStatus: rawStatus,
      mappedOrderStatus: mapExternalStatusToOrderStatus(rawStatus),
      messageFa: `آخرین وضعیت تیپاکس: ${rawStatus}`,
      messageEn: `Latest Tipax status: ${rawStatus}`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'error',
      provider: 'tipax',
      trackingCode: code,
      carrierStatus: 'network_error',
      messageFa: `خطا در استعلام تیپاکس: ${err instanceof Error ? err.message : 'خطای شبکه'}`,
      messageEn: `Tipax sync failed: ${err instanceof Error ? err.message : 'network error'}`,
    };
  }
}
