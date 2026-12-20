import { Capacitor } from '@capacitor/core';
import { auth } from './firebase';

const NATIVE_OTP_STORAGE_KEY = 'cb_native_otp_token';

function isNativeMobile(): boolean {
  try {
    return typeof window !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function readInitialNativeOtpToken(): string | null {
  if (!isNativeMobile()) return null;
  try {
    const val = localStorage.getItem(NATIVE_OTP_STORAGE_KEY);
    return val && val.startsWith('otp.') ? val : null;
  } catch {
    return null;
  }
}

// In-memory Bearer session tokens (persisted only inside native Android/iOS Capacitor sandbox where cross-origin cookies can be blocked)
let memoryOtpToken: string | null = readInitialNativeOtpToken();
let memoryAdminToken: string | null = null;

export function setOtpSessionToken(token: string | null) {
  memoryOtpToken = token;
  if (isNativeMobile()) {
    try {
      if (token) localStorage.setItem(NATIVE_OTP_STORAGE_KEY, token);
      else localStorage.removeItem(NATIVE_OTP_STORAGE_KEY);
    } catch {
      // ignore native storage error
    }
  }
}

export function getOtpSessionToken(): string | null {
  return memoryOtpToken;
}

export function setAdminSessionToken(token: string | null) {
  memoryAdminToken = token;
}

export function getAdminSessionToken(): string | null {
  return memoryAdminToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const API_BASE_URL = (
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL || ''
)
  .trim()
  .replace(/\/+$/, '');

export function resolveApiUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return pathOrUrl;
  if (/^https?:\/\//i.test(pathOrUrl) || pathOrUrl.startsWith('data:')) {
    return pathOrUrl;
  }
  if (
    pathOrUrl.startsWith('/src/assets/') ||
    pathOrUrl.startsWith('/assets/') ||
    pathOrUrl.startsWith('/icons/') ||
    pathOrUrl.startsWith('/static-data/')
  ) {
    return pathOrUrl;
  }
  if (
    API_BASE_URL &&
    (pathOrUrl.startsWith('/api/') || pathOrUrl === '/api' || pathOrUrl.startsWith('/uploads/'))
  ) {
    return `${API_BASE_URL}${pathOrUrl}`;
  }
  return pathOrUrl;
}

export function resolveAssetUrl(pathOrUrl: string): string {
  return resolveApiUrl(pathOrUrl);
}

async function tryStaticCatalogFallback<T>(url: string, options: RequestInit): Promise<T | null> {
  const method = (options.method || 'GET').toUpperCase();
  if (method !== 'GET') return null;

  let pathname = url;
  let search = '';
  try {
    const parsed = new URL(url, 'https://beautyt.local');
    pathname = parsed.pathname;
    search = parsed.search;
  } catch {
    return null;
  }

  let staticFile: string | null = null;
  if (pathname === '/api/products') staticFile = '/static-data/products.json';
  else if (pathname === '/api/science') staticFile = '/static-data/science.json';
  else if (pathname === '/api/storefront-config') staticFile = '/static-data/storefront-config.json';

  if (!staticFile) return null;

  try {
    const res = await fetch(staticFile, { cache: 'force-cache' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json') && !contentType.includes('text/json')) {
      return null;
    }
    const data = await res.json();
    if (pathname === '/api/products' && Array.isArray(data) && search) {
      const cat = new URLSearchParams(search).get('category');
      if (cat && cat !== 'all') {
        return data.filter((item: { category?: string }) => item.category === cat) as T;
      }
    }
    return data as T;
  } catch {
    return null;
  }
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'fetch');
  }

  const currentUser = auth.currentUser;
  if (currentUser) {
    const token = await currentUser.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  } else if (memoryOtpToken) {
    headers.set('Authorization', `Bearer ${memoryOtpToken}`);
  }

  if (memoryAdminToken) {
    headers.set('X-Admin-Token', memoryAdminToken);
  }

  const targetUrl = resolveApiUrl(url);
  let response: Response;
  try {
    response = await fetch(targetUrl, {
      credentials: API_BASE_URL ? 'include' : 'same-origin',
      ...options,
      headers,
    });
  } catch (networkErr) {
    const staticFallback = await tryStaticCatalogFallback<T>(url, options);
    if (staticFallback !== null) return staticFallback;
    throw networkErr;
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (!response.ok || (contentType && !contentType.includes('application/json'))) {
    if (response.status === 401 && isNativeMobile() && !url.includes('/api/admin/')) {
      setOtpSessionToken(null);
    }
    const staticFallback = await tryStaticCatalogFallback<T>(url, options);
    if (staticFallback !== null) return staticFallback;

    let message = `Request failed (${response.status})`;
    try {
      const errBody = await response.json();
      if (errBody?.error) message = errBody.error;
    } catch {
      // keep status message
    }
    throw new ApiError(message, response.status);
  }

  return response.json() as Promise<T>;
}
