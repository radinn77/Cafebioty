import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiFetch, setAdminSessionToken, setOtpSessionToken } from '../lib/api';
import { Currency, Language, translations } from '../i18n/translations';
import type { UserAvatarSettings } from '../lib/avatar';

export type ThemeMode = 'light';

export interface UserProfileData {
  id: number;
  uid: string;
  email: string;
  phone: string | null;
  displayName: string | null;
  avatarUrl?: string | null;
  avatarSettings?: UserAvatarSettings | null;
  role: string;
  walletBalanceUsd: number;
  walletBalanceIrr: number;
  preferredLanguage: Language;
  preferredCurrency: Currency;
  theme: ThemeMode;
  privacyRetentionDays: number;
  consentAccepted: boolean;
}

export interface SkinProfileData {
  skinType: 'dry' | 'oily' | 'combination' | 'normal' | 'sensitive';
  oilyAreas: string[];
  dryAreas: string[];
  sensitivityLevel: 'low' | 'moderate' | 'high';
  concerns: string[];
  currentProducts: string;
  productReactions: string;
  allergies: string[];
  sunscreenHabit: 'daily' | 'sometimes' | 'rarely' | 'never';
  goals: string[];
  isPregnant: boolean;
  isBreastfeeding: boolean;
  activeMedications: string;
  budgetMin: number;
  budgetPreferred: number;
  budgetMax: number;
  routineTier: 'basic' | 'balanced' | 'advanced';
}

export interface ZarinpalGatewaySession {
  kind: 'order' | 'wallet';
  authority: string;
  amountIrr: number;
  title: string;
  mode: 'live' | 'sandbox' | 'demo_sandbox';
  paymentUrl: string | null;
  orderNumber?: string;
}

interface AppContextValue {
  firebaseUser: FirebaseUser | null;
  isAuthenticated: boolean;
  authUid: string | null;
  authLoading: boolean;
  dbUser: UserProfileData | null;
  skinProfile: SkinProfileData | null;
  language: Language;
  currency: Currency;
  theme: ThemeMode;
  themeToggleEnabled: boolean;
  t: (typeof translations)['en'];
  signIn: () => Promise<void>;
  requestOtp: (phone: string) => Promise<{ sent: boolean; phone: string; smsMode: string; sandboxCode?: string }>;
  verifyOtp: (phone: string, code: string, displayName?: string) => Promise<void>;
  logout: () => Promise<void>;
  setLanguage: (lang: Language) => void;
  setCurrency: (cur: Currency) => void;
  setTheme: (theme: ThemeMode) => void;
  refreshMe: (silent?: boolean) => Promise<boolean>;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  toast: string | null;
  showToast: (msg: string) => void;
  zarinpalSession: ZarinpalGatewaySession | null;
  setZarinpalSession: (session: ZarinpalGatewaySession | null) => void;
  activeProductModalId: number | null;
  productModalCanGoBack: boolean;
  openProductModal: (productId: number, options?: { pushHistory?: boolean }) => void;
  backProductModal: () => void;
  closeProductModal: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function detectInitialLanguage(): Language {
  const saved = localStorage.getItem('beautyt_lang');
  if (saved === 'fa' || saved === 'en') return saved;
  if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('fa')) {
    return 'fa';
  }
  return 'en';
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [otpAuthActive, setOtpAuthActive] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [dbUser, setDbUser] = useState<UserProfileData | null>(null);
  const [skinProfile, setSkinProfile] = useState<SkinProfileData | null>(null);
  const [language, setLanguageState] = useState<Language>(detectInitialLanguage);
  const [currency, setCurrencyState] = useState<Currency>('IRR');
  const [theme] = useState<ThemeMode>('light');
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [zarinpalSession, setZarinpalSession] = useState<ZarinpalGatewaySession | null>(null);
  const [productModalStack, setProductModalStack] = useState<number[]>([]);
  const modalStackRef = React.useRef<number[]>([]);
  const pushedModalHistoryRef = React.useRef(false);

  const syncModalStack = useCallback((next: number[]) => {
    modalStackRef.current = next;
    setProductModalStack(next);
  }, []);

  const closeProductModal = useCallback(() => {
    if (modalStackRef.current.length === 0) return;
    syncModalStack([]);
    if (
      pushedModalHistoryRef.current &&
      typeof window !== 'undefined' &&
      (window.history.state as { cbProductModal?: boolean } | null)?.cbProductModal
    ) {
      pushedModalHistoryRef.current = false;
      window.history.back();
    } else {
      pushedModalHistoryRef.current = false;
    }
  }, [syncModalStack]);

  const openProductModal = useCallback(
    (productId: number, options?: { pushHistory?: boolean }) => {
      if (!Number.isInteger(productId) || productId <= 0) return;
      const cur = modalStackRef.current;
      if (cur.length === 0) {
        if (options?.pushHistory !== false && typeof window !== 'undefined') {
          try {
            window.history.pushState(
              { ...(window.history.state || {}), cbProductModal: true },
              ''
            );
            pushedModalHistoryRef.current = true;
          } catch {
            pushedModalHistoryRef.current = false;
          }
        }
        syncModalStack([productId]);
      } else if (cur[cur.length - 1] !== productId) {
        syncModalStack([...cur, productId]);
      }
    },
    [syncModalStack]
  );

