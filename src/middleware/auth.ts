import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users, type UserAvatarSettings } from '../db/schema.ts';
import { getOrCreateUser } from '../db/users.ts';

import fs from 'fs';

export const OTP_COOKIE_NAME = 'beautyt_otp_session';
export const ADMIN_COOKIE_NAME = 'beautyt_admin_session';

export interface AuthUserRecord {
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
  preferredLanguage: string;
  preferredCurrency: string;
  theme: string;
  privacyRetentionDays: number;
  consentAccepted: boolean;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: AuthUserRecord;
}

const RUNTIME_SECRET_PATH = '/tmp/.beautyt-session-secret';
function loadOrCreateRuntimeSecret(): string {
  try {
    if (fs.existsSync(RUNTIME_SECRET_PATH)) {
      const existing = fs.readFileSync(RUNTIME_SECRET_PATH, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(RUNTIME_SECRET_PATH, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const RUNTIME_FALLBACK_SECRET = loadOrCreateRuntimeSecret();
function getSessionSecret(): string {
  return process.env.SESSION_SECRET || RUNTIME_FALLBACK_SECRET;
}

export function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || xfProto === 'https';
}

export function setOtpAuthCookie(req: Request, res: Response, token: string): void {
  const isHttps = isHttpsRequest(req);
  res.cookie(OTP_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearOtpAuthCookie(req: Request, res: Response): void {
  const isHttps = isHttpsRequest(req);
  res.clearCookie(OTP_COOKIE_NAME, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
  });
}

export function setAdminAuthCookie(req: Request, res: Response, token: string): void {
  const isHttps = isHttpsRequest(req);
  res.cookie(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
    maxAge: 4 * 60 * 60 * 1000,
  });
}

export function clearAdminAuthCookie(req: Request, res: Response): void {
  const isHttps = isHttpsRequest(req);
  res.clearCookie(ADMIN_COOKIE_NAME, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
  });
}

function readCookieValue(req: Request, cookieName: string): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  const pairs = raw.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === cookieName) {
      try {
        return decodeURIComponent(pair.slice(idx + 1).trim());
      } catch {
        return pair.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

function isAllowlistedCsrfOrigin(origin: string): boolean {
  const normalized = origin.trim().replace(/\/+$/, '');
  if (
    normalized === 'capacitor://localhost' ||
    normalized === 'ionic://localhost' ||
    normalized === 'https://localhost' ||
    normalized === 'http://localhost' ||
    normalized === 'http://localhost:3000'
  ) {
    return true;
  }
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (extra.includes(normalized)) return true;
  const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (appUrl && normalized === appUrl) return true;
  const frontendUrl = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (frontendUrl && normalized === frontendUrl) return true;
  return false;
}

function hasValidCookieCsrf(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'fetch') return true;
  const origin = req.headers.origin;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && isAllowlistedCsrfOrigin(origin)) return true;
  if (origin && expectedHost) {
    try {
      const originHost = new URL(origin).host;
      return originHost === expectedHost;
    } catch {
      return false;
    }
  }
  return false;
}

export function signOtpSessionToken(uid: string, ttlMs = 7 * 24 * 60 * 60 * 1000): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: Date.now() + ttlMs }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `otp.${payload}.${sig}`;
}

export function verifyOtpSessionToken(token: string): { uid: string } | null {
  if (!token.startsWith('otp.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return { uid: parsed.uid };
  } catch {
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  let token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split('Bearer ')[1] : null;
  let fromCookie = false;

  if (!token) {
    const cookieToken = readCookieValue(req, OTP_COOKIE_NAME);
    if (cookieToken && cookieToken.startsWith('otp.')) {
      if (!hasValidCookieCsrf(req)) {
        return res.status(403).json({ error: 'Cross-site request rejected' });
      }
      token = cookieToken;
      fromCookie = true;
    }
  }

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  // Support OTP-signed Bearer or HttpOnly cookie session tokens
  if (token.startsWith('otp.')) {
    const verified = verifyOtpSessionToken(token);
    if (!verified) {
      if (fromCookie) clearOtpAuthCookie(req, res);
      return res.status(401).json({ error: 'Invalid or expired OTP session' });
    }
    try {
      const [dbUser] = await db
        .select()
        .from(users)
        .where(eq(users.uid, verified.uid))
        .limit(1);
      if (!dbUser) {
        if (fromCookie) clearOtpAuthCookie(req, res);
        return res.status(401).json({ error: 'Account not found' });
      }
      req.dbUser = dbUser;
      return next();
    } catch (error) {
      console.error('OTP user lookup failed:', error);
      return res.status(500).json({ error: 'Authentication lookup failed' });
    }
  }

  // Standard Firebase ID token verification
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decodedToken;
    const email = decodedToken.email || `${decodedToken.uid}@beautyt.local`;
    const dbUser = await getOrCreateUser(
      decodedToken.uid,
      email,
      decodedToken.name || undefined
    );
    req.dbUser = dbUser;
    return next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  let token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split('Bearer ')[1] : null;
  if (!token) {
    const cookieToken = readCookieValue(req, OTP_COOKIE_NAME);
    if (cookieToken && cookieToken.startsWith('otp.')) {
      token = cookieToken;
    }
  }
  if (!token) return next();

  try {
    if (token.startsWith('otp.')) {
      const verified = verifyOtpSessionToken(token);
      if (verified) {
        const [dbUser] = await db
          .select()
          .from(users)
          .where(eq(users.uid, verified.uid))
          .limit(1);
        if (dbUser) req.dbUser = dbUser;
      }
      return next();
    }
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decodedToken;
    const email = decodedToken.email || `${decodedToken.uid}@beautyt.local`;
    req.dbUser = await getOrCreateUser(
      decodedToken.uid,
      email,
      decodedToken.name || undefined
    );
  } catch {
    // Ignore optional auth failures and treat as guest
  }
  return next();
};

export function signAdminSessionToken(uid: string, ttlMs = 4 * 60 * 60 * 1000): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, scope: 'admin', exp: Date.now() + ttlMs }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `adm.${payload}.${sig}`;
}

export function verifyAdminSessionToken(token: string): { uid: string; exp: number } | null {
  if (!token.startsWith('adm.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      scope?: string;
      exp?: number;
    };
    if (!parsed.uid || parsed.scope !== 'admin' || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return { uid: parsed.uid, exp: parsed.exp };
  } catch {
    return null;
  }
}

export function extractAdminTokenFromRequest(req: Request): string | null {
  const rawHeader = req.headers['x-admin-token'];
  if (typeof rawHeader === 'string' && rawHeader.startsWith('adm.')) {
    return rawHeader;
  }
  const cookieToken = readCookieValue(req, ADMIN_COOKIE_NAME);
  if (cookieToken && cookieToken.startsWith('adm.')) {
    if (!hasValidCookieCsrf(req)) return null;
    return cookieToken;
  }
  return null;
}

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  await requireAuth(req, res, () => {
    const token = extractAdminTokenFromRequest(req) || '';
    const verified = token ? verifyAdminSessionToken(token) : null;
    if (!req.dbUser || !verified || verified.uid !== req.dbUser.uid) {
      return res.status(403).json({
        error: 'Admin credentials verification required',
        adminLockRequired: true,
      });
    }
    return next();
  });
};
