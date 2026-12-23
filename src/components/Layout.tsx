import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlarmClock,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Home,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Truck,
  User,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApp } from '../contexts/AppContext';
import { useAlarm } from '../contexts/AlarmContext';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';
import { apiFetch } from '../lib/api';
import { formatMoney, formatNumber } from '../i18n/translations';
import { toDigitsOnly, toTelValue } from '../lib/digits';
import { applyProductDiscount } from '../lib/pricing';
import { computeBaseShippingFeeIrr, type PromoEvaluationResult } from '../lib/promo';
import { IRAN_PROVINCES, SHIPPING_METHODS, type ShippingQuoteResult } from '../lib/orderWorkflow';
import type { StorefrontConfigPayload } from '../lib/storefrontDefaults';
import { ProductDetailModal } from './ProductDetailModal';
import { BrandLogo } from './BrandLogo';
import { UserAvatar } from './UserAvatar';

interface CartRow {
  id: number;
  productId: number;
  variantLabel: string;
  quantity: number;
  product: {
    id: number;
    nameEn: string;
    nameFa: string;
    brand: string;
    imageUrl: string;
    priceUsd: number;
    priceIrr: number;
    discountPercent?: number;
    stock: number;
  };
}

interface SavedAddressRow {
  id: number;
  label: string;
  fullName: string;
  phone: string;
  address: string;
  province?: string;
  city: string;
  postalCode: string;
  isDefault: boolean;
}