  const backProductModal = useCallback(() => {
    const cur = modalStackRef.current;
    if (cur.length > 1) {
      syncModalStack(cur.slice(0, -1));
      return;
    }
    closeProductModal();
  }, [closeProductModal, syncModalStack]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      if (modalStackRef.current.length > 0) {
        pushedModalHistoryRef.current = false;
        syncModalStack([]);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [syncModalStack]);

  const activeProductModalId =
    productModalStack.length > 0 ? productModalStack[productModalStack.length - 1] : null;
  const productModalCanGoBack = productModalStack.length > 1;

  const themeToggleEnabled = false;
  const effectiveTheme: ThemeMode = 'light';

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3800);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'fa' ? 'rtl' : 'ltr';
    localStorage.setItem('beautyt_lang', language);
  }, [language]);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    localStorage.setItem('beautyt_theme', 'light');
  }, []);

  useEffect(() => {
    localStorage.setItem('beautyt_currency', 'IRR');
  }, [currency]);

  const refreshMe = useCallback(async (silent = false) => {
    try {
      const data = await apiFetch<{ user: UserProfileData; skinProfile: SkinProfileData | null }>('/api/me');
      setDbUser(data.user);
      setSkinProfile(data.skinProfile);
      if (!auth.currentUser && data.user?.uid?.startsWith('phone:')) {
        setOtpAuthActive(true);
        localStorage.setItem('beautyt_session_hint', '1');
      }
      return true;
    } catch (err) {
      localStorage.removeItem('beautyt_session_hint');
      if (!silent) {
        console.error('Failed to sync profile:', err);
      }
      return false;
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setOtpSessionToken(null);
        setOtpAuthActive(false);
        await refreshMe();
        setAuthLoading(false);
      } else {
        const hasSessionHint = localStorage.getItem('beautyt_session_hint') === '1';
        const hasGatewayReturn =
          typeof window !== 'undefined' &&
          (window.location.search.includes('Authority=') || window.location.search.includes('zarinpal'));
        const restored = hasSessionHint || hasGatewayReturn ? await refreshMe(true) : false;
        if (!restored) {
          setAdminSessionToken(null);
          setOtpAuthActive(false);
          setDbUser(null);
          setSkinProfile(null);
        }
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, [refreshMe]);

  const signIn = useCallback(async () => {
    await signInWithPopup(auth, googleAuthProvider);
  }, []);

  const requestOtp = useCallback(async (phone: string) => {
    return apiFetch<{ sent: boolean; phone: string; smsMode: string; sandboxCode?: string }>(
      '/api/auth/otp/request',
      {
        method: 'POST',
        body: JSON.stringify({ phone }),
      }
    );
  }, []);

  const verifyOtp = useCallback(
    async (phone: string, code: string, displayName?: string) => {
      const res = await apiFetch<{ token: string; user: UserProfileData }>('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, code, displayName }),
      });
      localStorage.setItem('beautyt_session_hint', '1');
      setOtpSessionToken(res.token);
      setOtpAuthActive(true);
      setDbUser(res.user);
      await refreshMe();
    },
    [refreshMe]
  );

  const logout = useCallback(async () => {
    localStorage.removeItem('beautyt_session_hint');
    setOtpSessionToken(null);
    setAdminSessionToken(null);
    setOtpAuthActive(false);
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    if (auth.currentUser) {
      await signOut(auth);
    }
    setDbUser(null);
    setSkinProfile(null);
  }, []);

  const isAuthenticated = Boolean(firebaseUser || (otpAuthActive && dbUser));
  const authUid = firebaseUser?.uid || dbUser?.uid || null;

  const setLanguage = useCallback(
    (lang: Language) => {
      setLanguageState(lang);
      if (isAuthenticated) {
        apiFetch('/api/me', {
          method: 'PATCH',
          body: JSON.stringify({ preferredLanguage: lang }),
        }).catch(() => {});
      }
    },
    [isAuthenticated]
  );

  const setCurrency = useCallback((_cur: Currency) => {
    setCurrencyState('IRR');
  }, []);

  const setTheme = useCallback((_next: ThemeMode) => {
    document.documentElement.classList.remove('dark');
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      firebaseUser,
      isAuthenticated,
      authUid,
      authLoading,
      dbUser,
      skinProfile,
      language,
      currency,
      theme: effectiveTheme,
      themeToggleEnabled,
      t: translations[language],
      signIn,
      requestOtp,
      verifyOtp,
      logout,
      setLanguage,
      setCurrency,
      setTheme,
      refreshMe,
      cartOpen,
      setCartOpen,
      toast,
      showToast,
      zarinpalSession,
      setZarinpalSession,
      activeProductModalId,
      productModalCanGoBack,
      openProductModal,
      backProductModal,
      closeProductModal,
    }),
    [
      firebaseUser,
      isAuthenticated,
      authUid,
      authLoading,
      dbUser,
      skinProfile,
      language,
      currency,
      effectiveTheme,
      themeToggleEnabled,
      signIn,
      requestOtp,
      verifyOtp,
      logout,
      setLanguage,
      setCurrency,
      setTheme,
      refreshMe,
      cartOpen,
      toast,
      showToast,
      zarinpalSession,
      activeProductModalId,
      productModalCanGoBack,
      openProductModal,
      backProductModal,
      closeProductModal,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
