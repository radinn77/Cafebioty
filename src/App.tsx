/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { AppProvider, useApp } from './contexts/AppContext';
import { AlarmProvider } from './contexts/AlarmContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { AiSkinPage } from './pages/AiSkinPage';
import { RoutinePage } from './pages/RoutinePage';
import { ProductsPage } from './pages/ProductsPage';
import { ProfilePage } from './pages/ProfilePage';

const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const ChangesPage = lazy(() => import('./pages/ChangesPage').then((m) => ({ default: m.ChangesPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60_000,
      gcTime: 15 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const RouteLoadingFallback = () => (
  <div className="max-w-4xl mx-auto py-10 space-y-4">
    <div className="h-28 rounded-3xl glass-panel animate-pulse" />
    <div className="h-52 rounded-3xl glass-panel animate-pulse" />
  </div>
);

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('App route error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-md mx-auto my-12 rounded-3xl glass-panel p-6 text-center space-y-4">
          <h2 className="font-display text-xl font-bold">
            مشکلی در نمایش صفحه پیش آمد
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            برای ادامه، به صفحه اصلی بازگردید.
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              window.history.replaceState(null, '', '/');
              window.dispatchEvent(new PopStateEvent('popstate'));
            }}
            className="inline-flex items-center justify-center min-h-[42px] px-6 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer"
          >
            بازگشت به خانه
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const CapacitorNativeBridge: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { activeProductModalId, backProductModal } = useApp();
  const pathRef = React.useRef(location.pathname);
  const modalOpenRef = React.useRef(Boolean(activeProductModalId));
  const backModalRef = React.useRef(backProductModal);

  useEffect(() => {
    pathRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    modalOpenRef.current = Boolean(activeProductModalId);
    backModalRef.current = backProductModal;
  }, [activeProductModalId, backProductModal]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    StatusBar.setStyle({ style: Style.Light }).catch(() => {});
    if (Capacitor.getPlatform() === 'android') {
      StatusBar.setBackgroundColor({ color: '#FAF7FA' }).catch(() => {});
      StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
    }

    let removed = false;
    let backHandle: { remove: () => Promise<void> } | null = null;
    let urlHandle: { remove: () => Promise<void> } | null = null;

    CapApp.addListener('backButton', ({ canGoBack }) => {
      if (modalOpenRef.current) {
        backModalRef.current();
        return;
      }
      if (canGoBack && pathRef.current !== '/') {
        navigate(-1);
      } else {
        CapApp.exitApp().catch(() => {});
      }
    }).then((h) => {
      if (removed) void h.remove();
      else backHandle = h;
    });

    CapApp.addListener('appUrlOpen', ({ url }) => {
      try {
        const parsed = new URL(url);
        const target = `${parsed.pathname || '/'}${parsed.search || ''}`;
        navigate(target);
      } catch {
        // ignore malformed external URL
      }
    }).then((h) => {
      if (removed) void h.remove();
      else urlHandle = h;
    });

    return () => {
      removed = true;
      void backHandle?.remove();
      void urlHandle?.remove();
    };
  }, [navigate]);

  return null;
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppProvider>
        <AlarmProvider>
          <BrowserRouter>
            <CapacitorNativeBridge />
            <Layout>
              <AppErrorBoundary>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/ai-skin" element={<AiSkinPage />} />
                    <Route path="/routine" element={<RoutinePage />} />
                    <Route path="/products" element={<ProductsPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/changes" element={<ChangesPage />} />
                    <Route path="/admin" element={<AdminPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </AppErrorBoundary>
            </Layout>
          </BrowserRouter>
        </AlarmProvider>
      </AppProvider>
    </QueryClientProvider>
  );
}
