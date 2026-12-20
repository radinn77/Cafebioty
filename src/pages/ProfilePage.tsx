import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  AlarmClock,
  ArrowUpRight,
  Bell,
  BellOff,
  CalendarCheck2,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  LogOut,
  MapPin,
  Minus,
  Package,
  Play,
  Plus,
  Settings,
  Shield,
  ShoppingBag,
  Sliders,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { RoutineAlarmPeriod, useAlarm } from '../contexts/AlarmContext';
import { apiFetch } from '../lib/api';
import { formatDateLocalized, formatMoney, formatNumber } from '../i18n/translations';
import { parseEnglishInt, toDigitsOnly, toTelValue } from '../lib/digits';
import { applyProductDiscount } from '../lib/pricing';
import { AuthGateCard, PWAInstallButton } from '../components/Layout';
import { OrderShippingDetailsMeta, OrderTrackingTimeline } from '../components/OrderTrackingTimeline';
import { UserAvatar } from '../components/UserAvatar';
import { ProfileAvatarModal } from '../components/ProfileAvatarModal';
import { formatBytesCompact } from '../lib/imageCompression';

const AdminConsole = lazy(() => import('./AdminPage').then((m) => ({ default: m.AdminConsole })));

interface OrderRecord {
  id: number;
  orderNumber: string;
  totalUsd: number;
  totalIrr: number;
  discountIrr?: number;
  shippingFeeIrr?: number;
  promoCode?: string | null;
  freeShippingApplied?: boolean;
  currency: string;
  paymentMethod: string;
  paymentStatus: string;
  zarinpalAuthority?: string | null;
  zarinpalRefId?: string | null;
  status: string;
  shippingDetails?: OrderShippingDetailsMeta | null;
  createdAt: string;
  items: Array<{ productId?: number; nameEn: string; nameFa: string; quantity: number }>;
}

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
  };
}

interface ActiveRoutineSummary {
  routine: { id: number; titleEn: string; titleFa: string; tier: string } | null;
  steps: Array<{
    id: number;
    period: string;
    scheduledTime: string;
    product: { id: number; nameEn: string; nameFa: string; imageUrl: string };
  }>;
  stats: { todayPercent: number; weekCompleted: number; monthCompleted: number };
}

interface SavedAddressRow {
  id: number;
  label: string;
  fullName: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  isDefault: boolean;
}

interface WalletResponse {
  balanceUsd: number;
  balanceIrr: number;
  transactions: Array<{
    id: number;
    type: string;
    amountIrr: number;
    status: string;
    refId?: string | null;
    descriptionEn: string;
    descriptionFa: string;
    createdAt: string;
  }>;
}

type ProfileTab = 'overview' | 'cart' | 'orders' | 'wallet' | 'settings' | 'admin';