export const AuthGateCard: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const { t, language, signIn, requestOtp, verifyOtp, showToast } = useApp();
  const [authTab, setAuthTab] = useState<'otp' | 'google'>('otp');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sandboxHint, setSandboxHint] = useState<string | null>(null);
  const [smsMode, setSmsMode] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  const handleGoogleSignIn = async () => {
    setErr(null);
    setLoading(true);
    try {
      await signIn();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Sign-in cancelled');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      const res = await requestOtp(phone);
      setOtpSent(true);
      setSmsMode(res.smsMode);
      setSandboxHint(res.sandboxCode || null);
      setResendSeconds(60);
      showToast(
        language === 'fa'
          ? res.smsMode === 'sandbox'
            ? 'کد آزمایشی تولید شد'
            : 'کد تایید به موبایل شما پیامک شد'
          : 'Verification code sent'
      );
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Failed to send code');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      await verifyOtp(phone, otpCode, displayName || undefined);
      showToast(language === 'fa' ? 'خوش آمدید!' : 'Welcome to cafebioty!');
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Invalid code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`mx-auto rounded-[28px] glass-panel ${
        compact ? 'p-6 max-w-md' : 'p-7 sm:p-9 max-w-lg my-8'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <BrandLogo size="sm" layout="inline" showWordmark />
        <span className="text-[11px] font-semibold text-[#C8537A] truncate">{t.tagline}</span>
      </div>
      <h2 className="mt-2.5 font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
        {t.auth.signInTitle}
      </h2>
      <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[var(--text-muted)]">
        {language === 'fa'
          ? 'با شماره موبایل و کد تایید (OTP) یا حساب گوگل وارد شوید.'
          : 'Sign in quickly with your mobile number & OTP code or continue with Google.'}
      </p>

      {/* Equal-size glass switcher */}
      <div className="mt-5 grid grid-cols-2 gap-2 p-1.5 rounded-full glass-sub">
        <button
          type="button"
          onClick={() => {
            setAuthTab('otp');
            setErr(null);
          }}
          className={`min-h-[40px] rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            authTab === 'otp'
              ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_18px_rgba(226,115,150,0.4)] scale-[1.02]'
              : 'text-[#C8537A] dark:text-[#F2A0BA]'
          }`}
        >
          <Phone className="w-3.5 h-3.5" />
          <span>{language === 'fa' ? 'شماره تماس + OTP' : 'Phone + OTP'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthTab('google');
            setErr(null);
          }}
          className={`min-h-[40px] rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            authTab === 'google'
              ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_18px_rgba(226,115,150,0.4)] scale-[1.02]'
              : 'text-[#C8537A] dark:text-[#F2A0BA]'
          }`}
        >
          <span>{language === 'fa' ? 'حساب گوگل' : 'Google'}</span>
        </button>
      </div>

      {err && <p className="mt-3 text-xs text-rose-600 dark:text-rose-400">{err}</p>}

      {authTab === 'otp' ? (
        !otpSent ? (
          <form onSubmit={handleRequestOtp} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold mb-1.5">
                {language === 'fa' ? 'شماره موبایل' : 'Mobile Number'}
              </label>
              <input
                type="tel"
                inputMode="tel"
                dir="ltr"
                required
                value={phone}
                onChange={(e) => setPhone(toTelValue(e.target.value))}
                placeholder="09123456789"
                className="w-full min-h-[44px] rounded-full glass-sub px-4 text-sm focus:outline-none focus:border-[#E27396]"
              />
            </div>
            <button
              type="submit"
              disabled={loading || phone.trim().length < 8}
              className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white px-6 py-2.5 text-sm font-semibold shadow-md shadow-[#E27396]/25 transition-all active:scale-[0.97] disabled:opacity-60 cursor-pointer"
            >
              {loading
                ? t.common.loading
                : language === 'fa'
                ? 'ارسال کد تایید'
                : 'Send OTP Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-5 space-y-3.5">
            {sandboxHint ? (
              <div className="rounded-2xl glass-sub border !border-[#E27396]/40 px-4 py-2.5 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">
                    {language === 'fa'
                      ? 'کلید کاوه‌نگار تنظیم نشده (کد تست داخلی):'
                      : 'KAVENEGAR_API_KEY unset (local test code):'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOtpCode(sandboxHint)}
                    className="font-mono font-bold text-sm text-[#C8537A] underline cursor-pointer"
                  >
                    {sandboxHint}
                  </button>
                </div>
              </div>
            ) : smsMode && smsMode !== 'sandbox' ? (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                {language === 'fa'
                  ? `کد ۶ رقمی به شماره ${phone} پیامک شد.`
                  : `6-digit SMS code sent to ${phone}.`}
              </p>
            ) : null}
            <div>
              <label className="block text-xs font-semibold mb-1.5">
                {language === 'fa' ? 'کد ۶ رقمی تایید' : '6-Digit Verification Code'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(toDigitsOnly(e.target.value, 6))}
                placeholder="123456"
                className="w-full min-h-[44px] rounded-full glass-sub px-4 text-center tracking-[0.35em] font-bold text-base focus:outline-none focus:border-[#E27396]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">
                {language === 'fa' ? 'نام نمایشی (اختیاری)' : 'Your Name (optional)'}
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={language === 'fa' ? 'مثلاً سارا' : 'e.g. Sara'}
                className="w-full min-h-[42px] rounded-full glass-sub px-4 text-sm focus:outline-none focus:border-[#E27396]"
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] px-1">
              <span>
                {resendSeconds > 0
                  ? language === 'fa'
                    ? `ارسال مجدد تا ${resendSeconds} ثانیه دیگر`
                    : `Resend in ${resendSeconds}s`
                  : language === 'fa'
                  ? 'کد را دریافت نکردید؟'
                  : 'Didn’t receive code?'}
              </span>
              <button
                type="button"
                disabled={loading || resendSeconds > 0}
                onClick={() => handleRequestOtp()}
                className="font-bold text-[#C8537A] dark:text-[#F2A0BA] disabled:opacity-45 cursor-pointer"
              >
                {language === 'fa' ? 'ارسال مجدد کد' : 'Resend Code'}
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setOtpSent(false);
                  setOtpCode('');
                }}
                className="min-h-[46px] px-5 rounded-full glass-sub text-xs font-semibold cursor-pointer"
              >
                {t.common.back}
              </button>
              <button
                type="submit"
                disabled={loading || otpCode.length !== 6}
                className="flex-1 min-h-[46px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white px-6 py-2.5 text-sm font-semibold shadow-md shadow-[#E27396]/25 transition-all active:scale-[0.97] disabled:opacity-60 cursor-pointer"
              >
                {loading
                  ? t.common.loading
                  : language === 'fa'
                  ? 'تایید و ورود'
                  : 'Verify & Sign In'}
              </button>
            </div>
          </form>
        )
      ) : (
        <button
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="mt-6 w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white px-6 py-2.5 text-sm font-semibold shadow-md shadow-[#E27396]/20 transition-all active:scale-[0.97] disabled:opacity-60 cursor-pointer"
        >
          {loading ? t.common.loading : t.auth.signInButton}
        </button>
      )}

      <p className="mt-4 text-xs text-[var(--text-muted)] leading-relaxed">
        {t.auth.cosmeticNotice}
      </p>
    </div>
  );
};

export const PWAInstallButton: React.FC = () => {
  const { t, language } = useApp();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOS, setShowIOS] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="inline-flex items-center gap-2 min-h-[40px] rounded-full glass-sub px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:opacity-85 active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4 text-[#D8668B]" />
        {t.common.installApp}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOS(true)}
          className="inline-flex items-center gap-2 min-h-[40px] rounded-full glass-sub px-4 py-2 text-xs font-semibold text-[var(--text-primary)] active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 text-[#D8668B]" />
          {t.common.installApp}
        </button>
        {showIOS && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-[28px] glass-panel p-6 space-y-2">
              <BrandLogo size="sm" layout="inline" shape="circle" showWordmark />
              <h3 className="font-display text-xl font-bold">
                {language === 'fa' ? 'نصب اپلیکیشن cafebioty روی آیفون' : 'Install cafebioty'}
              </h3>
              <p className="mt-2 text-sm text-[var(--text-muted)] leading-relaxed">
                {language === 'fa' ? (
                  <>
                    در مرورگر سافاری روی دکمه <strong>اشتراک‌گذاری (Share)</strong> بزنید و سپس گزینه{' '}
                    <strong>Add to Home Screen</strong> را انتخاب کنید.
                  </>
                ) : (
                  <>
                    Tap the <strong>Share</strong> icon in Safari, then select{' '}
                    <strong>Add to Home Screen</strong>.
                  </>
                )}
              </p>
              <button
                onClick={() => setShowIOS(false)}
                className="mt-5 w-full min-h-[44px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-sm font-semibold shadow-md shadow-[#E27396]/20 cursor-pointer"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

const ZarinpalGatewayModal: React.FC = () => {
  const { zarinpalSession, setZarinpalSession, language, showToast, refreshMe, setCartOpen } = useApp();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [verifying, setVerifying] = useState(false);

  if (!zarinpalSession) return null;

  const verifyPayment = async (status: 'OK' | 'NOK') => {
    setVerifying(true);
    try {
      const res = await apiFetch<{
        verified: boolean;
        refundedToWallet?: boolean;
        refId?: string;
        orderNumber?: string;
      }>('/api/payments/zarinpal/verify', {
        method: 'POST',
        body: JSON.stringify({
          authority: zarinpalSession.authority,
          status,
          kind: zarinpalSession.kind,
        }),
      });
      await refreshMe();
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });

      if (res.refundedToWallet) {
        showToast(
          language === 'fa'
            ? 'به دلیل تغییر موجودی انبار، مبلغ پرداختی خودکار به کیف پول شما بازگردانده شد.'
            : 'An item went out of stock; your payment was automatically refunded to your wallet.'
        );
        setCartOpen(false);
      } else if (res.verified) {
        const orderNum = res.orderNumber || zarinpalSession.orderNumber;
        showToast(
          language === 'fa'
            ? `پرداخت موفق زرین‌پال · کد پیگیری: ${res.refId}`
            : `Zarinpal payment verified · Ref: ${res.refId}`
        );
        setCartOpen(false);
        if (zarinpalSession.kind === 'order') {
          const qs = new URLSearchParams({
            tab: 'orders',
            payment_result: 'success',
            ...(res.refId ? { ref_id: res.refId } : {}),
            ...(orderNum ? { order_number: orderNum } : {}),
          });
          navigate(`/profile?${qs.toString()}`);
        }
      } else {
        showToast(language === 'fa' ? 'پرداخت توسط کاربر لغو شد' : 'Payment cancelled');
      }
      setZarinpalSession(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Verification error');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-md p-4">
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-md rounded-[30px] glass-panel p-6 sm:p-7 space-y-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-500">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold">
                {language === 'fa' ? 'درگاه پرداخت امن زرین‌پال' : 'Zarinpal Payment Gateway'}
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                {zarinpalSession.mode === 'demo_sandbox'
                  ? language === 'fa'
                    ? 'کلید ZARINPAL_MERCHANT_ID تنظیم نشده — تست داخلی درگاه'
                    : 'ZARINPAL_MERCHANT_ID unset — local test gateway'
                  : zarinpalSession.mode === 'sandbox'
                  ? language === 'fa'
                    ? 'سندباکس رسمی زرین‌پال'
                    : 'Zarinpal Official Sandbox'
                  : 'Zarinpal Live Gateway'}
              </p>
            </div>
          </div>
          <button
            onClick={() => verifyPayment('NOK')}
            disabled={verifying}
            className="w-8 h-8 rounded-full glass-sub flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl glass-sub p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">
              {language === 'fa' ? 'بابت:' : 'Purpose:'}
            </span>
            <span className="font-semibold">{zarinpalSession.title}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">
              {language === 'fa' ? 'مبلغ قابل پرداخت:' : 'Amount:'}
            </span>
            <span className="text-base font-extrabold tabular-nums text-[#C8537A] dark:text-[#F2A0BA]">
              {formatNumber(zarinpalSession.amountIrr, language)}{' '}
              {language === 'fa' ? 'تومان' : 'Toman'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">Authority:</span>
            <span className="font-mono text-[11px] truncate max-w-[180px]">
              {zarinpalSession.authority}
            </span>
          </div>
        </div>

        {zarinpalSession.paymentUrl ? (
          <div className="space-y-2.5">
            <a
              href={zarinpalSession.paymentUrl}
              target={typeof window !== 'undefined' && window.self !== window.top ? '_blank' : '_self'}
              rel="noreferrer"
              className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-sm font-bold flex items-center justify-center shadow-md shadow-[#E27396]/25"
            >
              {language === 'fa' ? 'انتقال به صفحه پرداخت زرین‌پال' : 'Open Zarinpal Gateway'}
            </a>
            <button
              disabled={verifying}
              onClick={() => verifyPayment('OK')}
              className="w-full min-h-[42px] rounded-full glass-sub text-xs font-bold cursor-pointer"
            >
              {verifying
                ? '...'
                : language === 'fa'
                ? 'پرداخت را تکمیل کردم (بررسی وضعیت)'
                : 'I Completed Payment (Verify)'}
            </button>
          </div>
        ) : (
          <div className="flex gap-2.5">
            <button
              disabled={verifying}
              onClick={() => verifyPayment('NOK')}
              className="flex-1 min-h-[44px] rounded-full glass-sub text-xs font-bold cursor-pointer"
            >
              {language === 'fa' ? 'انصراف' : 'Cancel'}
            </button>
            <button
              disabled={verifying}
              onClick={() => verifyPayment('OK')}
              className="flex-1 min-h-[44px] rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {verifying
                ? '...'
                : language === 'fa'
                ? 'تایید و پرداخت موفق'
                : 'Complete Payment'}
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
};

const CartDrawer: React.FC = () => {
  const {
    cartOpen,
    setCartOpen,
    isAuthenticated,
    authUid,
    dbUser,
    language,
    currency,
    t,
    showToast,
    refreshMe,
    setZarinpalSession,
    openProductModal,
  } = useApp();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [checkoutMode, setCheckoutMode] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'zarinpal' | 'wallet'>('zarinpal');
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<PromoEvaluationResult | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [saveAddress, setSaveAddress] = useState(true);
  const [shipping, setShipping] = useState({
    fullName: '',
    phone: '',
    address: '',
    province: '',
    city: '',
    postalCode: '',
  });
  const [shippingMethod, setShippingMethod] = useState<string>('pishtaz');
  const [placedOrderNumber, setPlacedOrderNumber] = useState<string | null>(null);

  const { data: items = [] } = useQuery<CartRow[]>({
    queryKey: ['cart', authUid],
    queryFn: () => apiFetch<CartRow[]>('/api/cart'),
    enabled: Boolean(isAuthenticated && cartOpen),
  });

  const { data: storefrontConfig } = useQuery<StorefrontConfigPayload>({
    queryKey: ['storefront-config'],
    queryFn: () => apiFetch<StorefrontConfigPayload>('/api/storefront-config'),
    enabled: Boolean(cartOpen),
  });

  const { data: addresses = [] } = useQuery<SavedAddressRow[]>({
    queryKey: ['addresses', authUid],
    queryFn: () => apiFetch<SavedAddressRow[]>('/api/addresses'),
    enabled: Boolean(isAuthenticated && cartOpen),
  });

  useEffect(() => {
    if (addresses.length > 0 && !shipping.fullName && !shipping.address) {
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      setShipping({
        fullName: def.fullName,
        phone: def.phone,
        address: def.address,
        province: def.province || '',
        city: def.city,
        postalCode: def.postalCode,
      });
    } else if (dbUser && !shipping.phone && dbUser.phone) {
      setShipping((prev) => ({
        ...prev,
        fullName: prev.fullName || dbUser.displayName || '',
        phone: dbUser.phone || '',
      }));
    }
  }, [addresses, dbUser, shipping.fullName, shipping.address, shipping.phone]);

  useEffect(() => {
    if (items.length === 0 && checkoutMode) {
      setCheckoutMode(false);
    }
  }, [items.length, checkoutMode]);

  const updateQty = useMutation({
    mutationFn: ({ id, quantity }: { id: number; quantity: number }) =>
      apiFetch(`/api/cart/${id}`, { method: 'PATCH', body: JSON.stringify({ quantity }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
    onError: (err: Error) => showToast(err.message),
  });

  const removeItem = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/cart/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
    onError: (err: Error) => showToast(err.message),
  });

  const validatePromoMutation = useMutation({
    mutationFn: (code: string) =>
      apiFetch<PromoEvaluationResult>('/api/orders/validate-promo', {
        method: 'POST',
        body: JSON.stringify({ code }),
      }),
    onSuccess: (res) => {
      setAppliedPromo(res);
      setPromoError(null);
      showToast(language === 'fa' ? res.labelFa : res.labelEn);
    },
    onError: (err: Error) => {
      setAppliedPromo(null);
      setPromoError(err.message);
      showToast(err.message);
    },
  });

  const safeItems = items.filter((i) => Boolean(i && i.product));
  const cartSignature = safeItems.map((i) => `${i.productId}:${i.quantity}:${i.variantLabel}`).join('|');

  useEffect(() => {
    if (!appliedPromo?.code || !cartOpen || !isAuthenticated) return;
    if (safeItems.length === 0) {
      setAppliedPromo(null);
      return;
    }
    let cancelled = false;
    apiFetch<PromoEvaluationResult>('/api/orders/validate-promo', {
      method: 'POST',
      body: JSON.stringify({ code: appliedPromo.code }),
    })
      .then((res) => {
        if (!cancelled) {
          setAppliedPromo(res);
          setPromoError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setAppliedPromo(null);
          setPromoError(err.message);
        }
      });
    return () => {
      cancelled = true;
    };
    // Re-evaluate applied promo rules whenever cart contents change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartSignature, cartOpen, isAuthenticated]);

  const placeOrder = useMutation({
    mutationFn: () =>
      apiFetch<{
        order: { orderNumber: string; totalIrr: number };
        requiresGateway: boolean;
        authority?: string;
        mode?: 'live' | 'sandbox' | 'demo_sandbox';
        paymentUrl?: string | null;
      }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          currency,
          paymentMethod,
          promoCode: appliedPromo?.code || promoCode.trim() || undefined,
          saveAddress,
          shippingMethod,
          shippingDetails: shipping,
        }),
      }),
    onSuccess: async (res) => {
      queryClient.invalidateQueries({ queryKey: ['addresses'] });
      if (res.requiresGateway && res.authority) {
        setZarinpalSession({
          kind: 'order',
          authority: res.authority,
          amountIrr: res.order.totalIrr,
          orderNumber: res.order.orderNumber,
          title:
            language === 'fa'
              ? `سفارش ${res.order.orderNumber}`
              : `Order ${res.order.orderNumber}`,
          mode: res.mode || 'demo_sandbox',
          paymentUrl: res.paymentUrl || null,
        });
        return;
      }
      setPlacedOrderNumber(res.order.orderNumber);
      setCheckoutMode(false);
      setAppliedPromo(null);
      setPromoCode('');
      setPromoError(null);
      await refreshMe();
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      showToast(
        language === 'fa'
          ? `سفارش ${res.order.orderNumber} با کیف پول پرداخت و ثبت شد`
          : `Order ${res.order.orderNumber} paid & confirmed`
      );
    },
    onError: (err: Error) => showToast(err.message),
  });

  const subtotalUsd = safeItems.reduce(
    (sum, i) =>
      sum +
      applyProductDiscount(i.product.priceUsd, i.product.priceIrr, i.product.discountPercent).finalUsd *
        i.quantity,
    0
  );
  const subtotalIrr = safeItems.reduce(
    (sum, i) =>
      sum +
      applyProductDiscount(i.product.priceUsd, i.product.priceIrr, i.product.discountPercent).finalIrr *
        i.quantity,
    0
  );
  const configuredShippingIrr = storefrontConfig?.filterConfig?.shippingFeeIrr ?? 65000;
  const freeThresholdIrr = storefrontConfig?.filterConfig?.freeShippingThresholdIrr ?? 0;

  const { data: shippingQuoteData } = useQuery<{
    selected: ShippingQuoteResult;
    quotes: ShippingQuoteResult[];
    totalWeightGrams: number;
  }>({
    queryKey: ['shipping-quote', shipping.province, shipping.city, shippingMethod, subtotalIrr, cartSignature],
    queryFn: () =>
      apiFetch('/api/shipping/quote', {
        method: 'POST',
        body: JSON.stringify({
          province: shipping.province,
          city: shipping.city,
          methodCode: shippingMethod,
          subtotalIrr,
        }),
      }),
    enabled: Boolean(cartOpen && isAuthenticated && safeItems.length > 0),
    staleTime: 10_000,
  });

  const baseShippingIrr = shippingQuoteData?.selected
    ? shippingQuoteData.selected.finalShippingIrr
    : computeBaseShippingFeeIrr(subtotalIrr, configuredShippingIrr, freeThresholdIrr);
  const discountIrr = appliedPromo?.valid ? appliedPromo.discountIrr : 0;
  const discountUsd = appliedPromo?.valid ? appliedPromo.discountUsd : 0;
  const finalShippingIrr = appliedPromo?.valid && appliedPromo.freeShipping ? 0 : baseShippingIrr;
  const freeShippingApplied =
    Boolean(appliedPromo?.valid && appliedPromo.freeShipping) ||
    Boolean(shippingQuoteData?.selected?.freeShippingApplied) ||
    (configuredShippingIrr > 0 && finalShippingIrr === 0 && subtotalIrr > 0);
  const shippingUsd = Math.round(finalShippingIrr / 680);
  const totalUsd = Math.max(0, subtotalUsd - discountUsd) + shippingUsd;
  const totalIrr = Math.max(0, subtotalIrr - discountIrr) + finalShippingIrr;
  const itemCount = items.reduce((s, r) => s + r.quantity, 0);
  const walletBalanceIrr = dbUser?.walletBalanceIrr ?? 0;
  const walletSufficient = walletBalanceIrr >= totalIrr;
  const isRtl = language === 'fa';

  return (
    <AnimatePresence>
      {cartOpen && (
        <motion.div
          key="cart-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={() => {
            setCartOpen(false);
            setPlacedOrderNumber(null);
          }}
          className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-md"
        >
          <motion.div
            key="cart-panel"
            initial={{ x: isRtl ? '-100%' : '100%' }}
            animate={{ x: 0 }}
            exit={{ x: isRtl ? '-100%' : '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full bg-white/88 dark:bg-[#060606]/94 backdrop-blur-2xl border-s border-[var(--border-hairline)] flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[#E27396]/15 flex items-center justify-center text-[#D8668B] dark:text-[#F2A0BA]">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold leading-tight">
                    {t.products.cartTitle}
                  </h2>
                  {isAuthenticated && (
                    <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {formatNumber(itemCount, language)}{' '}
                      {language === 'fa' ? 'کالا' : itemCount === 1 ? 'item' : 'items'}
                    </p>
                  )}
                </div>
              </div>
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={() => {
                  setCartOpen(false);
                  setPlacedOrderNumber(null);
                }}
                aria-label={t.common.close}
                className="w-9 h-9 flex items-center justify-center rounded-full glass-sub hover:opacity-80 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </motion.button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-3">
              {!isAuthenticated ? (
                <AuthGateCard compact />
              ) : placedOrderNumber ? (
                <motion.div
                  initial={{ scale: 0.94, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="rounded-3xl glass-panel p-7 text-center space-y-3"
                >
                  <div className="w-12 h-12 mx-auto rounded-full bg-[#E27396]/15 flex items-center justify-center text-[#D8668B] dark:text-[#F2A0BA]">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <h3 className="font-display text-2xl font-bold">
                    {language === 'fa' ? 'سفارش با موفقیت ثبت شد' : 'Order Confirmed'}
                  </h3>
                  <p className="text-sm tabular-nums text-[var(--text-muted)]">#{placedOrderNumber}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {language === 'fa'
                      ? 'تایم‌لاین پردازش، تایید پستچی و تحویل سفارش در پروفایل شما فعال شد.'
                      : 'Live processing, courier verification & delivery tracking are now active in your profile.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      setPlacedOrderNumber(null);
                      navigate('/profile?tab=orders');
                    }}
                    className="mt-2 inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-md shadow-[#E27396]/25 cursor-pointer"
                  >
                    <Truck className="w-4 h-4" />
                    {language === 'fa' ? 'مشاهده تایم‌لاین پیگیری سفارش' : 'Track Order Timeline'}
                  </button>
                </motion.div>
              ) : items.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="py-16 text-center space-y-3"
                >
                  <div className="w-14 h-14 mx-auto rounded-full glass-sub flex items-center justify-center text-[var(--text-muted)]">
                    <ShoppingBag className="w-6 h-6" />
                  </div>
                  <p className="text-sm text-[var(--text-muted)]">{t.products.emptyCart}</p>
                </motion.div>
              ) : checkoutMode ? (
                <form
                  id="beautyt-checkout-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    placeOrder.mutate();
                  }}
                  className="space-y-4"
                >
                  {addresses.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#D8668B]" />
                        {language === 'fa' ? 'انتخاب از آدرس‌های ذخیره‌شده' : 'Saved Addresses'}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {addresses.map((addr) => (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() =>
                              setShipping({
                                fullName: addr.fullName,
                                phone: addr.phone,
                                address: addr.address,
                                province: addr.province || '',
                                city: addr.city,
                                postalCode: addr.postalCode,
                              })
                            }
                            className="px-3 py-1.5 rounded-full glass-sub text-[11px] font-semibold hover:border-[#E27396]/50 cursor-pointer"
                          >
                            {addr.label} · {addr.city}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {language === 'fa' ? 'نام و نام خانوادگی' : 'Full Name'}
                    </label>
                    <input
                      required
                      value={shipping.fullName}
                      onChange={(e) => setShipping({ ...shipping, fullName: e.target.value })}
                      className="w-full rounded-2xl glass-sub px-4 py-2.5 text-sm focus:outline-none focus:border-[#E27396]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {language === 'fa' ? 'شماره تماس' : 'Phone'}
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      dir="ltr"
                      required
                      value={shipping.phone}
                      onChange={(e) => setShipping({ ...shipping, phone: toTelValue(e.target.value) })}
                      className="w-full rounded-2xl glass-sub px-4 py-2.5 text-sm focus:outline-none focus:border-[#E27396]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {language === 'fa' ? 'نشانی کامل' : 'Street Address'}
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={shipping.address}
                      onChange={(e) => setShipping({ ...shipping, address: e.target.value })}
                      className="w-full rounded-2xl glass-sub px-4 py-2.5 text-sm focus:outline-none focus:border-[#E27396]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {language === 'fa' ? 'استان مقصد' : 'Province'}
                      </label>
                      <select
                        value={shipping.province}
                        onChange={(e) => setShipping({ ...shipping, province: e.target.value })}
                        className="w-full rounded-2xl glass-sub px-3 py-2.5 text-sm focus:outline-none focus:border-[#E27396]"
                      >
                        <option value="">{language === 'fa' ? 'انتخاب استان' : 'Select province'}</option>
                        {IRAN_PROVINCES.map((prov) => (
                          <option key={prov} value={prov}>{prov}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {language === 'fa' ? 'شهر' : 'City'}
                      </label>
                      <input
                        required
                        value={shipping.city}
                        onChange={(e) => setShipping({ ...shipping, city: e.target.value })}
                        className="w-full rounded-2xl glass-sub px-4 py-2.5 text-sm focus:outline-none focus:border-[#E27396]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {language === 'fa' ? 'کد پستی' : 'Postal Code'}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      required
                      value={shipping.postalCode}
                      onChange={(e) =>
                        setShipping({ ...shipping, postalCode: toDigitsOnly(e.target.value, 20) })
                      }
                      className="w-full rounded-2xl glass-sub px-4 py-2.5 text-sm focus:outline-none focus:border-[#E27396]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {language === 'fa' ? 'روش ارسال' : 'Shipping Method'}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(shippingQuoteData?.quotes?.length
                        ? shippingQuoteData.quotes
                        : SHIPPING_METHODS.map((m) => ({
                            methodCode: m.code,
                            ruleNameFa: m.labelFa,
                            ruleNameEn: m.labelEn,
                            estimatedDaysFa: m.estimatedDaysFa,
                            estimatedDaysEn: m.estimatedDaysEn,
                            finalShippingIrr: baseShippingIrr,
                            freeShippingApplied: false,
                          }))
                      ).map((q) => (
                        <button
                          key={q.methodCode}
                          type="button"
                          onClick={() => setShippingMethod(q.methodCode)}
                          className={`p-2.5 rounded-2xl text-start text-[11px] border transition-all cursor-pointer ${
                            shippingMethod === q.methodCode
                              ? 'bg-gradient-to-r from-[#DF6B92]/15 to-[#EE8FAD]/15 !border-[#E27396]'
                              : 'glass-sub'
                          }`}
                        >
                          <p className="font-bold">{language === 'fa' ? q.ruleNameFa : q.ruleNameEn}</p>
                          <p className="text-[10px] text-[var(--text-muted)]">
                            {language === 'fa' ? q.estimatedDaysFa : q.estimatedDaysEn} ·{' '}
                            {q.freeShippingApplied || q.finalShippingIrr === 0
                              ? language === 'fa' ? 'رایگان' : 'Free'
                              : `${formatNumber(q.finalShippingIrr, language)} ${language === 'fa' ? 'ت' : 'T'}`}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveAddress}
                      onChange={(e) => setSaveAddress(e.target.checked)}
                      className="w-4 h-4 accent-[#E27396]"
                    />
                    {language === 'fa'
                      ? 'ذخیره این آدرس در پروفایل من'
                      : 'Save this address to my profile'}
                  </label>

                  {/* Payment method selector */}
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-bold">
                      {language === 'fa' ? 'روش پرداخت' : 'Payment Method'}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('zarinpal')}
                        className={`p-3 rounded-2xl text-start text-xs font-semibold border transition-all cursor-pointer ${
                          paymentMethod === 'zarinpal'
                            ? 'bg-gradient-to-r from-[#DF6B92]/15 to-[#EE8FAD]/15 !border-[#E27396] shadow-[0_0_16px_rgba(226,115,150,0.25)]'
                            : 'glass-sub'
                        }`}
                      >
                        <CreditCard className="w-4 h-4 text-[#D8668B] mb-1" />
                        <p>{language === 'fa' ? 'درگاه زرین‌پال' : 'Zarinpal Online'}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('wallet')}
                        className={`p-3 rounded-2xl text-start text-xs font-semibold border transition-all cursor-pointer ${
                          paymentMethod === 'wallet'
                            ? 'bg-gradient-to-r from-[#DF6B92]/15 to-[#EE8FAD]/15 !border-[#E27396] shadow-[0_0_16px_rgba(226,115,150,0.25)]'
                            : 'glass-sub'
                        }`}
                      >
                        <Wallet className="w-4 h-4 text-[#D8668B] mb-1" />
                        <p>{language === 'fa' ? 'کیف پول' : 'Wallet'}</p>
                        <p className="text-[10px] text-[var(--text-muted)] tabular-nums mt-0.5">
                          {formatNumber(walletBalanceIrr, language)}{' '}
                          {language === 'fa' ? 'تومان' : 'Toman'}
                        </p>
                      </button>
                    </div>
                    {paymentMethod === 'wallet' && !walletSufficient && (
                      <p className="text-[11px] text-rose-500">
                        {language === 'fa'
                          ? 'موجودی کیف پول کافی نیست. از بخش کیف پول پروفایل شارژ کنید یا زرین‌پال را انتخاب کنید.'
                          : 'Insufficient wallet balance. Charge wallet in Profile or use Zarinpal.'}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setCheckoutMode(false)}
                    className="min-h-[36px] px-4 rounded-full glass-sub text-xs font-semibold text-[#C8537A] dark:text-[#F2A0BA] cursor-pointer"
                  >
                    {t.common.back}
                  </button>
                </form>
              ) : (
                <AnimatePresence initial={false}>
                  {safeItems.map((row) => (
                    <motion.div
                      key={row.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.94 }}
                      transition={{ duration: 0.2 }}
                      className="flex items-center gap-3.5 rounded-2xl glass-panel p-3"
                    >
                      <button
                        type="button"
                        onClick={() => openProductModal(row.product.id)}
                        className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                      >
                        <img
                          src={row.product.imageUrl}
                          alt={language === 'fa' ? row.product.nameFa : row.product.nameEn}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="flex-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => openProductModal(row.product.id)}
                          className="block w-full text-start text-sm font-semibold truncate hover:text-[#B83D68] transition-colors cursor-pointer"
                        >
                          {language === 'fa' ? row.product.nameFa : row.product.nameEn}
                        </button>
                        <p className="text-xs text-[var(--text-muted)] mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>{row.variantLabel} ·</span>
                          {(() => {
                            const pricing = applyProductDiscount(
                              row.product.priceUsd,
                              row.product.priceIrr,
                              row.product.discountPercent
                            );
                            return (
                              <>
                                <span className="tabular-nums font-bold text-[#B83D68] dark:text-[#F7B3C9]">
                                  {formatMoney(pricing.finalUsd, pricing.finalIrr, currency, language)}
                                </span>
                                {pricing.hasDiscount && (
                                  <span className="tabular-nums text-[11px] line-through opacity-75">
                                    {formatMoney(pricing.originalUsd, pricing.originalIrr, currency, language)}
                                  </span>
                                )}
                              </>
                            );
                          })()}
                        </p>
                        <div className="mt-2 flex items-center gap-1.5">
                          <motion.button
                            whileTap={{ scale: 0.85 }}
                            onClick={() =>
                              row.quantity > 1
                                ? updateQty.mutate({ id: row.id, quantity: row.quantity - 1 })
                                : removeItem.mutate(row.id)
                            }
                            aria-label="Decrease"
                            className="w-7 h-7 rounded-full glass-sub flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </motion.button>
                          <span className="text-xs tabular-nums px-2 font-bold">
                            {formatNumber(row.quantity, language)}
                          </span>
                          <motion.button
                            whileTap={{ scale: 0.85 }}
                            onClick={() => updateQty.mutate({ id: row.id, quantity: row.quantity + 1 })}
                            aria-label="Increase"
                            className="w-7 h-7 rounded-full glass-sub flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </motion.button>
                          <motion.button
                            whileTap={{ scale: 0.85 }}
                            onClick={() => removeItem.mutate(row.id)}
                            aria-label="Remove"
                            className="ms-auto w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[#D8668B] hover:bg-[#E27396]/12 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </motion.button>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>

            {isAuthenticated && items.length > 0 && !placedOrderNumber && (
              <div className="border-t border-[var(--border-hairline)] p-5 space-y-3 bg-white/60 dark:bg-white/[0.03] backdrop-blur-xl">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <input
                      value={promoCode}
                      onChange={(e) => {
                        setPromoCode(e.target.value);
                        setPromoError(null);
                        if (
                          appliedPromo &&
                          e.target.value.trim().toUpperCase() !== appliedPromo.code
                        ) {
                          setAppliedPromo(null);
                        }
                      }}
                      placeholder={t.products.promoPlaceholder}
                      className="flex-1 rounded-full glass-sub px-4 py-2 text-xs focus:outline-none focus:border-[#E27396]"
                    />
                    {appliedPromo ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedPromo(null);
                          setPromoCode('');
                          setPromoError(null);
                        }}
                        className="min-h-[34px] px-3.5 rounded-full glass-sub text-[11px] font-bold text-rose-500 cursor-pointer shrink-0"
                      >
                        {language === 'fa' ? 'حذف' : 'Clear'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!promoCode.trim() || validatePromoMutation.isPending}
                        onClick={() => validatePromoMutation.mutate(promoCode.trim())}
                        className="min-h-[34px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-[11px] font-bold cursor-pointer disabled:opacity-45 shrink-0"
                      >
                        {validatePromoMutation.isPending
                          ? '...'
                          : language === 'fa'
                          ? 'اعمال کد'
                          : 'Apply'}
                      </button>
                    )}
                  </div>
                  {appliedPromo && (
                    <div className="flex flex-wrap items-center gap-1.5 px-1">
                      <span className="text-[11px] font-semibold text-emerald-600">
                        {language === 'fa' ? appliedPromo.labelFa : appliedPromo.labelEn}
                      </span>
                      {appliedPromo.freeShipping && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 text-[10px] font-bold">
                          <Truck className="w-3 h-3" />
                          {language === 'fa' ? 'ارسال رایگان' : 'Free Shipping'}
                        </span>
                      )}
                    </div>
                  )}
                  {promoError && (
                    <p className="text-[11px] font-semibold text-rose-500 px-1">{promoError}</p>
                  )}
                </div>
                <div className="space-y-1 px-1 text-xs">
                  <div className="flex items-center justify-between text-[var(--text-muted)]">
                    <span>{language === 'fa' ? 'جمع کالاها' : 'Subtotal'}</span>
                    <span className="tabular-nums font-semibold">
                      {formatMoney(subtotalUsd, subtotalIrr, currency, language)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Truck className="w-3.5 h-3.5" />
                      {language === 'fa' ? 'هزینه ارسال' : 'Shipping'}
                    </span>
                    {freeShippingApplied || finalShippingIrr === 0 ? (
                      <span className="font-bold text-emerald-600">
                        {baseShippingIrr > 0 && (
                          <span className="line-through text-[var(--text-muted)] font-normal me-1.5 tabular-nums">
                            {formatMoney(Math.round(baseShippingIrr / 680), baseShippingIrr, currency, language)}
                          </span>
                        )}
                        {language === 'fa' ? 'رایگان' : 'Free'}
                      </span>
                    ) : (
                      <span className="tabular-nums font-semibold">
                        {formatMoney(shippingUsd, finalShippingIrr, currency, language)}
                      </span>
                    )}
                  </div>
                  {discountIrr > 0 && (
                    <div className="flex items-center justify-between text-emerald-600 font-semibold">
                      <span>{language === 'fa' ? 'تخفیف کد' : 'Promo Discount'}</span>
                      <span className="tabular-nums">
                        -{formatMoney(discountUsd, discountIrr, currency, language)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-sm font-bold pt-1 border-t border-[var(--border-hairline)]">
                    <span className="text-[var(--text-primary)]">
                      {language === 'fa' ? 'مبلغ قابل پرداخت' : 'Total'}
                    </span>
                    <span className="tabular-nums text-base">
                      {formatMoney(totalUsd, totalIrr, currency, language)}
                    </span>
                  </div>
                </div>
                {checkoutMode ? (
                  <button
                    type="submit"
                    form="beautyt-checkout-form"
                    disabled={placeOrder.isPending || (paymentMethod === 'wallet' && !walletSufficient)}
                    className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-sm font-semibold shadow-md shadow-[#E27396]/20 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                  >
                    {placeOrder.isPending
                      ? t.common.loading
                      : paymentMethod === 'zarinpal'
                      ? language === 'fa'
                        ? 'پرداخت آنلاین با زرین‌پال'
                        : 'Pay with Zarinpal'
                      : language === 'fa'
                      ? 'پرداخت از کیف پول و ثبت سفارش'
                      : 'Pay from Wallet & Confirm'}
                  </button>
                ) : (
                  <button
                    onClick={() => setCheckoutMode(true)}
                    className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-sm font-semibold shadow-md shadow-[#E27396]/20 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    {t.products.checkout}
                  </button>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    t,
    language,
    setLanguage,
    isAuthenticated,
    authUid,
    dbUser,
    setCartOpen,
    toast,
  } = useApp();
  const isOnline = useOnlineStatus();
  const location = useLocation();

  const prevPathRef = React.useRef(location.pathname);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (prevPathRef.current !== location.pathname) {
      window.scrollTo(0, 0);
      prevPathRef.current = location.pathname;
    }
    if (!location.pathname.startsWith('/ai-skin')) {
      try {
        sessionStorage.setItem(
          'beautyt_last_non_ai_route',
          `${location.pathname}${location.search || ''}`
        );
      } catch {
        // ignore storage quota errors
      }
    }
  }, [location.pathname, location.search]);

  const { data: cartRows = [] } = useQuery<CartRow[]>({
    queryKey: ['cart', authUid],
    queryFn: () => apiFetch<CartRow[]>('/api/cart'),
    enabled: Boolean(isAuthenticated),
  });
  const cartCount = cartRows.reduce((s, r) => s + r.quantity, 0);

  const navItems = [
    { path: '/', label: t.nav.home, icon: Home },
    { path: '/ai-skin', label: t.nav.aiSkin, icon: Sparkles },
    { path: '/routine', label: t.nav.routine, icon: CalendarCheck2 },
    { path: '/products', label: t.nav.products, icon: Store },
    { path: '/profile', label: t.nav.profile, icon: User },
  ];

  const isActive = (p: string) =>
    p === '/' ? location.pathname === '/' : location.pathname.startsWith(p);

  return (
    <div className="relative min-h-screen w-full max-w-full overflow-x-hidden flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Lightweight CSS Radial Luminous Ambient Backdrop (Zero GPU Blur Pass) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 ambient-canvas-backdrop"
      />

      {!isOnline && (
        <div className="bg-[#231F26]/90 backdrop-blur-sm text-white px-4 py-1.5 text-xs font-medium flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>{t.common.offlineBanner}</span>
        </div>
      )}

      {/* Single Unified Top App Header */}
      <header className="sticky top-0 z-30 border-b border-black/[0.04] bg-[#FAF9FB]/92 backdrop-blur-md pt-safe">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-6">
          <Link
            to="/"
            aria-label="cafebioty"
            className="inline-flex items-center justify-center leading-none select-none whitespace-nowrap shrink-0 hover:opacity-90 active:scale-95 transition-all"
            dir="ltr"
          >
            <BrandLogo size="md" layout="inline" shape="circle" showWordmark />
          </Link>

          <nav className="hidden lg:flex items-center gap-3.5 text-sm">
            {navItems.map((item) => {
              const active = isActive(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`whitespace-nowrap shrink-0 min-w-[88px] text-center px-4 py-2 rounded-full transition-all duration-200 ${
                    active
                      ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold scale-105 shadow-[0_0_20px_rgba(226,115,150,0.45)]'
                      : 'font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'fa' : 'en')}
              className="min-h-[38px] px-3 rounded-full text-xs font-semibold glass-sub text-[var(--text-primary)] hover:opacity-85 active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              {language === 'en' ? 'فارسی' : 'EN'}
            </button>

            <motion.button
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => setCartOpen(true)}
              aria-label={t.products.cartTitle}
              className="relative w-10 h-10 flex items-center justify-center rounded-full glass-sub text-[var(--text-primary)] hover:border-[#E27396]/50 transition-colors cursor-pointer shrink-0"
            >
              <motion.span
                key={cartCount}
                initial={{ rotate: -14, scale: 0.85 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                className="flex items-center justify-center"
              >
                <ShoppingBag className="w-[18px] h-[18px]" />
              </motion.span>
              <AnimatePresence>
                {cartCount > 0 && (
                  <motion.span
                    key="cart-badge"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                    className="absolute -top-1 -end-1 min-w-[19px] h-[19px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-[10px] font-bold flex items-center justify-center px-1 tabular-nums shadow-sm shadow-[#E27396]/35"
                  >
                    {formatNumber(cartCount, language)}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            <Link
              to="/profile"
              aria-label={
                isAuthenticated
                  ? dbUser?.displayName || (language === 'fa' ? 'پروفایل کاربری' : 'My Profile')
                  : language === 'fa'
                  ? 'ورود و پروفایل'
                  : 'Profile & Sign In'
              }
              title={
                isAuthenticated
                  ? dbUser?.displayName || (language === 'fa' ? 'پروفایل من' : 'My Profile')
                  : language === 'fa'
                  ? 'ورود / پروفایل'
                  : 'Sign In / Profile'
              }
              className="inline-flex items-center justify-center shrink-0 rounded-full hover:opacity-90 active:scale-95 transition-all"
            >
              <UserAvatar
                avatarUrl={isAuthenticated ? dbUser?.avatarUrl : null}
                settings={isAuthenticated ? dbUser?.avatarSettings : null}
                alt={dbUser?.displayName || 'cafebioty member'}
                size="md"
              />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-3 sm:pt-4 lg:pt-5 pb-28 lg:pb-12 overflow-x-hidden">
        {children}
      </main>

      {/* Equal-Sized Circular Icon-Only Tabs with Instant CSS Transition & Luminous Glow */}
      <nav
        aria-label="Primary Mobile Navigation"
        className="lg:hidden fixed bottom-4 inset-x-0 z-40 pointer-events-none flex justify-center pb-safe"
      >
        <div className="pointer-events-auto flex items-center justify-center gap-3.5 px-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-label={item.label}
                title={item.label}
                className="relative flex items-center justify-center select-none active:scale-90 transition-transform duration-100"
              >
                <div
                  className={`relative w-[52px] h-[52px] flex items-center justify-center rounded-full transition-transform duration-150 ease-out transform-gpu ${
                    active
                      ? '-translate-y-1 scale-[1.12] bg-gradient-to-br from-[#DF6B92] to-[#EE8FAD] text-white border border-white/70 shadow-[0_0_24px_rgba(226,115,150,0.55),0_8px_22px_rgba(226,115,150,0.35),inset_0_1px_1px_rgba(255,255,255,0.65)]'
                      : 'bg-white/88 backdrop-blur-sm text-[#D45D83] border border-black/[0.08] shadow-[0_8px_20px_rgba(24,18,26,0.06),inset_0_1px_1px_rgba(255,255,255,0.9)]'
                  }`}
                >
                  <Icon className="w-[21px] h-[21px] stroke-[2]" />
                </div>
              </Link>
            );
          })}
        </div>
      </nav>

      <CartDrawer />
      <ZarinpalGatewayModal />
      <ActiveRoutineAlarmModal />
      <ProductDetailModal />

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-24 lg:bottom-6 end-4 z-50 rounded-full glass-panel px-5 py-2.5 text-xs font-semibold shadow-xl max-w-xs"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const ActiveRoutineAlarmModal: React.FC = () => {
  const { language } = useApp();
  const { activeAlert, dismissActiveAlert, snoozeAlarm } = useAlarm();

  if (!activeAlert) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-lg rounded-[30px] glass-panel border !border-[#E27396]/45 p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#DF6B92] to-[#EE8FAD] text-white flex items-center justify-center shadow-[0_0_24px_rgba(226,115,150,0.5)] shrink-0">
              <AlarmClock className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] tabular-nums">
                {language === 'fa' ? `آلارم روتین · ساعت ${activeAlert.timeOfDay}` : `Routine Alarm · ${activeAlert.timeOfDay}`}
              </p>
              <h3 className="font-display text-xl font-extrabold">
                {language === 'fa' ? activeAlert.titleFa : activeAlert.titleEn}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissActiveAlert}
            aria-label={language === 'fa' ? 'بستن' : 'Close'}
            className="w-10 h-10 rounded-full glass-sub flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 max-h-[260px] overflow-y-auto pe-1">
          <p className="text-xs font-bold text-[var(--text-muted)]">
            {language === 'fa' ? 'مراحل انجام مراقبت در این نوبت:' : 'Steps to follow now:'}
          </p>
          {activeAlert.instructions.map((step, idx) => (
            <div
              key={`${step.id}-${idx}`}
              className="rounded-2xl glass-sub border border-white/60 dark:border-white/12 p-3 text-xs space-y-1"
            >
              <div className="flex items-center justify-between gap-2 font-bold">
                <span>
                  {formatNumber(idx + 1, language)}.{' '}
                  {language === 'fa' ? step.productNameFa : step.productNameEn}
                </span>
                {step.waitingSeconds > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#C8537A] dark:text-[#F2A0BA] tabular-nums">
                    <Clock className="w-3 h-3" />
                    {formatNumber(step.waitingSeconds, language)}s
                  </span>
                )}
              </div>
              <p className="text-[var(--text-muted)] leading-relaxed">
                {language === 'fa' ? step.actionFa : step.actionEn}
              </p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <Link
            to="/routine"
            onClick={dismissActiveAlert}
            className="flex-1 min-h-[44px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold inline-flex items-center justify-center shadow-md shadow-[#E27396]/25 whitespace-nowrap"
          >
            {language === 'fa' ? 'ثبت انجام در روتین' : 'Open Routine & Log'}
          </Link>
          <button
            type="button"
            onClick={() => snoozeAlarm(10)}
            className="min-h-[44px] px-4 rounded-full glass-sub text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            {language === 'fa' ? 'تعویق ۱۰ دقیقه' : 'Snooze 10m'}
          </button>
          <button
            type="button"
            onClick={dismissActiveAlert}
            className="min-h-[44px] px-4 rounded-full glass-sub text-xs font-bold text-[var(--text-muted)] cursor-pointer whitespace-nowrap"
          >
            {language === 'fa' ? 'خاموش' : 'Dismiss'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