export const ProfilePage: React.FC = () => {
  const {
    isAuthenticated,
    authUid,
    dbUser,
    skinProfile,
    t,
    language,
    setLanguage,
    currency,
    setCurrency,
    logout,
    refreshMe,
    setCartOpen,
    setZarinpalSession,
    showToast,
    openProductModal,
  } = useApp();

  const {
    alarmEnabled,
    soundEnabled,
    enabledPeriods,
    notifPermission,
    runtimePlatform,
    toggleAlarmEnabled,
    toggleSoundEnabled,
    togglePeriodAlarm,
    enableNotifications,
    triggerTestAlarm,
  } = useAlarm();

  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const handledPaymentKeysRef = useRef<Set<string>>(new Set());

  const [highlightedOrderNum, setHighlightedOrderNum] = useState<string | null>(null);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  const paramTab = searchParams.get('tab') as ProfileTab | null;
  const activeTab: ProfileTab =
    paramTab && ['overview', 'cart', 'orders', 'wallet', 'settings', 'admin'].includes(paramTab)
      ? paramTab
      : 'overview';

  // Zarinpal callback handler (handles both server callback redirects & direct query verify)
  useEffect(() => {
    const paymentResult = searchParams.get('payment_result');
    const refIdParam = searchParams.get('ref_id');
    const orderNumParam = searchParams.get('order_number');
    const paymentMsgParam = searchParams.get('payment_msg');
    const tabParam = searchParams.get('tab');

    if (paymentResult) {
      const refundedParam = searchParams.get('refunded') === '1';
      const resultKey = `result:${paymentResult}:${refIdParam || ''}:${orderNumParam || ''}:${refundedParam}`;
      if (handledPaymentKeysRef.current.has(resultKey)) return;
      handledPaymentKeysRef.current.add(resultKey);

      refreshMe(true).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });

      if (paymentResult === 'refunded' || refundedParam) {
        showToast(
          language === 'fa'
            ? `به دلیل اتمام موجودی کالا، مبلغ سفارش${orderNumParam ? ` (${orderNumParam})` : ''} خودکار به کیف پول شما واریز شد.`
            : `An item went out of stock; your payment was automatically refunded to your wallet.`
        );
        setSearchParams({ tab: 'wallet' }, { replace: true });
        return;
      }
      if (paymentResult === 'success') {
        if (orderNumParam) setHighlightedOrderNum(orderNumParam);
        showToast(
          language === 'fa'
            ? `پرداخت با موفقیت تایید شد${orderNumParam ? ` (${orderNumParam})` : ''}${refIdParam ? ` · کد پیگیری: ${refIdParam}` : ''}`
            : `Payment verified${refIdParam ? ` · Ref: ${refIdParam}` : ''}`
        );
      } else if (paymentResult === 'error') {
        showToast(paymentMsgParam || (language === 'fa' ? 'خطا در تایید پرداخت' : 'Payment verification error'));
      } else {
        showToast(language === 'fa' ? 'پرداخت تکمیل نشد یا لغو شد' : 'Payment was cancelled or failed');
      }
      setSearchParams({ tab: tabParam === 'wallet' ? 'wallet' : 'orders' }, { replace: true });
      return;
    }

    const authority = searchParams.get('Authority');
    const zpStatus = searchParams.get('Status');
    const zpKind = (searchParams.get('zp_kind') as 'order' | 'wallet') || 'order';
    if (authority && zpStatus && isAuthenticated) {
      const authKey = `verify:${authority}:${zpStatus}`;
      if (handledPaymentKeysRef.current.has(authKey)) return;
      handledPaymentKeysRef.current.add(authKey);

      apiFetch<{ verified: boolean; refundedToWallet?: boolean; refId?: string; orderNumber?: string }>('/api/payments/zarinpal/verify', {
        method: 'POST',
        body: JSON.stringify({
          authority,
          status: zpStatus === 'OK' ? 'OK' : 'NOK',
          kind: zpKind,
        }),
      })
        .then(async (res) => {
          await refreshMe(true);
          queryClient.invalidateQueries({ queryKey: ['orders'] });
          queryClient.invalidateQueries({ queryKey: ['wallet'] });
          queryClient.invalidateQueries({ queryKey: ['cart'] });
          queryClient.invalidateQueries({ queryKey: ['products'] });
          if (res.refundedToWallet) {
            showToast(
              language === 'fa'
                ? 'به دلیل تغییر موجودی انبار، مبلغ پرداختی خودکار به کیف پول شما بازگردانده شد.'
                : 'An item went out of stock; payment was refunded to your wallet.'
            );
            setSearchParams({ tab: 'wallet' }, { replace: true });
            return;
          }
          if (res.verified && res.orderNumber) {
            setHighlightedOrderNum(res.orderNumber);
          }
          showToast(
            res.verified
              ? language === 'fa'
                ? `پرداخت تایید شد · کد پیگیری: ${res.refId}`
                : `Payment verified · Ref: ${res.refId}`
              : language === 'fa'
              ? 'پرداخت تایید نشد'
              : 'Payment was not completed'
          );
          setSearchParams({ tab: zpKind === 'wallet' ? 'wallet' : 'orders' }, { replace: true });
        })
        .catch((err: unknown) => {
          showToast(err instanceof Error ? err.message : language === 'fa' ? 'خطا در تایید پرداخت' : 'Payment verification failed');
          setSearchParams({ tab: zpKind === 'wallet' ? 'wallet' : 'orders' }, { replace: true });
        });
    }
  }, [searchParams, isAuthenticated, language, queryClient, refreshMe, setSearchParams, showToast]);

  const { data: orders = [] } = useQuery<OrderRecord[]>({
    queryKey: ['orders', authUid],
    queryFn: () => apiFetch<OrderRecord[]>('/api/orders'),
    enabled: Boolean(isAuthenticated),
    refetchInterval: activeTab === 'orders' ? 20_000 : false,
  });

  const { data: cartRows = [] } = useQuery<CartRow[]>({
    queryKey: ['cart', authUid],
    queryFn: () => apiFetch<CartRow[]>('/api/cart'),
    enabled: Boolean(isAuthenticated),
  });

  const { data: activeRoutine } = useQuery<ActiveRoutineSummary>({
    queryKey: ['active-routine', authUid],
    queryFn: () => apiFetch<ActiveRoutineSummary>('/api/routines/active'),
    enabled: Boolean(isAuthenticated),
  });

  const { data: addresses = [] } = useQuery<SavedAddressRow[]>({
    queryKey: ['addresses', authUid],
    queryFn: () => apiFetch<SavedAddressRow[]>('/api/addresses'),
    enabled: Boolean(isAuthenticated),
  });

  const { data: wallet } = useQuery<WalletResponse>({
    queryKey: ['wallet', authUid],
    queryFn: () => apiFetch<WalletResponse>('/api/wallet'),
    enabled: Boolean(isAuthenticated),
  });

  const { data: reminders = [] } = useQuery<
    Array<{ id: number; category: string; titleEn: string; titleFa: string; timeOfDay: string; enabled: boolean }>
  >({
    queryKey: ['reminders', authUid],
    queryFn: () => apiFetch('/api/reminders'),
    enabled: Boolean(isAuthenticated),
  });

  const toggleReminderEnabled = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      apiFetch(`/api/reminders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reminders'] });
    },
    onError: (err: Error) => showToast(err.message),
  });

  // Wallet top-up state
  const [topupAmount, setTopupAmount] = useState(250000);
  const [showAllWalletTx, setShowAllWalletTx] = useState(false);

  // Saved address form state
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [editingAddrId, setEditingAddrId] = useState<number | null>(null);
  const [addrForm, setAddrForm] = useState({
    label: language === 'fa' ? 'منزل' : 'Home',
    fullName: '',
    phone: '',
    address: '',
    city: '',
    postalCode: '',
    isDefault: true,
  });

  // Profile name edit state
  const [displayNameDraft, setDisplayNameDraft] = useState('');
  useEffect(() => {
    if (dbUser?.displayName) setDisplayNameDraft(dbUser.displayName);
  }, [dbUser?.displayName]);

  const updateCartQty = useMutation({
    mutationFn: ({ id, quantity }: { id: number; quantity: number }) =>
      apiFetch(`/api/cart/${id}`, { method: 'PATCH', body: JSON.stringify({ quantity }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
    onError: (err: Error) => showToast(err.message),
  });

  const removeCartItem = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/cart/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
    onError: (err: Error) => showToast(err.message),
  });

  const startWalletTopup = useMutation({
    mutationFn: (amountIrr: number) =>
      apiFetch<{
        authority: string;
        mode: 'live' | 'sandbox' | 'demo_sandbox';
        paymentUrl: string | null;
        amountIrr: number;
      }>('/api/wallet/topup', {
        method: 'POST',
        body: JSON.stringify({ amountIrr }),
      }),
    onSuccess: (res) => {
      setZarinpalSession({
        kind: 'wallet',
        authority: res.authority,
        amountIrr: res.amountIrr,
        title: language === 'fa' ? 'شارژ کیف پول Cafe Beauty' : 'Cafe Beauty Wallet Top-Up',
        mode: res.mode,
        paymentUrl: res.paymentUrl,
      });
    },
    onError: (err: Error) => showToast(err.message),
  });

  const retryOrderPayment = useMutation({
    mutationFn: (orderId: number) =>
      apiFetch<{
        orderId: number;
        orderNumber: string;
        amountIrr: number;
        authority: string;
        mode: 'live' | 'sandbox' | 'demo_sandbox';
        paymentUrl: string | null;
      }>(`/api/orders/${orderId}/retry-payment`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      setZarinpalSession({
        kind: 'order',
        authority: res.authority,
        amountIrr: res.amountIrr,
        orderNumber: res.orderNumber,
        title:
          language === 'fa'
            ? `پرداخت سفارش ${res.orderNumber}`
            : `Pay Order ${res.orderNumber}`,
        mode: res.mode,
        paymentUrl: res.paymentUrl,
      });
    },
    onError: (err: Error) => showToast(err.message),
  });

  const addAddress = useMutation({
    mutationFn: () =>
      apiFetch('/api/addresses', {
        method: 'POST',
        body: JSON.stringify(addrForm),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses'] });
      setShowAddrForm(false);
      setAddrForm({
        label: language === 'fa' ? 'منزل' : 'Home',
        fullName: '',
        phone: '',
        address: '',
        city: '',
        postalCode: '',
        isDefault: false,
      });
      showToast(language === 'fa' ? 'آدرس ذخیره شد' : 'Address saved');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const updateAddress = useMutation({
    mutationFn: () =>
      apiFetch(`/api/addresses/${editingAddrId}`, {
        method: 'PATCH',
        body: JSON.stringify(addrForm),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses'] });
      setShowAddrForm(false);
      setEditingAddrId(null);
      setAddrForm({
        label: language === 'fa' ? 'منزل' : 'Home',
        fullName: '',
        phone: '',
        address: '',
        city: '',
        postalCode: '',
        isDefault: false,
      });
      showToast(language === 'fa' ? 'آدرس ویرایش شد' : 'Address updated');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const setDefaultAddress = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/addresses/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isDefault: true }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['addresses'] }),
    onError: (err: Error) => showToast(err.message),
  });

  const deleteAddress = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/addresses/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['addresses'] }),
    onError: (err: Error) => showToast(err.message),
  });

  const updateProfileName = useMutation({
    mutationFn: () =>
      apiFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({ displayName: displayNameDraft }),
      }),
    onSuccess: async () => {
      await refreshMe();
      showToast(language === 'fa' ? 'نام پروفایل ذخیره شد' : 'Profile name updated');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const updateRetention = useMutation({
    mutationFn: (days: number) =>
      apiFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({ privacyRetentionDays: days }),
      }),
    onSuccess: async () => {
      await refreshMe();
      showToast(language === 'fa' ? 'تنظیمات حریم خصوصی ذخیره شد' : 'Privacy retention updated');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteAssessments = useMutation({
    mutationFn: () => apiFetch('/api/assessments', { method: 'DELETE' }),
    onSuccess: () =>
      showToast(language === 'fa' ? 'تمام سوابق ارزیابی حذف شدند' : 'All assessment records deleted'),
    onError: (err: Error) => showToast(err.message),
  });

  const deleteAccount = useMutation({
    mutationFn: () => apiFetch('/api/me', { method: 'DELETE' }),
    onSuccess: async () => {
      await logout();
      showToast(language === 'fa' ? 'حساب کاربری حذف شد' : 'Account deleted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const handleExport = async () => {
    try {
      const data = await apiFetch('/api/me/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `beautyt-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Export failed');
    }
  };

  if (!isAuthenticated) return <AuthGateCard />;

  const walletIrr = wallet?.balanceIrr ?? dbUser?.walletBalanceIrr ?? 0;
  const safeCartRows = cartRows.filter((r) => Boolean(r && r.product));
  const cartCount = cartRows.reduce((s, r) => s + r.quantity, 0);
  const cartTotalUsd = safeCartRows.reduce(
    (s, r) =>
      s +
      applyProductDiscount(r.product.priceUsd, r.product.priceIrr, r.product.discountPercent).finalUsd *
        r.quantity,
    0
  );
  const cartTotalIrr = safeCartRows.reduce(
    (s, r) =>
      s +
      applyProductDiscount(r.product.priceUsd, r.product.priceIrr, r.product.discountPercent).finalIrr *
        r.quantity,
    0
  );

  const tabs: Array<{ id: ProfileTab; labelEn: string; labelFa: string; icon: React.ElementType }> = [
    { id: 'overview', labelEn: 'Overview', labelFa: 'خلاصه و روتین', icon: Sparkles },
    { id: 'cart', labelEn: 'Cart', labelFa: 'سبد خرید', icon: ShoppingBag },
    { id: 'orders', labelEn: 'Orders', labelFa: 'سفارش‌ها', icon: Package },
    { id: 'wallet', labelEn: 'Wallet & Address', labelFa: 'کیف پول و آدرس', icon: Wallet },
    { id: 'settings', labelEn: 'Settings', labelFa: 'تنظیمات', icon: Settings },
    { id: 'admin', labelEn: 'Admin', labelFa: 'مدیریت', icon: Shield },
  ];

  const selectTab = (id: ProfileTab) => {
    setSearchParams({ tab: id });
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* Clean K-Beauty Glass Profile Header */}
      <section className="rounded-3xl glass-panel p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <UserAvatar
            avatarUrl={dbUser?.avatarUrl}
            settings={dbUser?.avatarSettings}
            alt={dbUser?.displayName || 'Cafe Beauty Member'}
            size="xl"
            editable
            editLabel={language === 'fa' ? 'انتخاب یا ویرایش عکس پروفایل' : 'Edit profile photo'}
            onClick={() => setAvatarModalOpen(true)}
          />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
              {dbUser?.displayName || (language === 'fa' ? 'کاربر Cafe Beauty' : 'Cafe Beauty Member')}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              <p className="text-xs sm:text-sm text-[var(--text-muted)]" dir="ltr">
                {dbUser?.phone || dbUser?.email}
              </p>
              <button
                type="button"
                onClick={() => setAvatarModalOpen(true)}
                className="text-[11px] font-bold text-[#C8537A] hover:underline cursor-pointer"
              >
                {dbUser?.avatarUrl
                  ? language === 'fa'
                    ? 'ویرایش عکس پروفایل'
                    : 'Edit Photo'
                  : language === 'fa'
                  ? 'انتخاب عکس پروفایل'
                  : 'Add Profile Photo'}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => selectTab('wallet')}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-full glass-sub text-xs font-bold cursor-pointer hover:border-[#E27396]/45 transition-all"
          >
            <Wallet className="w-4 h-4 text-[#D8668B] dark:text-[#F2A0BA]" />
            <span className="tabular-nums">
              {formatNumber(walletIrr, language)} {language === 'fa' ? 'تومان' : 'Toman'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('admin')}
            className={`inline-flex items-center gap-2 min-h-[42px] px-5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              activeTab === 'admin'
                ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm shadow-[#E27396]/25'
                : 'glass-sub text-[#C8537A] dark:text-[#F2A0BA] hover:border-[#E27396]/45'
            }`}
          >
            <Shield className="w-4 h-4" />
            {t.profile.adminPortal}
          </button>

          <button
            onClick={() => selectTab('settings')}
            aria-label={language === 'fa' ? 'تنظیمات' : 'Settings'}
            className="w-10 h-10 rounded-full glass-sub flex items-center justify-center cursor-pointer hover:border-[#E27396]/45"
          >
            <Settings className="w-4 h-4 text-[#D8668B] dark:text-[#F2A0BA]" />
          </button>
        </div>
      </section>

      {/* Equal-Size Glowing Profile Tabs */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 p-1.5 rounded-[24px] sm:rounded-full glass-sub">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <motion.button
              key={item.id}
              whileTap={{ scale: 0.94 }}
              animate={{ scale: active ? 1.03 : 1 }}
              transition={{ type: 'spring', stiffness: 450, damping: 25 }}
              onClick={() => selectTab(item.id)}
              className={`min-h-[42px] px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_20px_rgba(226,115,150,0.48)]'
                  : 'text-[#C8537A] dark:text-[#F2A0BA] hover:bg-[#E27396]/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{language === 'fa' ? item.labelFa : item.labelEn}</span>
            </motion.button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW + ACTIVE ROUTINES */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Quick Stats Row */}
          <div className="grid grid-cols-3 gap-3">
            <button
              onClick={() => selectTab('cart')}
              className="rounded-3xl glass-panel p-4 text-start hover:border-[#E27396]/40 transition-all cursor-pointer"
            >
              <p className="text-xs text-[var(--text-muted)]">
                {language === 'fa' ? 'سبد خرید' : 'In Cart'}
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">
                {formatNumber(cartCount, language)}
              </p>
            </button>
            <button
              onClick={() => selectTab('orders')}
              className="rounded-3xl glass-panel p-4 text-start hover:border-[#E27396]/40 transition-all cursor-pointer"
            >
              <p className="text-xs text-[var(--text-muted)]">
                {language === 'fa' ? 'سفارش‌ها' : 'Orders'}
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">
                {formatNumber(orders.length, language)}
              </p>
            </button>
            <Link
              to="/routine"
              className="rounded-3xl glass-panel p-4 text-start hover:border-[#E27396]/40 transition-all"
            >
              <p className="text-xs text-[var(--text-muted)]">
                {language === 'fa' ? 'پیشرفت امروز' : 'Today'}
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#C8537A] dark:text-[#F2A0BA]">
                {formatNumber(activeRoutine?.stats?.todayPercent ?? 0, language)}%
              </p>
            </Link>
          </div>

          {/* Active Routine Card */}
          <div className="rounded-[28px] glass-panel border !border-[#E27396]/35 dark:!border-[#E88AA8]/25 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CalendarCheck2 className="w-5 h-5 text-[#D8668B] dark:text-[#F2A0BA]" />
                <h2 className="font-display text-xl font-bold">
                  {language === 'fa' ? 'روتین فعال من' : 'My Active Routine'}
                </h2>
              </div>
              <Link
                to="/routine"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-sm shadow-[#E27396]/25"
              >
                <span>{language === 'fa' ? 'مشاهده روتین' : 'Open Routine'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {activeRoutine?.routine ? (
              <div className="space-y-3">
                <p className="text-sm font-semibold">
                  {language === 'fa' ? activeRoutine.routine.titleFa : activeRoutine.routine.titleEn}
                </p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeRoutine.steps.slice(0, 6).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => openProductModal(s.product.id)}
                      className="rounded-2xl glass-sub p-3 flex items-center gap-3 text-start hover:border-[#E27396]/45 transition-all cursor-pointer"
                    >
                      <img
                        src={s.product.imageUrl}
                        alt={s.product.nameEn}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-2xl object-cover object-center shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA]">
                          {s.period === 'morning'
                            ? language === 'fa'
                              ? 'صبح'
                              : 'Morning'
                            : s.period === 'evening'
                            ? language === 'fa'
                              ? 'شب'
                              : 'Evening'
                            : language === 'fa'
                            ? 'هفتگی'
                            : 'Weekly'}{' '}
                          · {s.scheduledTime}
                        </p>
                        <p className="text-xs font-semibold truncate">
                          {language === 'fa' ? s.product.nameFa : s.product.nameEn}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl glass-sub p-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                  {language === 'fa'
                    ? 'هنوز روتین فعالی ندارید. با مشاور هوشمند روتین اختصاصی بسازید.'
                    : 'No active routine yet. Start an AI consultation to build one.'}
                </p>
                <Link
                  to="/ai-skin"
                  className="min-h-[38px] px-4 rounded-full glass-panel text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] flex items-center"
                >
                  {t.home.startConsultation}
                </Link>
              </div>
            )}
          </div>

          {/* Skin Snapshot */}
          {skinProfile && (
            <div className="rounded-3xl glass-panel p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold">{t.home.skinSummary}</h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                  {(() => {
                    const skinFa: Record<string, string> = {
                      dry: 'پوست خشک',
                      oily: 'پوست چرب',
                      combination: 'پوست مختلط',
                      normal: 'پوست نرمال',
                      sensitive: 'پوست حساس',
                    };
                    const sensFa: Record<string, string> = {
                      low: 'حساسیت کم',
                      moderate: 'حساسیت متوسط',
                      high: 'حساسیت زیاد',
                    };
                    const tierFa: Record<string, string> = {
                      essential: 'روتین پایه',
                      balanced: 'روتین متعادل',
                      comprehensive: 'روتین تخصصی کامل',
                    };
                    if (language === 'fa') {
                      return `${skinFa[skinProfile.skinType] || skinProfile.skinType} · ${
                        sensFa[skinProfile.sensitivityLevel] || skinProfile.sensitivityLevel
                      } · ${tierFa[skinProfile.routineTier] || skinProfile.routineTier}`;
                    }
                    return `${skinProfile.skinType} · ${skinProfile.sensitivityLevel} · ${skinProfile.routineTier}`;
                  })()}
                </p>
              </div>
              <Link
                to="/ai-skin"
                className="min-h-[38px] px-4 rounded-full glass-sub text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] flex items-center"
              >
                {language === 'fa' ? 'به‌روزرسانی پروفایل پوستی' : 'Update Skin Profile'}
              </Link>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CART INSIDE PROFILE */}
      {activeTab === 'cart' && (
        <div className="rounded-3xl glass-panel p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold">{t.products.cartTitle}</h2>
            {cartRows.length > 0 && (
              <button
                onClick={() => setCartOpen(true)}
                className="min-h-[42px] px-6 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-md shadow-[#E27396]/25 cursor-pointer"
              >
                {language === 'fa' ? 'ادامه و پرداخت سفارش' : 'Checkout & Pay'}
              </button>
            )}
          </div>

          {cartRows.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <ShoppingBag className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
              <p className="text-sm text-[var(--text-muted)]">{t.products.emptyCart}</p>
              <Link
                to="/products"
                className="inline-flex min-h-[40px] px-5 rounded-full glass-sub text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA] items-center"
              >
                {t.home.browseProducts}
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {safeCartRows.map((row) => (
                <div
                  key={row.id}
                  className="rounded-2xl glass-sub p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => openProductModal(row.product.id)}
                      className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 cursor-pointer"
                    >
                      <img
                        src={row.product.imageUrl}
                        alt={row.product.nameEn}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openProductModal(row.product.id)}
                        className="block w-full text-start text-sm font-bold truncate hover:text-[#B83D68] transition-colors cursor-pointer"
                      >
                        {language === 'fa' ? row.product.nameFa : row.product.nameEn}
                      </button>
                      {(() => {
                        const pricing = applyProductDiscount(
                          row.product.priceUsd,
                          row.product.priceIrr,
                          row.product.discountPercent
                        );
                        return (
                          <p className="text-xs text-[var(--text-muted)] tabular-nums flex items-center gap-1.5">
                            <span className="font-bold text-[#B83D68] dark:text-[#F7B3C9]">
                              {formatMoney(pricing.finalUsd, pricing.finalIrr, currency, language)}
                            </span>
                            {pricing.hasDiscount && (
                              <span className="text-[11px] line-through opacity-75">
                                {formatMoney(pricing.originalUsd, pricing.originalIrr, currency, language)}
                              </span>
                            )}
                          </p>
                        );
                      })()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() =>
                        row.quantity > 1
                          ? updateCartQty.mutate({ id: row.id, quantity: row.quantity - 1 })
                          : removeCartItem.mutate(row.id)
                      }
                      className="w-8 h-8 rounded-full glass-panel flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-bold tabular-nums px-1.5">
                      {formatNumber(row.quantity, language)}
                    </span>
                    <button
                      onClick={() => updateCartQty.mutate({ id: row.id, quantity: row.quantity + 1 })}
                      className="w-8 h-8 rounded-full glass-panel flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => removeCartItem.mutate(row.id)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between">
                <span className="text-sm font-semibold text-[var(--text-muted)]">
                  {language === 'fa' ? 'جمع سبد خرید:' : 'Cart Total:'}
                </span>
                <span className="text-lg font-extrabold tabular-nums">
                  {formatMoney(cartTotalUsd, cartTotalIrr, currency, language)}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PREVIOUS ORDERS */}
      {activeTab === 'orders' && (
        <div className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-xl font-bold">{t.profile.ordersTitle}</h2>
          {orders.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-6 text-center">
              {language === 'fa' ? 'هنوز خریدی ثبت نشده است.' : 'No previous orders yet.'}
            </p>
          ) : (
            <div className="space-y-3">
              {orders.map((ord) => {
                const isPaid = ord.paymentStatus === 'paid';
                const canRetryPay = !isPaid && ord.paymentMethod !== 'wallet' && ord.status !== 'cancelled';
                return (
                  <div key={ord.id} className="rounded-3xl glass-sub p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#E27396]/15 flex items-center justify-center text-[#D8668B]">
                          <Package className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold tabular-nums">{ord.orderNumber}</p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {formatDateLocalized(ord.createdAt, language)} ·{' '}
                            {ord.paymentMethod === 'wallet'
                              ? language === 'fa'
                                ? 'کیف پول'
                                : 'Wallet'
                              : language === 'fa'
                              ? 'زرین‌پال'
                              : 'Zarinpal'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                            isPaid
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {isPaid
                            ? language === 'fa'
                              ? 'پرداخت‌شده'
                              : 'Paid'
                            : ord.paymentStatus === 'failed'
                            ? language === 'fa'
                              ? 'ناموفق'
                              : 'Failed'
                            : language === 'fa'
                            ? 'در انتظار پرداخت'
                            : 'Awaiting Payment'}
                        </span>
                        <span className="text-sm font-extrabold tabular-nums">
                          {formatMoney(
                            ord.totalUsd,
                            ord.totalIrr || ord.totalUsd * 680,
                            currency,
                            language
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Interactive Order Fulfillment Timeline */}
                    <OrderTrackingTimeline
                      orderNumber={ord.orderNumber}
                      status={ord.status}
                      paymentStatus={ord.paymentStatus}
                      createdAt={ord.createdAt}
                      zarinpalRefId={ord.zarinpalRefId}
                      shippingDetails={ord.shippingDetails}
                      language={language}
                      highlightNew={highlightedOrderNum === ord.orderNumber}
                      onCopyTracking={(code) =>
                        showToast(
                          language === 'fa'
                            ? `کد رهگیری پستی ${code} کپی شد`
                            : `Tracking code ${code} copied`
                        )
                      }
                    />

                    <div className="text-xs text-[var(--text-muted)] flex flex-wrap gap-2">
                      {ord.items.map((it, idx) =>
                        it.productId ? (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => openProductModal(it.productId!)}
                            className="px-3 py-1 rounded-full glass-panel hover:border-[#E27396]/50 hover:text-[#B83D68] transition-colors cursor-pointer"
                          >
                            {language === 'fa' ? it.nameFa : it.nameEn} × {formatNumber(it.quantity, language)}
                          </button>
                        ) : (
                          <span key={idx} className="px-3 py-1 rounded-full glass-panel">
                            {language === 'fa' ? it.nameFa : it.nameEn} × {formatNumber(it.quantity, language)}
                          </span>
                        )
                      )}
                      {ord.promoCode && (
                        <span className="px-3 py-1 rounded-full bg-[#E27396]/15 text-[#B83D68] font-bold">
                          {language === 'fa' ? `کد ${ord.promoCode}` : `Promo ${ord.promoCode}`}
                          {ord.discountIrr && ord.discountIrr > 0
                            ? ` (-${formatNumber(ord.discountIrr, language)} ${language === 'fa' ? 'ت' : 'T'})`
                            : ''}
                        </span>
                      )}
                      {ord.freeShippingApplied ? (
                        <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 font-bold">
                          {language === 'fa' ? 'ارسال رایگان' : 'Free Shipping'}
                        </span>
                      ) : typeof ord.shippingFeeIrr === 'number' && ord.shippingFeeIrr > 0 ? (
                        <span className="px-3 py-1 rounded-full glass-panel">
                          {language === 'fa'
                            ? `هزینه ارسال: ${formatNumber(ord.shippingFeeIrr, language)} تومان`
                            : `Shipping: ${formatNumber(ord.shippingFeeIrr, language)} Toman`}
                        </span>
                      ) : null}
                    </div>

                    {canRetryPay && (
                      <button
                        disabled={retryOrderPayment.isPending}
                        onClick={() => retryOrderPayment.mutate(ord.id)}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        {retryOrderPayment.isPending
                          ? t.common.loading
                          : language === 'fa'
                          ? 'پرداخت مجدد با زرین‌پال'
                          : 'Pay with Zarinpal'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: WALLET TOP-UP + SAVED ADDRESSES */}
      {activeTab === 'wallet' && (
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Wallet & Zarinpal Top-up */}
          <div className="rounded-3xl glass-panel p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-[var(--text-muted)]">
                  {language === 'fa' ? 'موجودی کیف پول' : 'Wallet Balance'}
                </p>
                <p className="font-display text-3xl font-extrabold tabular-nums mt-0.5 text-[#C8537A] dark:text-[#F2A0BA]">
                  {formatNumber(walletIrr, language)} {language === 'fa' ? 'تومان' : 'Toman'}
                </p>
              </div>
              <div className="w-12 h-12 rounded-full bg-[#E27396]/15 flex items-center justify-center text-[#D8668B]">
                <Wallet className="w-6 h-6" />
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-[var(--border-hairline)]">
              <p className="text-xs font-bold">
                {language === 'fa' ? 'شارژ آنلاین کیف پول (زرین‌پال)' : 'Charge Wallet via Zarinpal'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[100000, 250000, 500000, 1000000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTopupAmount(amt)}
                    className={`min-h-[38px] rounded-full text-xs font-bold tabular-nums cursor-pointer transition-all ${
                      topupAmount === amt
                        ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                        : 'glass-sub'
                    }`}
                  >
                    {formatNumber(amt, language)}
                  </button>
                ))}
              </div>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={topupAmount || ''}
                onChange={(e) => setTopupAmount(parseEnglishInt(e.target.value, 0))}
                className="w-full min-h-[42px] rounded-full glass-sub px-4 text-sm tabular-nums"
              />
              <button
                disabled={startWalletTopup.isPending || topupAmount < 10000}
                onClick={() => startWalletTopup.mutate(topupAmount)}
                className="w-full min-h-[44px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-md shadow-[#E27396]/25 cursor-pointer disabled:opacity-50"
              >
                {startWalletTopup.isPending
                  ? t.common.loading
                  : language === 'fa'
                  ? 'شارژ آنلاین با درگاه زرین‌پال'
                  : 'Charge with Zarinpal'}
              </button>
            </div>

            {wallet && wallet.transactions.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--text-muted)]">
                    {language === 'fa' ? 'تراکنش‌های اخیر' : 'Recent Wallet Activity'}
                  </p>
                  {wallet.transactions.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setShowAllWalletTx((prev) => !prev)}
                      className="text-[11px] font-bold text-[#C8537A] cursor-pointer"
                    >
                      {showAllWalletTx
                        ? language === 'fa'
                          ? 'نمایش کمتر'
                          : 'Show Less'
                        : language === 'fa'
                        ? `نمایش همه (${formatNumber(wallet.transactions.length, language)})`
                        : `Show All (${wallet.transactions.length})`}
                    </button>
                  )}
                </div>
                {(showAllWalletTx ? wallet.transactions : wallet.transactions.slice(0, 5)).map((tx) => {
                  const isCredit = tx.type === 'topup' || tx.type === 'refund';
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between text-xs rounded-2xl glass-sub px-3.5 py-2.5"
                    >
                      <div>
                        <p className="font-semibold">
                          {language === 'fa' ? tx.descriptionFa : tx.descriptionEn}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {formatDateLocalized(tx.createdAt, language)} · {tx.status}
                        </p>
                      </div>
                      <span
                        className={`font-bold tabular-nums ${
                          isCredit ? 'text-emerald-600 dark:text-emerald-400' : ''
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatNumber(tx.amountIrr, language)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Saved Addresses */}
          <div className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[#D8668B]" />
                {language === 'fa' ? 'آدرس‌های ذخیره‌شده' : 'Saved Addresses'}
              </h2>
              <button
                onClick={() => {
                  if (showAddrForm) {
                    setShowAddrForm(false);
                    setEditingAddrId(null);
                  } else {
                    setEditingAddrId(null);
                    setAddrForm({
                      label: language === 'fa' ? 'منزل' : 'Home',
                      fullName: dbUser?.displayName || '',
                      phone: dbUser?.phone || '',
                      address: '',
                      city: '',
                      postalCode: '',
                      isDefault: addresses.length === 0,
                    });
                    setShowAddrForm(true);
                  }
                }}
                className="min-h-[36px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer"
              >
                {showAddrForm
                  ? t.common.cancel
                  : language === 'fa'
                  ? '+ آدرس جدید'
                  : '+ Add Address'}
              </button>
            </div>

            {showAddrForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (editingAddrId !== null) {
                    updateAddress.mutate();
                  } else {
                    addAddress.mutate();
                  }
                }}
                className="rounded-3xl glass-sub p-4 space-y-3"
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    required
                    placeholder={language === 'fa' ? 'عنوان (منزل / محل کار)' : 'Label (Home/Work)'}
                    value={addrForm.label}
                    onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                    className="rounded-full glass-panel px-4 py-2 text-xs"
                  />
                  <input
                    required
                    placeholder={language === 'fa' ? 'نام تحویل‌گیرنده' : 'Full Name'}
                    value={addrForm.fullName}
                    onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })}
                    className="rounded-full glass-panel px-4 py-2 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
                    required
                    placeholder={language === 'fa' ? 'شماره تماس' : 'Phone'}
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm({ ...addrForm, phone: toTelValue(e.target.value) })}
                    className="rounded-full glass-panel px-4 py-2 text-xs"
                  />
                  <input
                    required
                    placeholder={language === 'fa' ? 'شهر' : 'City'}
                    value={addrForm.city}
                    onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                    className="rounded-full glass-panel px-4 py-2 text-xs"
                  />
                </div>
                <input
                  required
                  placeholder={language === 'fa' ? 'نشانی دقیق پستی' : 'Street Address'}
                  value={addrForm.address}
                  onChange={(e) => setAddrForm({ ...addrForm, address: e.target.value })}
                  className="w-full rounded-full glass-panel px-4 py-2 text-xs"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  required
                  placeholder={language === 'fa' ? 'کد پستی' : 'Postal Code'}
                  value={addrForm.postalCode}
                  onChange={(e) =>
                    setAddrForm({ ...addrForm, postalCode: toDigitsOnly(e.target.value, 20) })
                  }
                  className="w-full rounded-full glass-panel px-4 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={addAddress.isPending || updateAddress.isPending}
                  className="w-full min-h-[40px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {editingAddrId !== null
                    ? language === 'fa'
                      ? 'ذخیره ویرایش آدرس'
                      : 'Update Address'
                    : language === 'fa'
                    ? 'ذخیره آدرس'
                    : 'Save Address'}
                </button>
              </form>
            )}

            {addresses.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                {language === 'fa' ? 'هنوز آدرسی ذخیره نشده است.' : 'No saved addresses yet.'}
              </p>
            ) : (
              <div className="space-y-3">
                {addresses.map((addr) => (
                  <div key={addr.id} className="rounded-2xl glass-sub p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold">{addr.label}</span>
                        {addr.isDefault && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E27396]/15 text-[#C8537A] dark:text-[#F2A0BA] text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            {language === 'fa' ? 'پیش‌فرض' : 'Default'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {!addr.isDefault && (
                          <button
                            onClick={() => setDefaultAddress.mutate(addr.id)}
                            className="text-[11px] font-semibold text-[#C8537A] dark:text-[#F2A0BA] cursor-pointer"
                          >
                            {language === 'fa' ? 'تنظیم پیش‌فرض' : 'Set Default'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAddrId(addr.id);
                            setAddrForm({
                              label: addr.label,
                              fullName: addr.fullName,
                              phone: addr.phone,
                              address: addr.address,
                              city: addr.city,
                              postalCode: addr.postalCode,
                              isDefault: addr.isDefault,
                            });
                            setShowAddrForm(true);
                          }}
                          className="text-[var(--text-muted)] hover:text-[#C8537A] cursor-pointer"
                          aria-label={language === 'fa' ? 'ویرایش آدرس' : 'Edit Address'}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteAddress.mutate(addr.id)}
                          className="text-rose-500 cursor-pointer"
                          aria-label="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs font-semibold">
                      {addr.fullName} · <span dir="ltr">{addr.phone}</span>
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {addr.city} — {addr.address} ({addr.postalCode})
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: SETTINGS (PROFILE AVATAR STUDIO, ACCOUNT, ROUTINE NOTIFICATIONS, PRIVACY & LOGOUT) */}
      {activeTab === 'settings' && (
        <div className="space-y-5">
          {/* Profile Photo, Framing & Compression Settings */}
          <div className="rounded-3xl glass-panel border !border-[#E27396]/28 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <UserAvatar
                avatarUrl={dbUser?.avatarUrl}
                settings={dbUser?.avatarSettings}
                alt={dbUser?.displayName || 'Cafe Beauty Member'}
                size="lg"
                editable
                onClick={() => setAvatarModalOpen(true)}
              />
              <div className="space-y-0.5 min-w-0">
                <h2 className="font-display text-lg sm:text-xl font-bold">
                  {language === 'fa'
                    ? 'عکس پروفایل، تنظیمات کادر و فشرده‌سازی'
                    : 'Profile Photo, Framing & Compression'}
                </h2>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  {dbUser?.avatarUrl
                    ? language === 'fa'
                      ? `تصویر شخصی فعال است${
                          dbUser.avatarSettings?.compressedBytes
                            ? ` · حجم فشرده‌شده: ${formatBytesCompact(
                                dbUser.avatarSettings.compressedBytes,
                                language
                              )}`
                            : ''
                        }${
                          dbUser.avatarSettings?.showInCommunity === false
                            ? ' · مخفی در نظرات عمومی'
                            : ' · نمایش در نظرات و تاپیک‌ها'
                        }`
                      : `Custom photo active${
                          dbUser.avatarSettings?.compressedBytes
                            ? ` · Compressed: ${formatBytesCompact(
                                dbUser.avatarSettings.compressedBytes,
                                language
                              )}`
                            : ''
                        }`
                    : language === 'fa'
                    ? 'در حال حاضر لوگوی اصلی CB به‌عنوان تصویر پیش‌فرض نمایش داده می‌شود.'
                    : 'Currently displaying the default CB brand logo.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAvatarModalOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-sm shadow-[#E27396]/25 cursor-pointer whitespace-nowrap"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>
                {dbUser?.avatarUrl
                  ? language === 'fa'
                    ? 'تنظیمات و تغییر عکس'
                    : 'Customize Photo'
                  : language === 'fa'
                  ? 'انتخاب عکس و فشرده‌سازی'
                  : 'Upload & Compress Photo'}
              </span>
            </button>
          </div>

          {/* Account Info */}
          <div className="rounded-3xl glass-panel p-5 space-y-3.5">
            <h2 className="font-display text-lg sm:text-xl font-bold">
              {language === 'fa' ? 'اطلاعات حساب' : 'Account Details'}
            </h2>
            <div className="flex flex-wrap gap-3 items-center">
              <input
                value={displayNameDraft}
                onChange={(e) => setDisplayNameDraft(e.target.value)}
                placeholder={language === 'fa' ? 'نام نمایشی' : 'Display Name'}
                className="flex-1 min-w-[200px] min-h-[42px] rounded-full glass-sub px-4 text-sm"
              />
              <button
                onClick={() => updateProfileName.mutate()}
                disabled={!displayNameDraft.trim()}
                className="min-h-[42px] px-6 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </div>

          {/* Routine Notifications Activation, Selection & Test */}
          <div className="rounded-3xl glass-panel border !border-[#E27396]/28 dark:!border-[#E88AA8]/22 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#E27396]/15 flex items-center justify-center text-[#C8537A] dark:text-[#F2A0BA]">
                  <AlarmClock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold">
                    {language === 'fa'
                      ? 'اعلان‌ها و یادآورهای روتین (PWA و اندروید)'
                      : 'Routine Reminders & Notifications'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {notifPermission === 'granted'
                      ? language === 'fa'
                        ? `مجوز نوتیفیکشن روی ${runtimePlatform === 'android_native' ? 'اپ اندروید' : 'PWA / مرورگر'} فعال است.`
                        : `Notifications granted on ${runtimePlatform === 'android_native' ? 'Android App' : 'PWA / Browser'}.`
                      : language === 'fa'
                      ? 'برای نمایش هشدار در زمان روتین، نوتیفیکشن را فعال کنید.'
                      : 'Enable notifications to receive routine alerts automatically.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={enableNotifications}
                  className={`min-h-[38px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    notifPermission === 'granted'
                      ? 'glass-sub text-emerald-600 dark:text-emerald-400 border border-emerald-400/35'
                      : 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm shadow-[#E27396]/25'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>
                    {notifPermission === 'granted'
                      ? language === 'fa'
                        ? 'نوتیفیکشن فعال است'
                        : 'Notifications Active'
                      : language === 'fa'
                      ? 'فعال‌سازی نوتیفیکشن'
                      : 'Enable Notifications'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={triggerTestAlarm}
                  className="min-h-[38px] px-4 rounded-full glass-sub border border-[#E27396]/35 text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#E27396]/60 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-[#C8537A] dark:text-[#F2A0BA]" />
                  <span>{language === 'fa' ? 'تست نوتیفیکشن و زنگ' : 'Test Notification'}</span>
                </button>
              </div>
            </div>

            {/* Global Alarm & Sound Switches */}
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={toggleAlarmEnabled}
                className="rounded-2xl glass-sub p-3.5 flex items-center justify-between gap-3 text-start cursor-pointer hover:border-[#E27396]/40 transition-all"
              >
                <div className="flex items-center gap-2.5">
                  {alarmEnabled ? (
                    <Bell className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />
                  ) : (
                    <BellOff className="w-4 h-4 text-[var(--text-muted)]" />
                  )}
                  <div>
                    <p className="text-xs font-bold">
                      {language === 'fa' ? 'آلارم خودکار روتین' : 'Automatic Routine Alarm'}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {alarmEnabled
                        ? language === 'fa'
                          ? 'در ساعت نوبت بعدی اجرا می‌شود'
                          : 'Triggers at scheduled routine time'
                        : language === 'fa'
                        ? 'متوقف شده'
                        : 'Paused'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                    alarmEnabled
                      ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                      : 'glass-panel text-[var(--text-muted)]'
                  }`}
                >
                  {alarmEnabled ? (language === 'fa' ? 'روشن' : 'On') : language === 'fa' ? 'خاموش' : 'Off'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleSoundEnabled}
                className="rounded-2xl glass-sub p-3.5 flex items-center justify-between gap-3 text-start cursor-pointer hover:border-[#E27396]/40 transition-all"
              >
                <div className="flex items-center gap-2.5">
                  {soundEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[var(--text-muted)]" />
                  )}
                  <div>
                    <p className="text-xs font-bold">
                      {language === 'fa' ? 'صدای زنگ یادآور' : 'Alarm Chime Sound'}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {soundEnabled
                        ? language === 'fa'
                          ? 'همراه با ملودی آرام پخش می‌شود'
                          : 'Plays gentle chime sound'
                        : language === 'fa'
                        ? 'بی‌صدا (فقط اعلان متنی)'
                        : 'Silent notification only'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                    soundEnabled
                      ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                      : 'glass-panel text-[var(--text-muted)]'
                  }`}
                >
                  {soundEnabled ? (language === 'fa' ? 'روشن' : 'On') : language === 'fa' ? 'خاموش' : 'Off'}
                </span>
              </button>
            </div>

            {/* Choose Which Routine Periods Notify */}
            <div className="space-y-2 pt-1 border-t border-[var(--border-hairline)]">
              <p className="text-xs font-bold text-[var(--text-muted)]">
                {language === 'fa'
                  ? 'انتخاب نوبت‌های ارسال نوتیفیکشن:'
                  : 'Select which routine sessions send alerts:'}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: 'morning', fa: 'روتین صبح', en: 'Morning' },
                    { key: 'evening', fa: 'روتین شب', en: 'Evening' },
                    { key: 'weekly', fa: 'مراقبت هفتگی', en: 'Weekly' },
                  ] as Array<{ key: RoutineAlarmPeriod; fa: string; en: string }>
                ).map((item) => {
                  const active = enabledPeriods[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => togglePeriodAlarm(item.key)}
                      className={`min-h-[38px] px-3 rounded-full text-xs font-bold cursor-pointer transition-all ${
                        active
                          ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm shadow-[#E27396]/25'
                          : 'glass-sub text-[var(--text-muted)]'
                      }`}
                    >
                      {language === 'fa' ? item.fa : item.en}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Individual Saved Reminders Selection */}
            {reminders.length > 0 && (
              <div className="space-y-2 pt-1 border-t border-[var(--border-hairline)]">
                <p className="text-xs font-bold text-[var(--text-muted)]">
                  {language === 'fa' ? 'یادآورهای ثبت‌شده شما:' : 'Your saved reminders:'}
                </p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {reminders.map((rem) => (
                    <button
                      key={rem.id}
                      type="button"
                      onClick={() =>
                        toggleReminderEnabled.mutate({ id: rem.id, enabled: !rem.enabled })
                      }
                      className="rounded-2xl glass-sub px-3.5 py-2.5 flex items-center justify-between gap-2 text-start cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">
                          {language === 'fa' ? rem.titleFa : rem.titleEn}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          {rem.timeOfDay}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                          rem.enabled
                            ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                            : 'glass-panel text-[var(--text-muted)]'
                        }`}
                      >
                        {rem.enabled
                          ? language === 'fa'
                            ? 'فعال'
                            : 'On'
                          : language === 'fa'
                          ? 'خاموش'
                          : 'Off'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Preferences */}
          <div className="rounded-3xl glass-panel p-5 grid sm:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs font-bold mb-2">{t.profile.language}</label>
              <div className="flex gap-2">
                {(['en', 'fa'] as const).map((l) => (
                  <button
                    key={l}
                    onClick={() => setLanguage(l)}
                    className={`flex-1 min-h-[38px] rounded-full text-xs font-semibold cursor-pointer ${
                      language === l
                        ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm shadow-[#E27396]/20'
                        : 'glass-sub text-[var(--text-primary)]'
                    }`}
                  >
                    {l === 'en' ? 'English' : 'فارسی'}
                  </button>
                ))}
              </div>
            </div>

          </div>

          {/* Privacy & App Install & Logout */}
          <div className="rounded-3xl glass-panel p-5 space-y-4">
            <h2 className="font-display text-xl font-bold">{t.profile.privacy}</h2>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span className="text-sm text-[var(--text-muted)]">{t.profile.retention}</span>
              <div className="flex gap-2">
                {[7, 30, 90].map((d) => (
                  <button
                    key={d}
                    onClick={() => updateRetention.mutate(d)}
                    className={`min-h-[36px] px-4 rounded-full text-xs font-semibold cursor-pointer tabular-nums ${
                      (dbUser?.privacyRetentionDays ?? 30) === d
                        ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold shadow-sm shadow-[#E27396]/20'
                        : 'glass-sub text-[var(--text-primary)]'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <PWAInstallButton />
              <button
                onClick={handleExport}
                className="inline-flex items-center gap-2 min-h-[40px] px-5 rounded-full glass-sub text-xs font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#D8668B] dark:text-[#F2A0BA]" />
                {t.profile.exportData}
              </button>
              <button
                onClick={() => deleteAssessments.mutate()}
                className="inline-flex items-center gap-2 min-h-[40px] px-5 rounded-full glass-sub text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-rose-500" />
                {t.profile.deleteAssessments}
              </button>
              <button
                onClick={() => deleteAccount.mutate()}
                className="inline-flex items-center gap-2 min-h-[40px] px-5 rounded-full glass-sub border border-rose-300/60 dark:border-rose-800/60 text-xs font-semibold text-rose-500 dark:text-rose-400 cursor-pointer"
              >
                {t.profile.deleteAccount}
              </button>
              <button
                onClick={logout}
                className="ms-auto inline-flex items-center gap-2 min-h-[40px] px-5 rounded-full glass-sub text-xs font-bold cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                {t.auth.signOut}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* TAB 6: DESIGNATED PHONE & PASSCODE ADMIN PANEL */}
      {activeTab === 'admin' && (
        <Suspense
          fallback={
            <div className="space-y-3 py-6">
              <div className="h-24 rounded-3xl glass-panel animate-pulse" />
              <div className="h-44 rounded-3xl glass-panel animate-pulse" />
            </div>
          }
        >
          <AdminConsole embedded />
        </Suspense>
      )}

      <ProfileAvatarModal isOpen={avatarModalOpen} onClose={() => setAvatarModalOpen(false)} />
    </div>
  );
};
