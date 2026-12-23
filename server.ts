import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import zlib from 'zlib';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { and, asc, count, desc, eq, gte, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createPool, db } from './src/db/index.ts';
import {
  accountingEntries,
  accountingIntegrationConfig,
  accountingSyncLogs,
  adminAccessConfig,
  aiChatMessages,
  aiUsageLogs,
  assessments,
  auditLogs,
  cartItems,
  communityReplies,
  communityTopics,
  inventoryMovements,
  orderFinancialSnapshots,
  orderStatusHistory,
  orders,
  otpCodes,
  productReviews,
  products,
  promoCodes,
  refillTrackers,
  reminders,
  routineLogs,
  routineSteps,
  routines,
  savedAddresses,
  scientificIngredients,
  shippingRules,
  skinJourneyEntries,
  skinProfiles,
  skinProgressCheckins,
  skinTrackingStates,
  smsDeliveryLogs,
  storeSettings,
  storefrontConfig,
  topicVotes,
  users,
  walletTransactions,
  wishlists,
  type StoreOperationalSettings,
  type UserAvatarSettings,
} from './src/db/schema.ts';
import {
  DEFAULT_STOREFRONT_FILTER_CONFIG,
  DEFAULT_STOREFRONT_HIGHLIGHTS,
  normalizeAdminSenderInfo,
  normalizeStorefrontFilterConfig,
  type AdminSenderInfo,
  type StorefrontFilterConfig,
  type StorefrontHighlightItem,
} from './src/lib/storefrontDefaults.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import { normalizeAvatarSettings } from './src/lib/avatar.ts';
import { applyProductDiscount } from './src/lib/pricing.ts';
import { computeBaseShippingFeeIrr, evaluatePromoForCart } from './src/lib/promo.ts';
import {
  ORDER_STATUS_META,
  SHIPPING_METHODS,
  calculateShippingQuote,
  canTransitionOrderStatus,
  getOrderStatusLabelFa,
  isValidOrderStatus,
} from './src/lib/orderWorkflow.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  AuthRequest,
  clearAdminAuthCookie,
  clearOtpAuthCookie,
  extractAdminTokenFromRequest,
  optionalAuth,
  requireAdmin,
  requireAuth,
  setAdminAuthCookie,
  setOtpAuthCookie,
  signAdminSessionToken,
  signOtpSessionToken,
  verifyAdminSessionToken,
} from './src/middleware/auth.ts';
import {
  checkKavenegarAccount,
  isKavenegarConfigured,
  sendKavenegarOtpSms,
} from './server/services/kavenegar.ts';
import {
  getCarrierStatuses,
  submitShipmentToCarrier,
  syncShipmentStatusFromCarrier,
  type CarrierProvider,
} from './server/services/postalCarrier.ts';
import {
  attemptSendSmsLog,
  enqueueAdminNewOrderSms,
  enqueueCustomerOrderSms,
  retryDueSmsLogs,
} from './server/services/smsDispatcher.ts';
import {
  calculateSmartRefill,
  computeAccountingSummary,
  computeProductSalesAnalytics,
  computeProfitReport,
  findSmartProducts,
  optimizeRoutineDeterministically,
  type ReportPeriod,
} from './server/services/commerceEngine.ts';
import {
  DEFAULT_ACCOUNTING_INTEGRATION,
  buildEntryAccountingPayload,
  buildOrderAccountingPayload,
  getAccountingConnectorStatuses,
  pushEntryToExternalAccounting,
  pushOrderToExternalAccounting,
  testAccountingConnection,
  type AccountingIntegrationSettings,
  type AccountingProvider,
} from './server/services/externalAccounting.ts';
import {
  evaluateDeterministicSafetyAndProducts,
  evaluateProductSafetyFit,
  ProductCandidate,
  SkinProfileInput,
} from './server/services/scienceEngine.ts';
import {
  analyzeFacialImagesWithGemini,
  analyzeIngredientLabelWithGemini,
  analyzeSkinProgressWithAi,
  chatWithBeautyConsultant,
  compareProductsWithAi,
  evaluateFollowUpWithGemini,
  evaluateJourneyCheckInWithGemini,
  evaluateProductFitWithGemini,
  type ProductComparisonAiResult,
  synthesizeHomeInsightsWithGemini,
  synthesizeRoutineExplanations,
  testAiProviderConnection,
} from './server/services/ai.ts';
import {
  deleteAllUserTrackingPhotos,
  deleteEncryptedTrackingPhoto,
  readDecryptedTrackingPhoto,
  saveEncryptedTrackingPhoto,
} from './server/services/photoCrypto.ts';
import {
  computeWeeklyTrackingState,
  SKIN_TRACKING_COPY,
  type RoutineSnapshotItem,
  type SkinMetricItem,
  type TrackingChatCardMeta,
} from './src/lib/skinTrackingSchedule.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_ROOT = fs.existsSync(path.resolve(__dirname, 'package.json'))
  ? __dirname
  : path.resolve(__dirname, '..');
const UPLOAD_DIR = path.resolve(APP_ROOT, 'public', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

function isAllowedCorsOrigin(origin: string): boolean {
  const normalized = origin.trim().replace(/\/+$/, '');
  if (
    normalized === 'capacitor://localhost' ||
    normalized === 'ionic://localhost' ||
    normalized === 'https://localhost' ||
    normalized === 'http://localhost' ||
    normalized === 'http://localhost:3000' ||
    normalized === 'http://127.0.0.1:3000'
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

// Security headers & allowlisted CORS (Web / PWA / Capacitor Android / External Hosting)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  let sameOrigin = false;
  if (origin && reqHost) {
    try {
      sameOrigin = new URL(origin).host === reqHost;
    } catch {
      sameOrigin = false;
    }
  }

  if (origin && (sameOrigin || isAllowedCorsOrigin(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Admin-Token, X-Requested-With'
    );
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
});

// Non-blocking Brotli / Gzip compression for /api JSON responses >= 512 bytes
app.use('/api', (req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '').toLowerCase();
  const supportsBr = acceptEncoding.includes('br');
  const supportsGzip = acceptEncoding.includes('gzip');
  if (!supportsBr && !supportsGzip) {
    return next();
  }
  const origJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    const jsonStr = JSON.stringify(body);
    if (typeof jsonStr !== 'string' || jsonStr.length < 512 || res.headersSent) {
      return origJson(body);
    }
    const rawBuf = Buffer.from(jsonStr, 'utf8');
    const finish = (err: Error | null, compressed?: Buffer) => {
      if (res.headersSent) return;
      if (err || !compressed) {
        origJson(body);
        return;
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', supportsBr ? 'br' : 'gzip');
      res.vary('Accept-Encoding');
      res.send(compressed);
    };
    if (supportsBr) {
      zlib.brotliCompress(
        rawBuf,
        { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
        finish
      );
    } else {
      zlib.gzip(rawBuf, { level: 6 }, finish);
    }
    return res;
  }) as typeof res.json;
  return next();
});

function sendPublicCachedJson(
  req: express.Request,
  res: express.Response,
  payload: unknown,
  cacheControl: string
) {
  const serialized = JSON.stringify(payload);
  const etag = `W/"${crypto.createHash('sha1').update(serialized).digest('hex').slice(0, 16)}"`;
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('ETag', etag);
  const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
  if (ifNoneMatch && ifNoneMatch === etag) {
    return res.status(304).end();
  }
  return res.json(payload);
}

app.use(express.json({ limit: '25mb' }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', dotfiles: 'deny' }));

function resolveAppOrigin(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && configured !== 'MY_APP_URL' && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = xfProto || req.protocol || 'https';
  const xfHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const host = xfHost || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

function resolveFrontendBase(): string {
  const frontendUrl = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (frontendUrl && /^https?:\/\//i.test(frontendUrl)) {
    return frontendUrl;
  }
  return '';
}

const MAX_RATE_WINDOW_ENTRIES = 10_000;
function pruneRateWindowIfFull(map: Map<string, { count: number; resetAt: number }>, now: number) {
  if (map.size < MAX_RATE_WINDOW_ENTRIES) return;
  for (const [k, v] of map.entries()) {
    if (v.resetAt < now) map.delete(k);
  }
  if (map.size >= MAX_RATE_WINDOW_ENTRIES) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
}

// Bounded per-IP in-memory rate limit for AI & Payment routes
const aiRateWindow = new Map<string, { count: number; resetAt: number }>();
function aiRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = aiRateWindow.get(key);
  if (!entry || entry.resetAt < now) {
    pruneRateWindowIfFull(aiRateWindow, now);
    aiRateWindow.set(key, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  if (entry.count >= 25) {
    return res.status(429).json({ error: 'Rate limit reached. Please wait a moment.' });
  }
  entry.count += 1;
  return next();
}

const paymentRateWindow = new Map<string, { count: number; resetAt: number }>();
function paymentRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = paymentRateWindow.get(key);
  if (!entry || entry.resetAt < now) {
    pruneRateWindowIfFull(paymentRateWindow, now);
    paymentRateWindow.set(key, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  if (entry.count >= 20) {
    return res.status(429).json({ error: 'Too many payment requests. Please wait a minute.' });
  }
  entry.count += 1;
  return next();
}

// Short-TTL in-memory micro-cache for public catalog endpoints (invalidated on admin mutations)
const CATALOG_CACHE_TTL_MS = 30_000;
let activeProductsCache: { data: Array<typeof products.$inferSelect>; expiresAt: number } | null = null;
let scienceCache: { data: Array<typeof scientificIngredients.$inferSelect>; expiresAt: number } | null = null;
let storefrontCache: {
  data: { highlights: StorefrontHighlightItem[]; filterConfig: StorefrontFilterConfig };
  expiresAt: number;
} | null = null;

function invalidateCatalogCaches() {
  activeProductsCache = null;
  scienceCache = null;
  storefrontCache = null;
}

// Live database & external services health check
app.get('/api/health', async (_req, res) => {
  const started = Date.now();
  let dbConnected = false;
  let dbError: string | undefined;
  try {
    await db.execute(sql`SELECT 1`);
    dbConnected = true;
  } catch (err) {
    dbError = err instanceof Error ? err.message : 'Database connection failed';
  }

  const openAiConfigured = Boolean(
    (process.env.OPENAI_API_KEY || process.env.GPT_API_KEY || '').trim() &&
      !['MY_OPENAI_API_KEY', 'MY_GPT_API_KEY'].includes(
        (process.env.OPENAI_API_KEY || process.env.GPT_API_KEY || '').trim()
      )
  );
  const geminiConfigured = Boolean(
    (process.env.GEMINI_API_KEY || '').trim() &&
      (process.env.GEMINI_API_KEY || '').trim() !== 'MY_GEMINI_API_KEY'
  );
  const zp = getZarinpalConfig();

  const payload = {
    status: dbConnected ? 'ok' : 'degraded',
    service: 'cafebioty',
    timestamp: new Date().toISOString(),
    db: dbConnected ? 'connected' : 'error',
    dbLatencyMs: Date.now() - started,
    ...(dbError ? { dbError } : {}),
    services: {
      aiConfigured: openAiConfigured || geminiConfigured,
      aiProvider: openAiConfigured ? 'openai' : geminiConfigured ? 'gemini' : 'unconfigured',
      zarinpalConfigured: Boolean(zp.merchantId),
      zarinpalSandbox: zp.isSandbox,
      kavenegarConfigured: isKavenegarConfigured(),
      firebaseConfigured: Boolean(adminAuth),
    },
  };

  return res.status(dbConnected ? 200 : 503).json(payload);
});

// Public catalog & scientific knowledge routes
app.get('/api/products', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const now = Date.now();
    let activeList: Array<typeof products.$inferSelect>;
    if (activeProductsCache && activeProductsCache.expiresAt > now) {
      activeList = activeProductsCache.data;
    } else {
      const allProducts = await db.select().from(products).orderBy(products.id);
      activeList = allProducts.filter((p) => p.status === 'active');
      activeProductsCache = { data: activeList, expiresAt: now + CATALOG_CACHE_TTL_MS };
    }
    const filtered =
      category && category !== 'all'
        ? activeList.filter((p) => p.category === category)
        : activeList;
    return sendPublicCachedJson(
      req,
      res,
      filtered,
      'public, max-age=60, s-maxage=300, stale-while-revalidate=900'
    );
  } catch (error) {
    console.error('Failed to load products:', error);
    res.status(500).json({ error: 'Failed to load products' });
  }
});

app.get('/api/science', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const now = Date.now();
    let rows: Array<typeof scientificIngredients.$inferSelect>;
    if (scienceCache && scienceCache.expiresAt > now) {
      rows = scienceCache.data;
    } else {
      rows = await db.select().from(scientificIngredients).orderBy(scientificIngredients.id);
      scienceCache = { data: rows, expiresAt: now + CATALOG_CACHE_TTL_MS };
    }
    return sendPublicCachedJson(
      req,
      res,
      rows,
      'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400'
    );
  } catch (error) {
    console.error('Failed to load scientific knowledge:', error);
    res.status(500).json({ error: 'Failed to load scientific ingredients' });
  }
});

async function getOrInitStorefrontConfig(): Promise<{
  highlights: StorefrontHighlightItem[];
  filterConfig: StorefrontFilterConfig;
}> {
  const now = Date.now();
  if (storefrontCache && storefrontCache.expiresAt > now) {
    return storefrontCache.data;
  }
  const [existing] = await db.select().from(storefrontConfig).orderBy(storefrontConfig.id).limit(1);
  if (existing) {
    const result = {
      highlights: existing.highlights,
      filterConfig: normalizeStorefrontFilterConfig(existing.filterConfig),
    };
    storefrontCache = { data: result, expiresAt: now + CATALOG_CACHE_TTL_MS };
    return result;
  }
  const [inserted] = await db
    .insert(storefrontConfig)
    .values({
      highlights: DEFAULT_STOREFRONT_HIGHLIGHTS,
      filterConfig: DEFAULT_STOREFRONT_FILTER_CONFIG,
    })
    .returning();
  const result = {
    highlights: inserted.highlights,
    filterConfig: normalizeStorefrontFilterConfig(inserted.filterConfig),
  };
  storefrontCache = { data: result, expiresAt: now + CATALOG_CACHE_TTL_MS };
  return result;
}

app.get('/api/storefront-config', async (req, res) => {
  try {
    const cfg = await getOrInitStorefrontConfig();
    return sendPublicCachedJson(
      req,
      res,
      cfg,
      'public, max-age=60, s-maxage=300, stale-while-revalidate=900'
    );
  } catch (error) {
    console.error('Failed to load storefront config:', error);
    res.status(500).json({ error: 'Failed to load storefront configuration' });
  }
});

// Product stats micro-cache (ratings, verified reviews, tagged topics count)
let productStatsCache: {
  data: Record<
    number,
    { avgRating: number | null; reviewCount: number; verifiedCount: number; topicCount: number }
  >;
  expiresAt: number;
} | null = null;

function invalidateProductEngagementCache() {
  productStatsCache = null;
}

async function loadVerifiedBuyerUserIdsForProduct(productId: number): Promise<Set<number>> {
  const paidOrders = await db
    .select({
      userId: orders.userId,
      items: orders.items,
      status: orders.status,
    })
    .from(orders)
    .where(and(eq(orders.paymentStatus, 'paid'), ne(orders.status, 'cancelled')));

  const buyerIds = new Set<number>();
  for (const ord of paidOrders) {
    if (!Array.isArray(ord.items)) continue;
    if (ord.items.some((it) => Number(it?.productId) === productId)) {
      buyerIds.add(ord.userId);
    }
  }
  return buyerIds;
}

const MAX_AVATAR_DECODED_BYTES = 240 * 1024; // 240 KB hard cap after client-side compression

function buildUserAvatarServeUrl(
  userId: number,
  avatarUrl?: string | null,
  avatarSettings?: UserAvatarSettings | null
): string | null {
  if (!avatarUrl || typeof avatarUrl !== 'string') return null;
  const ver = avatarSettings?.version && avatarSettings.version > 0 ? avatarSettings.version : 1;
  return `/api/users/${userId}/avatar?v=${ver}`;
}

function serializeUserForClient<
  T extends {
    id: number;
    avatarUrl?: string | null;
    avatarSettings?: UserAvatarSettings | null;
  }
>(user: T) {
  const normalizedSettings = user.avatarSettings ? normalizeAvatarSettings(user.avatarSettings) : null;
  return {
    ...user,
    avatarUrl: buildUserAvatarServeUrl(user.id, user.avatarUrl, normalizedSettings),
    avatarSettings: normalizedSettings,
  };
}

function detectImageMagicMime(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function parseAndValidateAvatarDataUrl(rawDataUrl: string): {
  normalizedDataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  byteLength: number;
} {
  const match = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(rawDataUrl.trim());
  if (!match) {
    throw new Error('Invalid image format. Please select a valid PNG, JPG, or WebP photo.');
  }
  const base64Body = match[2];
  if (base64Body.length > 360_000) {
    throw new Error('Avatar image is too large. Please compress the image under 240 KB.');
  }
  const buf = Buffer.from(base64Body, 'base64');
  if (buf.length === 0 || buf.length > MAX_AVATAR_DECODED_BYTES) {
    throw new Error('Avatar image exceeds 240 KB limit after compression.');
  }
  const detectedMime = detectImageMagicMime(buf);
  if (!detectedMime) {
    throw new Error('Uploaded file signature does not match a valid JPEG, PNG, or WebP image.');
  }
  return {
    normalizedDataUrl: `data:${detectedMime};base64,${buf.toString('base64')}`,
    mimeType: detectedMime,
    byteLength: buf.length,
  };
}

function decodeStoredAvatarBuffer(storedUrl: string): {
  mimeType: string;
  buffer: Buffer;
} | null {
  const match = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(storedUrl.trim());
  if (!match) return null;
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) return null;
  const detectedMime = detectImageMagicMime(buffer);
  if (!detectedMime) return null;
  return { mimeType: detectedMime, buffer };
}

interface AuthorAvatarMeta {
  id: number;
  avatarUrl: string | null;
  avatarSettings: UserAvatarSettings | null;
}

async function loadUsersAvatarMap(userIds: number[]): Promise<Map<number, AuthorAvatarMeta>> {
  const uniqueIds = Array.from(new Set(userIds.filter((id) => Number.isInteger(id) && id > 0)));
  const map = new Map<number, AuthorAvatarMeta>();
  if (uniqueIds.length === 0) return map;
  const rows = await db
    .select({
      id: users.id,
      avatarUrl: users.avatarUrl,
      avatarSettings: users.avatarSettings,
    })
    .from(users)
    .where(inArray(users.id, uniqueIds));
  for (const r of rows) {
    map.set(r.id, r);
  }
  return map;
}

function resolveAuthorAvatarForViewer(
  author: AuthorAvatarMeta | undefined,
  viewerUserId: number | null,
  viewerIsAdmin: boolean
): {
  authorAvatarUrl: string | null;
  authorAvatarSettings: UserAvatarSettings | null;
} {
  if (!author?.avatarUrl) {
    return { authorAvatarUrl: null, authorAvatarSettings: null };
  }
  const settings = author.avatarSettings ? normalizeAvatarSettings(author.avatarSettings) : null;
  if (
    settings &&
    settings.showInCommunity === false &&
    viewerUserId !== author.id &&
    !viewerIsAdmin
  ) {
    return { authorAvatarUrl: null, authorAvatarSettings: null };
  }
  return {
    authorAvatarUrl: buildUserAvatarServeUrl(author.id, author.avatarUrl, settings),
    authorAvatarSettings: settings,
  };
}

// Public product engagement summary map (average rating, verified reviews, tagged Q&A topics)
app.get('/api/products/stats', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const now = Date.now();
    if (productStatsCache && productStatsCache.expiresAt > now) {
      return sendPublicCachedJson(
        req,
        res,
        productStatsCache.data,
        'public, max-age=30, s-maxage=120, stale-while-revalidate=300'
      );
    }

    const [allReviews, paidOrders, allTopics, allReplies] = await Promise.all([
      db
        .select({
          productId: productReviews.productId,
          userId: productReviews.userId,
          rating: productReviews.rating,
        })
        .from(productReviews),
      db
        .select({
          userId: orders.userId,
          items: orders.items,
        })
        .from(orders)
        .where(and(eq(orders.paymentStatus, 'paid'), ne(orders.status, 'cancelled'))),
      db
        .select({
          id: communityTopics.id,
          taggedProductIds: communityTopics.taggedProductIds,
        })
        .from(communityTopics),
      db
        .select({
          topicId: communityReplies.topicId,
          taggedProductIds: communityReplies.taggedProductIds,
        })
        .from(communityReplies),
    ]);

    const buyersByProduct = new Map<number, Set<number>>();
    for (const ord of paidOrders) {
      if (!Array.isArray(ord.items)) continue;
      for (const item of ord.items) {
        const pid = Number(item?.productId);
        if (!Number.isInteger(pid) || pid <= 0) continue;
        let set = buyersByProduct.get(pid);
        if (!set) {
          set = new Set<number>();
          buyersByProduct.set(pid, set);
        }
        set.add(ord.userId);
      }
    }

    const topicIdsByProduct = new Map<number, Set<number>>();
    const registerTopicProduct = (pid: number, topicId: number) => {
      if (!Number.isInteger(pid) || pid <= 0) return;
      let set = topicIdsByProduct.get(pid);
      if (!set) {
        set = new Set<number>();
        topicIdsByProduct.set(pid, set);
      }
      set.add(topicId);
    };
    for (const t of allTopics) {
      if (Array.isArray(t.taggedProductIds)) {
        for (const pid of t.taggedProductIds) registerTopicProduct(pid, t.id);
      }
    }
    for (const r of allReplies) {
      if (Array.isArray(r.taggedProductIds)) {
        for (const pid of r.taggedProductIds) registerTopicProduct(pid, r.topicId);
      }
    }

    const reviewAgg = new Map<
      number,
      { sum: number; count: number; verifiedCount: number }
    >();
    for (const rev of allReviews) {
      const cur = reviewAgg.get(rev.productId) || { sum: 0, count: 0, verifiedCount: 0 };
      cur.sum += rev.rating;
      cur.count += 1;
      if (buyersByProduct.get(rev.productId)?.has(rev.userId)) {
        cur.verifiedCount += 1;
      }
      reviewAgg.set(rev.productId, cur);
    }

    const result: Record<
      number,
      { avgRating: number | null; reviewCount: number; verifiedCount: number; topicCount: number }
    > = {};
    const allProductIds = new Set<number>([
      ...reviewAgg.keys(),
      ...topicIdsByProduct.keys(),
    ]);
    for (const pid of allProductIds) {
      const rAgg = reviewAgg.get(pid);
      const tSet = topicIdsByProduct.get(pid);
      result[pid] = {
        avgRating: rAgg && rAgg.count > 0 ? Math.round((rAgg.sum / rAgg.count) * 10) / 10 : null,
        reviewCount: rAgg?.count || 0,
        verifiedCount: rAgg?.verifiedCount || 0,
        topicCount: tSet?.size || 0,
      };
    }

    productStatsCache = { data: result, expiresAt: now + CATALOG_CACHE_TTL_MS };
    return sendPublicCachedJson(
      req,
      res,
      result,
      'public, max-age=30, s-maxage=120, stale-while-revalidate=300'
    );
  } catch (error) {
    console.error('Failed to load product stats:', error);
    res.status(500).json({ error: 'Failed to load product stats' });
  }
});

// Product Reviews & Verified Real-Buyer Comments
app.get('/api/products/:id/reviews', optionalAuth, async (req: AuthRequest, res) => {
  const productId = Number(req.params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ error: 'Invalid product ID' });
  }
  try {
    await ensureDatabaseSeeded();
    const viewerUserId = req.dbUser?.id ?? null;
    const viewerIsAdmin = req.dbUser?.role === 'admin';
    const [rows, verifiedBuyers] = await Promise.all([
      db
        .select()
        .from(productReviews)
        .where(eq(productReviews.productId, productId))
        .orderBy(desc(productReviews.createdAt)),
      loadVerifiedBuyerUserIdsForProduct(productId),
    ]);
    const authorAvatarMap = await loadUsersAvatarMap(rows.map((r) => r.userId));

    const ratingBreakdown: Record<1 | 2 | 3 | 4 | 5, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let verifiedCount = 0;
    let verifiedSum = 0;

    const enrichedReviews = rows.map((r) => {
      const verifiedBuyer = verifiedBuyers.has(r.userId);
      const bucket = Math.min(5, Math.max(1, r.rating)) as 1 | 2 | 3 | 4 | 5;
      ratingBreakdown[bucket] += 1;
      if (verifiedBuyer) {
        verifiedCount += 1;
        verifiedSum += r.rating;
      }
      const avatarInfo = resolveAuthorAvatarForViewer(
        authorAvatarMap.get(r.userId),
        viewerUserId,
        viewerIsAdmin
      );
      return {
        ...r,
        ...avatarInfo,
        verifiedBuyer,
        isMine: viewerUserId !== null && r.userId === viewerUserId,
      };
    });

    const totalCount = enrichedReviews.length;
    const averageRating =
      totalCount > 0
        ? Math.round((enrichedReviews.reduce((sum, r) => sum + r.rating, 0) / totalCount) * 10) / 10
        : null;
    const verifiedAverageRating =
      verifiedCount > 0 ? Math.round((verifiedSum / verifiedCount) * 10) / 10 : null;
    const viewerHasPurchased = viewerUserId !== null && verifiedBuyers.has(viewerUserId);

    const payload = {
      reviews: enrichedReviews,
      totalCount,
      verifiedCount,
      averageRating,
      verifiedAverageRating,
      ratingBreakdown,
      viewerHasPurchased,
    };

    if (viewerUserId !== null) {
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json(payload);
    }

    return sendPublicCachedJson(
      req,
      res,
      payload,
      'public, max-age=30, s-maxage=120, stale-while-revalidate=300'
    );
  } catch (error) {
    console.error('Failed to load product reviews:', error);
    res.status(500).json({ error: 'Failed to load product reviews' });
  }
});

const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(3).max(1200),
});

app.post('/api/products/:id/reviews', requireAuth, async (req: AuthRequest, res) => {
  const productId = Number(req.params.id);
  const parsed = createReviewSchema.safeParse(req.body);
  if (!Number.isInteger(productId) || productId <= 0 || !parsed.success) {
    return res.status(400).json({ error: 'Please provide a valid rating (1-5) and comment' });
  }
  try {
    const [prod] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!prod) {
      return res.status(404).json({ error: 'Product not found' });
    }
    const [profileRows, verifiedBuyers] = await Promise.all([
      db
        .select({ skinType: skinProfiles.skinType })
        .from(skinProfiles)
        .where(eq(skinProfiles.userId, req.dbUser!.id))
        .limit(1),
      loadVerifiedBuyerUserIdsForProduct(productId),
    ]);
    const profile = profileRows[0];

    const authorName =
      req.dbUser!.displayName?.trim() ||
      (req.dbUser!.email &&
      !req.dbUser!.email.endsWith('@beautyt.local') &&
      !req.dbUser!.email.endsWith('@cafebeauty.local') &&
      !req.dbUser!.email.endsWith('@cafebioty.local')
        ? req.dbUser!.email.split('@')[0]
        : 'cafebioty Member');

    const [created] = await db
      .insert(productReviews)
      .values({
        productId,
        userId: req.dbUser!.id,
        authorName,
        skinTypeSnapshot: profile?.skinType || null,
        rating: parsed.data.rating,
        comment: parsed.data.comment,
      })
      .returning();

    invalidateProductEngagementCache();
    const authorAvatar = resolveAuthorAvatarForViewer(
      {
        id: req.dbUser!.id,
        avatarUrl: req.dbUser!.avatarUrl ?? null,
        avatarSettings: req.dbUser!.avatarSettings ?? null,
      },
      req.dbUser!.id,
      req.dbUser!.role === 'admin'
    );
    res.status(201).json({
      ...created,
      ...authorAvatar,
      verifiedBuyer: verifiedBuyers.has(req.dbUser!.id),
      isMine: true,
    });
  } catch (error) {
    console.error('Create product review error:', error);
    res.status(500).json({ error: 'Failed to post review' });
  }
});

app.delete('/api/products/:id/reviews/:reviewId', requireAuth, async (req: AuthRequest, res) => {
  const productId = Number(req.params.id);
  const reviewId = Number(req.params.reviewId);
  if (!Number.isInteger(productId) || !Number.isInteger(reviewId)) {
    return res.status(400).json({ error: 'Invalid review ID' });
  }
  try {
    const [existing] = await db
      .select()
      .from(productReviews)
      .where(and(eq(productReviews.id, reviewId), eq(productReviews.productId, productId)))
      .limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'Review not found' });
    }
    if (existing.userId !== req.dbUser!.id && req.dbUser!.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete your own review' });
    }
    await db.delete(productReviews).where(eq(productReviews.id, reviewId));
    invalidateProductEngagementCache();
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete product review error:', error);
    res.status(500).json({ error: 'Failed to delete review' });
  }
});

interface TaggedProductSummary {
  id: number;
  nameEn: string;
  nameFa: string;
  brand: string;
  category: string;
  imageUrl: string;
  priceUsd: number;
  priceIrr: number;
  discountPercent: number;
}

async function sanitizeTaggedProductIds(rawIds: number[] | undefined): Promise<number[]> {
  const uniqueIds = Array.from(
    new Set((rawIds || []).filter((id) => Number.isInteger(id) && id > 0))
  ).slice(0, 5);
  if (uniqueIds.length === 0) return [];
  const validRows = await db
    .select({ id: products.id })
    .from(products)
    .where(and(inArray(products.id, uniqueIds), eq(products.status, 'active')));
  const validSet = new Set(validRows.map((r) => r.id));
  return uniqueIds.filter((id) => validSet.has(id));
}

async function loadTaggedProductsMap(ids: number[]): Promise<Map<number, TaggedProductSummary>> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
  const map = new Map<number, TaggedProductSummary>();
  if (uniqueIds.length === 0) return map;
  const rows = await db
    .select({
      id: products.id,
      nameEn: products.nameEn,
      nameFa: products.nameFa,
      brand: products.brand,
      category: products.category,
      imageUrl: products.imageUrl,
      priceUsd: products.priceUsd,
      priceIrr: products.priceIrr,
      discountPercent: products.discountPercent,
    })
    .from(products)
    .where(inArray(products.id, uniqueIds));
  for (const r of rows) {
    map.set(r.id, r);
  }
  return map;
}

async function buildEnrichedTopics(
  topicRows: Array<typeof communityTopics.$inferSelect>,
  viewerUserId: number | null,
  verifiedBuyersForProduct?: Set<number>,
  viewerIsAdmin = false
) {
  const topicIds = topicRows.map((t) => t.id);
  const replyRows =
    topicIds.length > 0
      ? await db
          .select()
          .from(communityReplies)
          .where(inArray(communityReplies.topicId, topicIds))
          .orderBy(asc(communityReplies.createdAt))
      : [];

  const voteRows =
    topicIds.length > 0
      ? await db.select().from(topicVotes).where(inArray(topicVotes.topicId, topicIds))
      : [];

  const allTaggedIds: number[] = [];
  const allAuthorIds: number[] = [];
  for (const t of topicRows) {
    allAuthorIds.push(t.userId);
    if (Array.isArray(t.taggedProductIds)) allTaggedIds.push(...t.taggedProductIds);
  }
  for (const r of replyRows) {
    allAuthorIds.push(r.userId);
    if (Array.isArray(r.taggedProductIds)) allTaggedIds.push(...r.taggedProductIds);
  }
  const [taggedMap, authorAvatarMap] = await Promise.all([
    loadTaggedProductsMap(allTaggedIds),
    loadUsersAvatarMap(allAuthorIds),
  ]);
  const resolveTagged = (ids?: number[] | null): TaggedProductSummary[] =>
    (ids || [])
      .map((pid) => taggedMap.get(pid))
      .filter((p): p is TaggedProductSummary => Boolean(p));

  const repliesByTopic = new Map<
    number,
    Array<{
      id: number;
      topicId: number;
      userId: number;
      authorName: string;
      authorAvatarUrl: string | null;
      authorAvatarSettings: UserAvatarSettings | null;
      body: string;
      taggedProductIds: number[];
      taggedProducts: TaggedProductSummary[];
      createdAt: Date;
      isMine: boolean;
      verifiedBuyer: boolean;
    }>
  >();

  for (const r of replyRows) {
    const list = repliesByTopic.get(r.topicId) || [];
    const replyAvatar = resolveAuthorAvatarForViewer(
      authorAvatarMap.get(r.userId),
      viewerUserId,
      viewerIsAdmin
    );
    list.push({
      id: r.id,
      topicId: r.topicId,
      userId: r.userId,
      authorName: r.authorName,
      ...replyAvatar,
      body: r.body,
      taggedProductIds: r.taggedProductIds || [],
      taggedProducts: resolveTagged(r.taggedProductIds),
      createdAt: r.createdAt,
      isMine: viewerUserId !== null && r.userId === viewerUserId,
      verifiedBuyer: Boolean(verifiedBuyersForProduct?.has(r.userId)),
    });
    repliesByTopic.set(r.topicId, list);
  }

  const votesByTopic = new Map<
    number,
    { likeCount: number; dislikeCount: number; userVote: 1 | -1 | 0 }
  >();
  for (const v of voteRows) {
    const cur = votesByTopic.get(v.topicId) || { likeCount: 0, dislikeCount: 0, userVote: 0 };
    if (v.vote === 1) cur.likeCount += 1;
    else if (v.vote === -1) cur.dislikeCount += 1;
    if (viewerUserId !== null && v.userId === viewerUserId) {
      cur.userVote = v.vote === 1 ? 1 : v.vote === -1 ? -1 : 0;
    }
    votesByTopic.set(v.topicId, cur);
  }

  return topicRows.map((topic) => {
    const replies = repliesByTopic.get(topic.id) || [];
    const voteInfo = votesByTopic.get(topic.id) || {
      likeCount: 0,
      dislikeCount: 0,
      userVote: 0 as const,
    };
    const interactionScore = voteInfo.likeCount + voteInfo.dislikeCount + replies.length;
    const topicAvatar = resolveAuthorAvatarForViewer(
      authorAvatarMap.get(topic.userId),
      viewerUserId,
      viewerIsAdmin
    );
    return {
      ...topic,
      ...topicAvatar,
      taggedProducts: resolveTagged(topic.taggedProductIds),
      isMine: viewerUserId !== null && topic.userId === viewerUserId,
      verifiedBuyer: Boolean(verifiedBuyersForProduct?.has(topic.userId)),
      replyCount: replies.length,
      likeCount: voteInfo.likeCount,
      dislikeCount: voteInfo.dislikeCount,
      userVote: voteInfo.userVote,
      interactionScore,
      replies,
    };
  });
}

// Product-Tagged Community Topics & Q&A Discussions (accessible to both guests and signed-in members)
app.get('/api/products/:id/topics', optionalAuth, async (req: AuthRequest, res) => {
  const productId = Number(req.params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ error: 'Invalid product ID' });
  }
  try {
    await ensureDatabaseSeeded();
    const viewerUserId = req.dbUser?.id ?? null;

    const [allTopicRows, allReplyRows, verifiedBuyers] = await Promise.all([
      db.select().from(communityTopics).orderBy(desc(communityTopics.createdAt)),
      db
        .select({
          topicId: communityReplies.topicId,
          taggedProductIds: communityReplies.taggedProductIds,
        })
        .from(communityReplies),
      loadVerifiedBuyerUserIdsForProduct(productId),
    ]);

    const replyMatchedTopicIds = new Set<number>();
    for (const r of allReplyRows) {
      if (Array.isArray(r.taggedProductIds) && r.taggedProductIds.includes(productId)) {
        replyMatchedTopicIds.add(r.topicId);
      }
    }

    const matchingTopics = allTopicRows.filter(
      (t) =>
        (Array.isArray(t.taggedProductIds) && t.taggedProductIds.includes(productId)) ||
        replyMatchedTopicIds.has(t.id)
    );

    const enriched = await buildEnrichedTopics(
      matchingTopics,
      viewerUserId,
      verifiedBuyers,
      req.dbUser?.role === 'admin'
    );
    enriched.sort((a, b) => {
      if (b.interactionScore !== a.interactionScore) {
        return b.interactionScore - a.interactionScore;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const payload = {
      topics: enriched,
      totalCount: enriched.length,
      viewerHasPurchased: viewerUserId !== null && verifiedBuyers.has(viewerUserId),
    };

    if (viewerUserId !== null) {
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json(payload);
    }

    return sendPublicCachedJson(
      req,
      res,
      payload,
      'public, max-age=30, s-maxage=120, stale-while-revalidate=300'
    );
  } catch (error) {
    console.error('Failed to load product tagged topics:', error);
    res.status(500).json({ error: 'Failed to load product topics' });
  }
});

// Community Topics & Q&A Discussions
app.get('/api/topics', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser!.id;
    const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';

    const conditions = [];
    if (filter === 'mine') {
      conditions.push(eq(communityTopics.userId, userId));
    } else if (filter === 'others') {
      conditions.push(ne(communityTopics.userId, userId));
    }
    if (category && category !== 'all') {
      conditions.push(eq(communityTopics.category, category));
    }

    const topicRows =
      conditions.length > 0
        ? await db
            .select()
            .from(communityTopics)
            .where(and(...conditions))
            .orderBy(desc(communityTopics.createdAt))
        : await db.select().from(communityTopics).orderBy(desc(communityTopics.createdAt));

    const enriched = await buildEnrichedTopics(
      topicRows,
      userId,
      undefined,
      req.dbUser?.role === 'admin'
    );

    if (filter === 'most_interactive' || req.query.sort === 'most_interactive') {
      enriched.sort((a, b) => {
        if (b.interactionScore !== a.interactionScore) {
          return b.interactionScore - a.interactionScore;
        }
        if (b.likeCount !== a.likeCount) {
          return b.likeCount - a.likeCount;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }

    res.json(enriched);
  } catch (error) {
    console.error('Failed to load community topics:', error);
    res.status(500).json({ error: 'Failed to load community topics' });
  }
});

const topicVoteSchema = z.object({
  vote: z.union([z.literal(1), z.literal(-1)]),
});

app.post('/api/topics/:id/vote', requireAuth, async (req: AuthRequest, res) => {
  const topicId = Number(req.params.id);
  const parsed = topicVoteSchema.safeParse(req.body);
  if (!Number.isInteger(topicId) || topicId <= 0 || !parsed.success) {
    return res.status(400).json({ error: 'Invalid vote payload' });
  }
  try {
    const userId = req.dbUser!.id;
    const [topic] = await db
      .select()
      .from(communityTopics)
      .where(eq(communityTopics.id, topicId))
      .limit(1);
    if (!topic) {
      return res.status(404).json({ error: 'Topic not found' });
    }

    const [existing] = await db
      .select()
      .from(topicVotes)
      .where(and(eq(topicVotes.topicId, topicId), eq(topicVotes.userId, userId)))
      .limit(1);

    let nextUserVote: 1 | -1 | 0 = parsed.data.vote;
    if (existing) {
      if (existing.vote === parsed.data.vote) {
        await db.delete(topicVotes).where(eq(topicVotes.id, existing.id));
        nextUserVote = 0;
      } else {
        await db
          .update(topicVotes)
          .set({ vote: parsed.data.vote })
          .where(eq(topicVotes.id, existing.id));
      }
    } else {
      await db.insert(topicVotes).values({
        topicId,
        userId,
        vote: parsed.data.vote,
      });
    }

    const updatedVotes = await db
      .select()
      .from(topicVotes)
      .where(eq(topicVotes.topicId, topicId));
    const [{ value: replyTotal }] = await db
      .select({ value: count() })
      .from(communityReplies)
      .where(eq(communityReplies.topicId, topicId));

    const likeCount = updatedVotes.filter((v) => v.vote === 1).length;
    const dislikeCount = updatedVotes.filter((v) => v.vote === -1).length;

    invalidateProductEngagementCache();
    res.json({
      topicId,
      likeCount,
      dislikeCount,
      userVote: nextUserVote,
      interactionScore: likeCount + dislikeCount + Number(replyTotal),
    });
  } catch (error) {
    console.error('Topic vote error:', error);
    res.status(500).json({ error: 'Failed to save reaction' });
  }
});

const createTopicSchema = z.object({
  title: z.string().trim().min(3).max(180),
  body: z.string().trim().min(6).max(2000),
  category: z.enum(['skincare', 'haircare', 'routine', 'ingredients']).default('skincare'),
  taggedProductIds: z.array(z.number().int().positive()).max(5).optional().default([]),
});

app.post('/api/topics', requireAuth, async (req: AuthRequest, res) => {
  const parsed = createTopicSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter a valid title and question' });
  }
  try {
    const userId = req.dbUser!.id;
    const [profile] = await db
      .select({ skinType: skinProfiles.skinType })
      .from(skinProfiles)
      .where(eq(skinProfiles.userId, userId))
      .limit(1);

    const validTaggedIds = await sanitizeTaggedProductIds(parsed.data.taggedProductIds);
    const taggedMap = await loadTaggedProductsMap(validTaggedIds);

    const authorName =
      req.dbUser!.displayName?.trim() ||
      (req.dbUser!.email &&
      !req.dbUser!.email.endsWith('@beautyt.local') &&
      !req.dbUser!.email.endsWith('@cafebeauty.local') &&
      !req.dbUser!.email.endsWith('@cafebioty.local')
        ? req.dbUser!.email.split('@')[0]
        : 'cafebioty Member');

    const [created] = await db
      .insert(communityTopics)
      .values({
        userId,
        authorName,
        title: parsed.data.title,
        body: parsed.data.body,
        category: parsed.data.category,
        skinTypeTag: profile?.skinType || null,
        taggedProductIds: validTaggedIds,
      })
      .returning();

    invalidateProductEngagementCache();
    const authorAvatar = resolveAuthorAvatarForViewer(
      {
        id: userId,
        avatarUrl: req.dbUser!.avatarUrl ?? null,
        avatarSettings: req.dbUser!.avatarSettings ?? null,
      },
      userId,
      req.dbUser!.role === 'admin'
    );
    res.status(201).json({
      ...created,
      ...authorAvatar,
      taggedProducts: validTaggedIds
        .map((pid) => taggedMap.get(pid))
        .filter((p): p is TaggedProductSummary => Boolean(p)),
      isMine: true,
      replyCount: 0,
      likeCount: 0,
      dislikeCount: 0,
      userVote: 0,
      interactionScore: 0,
      replies: [],
    });
  } catch (error) {
    console.error('Create community topic error:', error);
    res.status(500).json({ error: 'Failed to publish topic' });
  }
});

const createReplySchema = z.object({
  body: z.string().trim().min(2).max(1200),
  taggedProductIds: z.array(z.number().int().positive()).max(5).optional().default([]),
});

app.post('/api/topics/:id/replies', requireAuth, async (req: AuthRequest, res) => {
  const topicId = Number(req.params.id);
  const parsed = createReplySchema.safeParse(req.body);
  if (!Number.isInteger(topicId) || topicId <= 0 || !parsed.success) {
    return res.status(400).json({ error: 'Please enter a valid reply' });
  }
  try {
    const [topic] = await db
      .select()
      .from(communityTopics)
      .where(eq(communityTopics.id, topicId))
      .limit(1);
    if (!topic) {
      return res.status(404).json({ error: 'Topic not found' });
    }

    const validTaggedIds = await sanitizeTaggedProductIds(parsed.data.taggedProductIds);
    const taggedMap = await loadTaggedProductsMap(validTaggedIds);

    const authorName =
      req.dbUser!.displayName?.trim() ||
      (req.dbUser!.email &&
      !req.dbUser!.email.endsWith('@beautyt.local') &&
      !req.dbUser!.email.endsWith('@cafebeauty.local') &&
      !req.dbUser!.email.endsWith('@cafebioty.local')
        ? req.dbUser!.email.split('@')[0]
        : 'cafebioty Member');

    const [created] = await db
      .insert(communityReplies)
      .values({
        topicId,
        userId: req.dbUser!.id,
        authorName,
        body: parsed.data.body,
        taggedProductIds: validTaggedIds,
      })
      .returning();

    invalidateProductEngagementCache();
    const authorAvatar = resolveAuthorAvatarForViewer(
      {
        id: req.dbUser!.id,
        avatarUrl: req.dbUser!.avatarUrl ?? null,
        avatarSettings: req.dbUser!.avatarSettings ?? null,
      },
      req.dbUser!.id,
      req.dbUser!.role === 'admin'
    );
    res.status(201).json({
      ...created,
      ...authorAvatar,
      taggedProducts: validTaggedIds
        .map((pid) => taggedMap.get(pid))
        .filter((p): p is TaggedProductSummary => Boolean(p)),
      isMine: true,
    });
  } catch (error) {
    console.error('Create topic reply error:', error);
    res.status(500).json({ error: 'Failed to publish reply' });
  }
});

app.delete('/api/topics/:id', requireAuth, async (req: AuthRequest, res) => {
  const topicId = Number(req.params.id);
  if (!Number.isInteger(topicId) || topicId <= 0) {
    return res.status(400).json({ error: 'Invalid topic ID' });
  }
  try {
    const [existing] = await db
      .select()
      .from(communityTopics)
      .where(eq(communityTopics.id, topicId))
      .limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'Topic not found' });
    }
    if (existing.userId !== req.dbUser!.id && req.dbUser!.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete your own topic' });
    }
    await db.delete(communityTopics).where(eq(communityTopics.id, topicId));
    invalidateProductEngagementCache();
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete topic error:', error);
    res.status(500).json({ error: 'Failed to delete topic' });
  }
});

app.delete('/api/topics/:id/replies/:replyId', requireAuth, async (req: AuthRequest, res) => {
  const topicId = Number(req.params.id);
  const replyId = Number(req.params.replyId);
  if (!Number.isInteger(topicId) || !Number.isInteger(replyId)) {
    return res.status(400).json({ error: 'Invalid reply ID' });
  }
  try {
    const [existing] = await db
      .select()
      .from(communityReplies)
      .where(and(eq(communityReplies.id, replyId), eq(communityReplies.topicId, topicId)))
      .limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'Reply not found' });
    }
    if (existing.userId !== req.dbUser!.id && req.dbUser!.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete your own reply' });
    }
    await db.delete(communityReplies).where(eq(communityReplies.id, replyId));
    invalidateProductEngagementCache();
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete reply error:', error);
    res.status(500).json({ error: 'Failed to delete reply' });
  }
});

// Phone & OTP helpers
function toEnglishDigits(raw: string): string {
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const pIdx = persianDigits.indexOf(ch);
    const aIdx = arabicDigits.indexOf(ch);
    if (pIdx !== -1) out += String(pIdx);
    else if (aIdx !== -1) out += String(aIdx);
    else out += ch;
  }
  return out;
}

function extractNormalizedPhoneDigits(raw: string): string {
  const normalized = toEnglishDigits(raw.trim());
  let converted = '';
  for (const ch of normalized) {
    if (/[\d+]/.test(ch)) converted += ch;
  }
  // Keep '+' only at index 0
  if (converted.includes('+')) {
    converted = (converted.startsWith('+') ? '+' : '') + converted.replace(/\+/g, '');
  }
  if (converted.startsWith('00')) converted = '+' + converted.slice(2);
  if (/^\+980\d{9,10}$/.test(converted)) converted = '+98' + converted.slice(4);
  else if (/^989\d{9}$/.test(converted)) converted = '+' + converted;
  else if (/^09\d{9}$/.test(converted)) converted = '+98' + converted.slice(1);
  else if (/^9\d{9}$/.test(converted)) converted = '+98' + converted;
  else if (/^0\d{9,10}$/.test(converted)) converted = '+98' + converted.slice(1);
  return converted;
}

function normalizePhone(raw: string): string | null {
  const converted = extractNormalizedPhoneDigits(raw);
  if (!/^\+\d{10,15}$/.test(converted)) {
    if (/^\d{10,15}$/.test(converted)) return '+' + converted;
    return null;
  }
  return converted;
}

function normalizeAdminPhone(raw: string): string | null {
  const converted = extractNormalizedPhoneDigits(raw);
  if (/^\+\d{7,15}$/.test(converted)) return converted;
  if (/^\d{10,15}$/.test(converted)) return '+' + converted;
  if (/^\d{7,9}$/.test(converted)) return converted;
  return null;
}

function normalizeAdminIdentifier(raw: string): string | null {
  const trimmed = toEnglishDigits(raw).trim();
  if (trimmed.length < 3 || trimmed.length > 80) return null;
  if (/^[+\d\s().-]+$/.test(trimmed)) {
    const digitCount = trimmed.replace(/\D/g, '').length;
    if (digitCount >= 7) {
      return normalizeAdminPhone(trimmed);
    }
  }
  const normalizedUsername = trimmed.replace(/\s+/g, '').toLowerCase();
  if (normalizedUsername.length < 3) return null;
  return normalizedUsername;
}

const otpRateWindow = new Map<string, { count: number; resetAt: number }>();
function checkOtpRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = otpRateWindow.get(key);
  if (!entry || entry.resetAt < now) {
    pruneRateWindowIfFull(otpRateWindow, now);
    otpRateWindow.set(key, { count: 1, resetAt: now + 5 * 60_000 });
    return true;
  }
  if (entry.count >= 6) return false;
  entry.count += 1;
  return true;
}

app.post('/api/auth/otp/request', async (req, res) => {
  const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
  const phone = normalizePhone(rawPhone);
  if (!phone) {
    return res.status(400).json({ error: 'Invalid phone number. Use format like 09123456789 or +989123456789' });
  }
  if (!checkOtpRateLimit(`${req.ip}:${phone}`)) {
    return res.status(429).json({ error: 'Too many OTP requests. Please wait a few minutes.' });
  }
  try {
    const code = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHash = crypto.scryptSync(code, salt, 32).toString('hex');
    const expiresAt = new Date(Date.now() + 5 * 60_000);

    await db.update(otpCodes).set({ consumed: true }).where(eq(otpCodes.phone, phone));
    const [insertedOtp] = await db
      .insert(otpCodes)
      .values({ phone, codeHash, salt, expiresAt })
      .returning({ id: otpCodes.id });

    let smsResult;
    try {
      smsResult = await sendKavenegarOtpSms(phone, code);
    } catch (smsErr) {
      await db.update(otpCodes).set({ consumed: true }).where(eq(otpCodes.id, insertedOtp.id));
      console.error('Kavenegar OTP send failed:', smsErr);
      return res.status(502).json({
        error: smsErr instanceof Error ? smsErr.message : 'ارسال پیامک تایید با خطا مواجه شد',
      });
    }

    const isSandbox = smsResult.mode === 'sandbox';
    res.json({
      sent: true,
      phone,
      expiresInSeconds: 300,
      smsMode: smsResult.mode,
      ...(isSandbox ? { sandboxCode: code } : {}),
    });
  } catch (error) {
    console.error('OTP request error:', error);
    res.status(500).json({ error: 'Failed to generate OTP code' });
  }
});

app.post('/api/auth/otp/verify', async (req, res) => {
  const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
  const code = typeof req.body?.code === 'string' ? toEnglishDigits(req.body.code.trim()) : '';
  const displayName =
    typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 80) : undefined;
  const phone = normalizePhone(rawPhone);
  if (!phone || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Enter a valid phone number and 6-digit code' });
  }
  if (!checkOtpRateLimit(`verify:${req.ip}:${phone}`)) {
    return res.status(429).json({ error: 'Too many verification attempts. Please wait a few minutes.' });
  }
  try {
    await ensureDatabaseSeeded();
    const [otpRow] = await db
      .select()
      .from(otpCodes)
      .where(and(eq(otpCodes.phone, phone), eq(otpCodes.consumed, false)))
      .orderBy(desc(otpCodes.createdAt))
      .limit(1);

    if (!otpRow || otpRow.expiresAt < new Date() || otpRow.attempts >= 5) {
      return res.status(401).json({ error: 'OTP expired or invalid. Request a new code.' });
    }

    const candidateHash = crypto.scryptSync(code, otpRow.salt, 32);
    const storedHash = Buffer.from(otpRow.codeHash, 'hex');
    if (candidateHash.length !== storedHash.length || !crypto.timingSafeEqual(candidateHash, storedHash)) {
      await db
        .update(otpCodes)
        .set({ attempts: sql`${otpCodes.attempts} + 1` })
        .where(and(eq(otpCodes.id, otpRow.id), lt(otpCodes.attempts, 5)));
      return res.status(401).json({ error: 'Incorrect verification code' });
    }

    await db.update(otpCodes).set({ consumed: true }).where(eq(otpCodes.id, otpRow.id));

    const phoneUid = `phone:${phone}`;
    let [user] = await db.select().from(users).where(eq(users.phone, phone)).limit(1);
    if (!user) {
      [user] = await db.select().from(users).where(eq(users.uid, phoneUid)).limit(1);
    }
    if (!user) {
      const [created] = await db
        .insert(users)
        .values({
          uid: phoneUid,
          email: `${phone.replace('+', '')}@phone.beautyt.local`,
          phone,
          displayName: displayName || phone,
          role: 'user',
        })
        .returning();
      user = created;
    } else if (displayName && !user.displayName) {
      const [updated] = await db
        .update(users)
        .set({ displayName })
        .where(eq(users.id, user.id))
        .returning();
      user = updated;
    }

    const token = signOtpSessionToken(user.uid);
    setOtpAuthCookie(req, res, token);
    res.json({ token, user: serializeUserForClient(user) });
  } catch (error) {
    console.error('OTP verify error:', error);
    res.status(500).json({ error: 'Failed to verify OTP code' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  clearOtpAuthCookie(req, res);
  clearAdminAuthCookie(req, res);
  res.json({ ok: true });
});

// Authenticated user session & preferences
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDatabaseSeeded();
    const user = req.dbUser!;
    const [profile] = await db
      .select()
      .from(skinProfiles)
      .where(eq(skinProfiles.userId, user.id))
      .limit(1);
    res.json({ user: serializeUserForClient(user), skinProfile: profile || null });
  } catch (error) {
    console.error('Failed to fetch user profile:', error);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

const updateUserPrefsSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  phone: z.string().min(8).max(25).optional(),
  preferredLanguage: z.enum(['en', 'fa']).optional(),
  preferredCurrency: z.enum(['USD', 'IRR']).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  privacyRetentionDays: z.number().int().min(1).max(365).optional(),
  consentAccepted: z.boolean().optional(),
});

app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
  const parsed = updateUserPrefsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid preferences payload' });
  }
  try {
    const patchData: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.phone) {
      const normalized = normalizePhone(parsed.data.phone);
      if (!normalized) {
        return res.status(400).json({ error: 'Invalid phone number' });
      }
      patchData.phone = normalized;
    }
    const [updated] = await db
      .update(users)
      .set(patchData)
      .where(eq(users.id, req.dbUser!.id))
      .returning();
    res.json(serializeUserForClient(updated));
  } catch (error) {
    console.error('Failed to update preferences:', error);
    res.status(500).json({ error: 'Failed to update preferences' });
  }
});

const avatarSettingsSchema = z.object({
  zoom: z.number().min(1).max(2.5).optional(),
  offsetX: z.number().min(0).max(100).optional(),
  offsetY: z.number().min(0).max(100).optional(),
  shape: z.enum(['circle', 'squircle']).optional(),
  ringStyle: z.enum(['rose', 'pearl', 'minimal']).optional(),
  filter: z.enum(['natural', 'warm', 'mono']).optional(),
  showInCommunity: z.boolean().optional(),
  preset: z.enum(['ultra', 'balanced', 'hd']).optional(),
  originalBytes: z.number().int().positive().max(25_000_000).optional(),
});

const updateAvatarSchema = z.object({
  imageDataUrl: z.string().min(32).max(400_000).optional(),
  settings: avatarSettingsSchema.optional(),
});

// Compressed profile photo upload & framing/privacy settings update
app.put('/api/me/avatar', requireAuth, async (req: AuthRequest, res) => {
  const parsed = updateAvatarSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid profile picture or settings payload' });
  }
  try {
    let nextAvatarUrl = req.dbUser!.avatarUrl ?? null;
    const prevSettings = req.dbUser!.avatarSettings
      ? normalizeAvatarSettings(req.dbUser!.avatarSettings)
      : normalizeAvatarSettings();

    let compressedBytes = prevSettings.compressedBytes;
    if (parsed.data.imageDataUrl) {
      let validated;
      try {
        validated = parseAndValidateAvatarDataUrl(parsed.data.imageDataUrl);
      } catch (validationErr) {
        return res.status(400).json({
          error:
            validationErr instanceof Error
              ? validationErr.message
              : 'Invalid profile picture image',
        });
      }
      nextAvatarUrl = validated.normalizedDataUrl;
      compressedBytes = validated.byteLength;
    }

    const mergedSettings = normalizeAvatarSettings({
      ...prevSettings,
      ...(parsed.data.settings || {}),
      ...(compressedBytes ? { compressedBytes } : {}),
      version: Date.now(),
    });

    const [updated] = await db
      .update(users)
      .set({
        avatarUrl: nextAvatarUrl,
        avatarSettings: mergedSettings,
      })
      .where(eq(users.id, req.dbUser!.id))
      .returning();

    invalidateProductEngagementCache();
    res.json({ user: serializeUserForClient(updated) });
  } catch (error) {
    console.error('Update avatar error:', error);
    res.status(500).json({ error: 'Failed to save profile picture' });
  }
});

// Revert profile photo back to default CB Brand Logo
app.delete('/api/me/avatar', requireAuth, async (req: AuthRequest, res) => {
  try {
    const prevSettings = req.dbUser!.avatarSettings
      ? normalizeAvatarSettings(req.dbUser!.avatarSettings)
      : normalizeAvatarSettings();
    const cleanedSettings: UserAvatarSettings = {
      zoom: 1,
      offsetX: 50,
      offsetY: 50,
      shape: prevSettings.shape,
      ringStyle: prevSettings.ringStyle,
      filter: 'natural',
      showInCommunity: prevSettings.showInCommunity,
      preset: prevSettings.preset,
      version: Date.now(),
    };

    const [updated] = await db
      .update(users)
      .set({
        avatarUrl: null,
        avatarSettings: cleanedSettings,
      })
      .where(eq(users.id, req.dbUser!.id))
      .returning();

    invalidateProductEngagementCache();
    res.json({ user: serializeUserForClient(updated) });
  } catch (error) {
    console.error('Delete avatar error:', error);
    res.status(500).json({ error: 'Failed to reset profile picture' });
  }
});

// Cached binary avatar delivery endpoint with privacy visibility check
app.get('/api/users/:id/avatar', optionalAuth, async (req: AuthRequest, res) => {
  const targetUserId = Number(req.params.id);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({ error: 'Invalid user ID' });
  }
  try {
    const [target] = await db
      .select({
        id: users.id,
        avatarUrl: users.avatarUrl,
        avatarSettings: users.avatarSettings,
      })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (!target || !target.avatarUrl) {
      return res.status(404).json({ error: 'Avatar not set' });
    }

    const settings = target.avatarSettings ? normalizeAvatarSettings(target.avatarSettings) : null;
    const isOwnerOrAdmin =
      req.dbUser?.id === target.id || req.dbUser?.role === 'admin';
    if (settings && settings.showInCommunity === false && !isOwnerOrAdmin) {
      return res.status(404).json({ error: 'Avatar hidden' });
    }

    const decoded = decodeStoredAvatarBuffer(target.avatarUrl);
    if (!decoded) {
      return res.status(404).json({ error: 'Avatar unavailable' });
    }

    const hasVersion = typeof req.query.v === 'string' && req.query.v.trim().length > 0;
    res.setHeader('Content-Type', decoded.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader(
      'Cache-Control',
      settings?.showInCommunity === false
        ? 'private, no-store'
        : hasVersion
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=300, stale-while-revalidate=600'
    );
    return res.send(decoded.buffer);
  } catch (error) {
    console.error('Serve user avatar error:', error);
    return res.status(500).json({ error: 'Failed to serve avatar' });
  }
});

// Saved Addresses CRUD
const addressSchema = z.object({
  label: z.string().min(1).max(40).default('Home'),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(30),
  address: z.string().min(5).max(300),
  province: z.string().max(80).default(''),
  city: z.string().min(2).max(80),
  postalCode: z.string().min(3).max(20),
  isDefault: z.boolean().default(false),
});

app.get('/api/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(savedAddresses)
      .where(eq(savedAddresses.userId, req.dbUser!.id))
      .orderBy(desc(savedAddresses.isDefault), desc(savedAddresses.id));
    res.json(rows);
  } catch (error) {
    console.error('Addresses fetch error:', error);
    res.status(500).json({ error: 'Failed to load addresses' });
  }
});

app.post('/api/addresses', requireAuth, async (req: AuthRequest, res) => {
  const parsed = addressSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid address fields' });
  try {
    const userId = req.dbUser!.id;
    const existing = await db
      .select({ id: savedAddresses.id })
      .from(savedAddresses)
      .where(eq(savedAddresses.userId, userId));
    const shouldBeDefault = parsed.data.isDefault || existing.length === 0;
    if (shouldBeDefault) {
      await db
        .update(savedAddresses)
        .set({ isDefault: false })
        .where(eq(savedAddresses.userId, userId));
    }
    const [created] = await db
      .insert(savedAddresses)
      .values({ userId, ...parsed.data, isDefault: shouldBeDefault })
      .returning();
    res.json(created);
  } catch (error) {
    console.error('Address create error:', error);
    res.status(500).json({ error: 'Failed to save address' });
  }
});

app.patch('/api/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = addressSchema.partial().safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    return res.status(400).json({ error: 'Invalid address update' });
  }
  try {
    const userId = req.dbUser!.id;
    if (parsed.data.isDefault) {
      await db
        .update(savedAddresses)
        .set({ isDefault: false })
        .where(eq(savedAddresses.userId, userId));
    }
    const [updated] = await db
      .update(savedAddresses)
      .set(parsed.data)
      .where(and(eq(savedAddresses.id, id), eq(savedAddresses.userId, userId)))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Address not found' });
    res.json(updated);
  } catch (error) {
    console.error('Address update error:', error);
    res.status(500).json({ error: 'Failed to update address' });
  }
});

app.delete('/api/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid address ID' });
  try {
    await db
      .delete(savedAddresses)
      .where(and(eq(savedAddresses.id, id), eq(savedAddresses.userId, req.dbUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Address delete error:', error);
    res.status(500).json({ error: 'Failed to delete address' });
  }
});

const skinProfileSchema = z.object({
  skinType: z.enum(['dry', 'oily', 'combination', 'normal', 'sensitive']),
  oilyAreas: z.array(z.string()).default([]),
  dryAreas: z.array(z.string()).default([]),
  sensitivityLevel: z.enum(['low', 'moderate', 'high']),
  concerns: z.array(z.string()).default([]),
  currentProducts: z.string().max(1000).default(''),
  productReactions: z.string().max(1000).default(''),
  allergies: z.array(z.string()).default([]),
  sunscreenHabit: z.enum(['daily', 'sometimes', 'rarely', 'never']).default('sometimes'),
  goals: z.array(z.string()).default([]),
  isPregnant: z.boolean().default(false),
  isBreastfeeding: z.boolean().default(false),
  activeMedications: z.string().max(500).default(''),
  budgetMin: z.number().int().min(0).max(500_000_000).default(2_000_000),
  budgetPreferred: z.number().int().min(0).max(500_000_000).default(6_500_000),
  budgetMax: z.number().int().min(0).max(500_000_000).default(12_000_000),
  routineTier: z.enum(['basic', 'balanced', 'advanced']).default('balanced'),
});

app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  const parsed = skinProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid skin profile details' });
  }
  try {
    const userId = req.dbUser!.id;
    const [saved] = await db
      .insert(skinProfiles)
      .values({ userId, ...parsed.data })
      .onConflictDoUpdate({
        target: skinProfiles.userId,
        set: { ...parsed.data, updatedAt: new Date() },
      })
      .returning();
    res.json(saved);
  } catch (error) {
    console.error('Failed to save skin profile:', error);
    res.status(500).json({ error: 'Failed to save skin profile' });
  }
});

// Helper to gather complete holistic user context (profile + visual scan + active routine + journey)
async function buildFullUserBeautyContext(userId: number) {
  const [profile] = await db.select().from(skinProfiles).where(eq(skinProfiles.userId, userId)).limit(1);
  const [latestAssessment] = await db
    .select()
    .from(assessments)
    .where(eq(assessments.userId, userId))
    .orderBy(desc(assessments.createdAt))
    .limit(1);
  const [activeRoutine] = await db
    .select()
    .from(routines)
    .where(and(eq(routines.userId, userId), eq(routines.isActive, true)))
    .orderBy(desc(routines.createdAt))
    .limit(1);

  let activeSteps: Array<{ period: string; scheduledTime: string; product: ProductCandidate }> = [];
  if (activeRoutine) {
    const joined = await db
      .select({ step: routineSteps, product: products })
      .from(routineSteps)
      .innerJoin(products, eq(routineSteps.productId, products.id))
      .where(eq(routineSteps.routineId, activeRoutine.id));
    activeSteps = joined.map((j) => ({
      period: j.step.period,
      scheduledTime: j.step.scheduledTime,
      product: j.product as ProductCandidate,
    }));
  }

  const recentJourney = await db
    .select()
    .from(skinJourneyEntries)
    .where(eq(skinJourneyEntries.userId, userId))
    .orderBy(desc(skinJourneyEntries.createdAt))
    .limit(3);

  const recentTrackingCheckins = await db
    .select({
      id: skinProgressCheckins.id,
      sequenceNumber: skinProgressCheckins.sequenceNumber,
      isBaseline: skinProgressCheckins.isBaseline,
      overallScoreBefore: skinProgressCheckins.overallScoreBefore,
      overallScoreAfter: skinProgressCheckins.overallScoreAfter,
      overallChangePercent: skinProgressCheckins.overallChangePercent,
      metrics: skinProgressCheckins.metrics,
      summaryFa: skinProgressCheckins.summaryFa,
      routineSuggestionFa: skinProgressCheckins.routineSuggestionFa,
      isApproximate: skinProgressCheckins.isApproximate,
      createdAt: skinProgressCheckins.createdAt,
    })
    .from(skinProgressCheckins)
    .where(eq(skinProgressCheckins.userId, userId))
    .orderBy(desc(skinProgressCheckins.createdAt))
    .limit(5);

  const profileSummary = profile
    ? `Skin type: ${profile.skinType}, Sensitivity: ${profile.sensitivityLevel}, Concerns: ${profile.concerns.join(', ') || 'none'}, Current products: ${profile.currentProducts || 'none'}, Reactions: ${profile.productReactions || 'none'}, Allergies: ${profile.allergies.join(', ') || 'none'}, Sunscreen habit: ${profile.sunscreenHabit}, Pregnant: ${profile.isPregnant}, Breastfeeding: ${profile.isBreastfeeding}, Tier: ${profile.routineTier}`
    : 'No questionnaire saved yet.';

  const visualObservationsSummary =
    latestAssessment && latestAssessment.visualObservations.length > 0
      ? `Scan summary: ${latestAssessment.aiSummaryEn} | Observations: ${JSON.stringify(latestAssessment.visualObservations)}`
      : 'No recent facial/scalp photographs analyzed yet.';

  const activeRoutineSummary =
    activeSteps.length > 0
      ? activeSteps
          .map(
            (s) =>
              `${s.period} (${s.scheduledTime}): ${s.product.nameEn} [${s.product.category}, actives: ${s.product.activeIngredients.map((a) => `${a.name} ${a.concentration}`).join(', ')}]`
          )
          .join('; ')
      : 'No active routine saved yet.';

  const journeySummary =
    recentJourney.length > 0
      ? recentJourney
          .map((j) => `${j.entryDate} (tolerance ${j.toleranceScore}/5, adherence ${j.adherencePercent}%): ${j.reportedChangesEn}`)
          .join(' | ')
      : 'No skin journey check-ins recorded yet.';

  const skinTrackingSummary =
    recentTrackingCheckins.length > 0
      ? recentTrackingCheckins
          .map((c) => {
            const topMetrics = (c.metrics || [])
              .map((m) => `${m.label_fa}: ${m.score_after}/100 (${m.change_percent >= 0 ? '+' : ''}${m.change_percent}%, ${m.direction})`)
              .join('، ');
            return `Check-in #${c.sequenceNumber} (${new Date(c.createdAt).toISOString().slice(0, 10)}${c.isBaseline ? ', baseline' : ''}${c.isApproximate ? ', approximate' : ''}): overall ${c.overallScoreBefore ?? c.overallScoreAfter} -> ${c.overallScoreAfter} (${c.overallChangePercent >= 0 ? '+' : ''}${c.overallChangePercent}%). Metrics: [${topMetrics}]. Summary: ${c.summaryFa}${c.routineSuggestionFa ? ` | Suggested adjustment: ${c.routineSuggestionFa}` : ''}`;
          })
          .join('\n')
      : 'No weekly photo tracking check-ins submitted yet.';

  return {
    profile: (profile || null) as (SkinProfileInput & { sunscreenHabit?: string }) | null,
    latestAssessment: latestAssessment || null,
    activeRoutine: activeRoutine || null,
    activeSteps,
    recentJourney,
    recentTrackingCheckins,
    profileSummary,
    visualObservationsSummary,
    activeRoutineSummary,
    journeySummary,
    skinTrackingSummary,
  };
}

// Vision facial observation endpoint (optional scan)
const visionSchema = z.object({
  images: z
    .array(
      z.object({
        angle: z.enum(['front', 'left', 'right']),
        base64Data: z.string().min(50),
        mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
      })
    )
    .min(1)
    .max(3),
  notes: z.string().max(500).optional(),
});

app.post('/api/ai/vision-analyze', requireAuth, aiRateLimit, async (req: AuthRequest, res) => {
  const parsed = visionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid facial image payload' });
  }
  try {
    const result = await analyzeFacialImagesWithGemini(
      req.dbUser!.id,
      parsed.data.images,
      parsed.data.notes
    );
    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      action: 'vision_analysis',
      resource: 'assessment',
    });
    res.json(result);
  } catch (error: unknown) {
    console.error('Vision AI analysis error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Facial observation service failed',
    });
  }
});

// Full personalized consultation + deterministic routine generation
const generateRoutineSchema = z.object({
  profile: skinProfileSchema,
  visualAnalysis: z
    .object({
      hasImages: z.boolean().default(false),
      imageQuality: z.any().optional(),
      observations: z.array(z.any()).default([]),
      limitationsEn: z.string().optional(),
      limitationsFa: z.string().optional(),
    })
    .optional(),
});

app.post('/api/assessments/generate-routine', requireAuth, aiRateLimit, async (req: AuthRequest, res) => {
  const parsed = generateRoutineSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid assessment input' });
  }
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser!.id;
    const { profile, visualAnalysis } = parsed.data;

    // 1. Save updated skin profile
    await db
      .insert(skinProfiles)
      .values({ userId, ...profile })
      .onConflictDoUpdate({
        target: skinProfiles.userId,
        set: { ...profile, updatedAt: new Date() },
      });

    // 2. Deterministic safety + product selection from PostgreSQL catalog
    const catalog = (await db.select().from(products)) as ProductCandidate[];
    const plan = evaluateDeterministicSafetyAndProducts(profile, catalog);

    const orderedSelection: Array<{
      product: ProductCandidate;
      period: 'morning' | 'evening' | 'weekly';
      stepOrder: number;
      scheduledTime: string;
    }> = [];

    if (plan.selectedProducts.cleanser) {
      orderedSelection.push({
        product: plan.selectedProducts.cleanser,
        period: 'morning',
        stepOrder: 1,
        scheduledTime: '07:30',
      });
      orderedSelection.push({
        product: plan.selectedProducts.cleanser,
        period: 'evening',
        stepOrder: 1,
        scheduledTime: '21:15',
      });
    }
    if (plan.selectedProducts.toner) {
      orderedSelection.push({
        product: plan.selectedProducts.toner,
        period: 'morning',
        stepOrder: 2,
        scheduledTime: '07:32',
      });
      orderedSelection.push({
        product: plan.selectedProducts.toner,
        period: 'evening',
        stepOrder: 2,
        scheduledTime: '21:17',
      });
    }
    if (plan.selectedProducts.serum) {
      orderedSelection.push({
        product: plan.selectedProducts.serum,
        period: 'morning',
        stepOrder: 3,
        scheduledTime: '07:34',
      });
    }
    if (plan.selectedProducts.treatment) {
      orderedSelection.push({
        product: plan.selectedProducts.treatment,
        period: 'evening',
        stepOrder: 3,
        scheduledTime: '21:20',
      });
    }
    if (plan.selectedProducts.moisturizer) {
      orderedSelection.push({
        product: plan.selectedProducts.moisturizer,
        period: 'morning',
        stepOrder: 4,
        scheduledTime: '07:37',
      });
      orderedSelection.push({
        product: plan.selectedProducts.moisturizer,
        period: 'evening',
        stepOrder: 4,
        scheduledTime: '21:24',
      });
    }
    if (plan.selectedProducts.sunscreen) {
      orderedSelection.push({
        product: plan.selectedProducts.sunscreen,
        period: 'morning',
        stepOrder: 5,
        scheduledTime: '07:40',
      });
    }
    if (plan.selectedProducts.mask) {
      orderedSelection.push({
        product: plan.selectedProducts.mask,
        period: 'weekly',
        stepOrder: 1,
        scheduledTime: '21:30',
      });
    }
    if (plan.selectedProducts.hairCare) {
      orderedSelection.push({
        product: plan.selectedProducts.hairCare,
        period: plan.selectedProducts.hairCare.category === 'hair_masks' || plan.selectedProducts.hairCare.category === 'scalp_care' ? 'weekly' : 'evening',
        stepOrder: plan.selectedProducts.hairCare.category === 'hair_masks' || plan.selectedProducts.hairCare.category === 'scalp_care' ? 2 : 5,
        scheduledTime: '21:28',
      });
    }

    const uniqueSelectedProducts = Array.from(
      new Map(orderedSelection.map((item) => [item.product.id, item.product])).values()
    );

    // 3. Gemini AI synthesis of grounded explanations
    const visualSummaryText =
      visualAnalysis?.hasImages && visualAnalysis.observations.length > 0
        ? JSON.stringify(visualAnalysis.observations)
        : 'Questionnaire-only assessment (no photographs provided)';

    let aiCopy: {
      summaryEn?: string;
      summaryFa?: string;
      safetyNotesEn?: string;
      safetyNotesFa?: string;
      productExplanations?: Array<{ sku: string; whySelectedEn: string; whySelectedFa: string }>;
    } = {};

    try {
      aiCopy = await synthesizeRoutineExplanations(
        userId,
        profile,
        uniqueSelectedProducts,
        visualSummaryText
      );
    } catch (aiErr) {
      console.warn('Routine AI synthesis fell back to deterministic profile-grounded copy:', aiErr);
      const skinLabelsFa: Record<string, string> = {
        dry: 'خشک',
        oily: 'چرب',
        combination: 'مختلط',
        normal: 'نرمال',
        sensitive: 'حساس',
      };
      const concernLabelsEn: Record<string, string> = {
        acne: 'blemishes & excess sebum',
        dark_spots: 'dark spots',
        post_acne_marks: 'post-acne marks',
        redness: 'visible redness',
        uneven_tone: 'uneven tone',
        pores: 'visible pores',
        texture: 'uneven texture',
        dryness: 'dryness & dehydration',
        hair_thinning: 'hair thinning',
        scalp_oiliness: 'scalp oiliness',
        scalp_dryness: 'scalp dryness',
        hair_damage: 'hair fiber damage',
      };
      const concernLabelsFa: Record<string, string> = {
        acne: 'جوش و چربی اضافه',
        dark_spots: 'لک‌های تیره',
        post_acne_marks: 'جای جوش',
        redness: 'قرمزی و التهاب',
        uneven_tone: 'ناهمواری رنگ پوست',
        pores: 'منافذ باز',
        texture: 'ناهمواری بافت پوست',
        dryness: 'خشکی و کم‌آبی',
        hair_thinning: 'کم‌پشتی مو',
        scalp_oiliness: 'چربی کف سر',
        scalp_dryness: 'خشکی کف سر',
        hair_damage: 'آسیب‌دیدگی ساقه مو',
      };
      const tierLabelsEn: Record<string, string> = {
        basic: 'essential',
        balanced: 'balanced',
        advanced: 'comprehensive',
      };
      const tierLabelsFa: Record<string, string> = {
        basic: 'پایه و ملایم',
        balanced: 'متعادل روزانه',
        advanced: 'جامع و تخصصی',
      };

      const skinEn = profile.skinType || 'balanced';
      const skinFa = skinLabelsFa[profile.skinType] || 'نرمال';
      const concernsEnText =
        profile.concerns.length > 0
          ? profile.concerns.map((c) => concernLabelsEn[c] || c.replace(/_/g, ' ')).join(', ')
          : 'daily barrier maintenance';
      const concernsFaText =
        profile.concerns.length > 0
          ? profile.concerns.map((c) => concernLabelsFa[c] || c.replace(/_/g, ' ')).join('، ')
          : 'حفظ سلامت سد دفاعی پوست';

      const safetyExtrasEn: string[] = [];
      const safetyExtrasFa: string[] = [];
      if (profile.isPregnant || profile.isBreastfeeding) {
        safetyExtrasEn.push('Pregnancy/breastfeeding safety screening excluded incompatible actives.');
        safetyExtrasFa.push('فیلتر ایمنی بارداری و شیردهی روی تمام محصولات اعمال شده و ترکیبات نامناسب حذف شده‌اند.');
      }
      if (profile.sensitivityLevel === 'high') {
        safetyExtrasEn.push('High-sensitivity barrier rules prioritized gentle formulations.');
        safetyExtrasFa.push('به دلیل حساسیت بالای پوست، فرمولاسیون‌های ملایم و بدون تحریک اولویت گرفته‌اند.');
      }
      if (profile.allergies.length > 0) {
        safetyExtrasEn.push(`Screened against reported allergens (${profile.allergies.join(', ')}).`);
        safetyExtrasFa.push(`ترکیبات حساسیت‌زای اعلام‌شده (${profile.allergies.join('، ')}) از انتخاب‌ها کنار گذاشته شده‌اند.`);
      }

      aiCopy = {
        summaryEn: `Your ${tierLabelsEn[profile.routineTier] || 'personalized'} ${uniqueSelectedProducts.length}-product plan is tailored for ${skinEn} skin focusing on ${concernsEnText}. Each step was selected directly from verified in-stock cafebioty formulas matching your safety criteria.`,
        summaryFa: `روتین ${tierLabelsFa[profile.routineTier] || 'شخصی‌سازی‌شده'} شما با ${uniqueSelectedProducts.length} محصول تاییدشده برای پوست ${skinFa} و با تمرکز بر ${concernsFaText} آماده شد. تمام مراحل بر اساس ایمنی، سازگاری ترکیبات و بودجه انتخاب شده‌اند.`,
        safetyNotesEn: [
          'Introduce one new product every 4–5 days on a small patch before full use, and apply broad-spectrum sunscreen every morning.',
          ...safetyExtrasEn,
        ].join(' '),
        safetyNotesFa: [
          'هر محصول جدید را با فاصله ۴ تا ۵ روز و پس از تست حساسیت به روتین اضافه کنید و هر صبح ضدآفتاب بزنید.',
          ...safetyExtrasFa,
        ].join(' '),
        productExplanations: uniqueSelectedProducts.map((p) => {
          const activesNames = p.activeIngredients.map((a) => `${a.name}${a.concentration ? ` (${a.concentration})` : ''}`).join(', ');
          const matchedConcernsFa = p.intendedConcerns
            .filter((c) => profile.concerns.includes(c))
            .map((c) => concernLabelsFa[c] || c.replace(/_/g, ' '));
          const matchedConcernsEn = p.intendedConcerns
            .filter((c) => profile.concerns.includes(c))
            .map((c) => concernLabelsEn[c] || c.replace(/_/g, ' '));

          return {
            sku: p.sku,
            whySelectedEn: `${p.nameEn} was matched for your ${skinEn} skin${matchedConcernsEn.length > 0 ? ` to support ${matchedConcernsEn.join(', ')}` : ''}${activesNames ? ` with ${activesNames}` : ''}.`,
            whySelectedFa: `محصول «${p.nameFa}» متناسب با پوست ${skinFa}${matchedConcernsFa.length > 0 ? ` و برای بهبود ${matchedConcernsFa.join(' و ')}` : ''}${activesNames ? ` با ترکیبات فعال ${activesNames}` : ''} انتخاب شده است.`,
          };
        }),
      };
    }

    const retentionDays = req.dbUser!.privacyRetentionDays || 30;
    const expiresAt = new Date(Date.now() + retentionDays * 86_400_000);

    // 4. Persist Assessment
    const [savedAssessment] = await db
      .insert(assessments)
      .values({
        userId,
        type: visualAnalysis?.hasImages ? 'consultation' : 'consultation',
        hasImages: Boolean(visualAnalysis?.hasImages),
        imageQualitySummary: visualAnalysis?.imageQuality || null,
        visualObservations: visualAnalysis?.observations || [],
        limitationsEn:
          visualAnalysis?.limitationsEn ||
          'Cosmetic consultation only. Observations do not measure internal hydration, sebum, or diagnose skin conditions.',
        limitationsFa:
          visualAnalysis?.limitationsFa ||
          'این ارزیابی صرفاً مشاوره مراقبت از پوست است و جایگزین تشخیص پزشکی یا اندازه‌گیری بالینی نیست.',
        aiSummaryEn: aiCopy.summaryEn || 'Your personalized gentle skincare routine is ready.',
        aiSummaryFa: aiCopy.summaryFa || 'روتین مراقبتی شخصی‌سازی‌شده شما با تمرکز بر سلامت سد پوستی آماده شد.',
        questionnaireSnapshot: profile,
        redFlagsDetected: plan.redFlagsDetected,
        expiresAt,
      })
      .returning();

    // 5. Deactivate previous active routines & create new Routine
    await db.update(routines).set({ isActive: false }).where(eq(routines.userId, userId));

    const tierTitles: Record<string, { en: string; fa: string }> = {
      basic: { en: 'Essential Barrier Plan', fa: 'روتین پایه و ضروری محافظت پوست' },
      balanced: { en: 'Balanced Science Routine', fa: 'روتین علمی متعادل روزانه' },
      advanced: { en: 'Comprehensive Skin Renewal Plan', fa: 'روتین پیشرفته و جامع بازسازی پوست' },
    };

    const [savedRoutine] = await db
      .insert(routines)
      .values({
        userId,
        assessmentId: savedAssessment.id,
        titleEn: tierTitles[profile.routineTier]?.en || 'Personalized Routine',
        titleFa: tierTitles[profile.routineTier]?.fa || 'روتین شخصی‌سازی‌شده',
        tier: profile.routineTier,
        isActive: true,
        safetyNotesEn:
          aiCopy.safetyNotesEn ||
          'Introduce one new product every 4–5 days and wear broad-spectrum sunscreen every morning.',
        safetyNotesFa:
          aiCopy.safetyNotesFa ||
          'هر محصول جدید را با فاصله ۴ تا ۵ روز وارد روتین کنید و هر صبح ضدآفتاب بزنید.',
        weeklySchedule: plan.weeklySchedule,
      })
      .returning();

    const explanationMap = new Map<string, { whySelectedEn: string; whySelectedFa: string }>(
      (aiCopy.productExplanations || []).map(
        (item: { sku: string; whySelectedEn: string; whySelectedFa: string }) => [
          item.sku,
          item,
        ]
      )
    );

    if (orderedSelection.length > 0) {
      await db.insert(routineSteps).values(
        orderedSelection.map((item) => {
          const exp = explanationMap.get(item.product.sku);
          return {
            routineId: savedRoutine.id,
            productId: item.product.id,
            period: item.period,
            stepOrder: item.stepOrder,
            scheduledTime: item.scheduledTime,
            frequency: item.product.frequency,
            waitingSeconds: item.product.waitingSeconds,
            whySelectedEn:
              exp?.whySelectedEn ||
              `Selected for ${profile.skinType} skin compatibility and targeted ingredient evidence.`,
            whySelectedFa:
              exp?.whySelectedFa ||
              `انتخاب‌شده بر اساس سازگاری با نوع پوست شما و شواهد علمی ترکیبات فعال.`,
            howToUseEn: `${item.product.quantityEn} — ${item.product.applicationMethodEn}`,
            howToUseFa: `${item.product.quantityFa} — ${item.product.applicationMethodFa}`,
            precautionsEn: item.product.warningsEn,
            precautionsFa: item.product.warningsFa,
          };
        })
      );
    }

    // 6. Seed default reminders if user has none yet
    const existingReminders = await db
      .select()
      .from(reminders)
      .where(eq(reminders.userId, userId));
    if (existingReminders.length === 0) {
      await db.insert(reminders).values([
        {
          userId,
          category: 'morning',
          titleEn: 'Morning Skincare Routine',
          titleFa: 'روتین مراقبتی صبح',
          timeOfDay: '07:30',
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
          enabled: true,
        },
        {
          userId,
          category: 'sunscreen',
          titleEn: 'Midday Sunscreen Reapplication',
          titleFa: 'تمدید ضدآفتاب ظهر',
          timeOfDay: '12:30',
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
          enabled: true,
        },
        {
          userId,
          category: 'evening',
          titleEn: 'Evening Skincare Routine',
          titleFa: 'روتین مراقبتی شب',
          timeOfDay: '21:15',
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
          enabled: true,
        },
      ]);
    }

    res.json({
      assessment: savedAssessment,
      routine: savedRoutine,
      excludedReasons: plan.excludedReasons,
      totalCostUsd: plan.totalCostUsd,
      totalCostIrr: plan.totalCostIrr,
      withinBudget: plan.withinBudget,
    });
  } catch (error: unknown) {
    console.error('Routine generation error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to generate personalized routine',
    });
  }
});

app.get('/api/assessments', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .delete(assessments)
      .where(and(eq(assessments.userId, req.dbUser!.id), lt(assessments.expiresAt, new Date())));
    const rows = await db
      .select()
      .from(assessments)
      .where(eq(assessments.userId, req.dbUser!.id))
      .orderBy(desc(assessments.createdAt));
    res.json(rows);
  } catch (error) {
    console.error('Failed to fetch assessments:', error);
    res.status(500).json({ error: 'Failed to load assessment history' });
  }
});

app.delete('/api/assessments', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db.delete(assessments).where(eq(assessments.userId, req.dbUser!.id));
    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      action: 'delete_assessments_gdpr',
      resource: 'assessments',
    });
    res.json({ deleted: true });
  } catch (error) {
    console.error('Failed to delete assessments:', error);
    res.status(500).json({ error: 'Failed to delete assessment data' });
  }
});

// AI Home Personalized Gaps & Recommendations (connected to profile + visual scan + active routine + skin/hair catalog)
app.get('/api/ai/home-insights', requireAuth, aiRateLimit, async (req: AuthRequest, res) => {
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser!.id;
    const ctx = await buildFullUserBeautyContext(userId);
    const catalog = (await db
      .select()
      .from(products)
      .where(and(eq(products.status, 'active'), eq(products.isAvailable, true)))) as ProductCandidate[];

    const activeIds = new Set(ctx.activeSteps.map((s) => s.product.id));
    const safeCatalog = catalog.filter((p) => {
      if (activeIds.has(p.id)) return false;
      const fit = evaluateProductSafetyFit(
        ctx.profile,
        ctx.activeSteps.map((s) => s.product),
        p
      );
      return fit.status !== 'avoid';
    });

    try {
      const aiResult = await synthesizeHomeInsightsWithGemini(userId, {
        profileSummary: ctx.profileSummary,
        visualObservationsSummary: ctx.visualObservationsSummary,
        activeRoutineSummary: ctx.activeRoutineSummary,
        journeySummary: ctx.journeySummary,
        availableCatalog: safeCatalog.map((p) => ({
          id: p.id,
          sku: p.sku,
          nameEn: p.nameEn,
          nameFa: p.nameFa,
          category: p.category,
          skinSuitability: p.skinSuitability,
          intendedConcerns: p.intendedConcerns,
          actives: p.activeIngredients.map((a) => ({ name: a.name, concentration: a.concentration })),
        })),
      });

      const validIds = new Set(safeCatalog.map((p) => p.id));
      const cleanRecs = Array.isArray(aiResult.recommendations)
        ? aiResult.recommendations
            .filter((r: { productId?: number }) => r.productId && validIds.has(Number(r.productId)))
            .slice(0, 4)
        : [];

      return res.json({
        aiConnected: true,
        headlineEn: aiResult.headlineEn || '',
        headlineFa: aiResult.headlineFa || '',
        gaps: Array.isArray(aiResult.gaps) ? aiResult.gaps.slice(0, 4) : [],
        recommendations: cleanRecs,
      });
    } catch {
      return res.json({
        aiConnected: false,
        headlineEn: '',
        headlineFa: '',
        gaps: [],
        recommendations: [],
      });
    }
  } catch (error) {
    console.error('Home AI insights error:', error);
    res.status(500).json({ error: 'Failed to analyze home insights' });
  }
});

// AI Product Fit & Routine Compatibility Check
app.post('/api/ai/product-fit', requireAuth, aiRateLimit, async (req: AuthRequest, res) => {
  const parsed = z.object({ productId: z.number().int().positive() }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid product ID' });
  }
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser!.id;
    const [prod] = await db.select().from(products).where(eq(products.id, parsed.data.productId)).limit(1);
    if (!prod) return res.status(404).json({ error: 'Product not found' });

    const ctx = await buildFullUserBeautyContext(userId);
    const safety = evaluateProductSafetyFit(
      ctx.profile,
      ctx.activeSteps.map((s) => s.product),
      prod as ProductCandidate
    );

    try {
      const aiFit = await evaluateProductFitWithGemini(
        userId,
        prod as ProductCandidate,
        `${ctx.profileSummary}\n${ctx.visualObservationsSummary}\nActive routine: ${ctx.activeRoutineSummary}`,
        safety
      );
      return res.json({
        status: safety.status,
        reasonsEn: safety.reasonsEn,
        reasonsFa: safety.reasonsFa,
        verdictEn: aiFit.verdictEn || safety.reasonsEn[0],
        verdictFa: aiFit.verdictFa || safety.reasonsFa[0],
        pairingTipEn: aiFit.pairingTipEn || prod.applicationMethodEn,
        pairingTipFa: aiFit.pairingTipFa || prod.applicationMethodFa,
      });
    } catch {
      return res.json({
        status: safety.status,
        reasonsEn: safety.reasonsEn,
        reasonsFa: safety.reasonsFa,
        verdictEn: safety.reasonsEn.join(' '),
        verdictFa: safety.reasonsFa.join(' '),
        pairingTipEn: prod.applicationMethodEn,
        pairingTipFa: prod.applicationMethodFa,
      });
    }
  } catch (error) {
    console.error('Product fit error:', error);
    res.status(500).json({ error: 'Failed to evaluate product compatibility' });
  }
});

// AI Side-by-Side Product Comparison (2 products)
app.post('/api/ai/compare-products', optionalAuth, aiRateLimit, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      productAId: z.number().int().positive(),
      productBId: z.number().int().positive(),
    })
    .safeParse(req.body);

  if (!parsed.success || parsed.data.productAId === parsed.data.productBId) {
    return res.status(400).json({ error: 'Select two distinct products to compare' });
  }

  try {
    await ensureDatabaseSeeded();
    const [prodA] = await db
      .select()
      .from(products)
      .where(eq(products.id, parsed.data.productAId))
      .limit(1);
    const [prodB] = await db
      .select()
      .from(products)
      .where(eq(products.id, parsed.data.productBId))
      .limit(1);

    if (!prodA || !prodB) {
      return res.status(404).json({ error: 'One or both selected products were not found' });
    }

    const userId = req.dbUser?.id ?? null;
    let userContextSummary: string | undefined;
    let userProfileSnapshot: (SkinProfileInput & { sunscreenHabit?: string }) | null = null;
    let fitA: { status: string; reasonsFa: string[]; reasonsEn: string[] } | null = null;
    let fitB: { status: string; reasonsFa: string[]; reasonsEn: string[] } | null = null;

    if (userId) {
      const ctx = await buildFullUserBeautyContext(userId);
      userProfileSnapshot = ctx.profile;
      userContextSummary = `${ctx.profileSummary}\n${ctx.visualObservationsSummary}\nActive routine: ${ctx.activeRoutineSummary}`;
      fitA = evaluateProductSafetyFit(
        ctx.profile,
        ctx.activeSteps.map((s) => s.product),
        prodA as ProductCandidate
      );
      fitB = evaluateProductSafetyFit(
        ctx.profile,
        ctx.activeSteps.map((s) => s.product),
        prodB as ProductCandidate
      );
    }

    const buildDescriptionSummary = (
      prod: typeof prodA,
      lang: 'fa' | 'en'
    ): string => {
      const longText = (lang === 'fa' ? prod.longDescFa : prod.longDescEn)?.trim() || '';
      const shortText = (lang === 'fa' ? prod.shortDescFa : prod.shortDescEn)?.trim() || '';
      const raw = longText || shortText;
      if (raw) {
        const clean = raw.replace(/\s+/g, ' ').trim();
        return clean.length > 180 ? `${clean.slice(0, 177).trim()}…` : clean;
      }
      const actives = prod.activeIngredients.map((a) => `${a.name} ${a.concentration}`.trim()).join(lang === 'fa' ? '، ' : ', ');
      return lang === 'fa'
        ? `فرمولاسیون تخصصی برند ${prod.brand} با تمرکز بر ${actives || prod.category} برای ${prod.intendedConcerns.join(' و ') || 'مراقبت روزانه'}.`
        : `${prod.brand} formula featuring ${actives || prod.category} for ${prod.intendedConcerns.join(', ') || 'daily care'}.`;
    };

    const buildDeterministicComparison = (): ProductComparisonAiResult => {
      const activesA = prodA.activeIngredients.map((a) => `${a.name} (${a.concentration})`).join('، ') || prodA.category;
      const activesB = prodB.activeIngredients.map((a) => `${a.name} (${a.concentration})`).join('، ') || prodB.category;
      const cheaperSide: 'A' | 'B' | 'tie' =
        prodA.priceIrr < prodB.priceIrr ? 'A' : prodB.priceIrr < prodA.priceIrr ? 'B' : 'tie';

      let recommendedSide: 'A' | 'B' | 'both' = 'both';
      if (fitA && fitB) {
        if (fitA.status === 'compatible' && fitB.status !== 'compatible') recommendedSide = 'A';
        else if (fitB.status === 'compatible' && fitA.status !== 'compatible') recommendedSide = 'B';
        else if (fitA.status === 'avoid' && fitB.status !== 'avoid') recommendedSide = 'B';
        else if (fitB.status === 'avoid' && fitA.status !== 'avoid') recommendedSide = 'A';
        else if (prodA.category !== prodB.category) recommendedSide = 'both';
        else recommendedSide = cheaperSide === 'tie' ? 'A' : cheaperSide;
      } else {
        recommendedSide = prodA.category !== prodB.category ? 'both' : prodA.priceIrr <= prodB.priceIrr ? 'A' : 'B';
      }

      const skinLabelFa: Record<string, string> = {
        dry: 'خشک',
        oily: 'چرب',
        combination: 'مختلط',
        normal: 'نرمال',
        sensitive: 'حساس',
      };
      const userSkinFa = userProfileSnapshot?.skinType ? skinLabelFa[userProfileSnapshot.skinType] || userProfileSnapshot.skinType : null;
      const userSkinEn = userProfileSnapshot?.skinType || null;
      const hairConcerns = (userProfileSnapshot?.concerns || []).filter((c) =>
        ['hair_thinning', 'scalp_oiliness', 'scalp_dryness', 'hair_damage'].includes(c)
      );
      const profileNoteFa = userSkinFa
        ? `با توجه به پروفایل پوست ${userSkinFa}${hairConcerns.length > 0 ? ' و نیازهای مو و کف سر ثبت‌شده شما' : ''}`
        : 'بر اساس مقایسه ترکیبات و توضیحات تخصصی دو محصول';
      const profileNoteEn = userSkinEn
        ? `Based on your ${userSkinEn} skin profile${hairConcerns.length > 0 ? ' and recorded hair/scalp goals' : ''}`
        : 'Based on both product descriptions and formulation profiles';

      return {
        summaryAFa: buildDescriptionSummary(prodA, 'fa'),
        summaryAEn: buildDescriptionSummary(prodA, 'en'),
        summaryBFa: buildDescriptionSummary(prodB, 'fa'),
        summaryBEn: buildDescriptionSummary(prodB, 'en'),
        abstractFa: `در این مقایسه، ${prodA.nameFa} با تمرکز بر ${activesA} در برابر ${prodB.nameFa} با ترکیبات ${activesB} از نظر توضیحات فرمولاسیون، ایمنی و تناسب با مشخصات پوستی و مویی شما بررسی شده است.`,
        abstractEn: `${prodA.nameEn} (${activesA}) is compared side-by-side with ${prodB.nameEn} (${activesB}) across full product descriptions, profile fit, safety, and value.`,
        comparisonPoints: [
          {
            aspectFa: 'مواد موثره و عصاره توضیحات',
            aspectEn: 'Key Actives & Description Essence',
            productAFa: `${activesA} — ${(prodA.shortDescFa || prodA.longDescFa || '').slice(0, 75)}`,
            productAEn: `${activesA} — ${(prodA.shortDescEn || prodA.longDescEn || '').slice(0, 75)}`,
            productBFa: `${activesB} — ${(prodB.shortDescFa || prodB.longDescFa || '').slice(0, 75)}`,
            productBEn: `${activesB} — ${(prodB.shortDescEn || prodB.longDescEn || '').slice(0, 75)}`,
            winner: 'tie',
          },
          {
            aspectFa: 'تناسب با مشخصات پوست و موی شما',
            aspectEn: 'Skin & Hair Profile Fit',
            productAFa: fitA ? `${prodA.skinSuitability.join('، ')} (${fitA.reasonsFa[0] || ''})` : prodA.skinSuitability.join('، ') || 'انواع پوست',
            productAEn: fitA ? `${prodA.skinSuitability.join(', ')} (${fitA.reasonsEn[0] || ''})` : prodA.skinSuitability.join(', ') || 'All types',
            productBFa: fitB ? `${prodB.skinSuitability.join('، ')} (${fitB.reasonsFa[0] || ''})` : prodB.skinSuitability.join('، ') || 'انواع پوست',
            productBEn: fitB ? `${prodB.skinSuitability.join(', ')} (${fitB.reasonsEn[0] || ''})` : prodB.skinSuitability.join(', ') || 'All types',
            winner: fitA?.status === 'compatible' && fitB?.status !== 'compatible' ? 'A' : fitB?.status === 'compatible' && fitA?.status !== 'compatible' ? 'B' : 'tie',
          },
          {
            aspectFa: 'احتیاط و ایمنی مصرف',
            aspectEn: 'Safety & Precautions',
            productAFa: prodA.warningsFa || 'مناسب مصرف روتین مطابق دستور',
            productAEn: prodA.warningsEn || 'Safe as directed',
            productBFa: prodB.warningsFa || 'مناسب مصرف روتین مطابق دستور',
            productBEn: prodB.warningsEn || 'Safe as directed',
            winner: (prodA.contraindicatedFlags?.length || 0) < (prodB.contraindicatedFlags?.length || 0) ? 'A' : (prodB.contraindicatedFlags?.length || 0) < (prodA.contraindicatedFlags?.length || 0) ? 'B' : 'tie',
          },
          {
            aspectFa: 'ارزش خرید و قیمت',
            aspectEn: 'Value & Pricing',
            productAFa: `${prodA.priceIrr.toLocaleString()} تومان`,
            productAEn: `${prodA.priceIrr.toLocaleString()} Toman`,
            productBFa: `${prodB.priceIrr.toLocaleString()} تومان`,
            productBEn: `${prodB.priceIrr.toLocaleString()} Toman`,
            winner: cheaperSide,
          },
        ],
        detailedAnalysisFa: `${prodA.nameFa} از برند ${prodA.brand} برای ${prodA.intendedConcerns.join(' و ') || 'مراقبت روزانه'} فرموله شده، در حالی که ${prodB.nameFa} از برند ${prodB.brand} با ترکیبات ${activesB} عملکرد متمایزی دارد. ${prodA.category === prodB.category ? 'به دلیل هم‌پوشانی دسته محصول، بهتر است یکی از این دو را بر اساس تحمل پوستی و بودجه انتخاب کنید.' : 'از آنجا که این دو محصول در مراحل متفاوتی از روتین قرار می‌گیرند، می‌توانند مکمل یکدیگر باشند.'}`,
        detailedAnalysisEn: `${prodA.nameEn} by ${prodA.brand} targets ${prodA.intendedConcerns.join(', ') || 'daily care'}, whereas ${prodB.nameEn} by ${prodB.brand} delivers ${activesB}. ${prodA.category === prodB.category ? 'Because both fill the same routine step, choosing one avoids active overlap.' : 'Because they cover complementary routine steps, they can pair together nicely.'}`,
        conclusionFa:
          recommendedSide === 'A'
            ? `${profileNoteFa}، ${prodA.nameFa} هم‌خوانی بالاتری با ترکیبات ایمن و نیازهای فعلی شما دارد.`
            : recommendedSide === 'B'
            ? `${profileNoteFa}، ${prodB.nameFa} گزینه‌ی مناسب‌تر و هم‌خوان‌تری برای شماست.`
            : `${profileNoteFa}، هر دو محصول نقش مکمل دارند و در صورت نبود حساسیت می‌توانید از هر دو در زمان‌های مناسب روتین استفاده کنید.`,
        conclusionEn:
          recommendedSide === 'A'
            ? `${profileNoteEn}, ${prodA.nameEn} stands out as the safer, better-aligned choice.`
            : recommendedSide === 'B'
            ? `${profileNoteEn}, ${prodB.nameEn} aligns better with your formulation needs.`
            : `${profileNoteEn}, both products complement distinct routine steps and pair cleanly together.`,
        recommendationFa:
          recommendedSide === 'A'
            ? `پیشنهاد نهایی: ${prodA.nameFa}`
            : recommendedSide === 'B'
            ? `پیشنهاد نهایی: ${prodB.nameFa}`
            : `پیشنهاد نهایی: ترکیب مکمل هر دو محصول`,
        recommendationEn:
          recommendedSide === 'A'
            ? `Top Pick: ${prodA.nameEn}`
            : recommendedSide === 'B'
            ? `Top Pick: ${prodB.nameEn}`
            : `Top Pick: Pair both in complementary steps`,
        recommendedSide,
      };
    };

    try {
      const aiResult = await compareProductsWithAi(
        userId,
        {
          id: prodA.id,
          nameEn: prodA.nameEn,
          nameFa: prodA.nameFa,
          brand: prodA.brand,
          category: prodA.category,
          originCountry: prodA.originCountry,
          priceIrr: prodA.priceIrr,
          priceUsd: prodA.priceUsd,
          activeIngredients: prodA.activeIngredients,
          fullIngredients: prodA.fullIngredients,
          skinSuitability: prodA.skinSuitability,
          intendedConcerns: prodA.intendedConcerns,
          contraindicatedFlags: prodA.contraindicatedFlags,
          shortDescEn: prodA.shortDescEn,
          shortDescFa: prodA.shortDescFa,
          longDescEn: prodA.longDescEn,
          longDescFa: prodA.longDescFa,
          applicationMethodEn: prodA.applicationMethodEn,
          applicationMethodFa: prodA.applicationMethodFa,
          quantityEn: prodA.quantityEn,
          quantityFa: prodA.quantityFa,
          frequency: prodA.frequency,
          warningsEn: prodA.warningsEn,
          warningsFa: prodA.warningsFa,
          safetyFitStatus: fitA?.status,
          safetyFitReasonsFa: fitA?.reasonsFa,
          safetyFitReasonsEn: fitA?.reasonsEn,
        },
        {
          id: prodB.id,
          nameEn: prodB.nameEn,
          nameFa: prodB.nameFa,
          brand: prodB.brand,
          category: prodB.category,
          originCountry: prodB.originCountry,
          priceIrr: prodB.priceIrr,
          priceUsd: prodB.priceUsd,
          activeIngredients: prodB.activeIngredients,
          fullIngredients: prodB.fullIngredients,
          skinSuitability: prodB.skinSuitability,
          intendedConcerns: prodB.intendedConcerns,
          contraindicatedFlags: prodB.contraindicatedFlags,
          shortDescEn: prodB.shortDescEn,
          shortDescFa: prodB.shortDescFa,
          longDescEn: prodB.longDescEn,
          longDescFa: prodB.longDescFa,
          applicationMethodEn: prodB.applicationMethodEn,
          applicationMethodFa: prodB.applicationMethodFa,
          quantityEn: prodB.quantityEn,
          quantityFa: prodB.quantityFa,
          frequency: prodB.frequency,
          warningsEn: prodB.warningsEn,
          warningsFa: prodB.warningsFa,
          safetyFitStatus: fitB?.status,
          safetyFitReasonsFa: fitB?.reasonsFa,
          safetyFitReasonsEn: fitB?.reasonsEn,
        },
        userContextSummary
      );
      const fallback = buildDeterministicComparison();
      return res.json({
        source: 'ai',
        summaryAFa: aiResult.summaryAFa?.trim() || fallback.summaryAFa,
        summaryAEn: aiResult.summaryAEn?.trim() || fallback.summaryAEn,
        summaryBFa: aiResult.summaryBFa?.trim() || fallback.summaryBFa,
        summaryBEn: aiResult.summaryBEn?.trim() || fallback.summaryBEn,
        abstractFa: aiResult.abstractFa?.trim() || fallback.abstractFa,
        abstractEn: aiResult.abstractEn?.trim() || fallback.abstractEn,
        comparisonPoints:
          Array.isArray(aiResult.comparisonPoints) && aiResult.comparisonPoints.length > 0
            ? aiResult.comparisonPoints
            : fallback.comparisonPoints,
        detailedAnalysisFa: aiResult.detailedAnalysisFa?.trim() || fallback.detailedAnalysisFa,
        detailedAnalysisEn: aiResult.detailedAnalysisEn?.trim() || fallback.detailedAnalysisEn,
        conclusionFa: aiResult.conclusionFa?.trim() || fallback.conclusionFa,
        conclusionEn: aiResult.conclusionEn?.trim() || fallback.conclusionEn,
        recommendationFa: aiResult.recommendationFa?.trim() || fallback.recommendationFa,
        recommendationEn: aiResult.recommendationEn?.trim() || fallback.recommendationEn,
        recommendedSide:
          aiResult.recommendedSide === 'A' ||
          aiResult.recommendedSide === 'B' ||
          aiResult.recommendedSide === 'both'
            ? aiResult.recommendedSide
            : fallback.recommendedSide,
      });
    } catch {
      return res.json({
        source: 'clinical_engine',
        ...buildDeterministicComparison(),
      });
    }
  } catch (error) {
    console.error('Compare products error:', error);
    res.status(500).json({ error: 'Failed to compare products' });
  }
});

// AI Consultation Chat (Full Multimodal User + Persistent Multi-turn Memory + Rich Catalog Context)
const chatSchema = z.object({
  message: z.string().min(1).max(1500),
  language: z.enum(['en', 'fa']).default('en'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'ai']),
        text: z.string().min(1).max(1500),
      })
    )
    .max(12)
    .optional()
    .default([]),
});

app.get('/api/ai/chat/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: aiChatMessages.id,
        role: aiChatMessages.role,
        text: aiChatMessages.text,
        meta: aiChatMessages.meta,
        createdAt: aiChatMessages.createdAt,
      })
      .from(aiChatMessages)
      .where(eq(aiChatMessages.userId, req.dbUser!.id))
      .orderBy(asc(aiChatMessages.createdAt), asc(aiChatMessages.id))
      .limit(80);
    res.json(rows);
  } catch (error) {
    console.error('Load AI chat history error:', error);
    res.status(500).json({ error: 'Failed to load chat history' });
  }
});

app.delete('/api/ai/chat/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db.delete(aiChatMessages).where(eq(aiChatMessages.userId, req.dbUser!.id));
    res.json({ cleared: true });
  } catch (error) {
    console.error('Clear AI chat history error:', error);
    res.status(500).json({ error: 'Failed to clear chat history' });
  }
});

app.post('/api/ai/chat', requireAuth, aiRateLimit, async (req: AuthRequest, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid chat message' });
  }
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser!.id;
    const ctx = await buildFullUserBeautyContext(userId);
    const catalog = await db
      .select({
        nameEn: products.nameEn,
        nameFa: products.nameFa,
        brand: products.brand,
        category: products.category,
        skinSuitability: products.skinSuitability,
        intendedConcerns: products.intendedConcerns,
        activeIngredients: products.activeIngredients,
        shortDescFa: products.shortDescFa,
        shortDescEn: products.shortDescEn,
        priceIrr: products.priceIrr,
      })
      .from(products)
      .where(and(eq(products.status, 'active'), eq(products.isAvailable, true)));

    let effectiveHistory = parsed.data.history;
    if (effectiveHistory.length === 0) {
      const recentStored = await db
        .select({ role: aiChatMessages.role, text: aiChatMessages.text })
        .from(aiChatMessages)
        .where(eq(aiChatMessages.userId, userId))
        .orderBy(desc(aiChatMessages.createdAt), desc(aiChatMessages.id))
        .limit(10);
      effectiveHistory = recentStored
        .reverse()
        .map((m) => ({ role: (m.role === 'ai' ? 'ai' : 'user') as 'ai' | 'user', text: m.text }));
    }

    const contextSummary = [
      `Profile: ${ctx.profileSummary}`,
      `Visual assessment: ${ctx.visualObservationsSummary}`,
      `Active routine: ${ctx.activeRoutineSummary}`,
      `Recent skin journey: ${ctx.journeySummary}`,
      `Weekly skin photo tracking history:\n${ctx.skinTrackingSummary}`,
      `Available cafebioty Skin & Hair Care Catalog:\n${catalog
        .map(
          (c) =>
            `- ${c.nameFa} / ${c.nameEn} (${c.brand}, ${c.category}, ${c.priceIrr.toLocaleString()} Toman) | Skin: ${c.skinSuitability.join(',')} | Concerns: ${c.intendedConcerns.join(',')} | Actives: ${c.activeIngredients
              .slice(0, 3)
              .map((a) => `${a.name} ${a.concentration}`)
              .join(', ')} | Summary: ${(parsed.data.language === 'fa' ? c.shortDescFa : c.shortDescEn).slice(0, 100)}`
        )
        .join('\n')}`,
    ].join('\n');

    const reply = await chatWithBeautyConsultant(
      userId,
      parsed.data.message,
      parsed.data.language,
      contextSummary,
      effectiveHistory
    );

    const [savedUserMsg] = await db
      .insert(aiChatMessages)
      .values({ userId, role: 'user', text: parsed.data.message })
      .returning();
    const [savedAiMsg] = await db
      .insert(aiChatMessages)
      .values({ userId, role: 'ai', text: reply })
      .returning();

    res.json({
      reply,
      userMessage: savedUserMsg,
      aiMessage: savedAiMsg,
    });
  } catch (error: unknown) {
    console.error('AI chat error:', error);
    res.status(502).json({ error: error instanceof Error ? error.message : 'AI assistant unavailable' });
  }
});

// Ingredient Label Scanner (OCR + Scientific Cross-Check)
const scanIngredientsSchema = z.object({
  base64Data: z.string().optional(),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  manualIngredientsText: z.string().max(4000).optional(),
});

app.post('/api/ai/scan-ingredients', requireAuth, aiRateLimit, async (req: AuthRequest, res) => {
  const parsed = scanIngredientsSchema.safeParse(req.body);
  if (!parsed.success || (!parsed.data.base64Data && !parsed.data.manualIngredientsText)) {
    return res.status(400).json({ error: 'Provide an ingredient label image or ingredient text' });
  }
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser!.id;
    const activeRoutineRows = await db
      .select()
      .from(routines)
      .where(and(eq(routines.userId, userId), eq(routines.isActive, true)))
      .limit(1);

    const activeActives: string[] = [];
    if (activeRoutineRows.length > 0) {
      const steps = await db
        .select({ activeIngredients: products.activeIngredients })
        .from(routineSteps)
        .innerJoin(products, eq(routineSteps.productId, products.id))
        .where(eq(routineSteps.routineId, activeRoutineRows[0].id));
      for (const s of steps) {
        for (const ing of s.activeIngredients) {
          activeActives.push(`${ing.name} (${ing.concentration})`);
        }
      }
    }

    const dbIngs = await db
      .select({
        slug: scientificIngredients.slug,
        nameEn: scientificIngredients.nameEn,
        nameFa: scientificIngredients.nameFa,
        evidenceLevel: scientificIngredients.evidenceLevel,
        safetyNotesEn: scientificIngredients.safetyNotesEn,
        safetyNotesFa: scientificIngredients.safetyNotesFa,
      })
      .from(scientificIngredients);

    const result = await analyzeIngredientLabelWithGemini(
      userId,
      parsed.data,
      Array.from(new Set(activeActives)),
      dbIngs
    );
    res.json(result);
  } catch (error: unknown) {
    console.error('Ingredient scanner error:', error);
    res.status(502).json({ error: error instanceof Error ? error.message : 'Ingredient analysis failed' });
  }
});

// Follow-up & Irritation Evaluator
const followUpSchema = z.object({
  improving: z.enum(['yes', 'same', 'worse']),
  irritation: z.boolean(),
  dryness: z.boolean(),
  redness: z.boolean(),
  newBreakouts: z.boolean(),
  suspectedProductName: z.string().max(150).optional(),
  symptomStart: z.string().max(150).optional(),
  notes: z.string().max(1000).optional(),
});

app.post('/api/ai/follow-up', requireAuth, aiRateLimit, async (req: AuthRequest, res) => {
  const parsed = followUpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid follow-up payload' });
  }
  try {
    const userId = req.dbUser!.id;
    const [activeRoutine] = await db
      .select()
      .from(routines)
      .where(and(eq(routines.userId, userId), eq(routines.isActive, true)))
      .limit(1);

    let activeProductsSummary = 'No active routine recorded.';
    if (activeRoutine) {
      const steps = await db
        .select({ nameEn: products.nameEn, actives: products.activeIngredients })
        .from(routineSteps)
        .innerJoin(products, eq(routineSteps.productId, products.id))
        .where(eq(routineSteps.routineId, activeRoutine.id));
      activeProductsSummary = steps
        .map((s) => `${s.nameEn} (${s.actives.map((a) => a.name).join(', ')})`)
        .join('; ');
    }

    try {
      const evaluation = await evaluateFollowUpWithGemini(
        userId,
        parsed.data,
        activeProductsSummary
      );
      return res.json(evaluation);
    } catch (aiErr) {
      console.warn('Follow-up AI fell back to deterministic safety guidance:', aiErr);
      const { irritation, redness, dryness, newBreakouts, improving, suspectedProductName } = parsed.data;
      const hasBarrierStress = irritation || redness || dryness || newBreakouts;
      const isSevere = (irritation && redness) || (improving === 'worse' && hasBarrierStress);
      const targetName = suspectedProductName?.trim();

      if (isSevere) {
        return res.json({
          riskLevel: 'high',
          shouldPauseActives: true,
          actionRecommendation: targetName
            ? `Pause ${targetName} and active exfoliants/retinoids for 5–7 days`
            : 'Pause active treatments and switch to barrier-repair basics',
          guidanceEn: `Because multiple barrier-stress signs were reported${targetName ? ` around ${targetName}` : ''}, pause active treatments immediately and use only a gentle cleanser, soothing moisturizer, and morning sunscreen. Consult a dermatologist if discomfort persists or worsens.`,
          guidanceFa: `با توجه به گزارش علائم تحریک‌پذیری سد دفاعی${targetName ? ` (مرتبط با ${targetName})` : ''}، مصرف سرم‌ها و ترکیبات فعال را فوراً متوقف کنید و فقط از شوینده ملایم، مرطوب‌کننده ترمیم‌کننده و ضدآفتاب صبحگاهی استفاده نمایید. در صورت تداوم علائم با متخصص پوست مشورت کنید.`,
        });
      }

      if (hasBarrierStress || improving === 'worse') {
        return res.json({
          riskLevel: 'moderate',
          shouldPauseActives: Boolean(irritation || redness),
          actionRecommendation: targetName
            ? `Reduce frequency or temporarily pause ${targetName}`
            : 'Space out active steps and prioritize hydration',
          guidanceEn: `Mild tolerance signals were detected. Reduce active product frequency to 2–3 evenings per week${targetName ? `, pause ${targetName} briefly` : ''}, and apply a gentle moisturizer on damp skin before re-introducing one product at a time.`,
          guidanceFa: `نشانه‌های خفیف حساسیت یا خشکی دیده می‌شود. دفعات مصرف محصولات فعال را به ۲ تا ۳ شب در هفته کاهش دهید${targetName ? `، مصرف ${targetName} را موقتاً متوقف کنید` : ''} و با تمرکز بر مرطوب‌کننده ملایم به پوست فرصت ریکاوری بدهید.`,
        });
      }

      return res.json({
        riskLevel: 'low',
        shouldPauseActives: false,
        actionRecommendation: 'Continue your current routine with steady morning SPF protection',
        guidanceEn: 'Your tolerance check-in looks stable with no active irritation signs. Maintain gentle application quantities and consistent daily sunscreen.',
        guidanceFa: 'پاسخ پوست شما در این بررسی پایدار و بدون علائم تحریک است. روتین فعلی را با همان مقدار ملایم و تمدید منظم ضدآفتاب ادامه دهید.',
      });
    }
  } catch (error: unknown) {
    console.error('Follow-up route error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Follow-up evaluation failed' });
  }
});

// Active Routine + Daily Checklist + Adherence Stats
app.get('/api/routines/active', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const today = typeof req.query.date === 'string' ? req.query.date : new Date().toISOString().slice(0, 10);

    const [routine] = await db
      .select()
      .from(routines)
      .where(and(eq(routines.userId, userId), eq(routines.isActive, true)))
      .orderBy(desc(routines.createdAt))
      .limit(1);

    if (!routine) {
      return res.json({
        routine: null,
        assessment: null,
        steps: [],
        todayLogs: [],
        stats: { todayPercent: 0, weekCompleted: 0, monthCompleted: 0 },
      });
    }

    let linkedAssessment: {
      id: number;
      aiSummaryEn: string;
      aiSummaryFa: string;
      limitationsEn: string;
      limitationsFa: string;
      hasImages: boolean;
      redFlagsDetected: string[];
      createdAt: Date;
    } | null = null;
    if (routine.assessmentId) {
      const [foundAss] = await db
        .select({
          id: assessments.id,
          aiSummaryEn: assessments.aiSummaryEn,
          aiSummaryFa: assessments.aiSummaryFa,
          limitationsEn: assessments.limitationsEn,
          limitationsFa: assessments.limitationsFa,
          hasImages: assessments.hasImages,
          redFlagsDetected: assessments.redFlagsDetected,
          createdAt: assessments.createdAt,
        })
        .from(assessments)
        .where(eq(assessments.id, routine.assessmentId))
        .limit(1);
      linkedAssessment = foundAss || null;
    }

    const steps = await db
      .select({
        step: routineSteps,
        product: products,
      })
      .from(routineSteps)
      .innerJoin(products, eq(routineSteps.productId, products.id))
      .where(eq(routineSteps.routineId, routine.id))
      .orderBy(routineSteps.period, routineSteps.stepOrder);

    const logs = await db
      .select()
      .from(routineLogs)
      .where(eq(routineLogs.userId, userId))
      .orderBy(desc(routineLogs.createdAt));

    const todayLogs = logs.filter((l) => l.logDate === today);
    const completedTodayIds = new Set(
      todayLogs.filter((l) => l.status === 'completed').map((l) => l.routineStepId)
    );
    const dailyStepsCount = steps.filter((s) => s.step.period !== 'weekly').length || 1;
    const todayPercent = Math.min(100, Math.round((completedTodayIds.size / dailyStepsCount) * 100));

    const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

    const weekCompleted = logs.filter((l) => l.status === 'completed' && l.logDate >= sevenDaysAgo).length;
    const monthCompleted = logs.filter((l) => l.status === 'completed' && l.logDate >= thirtyDaysAgo).length;

    res.json({
      routine,
      assessment: linkedAssessment,
      steps: steps.map((row) => ({ ...row.step, product: row.product })),
      todayLogs,
      stats: { todayPercent, weekCompleted, monthCompleted },
    });
  } catch (error) {
    console.error('Failed to fetch active routine:', error);
    res.status(500).json({ error: 'Failed to load active routine' });
  }
});

const addRoutineProductSchema = z.object({
  productId: z.number().int().positive(),
  period: z.enum(['morning', 'evening']).default('morning'),
});

app.post('/api/routines/add-product', requireAuth, async (req: AuthRequest, res) => {
  const parsed = addRoutineProductSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid product or period' });
  }
  try {
    const userId = req.dbUser!.id;
    const [prod] = await db
      .select()
      .from(products)
      .where(eq(products.id, parsed.data.productId))
      .limit(1);
    if (!prod || prod.status !== 'active') {
      return res.status(404).json({ error: 'Product not found' });
    }

    let [routine] = await db
      .select()
      .from(routines)
      .where(and(eq(routines.userId, userId), eq(routines.isActive, true)))
      .limit(1);

    if (!routine) {
      const [createdRoutine] = await db
        .insert(routines)
        .values({
          userId,
          titleEn: 'Custom Daily Routine',
          titleFa: 'روتین روزانه شخصی من',
          tier: 'balanced',
          isActive: true,
          safetyNotesEn: 'Introduce one new product every 4–5 days and wear daily SPF.',
          safetyNotesFa: 'هر محصول جدید را با فاصله ۴ تا ۵ روز وارد روتین کنید و هر روز ضدآفتاب بزنید.',
          weeklySchedule: [
            { day: 'Mon', focusEn: 'Daily Barrier Care', focusFa: 'مراقبت روزانه سد پوستی', isRestDay: false },
            { day: 'Tue', focusEn: 'Barrier Recovery Day', focusFa: 'روز استراحت پوست', isRestDay: true },
            { day: 'Wed', focusEn: 'Hydration & Tone', focusFa: 'آبرسانی و شفافیت', isRestDay: false },
            { day: 'Thu', focusEn: 'Gentle Consistency', focusFa: 'تداوم ملایم', isRestDay: false },
            { day: 'Fri', focusEn: 'Barrier Recovery Day', focusFa: 'روز ریکاوری', isRestDay: true },
            { day: 'Sat', focusEn: 'Hydration & SPF', focusFa: 'آبرسانی و ضدآفتاب', isRestDay: false },
            { day: 'Sun', focusEn: 'Weekly Reflection', focusFa: 'مرور هفتگی پوست', isRestDay: true },
          ],
        })
        .returning();
      routine = createdRoutine;
    }

    const existingSteps = await db
      .select()
      .from(routineSteps)
      .where(and(eq(routineSteps.routineId, routine.id), eq(routineSteps.period, parsed.data.period)));

    const alreadyInPeriod = existingSteps.some((s) => s.productId === prod.id);
    if (alreadyInPeriod) {
      return res.json({ alreadyExists: true, routineId: routine.id });
    }

    const nextOrder = existingSteps.length + 1;
    const baseHour = parsed.data.period === 'morning' ? '07' : '21';
    const mins = String(Math.min(58, 28 + nextOrder * 3)).padStart(2, '0');

    const [createdStep] = await db
      .insert(routineSteps)
      .values({
        routineId: routine.id,
        productId: prod.id,
        period: parsed.data.period,
        stepOrder: nextOrder,
        scheduledTime: `${baseHour}:${mins}`,
        frequency: prod.frequency,
        waitingSeconds: prod.waitingSeconds,
        whySelectedEn: `Added to your ${parsed.data.period} routine for ${prod.intendedConcerns.slice(0, 2).join(' & ')} support.`,
        whySelectedFa: `به روتین ${parsed.data.period === 'morning' ? 'صبح' : 'شب'} شما برای مراقبت و هدف‌گیری نیازهای پوست اضافه شد.`,
        howToUseEn: `${prod.quantityEn} — ${prod.applicationMethodEn}`,
        howToUseFa: `${prod.quantityFa} — ${prod.applicationMethodFa}`,
        precautionsEn: prod.warningsEn,
        precautionsFa: prod.warningsFa,
      })
      .returning();

    res.json({ step: createdStep, routineId: routine.id });
  } catch (error) {
    console.error('Failed to add product to routine:', error);
    res.status(500).json({ error: 'Failed to add product to routine' });
  }
});

app.patch('/api/routines/:id/pack-state', requireAuth, async (req: AuthRequest, res) => {
  const routineId = Number(req.params.id);
  const parsed = z
    .object({
      ownedProductIds: z.array(z.number().int().positive()).max(100).optional(),
      packAcknowledged: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!Number.isInteger(routineId) || routineId <= 0 || !parsed.success) {
    return res.status(400).json({ error: 'Invalid routine pack state update' });
  }
  try {
    const patch: Record<string, unknown> = {};
    if (parsed.data.ownedProductIds !== undefined) {
      patch.ownedProductIds = Array.from(new Set(parsed.data.ownedProductIds));
    }
    if (parsed.data.packAcknowledged !== undefined) {
      patch.packAcknowledged = parsed.data.packAcknowledged;
    }
    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: 'No pack state fields provided' });
    }
    const [updated] = await db
      .update(routines)
      .set(patch)
      .where(and(eq(routines.id, routineId), eq(routines.userId, req.dbUser!.id)))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Routine not found' });
    res.json(updated);
  } catch (error) {
    console.error('Update routine pack state error:', error);
    res.status(500).json({ error: 'Failed to update routine pack state' });
  }
});

app.patch('/api/routines/steps/:stepId', requireAuth, async (req: AuthRequest, res) => {
  const stepId = Number(req.params.stepId);
  const parsed = z
    .object({
      scheduledTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      period: z.enum(['morning', 'evening', 'weekly']).optional(),
    })
    .safeParse(req.body);
  if (!Number.isInteger(stepId) || stepId <= 0 || !parsed.success) {
    return res.status(400).json({ error: 'Invalid routine step update' });
  }
  try {
    const [row] = await db
      .select({ step: routineSteps, routineUserId: routines.userId })
      .from(routineSteps)
      .innerJoin(routines, eq(routineSteps.routineId, routines.id))
      .where(eq(routineSteps.id, stepId))
      .limit(1);
    if (!row || row.routineUserId !== req.dbUser!.id) {
      return res.status(404).json({ error: 'Routine step not found' });
    }
    const patch: Record<string, unknown> = {};
    if (parsed.data.scheduledTime) patch.scheduledTime = parsed.data.scheduledTime;
    if (parsed.data.period) patch.period = parsed.data.period;
    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }
    const [updated] = await db
      .update(routineSteps)
      .set(patch)
      .where(eq(routineSteps.id, stepId))
      .returning();
    res.json(updated);
  } catch (error) {
    console.error('Update routine step error:', error);
    res.status(500).json({ error: 'Failed to update routine step' });
  }
});

app.delete('/api/routines/steps/:stepId', requireAuth, async (req: AuthRequest, res) => {
  const stepId = Number(req.params.stepId);
  if (!Number.isInteger(stepId) || stepId <= 0) {
    return res.status(400).json({ error: 'Invalid step ID' });
  }
  try {
    const [row] = await db
      .select({ stepId: routineSteps.id, routineUserId: routines.userId })
      .from(routineSteps)
      .innerJoin(routines, eq(routineSteps.routineId, routines.id))
      .where(eq(routineSteps.id, stepId))
      .limit(1);
    if (!row || row.routineUserId !== req.dbUser!.id) {
      return res.status(404).json({ error: 'Routine step not found' });
    }
    await db.delete(routineSteps).where(eq(routineSteps.id, stepId));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete routine step error:', error);
    res.status(500).json({ error: 'Failed to remove routine step' });
  }
});

const routineLogSchema = z.object({
  routineStepId: z.number().int().positive(),
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['completed', 'skipped', 'delayed', 'irritation_reported']),
  notes: z.string().max(500).optional(),
});

app.post('/api/routines/logs', requireAuth, async (req: AuthRequest, res) => {
  const parsed = routineLogSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid routine log entry' });
  }
  try {
    const userId = req.dbUser!.id;
    // Remove previous log for same user/step/date to keep latest status clean
    await db
      .delete(routineLogs)
      .where(
        and(
          eq(routineLogs.userId, userId),
          eq(routineLogs.routineStepId, parsed.data.routineStepId),
          eq(routineLogs.logDate, parsed.data.logDate)
        )
      );

    const [created] = await db
      .insert(routineLogs)
      .values({
        userId,
        routineStepId: parsed.data.routineStepId,
        logDate: parsed.data.logDate,
        status: parsed.data.status,
        notes: parsed.data.notes || null,
      })
      .returning();

    res.json(created);
  } catch (error) {
    console.error('Failed to save routine log:', error);
    res.status(500).json({ error: 'Failed to log routine step' });
  }
});

// Reminders
app.get('/api/reminders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db.select().from(reminders).where(eq(reminders.userId, req.dbUser!.id));
    res.json(rows);
  } catch (error) {
    console.error('Failed to load reminders:', error);
    res.status(500).json({ error: 'Failed to load reminders' });
  }
});

const reminderCreateSchema = z.object({
  category: z.enum(['morning', 'evening', 'sunscreen', 'treatment', 'weekly', 'review', 'expiration']),
  titleEn: z.string().min(1).max(120),
  titleFa: z.string().min(1).max(120),
  timeOfDay: z.string().regex(/^\d{2}:\d{2}$/),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]),
  enabled: z.boolean().default(true),
  quietStart: z.string().regex(/^\d{2}:\d{2}$/).default('22:30'),
  quietEnd: z.string().regex(/^\d{2}:\d{2}$/).default('06:30'),
  timezone: z.string().max(64).default('UTC'),
});

app.post('/api/reminders', requireAuth, async (req: AuthRequest, res) => {
  const parsed = reminderCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid reminder fields' });
  }
  try {
    const [created] = await db
      .insert(reminders)
      .values({ userId: req.dbUser!.id, ...parsed.data })
      .returning();
    res.json(created);
  } catch (error) {
    console.error('Failed to create reminder:', error);
    res.status(500).json({ error: 'Failed to create reminder' });
  }
});

app.patch('/api/reminders/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const patchSchema = reminderCreateSchema.partial();
  const parsed = patchSchema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    return res.status(400).json({ error: 'Invalid reminder update' });
  }
  try {
    const [updated] = await db
      .update(reminders)
      .set(parsed.data)
      .where(and(eq(reminders.id, id), eq(reminders.userId, req.dbUser!.id)))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Reminder not found' });
    res.json(updated);
  } catch (error) {
    console.error('Failed to update reminder:', error);
    res.status(500).json({ error: 'Failed to update reminder' });
  }
});

app.delete('/api/reminders/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid reminder id' });
  try {
    await db
      .delete(reminders)
      .where(and(eq(reminders.id, id), eq(reminders.userId, req.dbUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Failed to delete reminder:', error);
    res.status(500).json({ error: 'Failed to delete reminder' });
  }
});

// Skin Journey
app.get('/api/journey', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(skinJourneyEntries)
      .where(eq(skinJourneyEntries.userId, req.dbUser!.id))
      .orderBy(desc(skinJourneyEntries.createdAt));
    res.json(rows);
  } catch (error) {
    console.error('Failed to load skin journey:', error);
    res.status(500).json({ error: 'Failed to load skin journey' });
  }
});

const journeySchema = z.object({
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  adherencePercent: z.number().int().min(0).max(100),
  toleranceScore: z.number().int().min(1).max(5),
  satisfactionScore: z.number().int().min(1).max(5),
  reportedChangesEn: z.string().min(1).max(500),
  reportedChangesFa: z.string().min(1).max(500),
  irritationFlag: z.boolean().default(false),
  lightingCondition: z.enum(['natural_daylight', 'indoor_soft', 'evening_lamp']).default('natural_daylight'),
});

app.post('/api/journey', requireAuth, async (req: AuthRequest, res) => {
  const parsed = journeySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid skin journey entry' });
  }
  try {
    const userId = req.dbUser!.id;
    let obsEn = parsed.data.irritationFlag
      ? 'Tolerance caution noted — keep routine gentle and prioritize barrier moisture until comfort returns.'
      : `Steady consistency (${parsed.data.adherencePercent}% adherence). Continue observing skin comfort under matching lighting.`;
    let obsFa = parsed.data.irritationFlag
      ? 'نیاز به احتیاط در تحمل پوست ثبت شد — روتین را ساده و مرطوب نگه دارید تا آرامش پوست بازگردد.'
      : `تداوم منظم (${parsed.data.adherencePercent}٪ پایبندی). روند راحتی پوست را در شرایط نوری مشابه دنبال کنید.`;

    try {
      const ctx = await buildFullUserBeautyContext(userId);
      const aiObs = await evaluateJourneyCheckInWithGemini(
        userId,
        parsed.data,
        `${ctx.profileSummary}\nActive routine: ${ctx.activeRoutineSummary}`
      );
      if (aiObs.aiObservationEn) obsEn = aiObs.aiObservationEn;
      if (aiObs.aiObservationFa) obsFa = aiObs.aiObservationFa;
    } catch {
      // Keep deterministic observation if AI call fails
    }

    const [created] = await db
      .insert(skinJourneyEntries)
      .values({
        userId,
        ...parsed.data,
        aiObservationEn: obsEn,
        aiObservationFa: obsFa,
      })
      .returning();
    res.json(created);
  } catch (error) {
    console.error('Failed to create journey entry:', error);
    res.status(500).json({ error: 'Failed to save skin journey entry' });
  }
});

// Weekly Skin Progress Tracking (Encrypted Photos + AI Multi-Photo Comparison + Reminder Schedule)
async function getTrackingStatusPayload(userId: number, notificationsEnabled = true) {
  const [activeRoutine] = await db
    .select({
      id: routines.id,
      titleEn: routines.titleEn,
      titleFa: routines.titleFa,
      createdAt: routines.createdAt,
    })
    .from(routines)
    .where(and(eq(routines.userId, userId), eq(routines.isActive, true)))
    .orderBy(desc(routines.createdAt))
    .limit(1);

  const checkins = await db
    .select({
      id: skinProgressCheckins.id,
      sequenceNumber: skinProgressCheckins.sequenceNumber,
      isBaseline: skinProgressCheckins.isBaseline,
      comparedAgainstFirstId: skinProgressCheckins.comparedAgainstFirstId,
      comparedAgainstPrevId: skinProgressCheckins.comparedAgainstPrevId,
      imageMimeType: skinProgressCheckins.imageMimeType,
      overallScoreBefore: skinProgressCheckins.overallScoreBefore,
      overallScoreAfter: skinProgressCheckins.overallScoreAfter,
      overallChangePercent: skinProgressCheckins.overallChangePercent,
      metrics: skinProgressCheckins.metrics,
      summaryFa: skinProgressCheckins.summaryFa,
      routineSuggestionFa: skinProgressCheckins.routineSuggestionFa,
      qualityWarning: skinProgressCheckins.qualityWarning,
      isApproximate: skinProgressCheckins.isApproximate,
      earlyCheckinWarning: skinProgressCheckins.earlyCheckinWarning,
      routineSnapshot: skinProgressCheckins.routineSnapshot,
      source: skinProgressCheckins.source,
      createdAt: skinProgressCheckins.createdAt,
    })
    .from(skinProgressCheckins)
    .where(eq(skinProgressCheckins.userId, userId))
    .orderBy(asc(skinProgressCheckins.createdAt), asc(skinProgressCheckins.id));

  const [stateRow] = await db
    .select()
    .from(skinTrackingStates)
    .where(eq(skinTrackingStates.userId, userId))
    .limit(1);

  const firstCheckin = checkins[0] || null;
  const latestCheckin = checkins.length > 0 ? checkins[checkins.length - 1] : null;

  const schedule = computeWeeklyTrackingState({
    routineCreatedAt: activeRoutine?.createdAt ?? null,
    lastCheckInAt: latestCheckin?.createdAt ?? null,
    hasBaseline: Boolean(firstCheckin),
    last7DayNotifAt: stateRow?.last7DayNotifAt ?? null,
    last7DayNotifAnchor: stateRow?.last7DayNotifAnchor ?? null,
    last2DayReminderAt: stateRow?.last2DayReminderAt ?? null,
    last2DayReminderAnchor: stateRow?.last2DayReminderAnchor ?? null,
    notificationsEnabled,
  });

  return {
    schedule,
    privacyConsentAccepted: Boolean(stateRow?.privacyConsentAccepted),
    privacyConsentAt: stateRow?.privacyConsentAt ?? null,
    activeRoutine: activeRoutine || null,
    hasBaseline: Boolean(firstCheckin),
    baselineId: firstCheckin?.id ?? null,
    latestId: latestCheckin?.id ?? null,
    checkins: checkins.map((c) => ({
      ...c,
      photoEndpoint: `/api/skin-tracking/${c.id}/photo`,
    })),
  };
}

app.get('/api/skin-tracking/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const notificationsEnabled = req.query.notificationsEnabled !== 'false';
    const payload = await getTrackingStatusPayload(req.dbUser!.id, notificationsEnabled);
    res.json(payload);
  } catch (error) {
    console.error('Failed to load skin tracking status:', error);
    res.status(500).json({ error: 'Failed to load weekly skin tracking status' });
  }
});

app.post('/api/skin-tracking/consent', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const now = new Date();
    const [saved] = await db
      .insert(skinTrackingStates)
      .values({
        userId,
        privacyConsentAccepted: true,
        privacyConsentAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: skinTrackingStates.userId,
        set: {
          privacyConsentAccepted: true,
          privacyConsentAt: now,
          updatedAt: now,
        },
      })
      .returning();
    res.json({ privacyConsentAccepted: saved.privacyConsentAccepted, privacyConsentAt: saved.privacyConsentAt });
  } catch (error) {
    console.error('Failed to save skin tracking consent:', error);
    res.status(500).json({ error: 'Failed to save privacy consent' });
  }
});

const trackingAckSchema = z.object({
  kind: z.enum(['7d', '2d']),
  anchorKey: z.string().min(4).max(120),
});

app.post('/api/skin-tracking/ack-notification', requireAuth, async (req: AuthRequest, res) => {
  const parsed = trackingAckSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid notification ack payload' });
  }
  try {
    const userId = req.dbUser!.id;
    const now = new Date();
    const is7d = parsed.data.kind === '7d';
    const updateSet = is7d
      ? { last7DayNotifAt: now, last7DayNotifAnchor: parsed.data.anchorKey, updatedAt: now }
      : { last2DayReminderAt: now, last2DayReminderAnchor: parsed.data.anchorKey, updatedAt: now };

    await db
      .insert(skinTrackingStates)
      .values({
        userId,
        privacyConsentAccepted: false,
        ...updateSet,
      })
      .onConflictDoUpdate({
        target: skinTrackingStates.userId,
        set: updateSet,
      });

    res.json({ acknowledged: true, kind: parsed.data.kind });
  } catch (error) {
    console.error('Failed to acknowledge tracking notification:', error);
    res.status(500).json({ error: 'Failed to acknowledge notification' });
  }
});

const trackingCheckinSchema = z.object({
  base64Data: z.string().min(100),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  source: z.enum(['home', 'chat', 'changes']).default('home'),
  consentAccepted: z.boolean().optional(),
});

function validateDecodedImageSignature(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 16 || buf.length > 8 * 1024 * 1024) return false;
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/webp') {
    return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

app.post('/api/skin-tracking/checkin', requireAuth, aiRateLimit, async (req: AuthRequest, res) => {
  const parsed = trackingCheckinSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'تصویر ارسالی نامعتبر است.' });
  }
  try {
    const userId = req.dbUser!.id;
    const rawBase64 = parsed.data.base64Data.replace(/^data:image\/\w+;base64,/, '').trim();
    const imgBuffer = Buffer.from(rawBase64, 'base64');
    if (!validateDecodedImageSignature(imgBuffer, parsed.data.mimeType)) {
      return res.status(400).json({ error: 'فرمت یا حجم تصویر معتبر نیست (حداکثر ۸ مگابایت JPEG/PNG/WebP).' });
    }

    const [existingState] = await db
      .select()
      .from(skinTrackingStates)
      .where(eq(skinTrackingStates.userId, userId))
      .limit(1);

    const hasConsent = Boolean(existingState?.privacyConsentAccepted || parsed.data.consentAccepted);
    if (!hasConsent) {
      return res.status(400).json({ error: 'ابتدا لازم است رضایت‌نامه حریم خصوصی ذخیره امن عکس را تایید کنید.' });
    }

    const ctx = await buildFullUserBeautyContext(userId);
    const existingCheckins = await db
      .select()
      .from(skinProgressCheckins)
      .where(eq(skinProgressCheckins.userId, userId))
      .orderBy(asc(skinProgressCheckins.createdAt), asc(skinProgressCheckins.id));

    const firstCheckin = existingCheckins[0] || null;
    const prevCheckin = existingCheckins.length > 0 ? existingCheckins[existingCheckins.length - 1] : null;
    const isBaseline = existingCheckins.length === 0;

    const currentSchedule = computeWeeklyTrackingState({
      routineCreatedAt: ctx.activeRoutine?.createdAt ?? null,
      lastCheckInAt: prevCheckin?.createdAt ?? null,
      hasBaseline: !isBaseline,
      notificationsEnabled: true,
    });
    const isEarlyCheckIn = !isBaseline && currentSchedule.isEarlyCheckIn;

    let firstImagePayload: {
      base64Data: string;
      mimeType: string;
      metrics: SkinMetricItem[];
      overallScore: number;
    } | null = null;
    let prevImagePayload: {
      base64Data: string;
      mimeType: string;
      metrics: SkinMetricItem[];
      overallScore: number;
    } | null = null;

    if (firstCheckin) {
      try {
        const buf = await readDecryptedTrackingPhoto(firstCheckin.encryptedImagePath);
        firstImagePayload = {
          base64Data: buf.toString('base64'),
          mimeType: firstCheckin.imageMimeType,
          metrics: firstCheckin.metrics,
          overallScore: firstCheckin.overallScoreAfter,
        };
      } catch {
        firstImagePayload = null;
      }
    }

    if (prevCheckin && prevCheckin.id !== firstCheckin?.id) {
      try {
        const buf = await readDecryptedTrackingPhoto(prevCheckin.encryptedImagePath);
        prevImagePayload = {
          base64Data: buf.toString('base64'),
          mimeType: prevCheckin.imageMimeType,
          metrics: prevCheckin.metrics,
          overallScore: prevCheckin.overallScoreAfter,
        };
      } catch {
        prevImagePayload = null;
      }
    }

    const analysis = await analyzeSkinProgressWithAi(userId, {
      newImage: { base64Data: rawBase64, mimeType: parsed.data.mimeType },
      firstImage: firstImagePayload,
      previousImage: prevImagePayload,
      activeRoutineSummary: ctx.activeRoutineSummary,
      profileSummary: ctx.profileSummary,
      isEarlyCheckIn,
    });

    if (analysis.unsuitable_reason) {
      return res.status(422).json({
        error: analysis.unsuitable_reason,
        unsuitable: true,
      });
    }

    const encryptedPath = await saveEncryptedTrackingPhoto(userId, imgBuffer);

    const routineSnapshot: RoutineSnapshotItem[] = ctx.activeSteps.map((s) => ({
      productId: s.product.id,
      nameEn: s.product.nameEn,
      nameFa: s.product.nameFa,
      period: s.period,
      actives: (s.product.activeIngredients || []).map((a) => `${a.name} ${a.concentration}`.trim()),
    }));

    const sequenceNumber = existingCheckins.length + 1;
    const finalMetrics: SkinMetricItem[] = isBaseline
      ? analysis.metrics.map((m) => ({
          ...m,
          score_before: m.score_after,
          change_percent: 0,
          direction: 'unchanged',
        }))
      : analysis.metrics;

    const finalBefore = isBaseline ? analysis.overall_score_after : analysis.overall_score_before;
    const finalChange = isBaseline ? 0 : analysis.overall_change_percent;
    const finalSummary = isBaseline
      ? `${SKIN_TRACKING_COPY.baselineSavedText} ${analysis.summary_fa}`
      : analysis.summary_fa;

    const [created] = await db
      .insert(skinProgressCheckins)
      .values({
        userId,
        sequenceNumber,
        isBaseline,
        comparedAgainstFirstId: firstCheckin?.id ?? null,
        comparedAgainstPrevId: prevCheckin?.id ?? null,
        encryptedImagePath: encryptedPath,
        imageMimeType: parsed.data.mimeType,
        overallScoreBefore: finalBefore,
        overallScoreAfter: analysis.overall_score_after,
        overallChangePercent: finalChange,
        metrics: finalMetrics,
        summaryFa: finalSummary,
        routineSuggestionFa: analysis.routine_suggestion_fa || '',
        qualityWarning: analysis.quality_warning,
        isApproximate: Boolean(analysis.quality_warning || analysis.is_approximate),
        earlyCheckinWarning: isEarlyCheckIn,
        routineSnapshot,
        source: parsed.data.source,
      })
      .returning();

    // Cancel any pending 7-day / 2-day reminder cycle immediately & store consent
    const now = new Date();
    await db
      .insert(skinTrackingStates)
      .values({
        userId,
        privacyConsentAccepted: true,
        privacyConsentAt: existingState?.privacyConsentAt || now,
        last7DayNotifAt: null,
        last7DayNotifAnchor: null,
        last2DayReminderAt: null,
        last2DayReminderAnchor: null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: skinTrackingStates.userId,
        set: {
          privacyConsentAccepted: true,
          privacyConsentAt: existingState?.privacyConsentAt || now,
          last7DayNotifAt: null,
          last7DayNotifAnchor: null,
          last2DayReminderAt: null,
          last2DayReminderAnchor: null,
          updatedAt: now,
        },
      });

    // If initiated from AI Consultant Chat, save result card + proactive routine adjustment message in chat history
    let chatMessagesInserted = false;
    if (parsed.data.source === 'chat') {
      const topChanges = [...finalMetrics]
        .sort((a, b) => Math.abs(b.change_percent) - Math.abs(a.change_percent))
        .slice(0, 3)
        .map((m) => ({
          key: m.key,
          label_fa: m.label_fa,
          change_percent: m.change_percent,
          direction: m.direction,
        }));

      const cardMeta: TrackingChatCardMeta = {
        type: 'skin_tracking_result',
        checkinId: created.id,
        isBaseline,
        overallScoreBefore: finalBefore,
        overallScoreAfter: created.overallScoreAfter,
        overallChangePercent: finalChange,
        isApproximate: created.isApproximate,
        qualityWarning: created.qualityWarning,
        earlyCheckinWarning: created.earlyCheckinWarning,
        topChanges,
        summary_fa: finalSummary,
      };

      const userBubbleText = isBaseline
        ? '📸 عکس پایه پیگیری پوست ارسال شد'
        : '📸 عکس پیگیری هفتگی پوست ارسال شد';

      const followUpAdvisorText = isBaseline
        ? `${SKIN_TRACKING_COPY.baselineSavedText}${
            created.routineSuggestionFa ? `\n\n${created.routineSuggestionFa}` : ''
          }\n\nاگر سوالی درباره ترتیب یا نحوه مصرف روتین فعلی‌ات داری همین‌جا بپرس تا کمکت کنم.`
        : `${
            created.routineSuggestionFa || finalSummary
          }\n\nبر اساس این تغییرات، دوست داری درباره تنظیم روتین یا تغییر دفعات مصرف محصولاتت با هم صحبت کنیم؟`;

      await db.insert(aiChatMessages).values([
        {
          userId,
          role: 'user',
          text: userBubbleText,
          meta: null,
        },
        {
          userId,
          role: 'ai',
          text: isBaseline
            ? `امتیاز پایه پوست شما: ${created.overallScoreAfter} از ۱۰۰`
            : `نتیجه پیگیری هفتگی: امتیاز ${finalBefore} ← ${created.overallScoreAfter} (${finalChange >= 0 ? '+' : ''}${finalChange}٪)`,
          meta: cardMeta as unknown as Record<string, unknown>,
        },
        {
          userId,
          role: 'ai',
          text: followUpAdvisorText,
          meta: null,
        },
      ]);
      chatMessagesInserted = true;
    }

    await db.insert(auditLogs).values({
      userId,
      action: 'skin_tracking_checkin',
      resource: 'skin_progress_checkins',
    });

    const updatedPayload = await getTrackingStatusPayload(userId, true);
    const { encryptedImagePath: _hidden, ...publicCheckin } = created;
    res.json({
      checkin: { ...publicCheckin, photoEndpoint: `/api/skin-tracking/${created.id}/photo` },
      status: updatedPayload,
      chatMessagesInserted,
    });
  } catch (error: unknown) {
    console.error('Skin tracking check-in error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'تحلیل عکس پیگیری ناموفق بود؛ لطفاً دوباره تلاش کنید.',
    });
  }
});

app.get('/api/skin-tracking/:id/photo', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid photo id' });
  }
  try {
    const [row] = await db
      .select()
      .from(skinProgressCheckins)
      .where(eq(skinProgressCheckins.id, id))
      .limit(1);

    if (!row) {
      return res.status(404).json({ error: 'Tracking photo not found' });
    }
    if (row.userId !== req.dbUser!.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const decrypted = await readDecryptedTrackingPhoto(row.encryptedImagePath);
    res.setHeader('Content-Type', row.imageMimeType || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(decrypted);
  } catch (error) {
    console.error('Failed to serve decrypted tracking photo:', error);
    res.status(404).json({ error: 'Photo unavailable' });
  }
});

app.delete('/api/skin-tracking/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid tracking check-in id' });
  }
  try {
    const [row] = await db
      .select()
      .from(skinProgressCheckins)
      .where(and(eq(skinProgressCheckins.id, id), eq(skinProgressCheckins.userId, req.dbUser!.id)))
      .limit(1);
    if (!row) {
      return res.status(404).json({ error: 'Check-in not found' });
    }

    await db
      .delete(skinProgressCheckins)
      .where(and(eq(skinProgressCheckins.id, id), eq(skinProgressCheckins.userId, req.dbUser!.id)));
    await deleteEncryptedTrackingPhoto(row.encryptedImagePath);

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      action: 'delete_skin_tracking_photo',
      resource: 'skin_progress_checkins',
    });

    const updatedPayload = await getTrackingStatusPayload(req.dbUser!.id, true);
    res.json({ deleted: true, status: updatedPayload });
  } catch (error) {
    console.error('Failed to delete tracking check-in:', error);
    res.status(500).json({ error: 'Failed to delete tracking photo' });
  }
});

// Wishlist & Cart & Orders
app.get('/api/wishlist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(wishlists)
      .where(eq(wishlists.userId, req.dbUser!.id));
    res.json(rows.map((r) => r.productId));
  } catch (error) {
    console.error('Wishlist fetch error:', error);
    res.status(500).json({ error: 'Failed to load wishlist' });
  }
});

app.post('/api/wishlist/:productId', requireAuth, async (req: AuthRequest, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isInteger(productId)) return res.status(400).json({ error: 'Invalid product ID' });
  try {
    const userId = req.dbUser!.id;
    const existing = await db
      .select()
      .from(wishlists)
      .where(and(eq(wishlists.userId, userId), eq(wishlists.productId, productId)));
    if (existing.length > 0) {
      await db
        .delete(wishlists)
        .where(and(eq(wishlists.userId, userId), eq(wishlists.productId, productId)));
      return res.json({ wished: false });
    }
    await db.insert(wishlists).values({ userId, productId });
    res.json({ wished: true });
  } catch (error) {
    console.error('Wishlist toggle error:', error);
    res.status(500).json({ error: 'Failed to update wishlist' });
  }
});

app.get('/api/cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({ item: cartItems, product: products })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .where(eq(cartItems.userId, req.dbUser!.id));
    res.json(
      rows.map((r) => {
        const vp = resolveVariantPricing(r.product, r.item.variantLabel);
        return {
          ...r.item,
          product: {
            ...r.product,
            priceUsd: vp.unitPriceUsd,
            priceIrr: vp.unitPriceIrr,
            stock: vp.availableStock,
          },
        };
      })
    );
  } catch (error) {
    console.error('Cart fetch error:', error);
    res.status(500).json({ error: 'Failed to load cart' });
  }
});

const cartAddSchema = z.object({
  productId: z.number().int().positive(),
  variantLabel: z.string().min(1).max(40).default('Standard'),
  quantity: z.number().int().min(1).max(20).default(1),
});

function resolveVariantPricing(
  prod: typeof products.$inferSelect,
  variantLabel?: string | null
): { unitPriceUsd: number; unitPriceIrr: number; availableStock: number } {
  const matched =
    variantLabel && Array.isArray(prod.variants)
      ? prod.variants.find((v) => v.label.trim().toLowerCase() === variantLabel.trim().toLowerCase())
      : undefined;
  const baseUsd = matched && matched.priceUsd > 0 ? matched.priceUsd : prod.priceUsd;
  const baseIrr =
    matched && matched.priceIrr > 0
      ? matched.priceIrr
      : prod.priceIrr > 0
      ? prod.priceIrr
      : Math.round(prod.priceUsd * TOMAN_PER_USD_CENT);
  const availableStock = matched && typeof matched.stock === 'number' && matched.stock > 0
    ? Math.min(prod.stock, matched.stock)
    : prod.stock;
  return {
    unitPriceUsd: baseUsd,
    unitPriceIrr: baseIrr,
    availableStock,
  };
}

app.post('/api/cart', requireAuth, async (req: AuthRequest, res) => {
  const parsed = cartAddSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid cart item' });
  try {
    const userId = req.dbUser!.id;
    const [prod] = await db
      .select()
      .from(products)
      .where(eq(products.id, parsed.data.productId))
      .limit(1);
    if (!prod || !prod.isAvailable || prod.status !== 'active' || (prod.disablePurchaseOutOfStock && prod.stock <= 0)) {
      return res.status(400).json({ error: 'این محصول در حال حاضر ناموجود است.' });
    }

    const existing = await db
      .select()
      .from(cartItems)
      .where(
        and(
          eq(cartItems.userId, userId),
          eq(cartItems.productId, parsed.data.productId),
          eq(cartItems.variantLabel, parsed.data.variantLabel)
        )
      )
      .limit(1);

    const requestedQty = existing.length > 0 ? existing[0].quantity + parsed.data.quantity : parsed.data.quantity;
    if (requestedQty > prod.stock) {
      return res.status(400).json({
        error: `حداکثر موجودی قابل سفارش برای ${prod.nameFa || prod.nameEn} برابر ${prod.stock} عدد است`,
      });
    }

    if (existing.length > 0) {
      const [updated] = await db
        .update(cartItems)
        .set({ quantity: Math.min(20, requestedQty) })
        .where(eq(cartItems.id, existing[0].id))
        .returning();
      return res.json(updated);
    }

    const [created] = await db
      .insert(cartItems)
      .values({ userId, ...parsed.data })
      .returning();
    res.json(created);
  } catch (error) {
    console.error('Cart add error:', error);
    res.status(500).json({ error: 'Failed to add item to cart' });
  }
});

app.post('/api/cart/decrement', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      productId: z.number().int().positive(),
      variantLabel: z.string().min(1).max(40).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid cart item' });
  try {
    const userId = req.dbUser!.id;
    let [existing] = parsed.data.variantLabel
      ? await db
          .select()
          .from(cartItems)
          .where(
            and(
              eq(cartItems.userId, userId),
              eq(cartItems.productId, parsed.data.productId),
              eq(cartItems.variantLabel, parsed.data.variantLabel)
            )
          )
          .limit(1)
      : [];

    if (!existing) {
      [existing] = await db
        .select()
        .from(cartItems)
        .where(and(eq(cartItems.userId, userId), eq(cartItems.productId, parsed.data.productId)))
        .limit(1);
    }

    if (!existing) {
      return res.json({ deleted: false, quantity: 0 });
    }

    if (existing.quantity <= 1) {
      await db
        .delete(cartItems)
        .where(and(eq(cartItems.id, existing.id), eq(cartItems.userId, userId)));
      return res.json({ deleted: true, quantity: 0 });
    }

    const [updated] = await db
      .update(cartItems)
      .set({ quantity: existing.quantity - 1 })
      .where(and(eq(cartItems.id, existing.id), eq(cartItems.userId, userId)))
      .returning();
    res.json(updated);
  } catch (error) {
    console.error('Cart decrement error:', error);
    res.status(500).json({ error: 'Failed to update cart item' });
  }
});

const addRoutineToCartSchema = z
  .object({
    productIds: z.array(z.number().int().positive()).max(50).optional(),
  })
  .optional();

app.post('/api/cart/add-routine', requireAuth, async (req: AuthRequest, res) => {
  const parsedBody = addRoutineToCartSchema.safeParse(req.body);
  const selectedFilter =
    parsedBody.success && parsedBody.data?.productIds !== undefined
      ? new Set(parsedBody.data.productIds)
      : null;

  try {
    const userId = req.dbUser!.id;
    const [routine] = await db
      .select()
      .from(routines)
      .where(and(eq(routines.userId, userId), eq(routines.isActive, true)))
      .orderBy(desc(routines.createdAt))
      .limit(1);

    if (!routine) {
      return res.status(404).json({ error: 'No active routine found' });
    }

    const stepProducts = await db
      .select({ product: products })
      .from(routineSteps)
      .innerJoin(products, eq(routineSteps.productId, products.id))
      .where(eq(routineSteps.routineId, routine.id));

    const uniqueProds = Array.from(new Map(stepProducts.map((s) => [s.product.id, s.product])).values())
      .filter((p) => (selectedFilter ? selectedFilter.has(p.id) : true));
    const added: number[] = [];
    const unavailable: Array<{ id: number; nameEn: string; nameFa: string }> = [];

    for (const prod of uniqueProds) {
      if (!prod.isAvailable || prod.stock <= 0 || prod.status !== 'active') {
        unavailable.push({ id: prod.id, nameEn: prod.nameEn, nameFa: prod.nameFa });
        continue;
      }
      const variantLabel = prod.variants[0]?.label || 'Standard';
      const existing = await db
        .select()
        .from(cartItems)
        .where(and(eq(cartItems.userId, userId), eq(cartItems.productId, prod.id)))
        .limit(1);
      if (existing.length === 0) {
        await db.insert(cartItems).values({
          userId,
          productId: prod.id,
          variantLabel,
          quantity: 1,
        });
      }
      added.push(prod.id);
    }

    res.json({ addedCount: added.length, unavailable });
  } catch (error) {
    console.error('Buy complete routine error:', error);
    res.status(500).json({ error: 'Failed to add routine products to cart' });
  }
});

app.patch('/api/cart/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const qty = Number(req.body.quantity);
  if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1 || qty > 20) {
    return res.status(400).json({ error: 'Invalid cart quantity' });
  }
  try {
    const [existingRow] = await db
      .select({ item: cartItems, product: products })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .where(and(eq(cartItems.id, id), eq(cartItems.userId, req.dbUser!.id)))
      .limit(1);
    if (!existingRow) return res.status(404).json({ error: 'Cart item not found' });
    if (!existingRow.product.isAvailable || existingRow.product.stock < qty) {
      return res.status(400).json({
        error: `حداکثر موجودی فعلی ${existingRow.product.nameFa || existingRow.product.nameEn} برابر ${existingRow.product.stock} عدد است`,
      });
    }
    const [updated] = await db
      .update(cartItems)
      .set({ quantity: qty })
      .where(and(eq(cartItems.id, id), eq(cartItems.userId, req.dbUser!.id)))
      .returning();
    res.json(updated);
  } catch (error) {
    console.error('Cart update error:', error);
    res.status(500).json({ error: 'Failed to update cart item' });
  }
});

app.delete('/api/cart/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid cart item id' });
  try {
    await db
      .delete(cartItems)
      .where(and(eq(cartItems.id, id), eq(cartItems.userId, req.dbUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Cart delete error:', error);
    res.status(500).json({ error: 'Failed to remove cart item' });
  }
});

// Wallet & Zarinpal helper
const TOMAN_PER_USD_CENT = 680;

function toZarinpalMobile(rawPhone?: string | null): string | undefined {
  if (!rawPhone) return undefined;
  const digits = extractNormalizedPhoneDigits(rawPhone);
  if (/^\+989\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
  if (/^09\d{9}$/.test(digits)) return digits;
  return undefined;
}

function toZarinpalEmail(rawEmail?: string | null): string | undefined {
  if (!rawEmail) return undefined;
  const trimmed = rawEmail.trim();
  if (!trimmed || trimmed.endsWith('.beautyt.local')) return undefined;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : undefined;
}

function getZarinpalConfig(): { merchantId: string | null; isSandbox: boolean } {
  const raw = (process.env.ZARINPAL_MERCHANT_ID || '').trim();
  const merchantId = raw && raw !== 'MY_ZARINPAL_MERCHANT_ID' ? raw : null;
  const isSandbox = process.env.ZARINPAL_SANDBOX !== 'false';
  return { merchantId, isSandbox };
}

function isValidZarinpalUuid(merchantId: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(merchantId.trim());
}

async function testZarinpalGatewayConnection(): Promise<{
  configured: boolean;
  sandbox: boolean;
  ok: boolean;
  merchantFormatValid: boolean;
  endpoint: string;
  error?: string;
}> {
  const { merchantId, isSandbox } = getZarinpalConfig();
  const apiBase = isSandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';
  const endpoint = `${apiBase}/pg/v4/payment/request.json`;

  if (!merchantId) {
    return {
      configured: false,
      sandbox: isSandbox,
      ok: false,
      merchantFormatValid: false,
      endpoint,
      error: isSandbox
        ? 'مرچنت‌آیدی زرین‌پال تنظیم نشده است (درگاه تعاملی آزمایشی فعال است).'
        : 'ZARINPAL_SANDBOX=false تنظیم شده ولی ZARINPAL_MERCHANT_ID وارد نشده است.',
    };
  }

  const merchantFormatValid = isValidZarinpalUuid(merchantId);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    // Probe Zarinpal verify endpoint with empty authority — validates live HTTPS & merchant validation response without creating a transaction
    const resp = await fetch(`${apiBase}/pg/v4/payment/verify.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: 1000,
        authority: '000000000000000000000000000000000000',
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    const json = (await resp.json().catch(() => null)) as { errors?: unknown; data?: unknown } | null;
    const reachable = resp.status < 500 && Boolean(json);
    return {
      configured: true,
      sandbox: isSandbox,
      ok: reachable && merchantFormatValid,
      merchantFormatValid,
      endpoint,
      ...(!merchantFormatValid
        ? { error: 'فرمت ZARINPAL_MERCHANT_ID باید UUID استاندارد ۳۶ کاراکتری باشد.' }
        : !reachable
        ? { error: `پاسخ غیرمنتظره درگاه زرین‌پال (${resp.status})` }
        : {}),
    };
  } catch (err) {
    return {
      configured: true,
      sandbox: isSandbox,
      ok: false,
      merchantFormatValid,
      endpoint,
      error: err instanceof Error ? err.message : 'Zarinpal gateway unreachable',
    };
  }
}

function extractZarinpalError(json: { errors?: unknown; data?: { message?: string; code?: number } } | null, fallback: string): string {
  if (!json) return fallback;
  const errs = json.errors;
  if (Array.isArray(errs) && errs.length > 0) {
    const first = errs[0] as { code?: number; message?: string };
    return `خطای درگاه زرین‌پال (${first.code ?? ''}): ${first.message || fallback}`;
  }
  if (errs && typeof errs === 'object') {
    const obj = errs as { code?: number; message?: string };
    if (obj.message || obj.code !== undefined) {
      return `خطای درگاه زرین‌پال (${obj.code ?? ''}): ${obj.message || fallback}`;
    }
  }
  if (json.data?.message) {
    return `خطای درگاه زرین‌پال (${json.data.code ?? ''}): ${json.data.message}`;
  }
  return fallback;
}

async function initiateZarinpalPayment(params: {
  amountIrr: number;
  description: string;
  callbackUrl: string;
  mobile?: string | null;
  email?: string | null;
}): Promise<{ mode: 'live' | 'sandbox' | 'demo_sandbox'; authority: string; paymentUrl: string | null }> {
  const { merchantId, isSandbox } = getZarinpalConfig();
  const payableAmount = Math.round(params.amountIrr);
  if (!Number.isFinite(payableAmount) || payableAmount < 1000) {
    throw new Error('حداقل مبلغ قابل پرداخت در درگاه زرین‌پال ۱,۰۰۰ تومان است.');
  }

  if (!isSandbox && !merchantId) {
    throw new Error('حالت واقعی زرین‌پال فعال است اما ZARINPAL_MERCHANT_ID در سرور تنظیم نشده است.');
  }

  if (merchantId) {
    const apiBase = isSandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';
    const startPayBase = isSandbox ? 'https://sandbox.zarinpal.com' : 'https://www.zarinpal.com';
    const metadata: Record<string, string> = {};
    const validMobile = toZarinpalMobile(params.mobile);
    const validEmail = toZarinpalEmail(params.email);
    if (validMobile) metadata.mobile = validMobile;
    if (validEmail) metadata.email = validEmail;

    const resp = await fetch(`${apiBase}/pg/v4/payment/request.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: payableAmount,
        currency: 'IRT',
        description: params.description.slice(0, 250),
        callback_url: params.callbackUrl,
        ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
      }),
    });

    const json = (await resp.json().catch(() => null)) as {
      data?: { code?: number; authority?: string; message?: string };
      errors?: unknown;
    } | null;

    if (resp.ok && json?.data?.code === 100 && json.data.authority) {
      return {
        mode: isSandbox ? 'sandbox' : 'live',
        authority: json.data.authority,
        paymentUrl: `${startPayBase}/pg/StartPay/${json.data.authority}`,
      };
    }

    throw new Error(extractZarinpalError(json, 'خطا در اتصال به درگاه پرداخت زرین‌پال'));
  }

  const demoAuthority = `ZPS-${crypto.randomBytes(10).toString('hex').toUpperCase()}`;
  return { mode: 'demo_sandbox', authority: demoAuthority, paymentUrl: null };
}

async function verifyZarinpalGateway(authority: string, amountIrr: number): Promise<string> {
  const { merchantId, isSandbox } = getZarinpalConfig();
  if (!isSandbox && !merchantId) {
    throw new Error('ZARINPAL_MERCHANT_ID برای تایید پرداخت واقعی تنظیم نشده است.');
  }
  if (!isSandbox && authority.startsWith('ZPS-')) {
    throw new Error('کد تراکنش آزمایشی در حالت پرداخت واقعی معتبر نیست.');
  }
  if (merchantId && !authority.startsWith('ZPS-')) {
    const apiBase = isSandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';
    const resp = await fetch(`${apiBase}/pg/v4/payment/verify.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: Math.max(1000, Math.round(amountIrr)),
        authority,
      }),
    });
    const json = (await resp.json().catch(() => null)) as {
      data?: { code?: number; ref_id?: number | string; message?: string };
      errors?: unknown;
    } | null;

    if (json?.data?.code === 100 || json?.data?.code === 101) {
      return String(json.data.ref_id || `ZP-${Date.now()}`);
    }
    throw new Error(extractZarinpalError(json, 'تایید تراکنش زرین‌پال ناموفق بود'));
  }
  return `ZP-${crypto.randomInt(10000000, 99999999)}`;
}

async function finalizeZarinpalTransaction(params: {
  authority: string;
  status: 'OK' | 'NOK';
  kind: 'order' | 'wallet';
  expectedUserId?: number;
}): Promise<{
  found: boolean;
  verified: boolean;
  refundedToWallet?: boolean;
  kind: 'order' | 'wallet';
  refId?: string | null;
  orderNumber?: string;
  amountIrr?: number;
}> {
  const { authority, status, kind, expectedUserId } = params;

  if (kind === 'wallet') {
    const whereClause = expectedUserId
      ? and(eq(walletTransactions.authority, authority), eq(walletTransactions.userId, expectedUserId))
      : eq(walletTransactions.authority, authority);

    const [tx] = await db.select().from(walletTransactions).where(whereClause).limit(1);
    if (!tx) return { found: false, verified: false, kind: 'wallet' };

    if (tx.status === 'paid') {
      return {
        found: true,
        verified: true,
        refId: tx.refId,
        kind: 'wallet',
        amountIrr: tx.amountIrr,
      };
    }

    if (status !== 'OK') {
      await db
        .update(walletTransactions)
        .set({ status: 'failed' })
        .where(and(eq(walletTransactions.id, tx.id), ne(walletTransactions.status, 'paid')));
      return { found: true, verified: false, kind: 'wallet', amountIrr: tx.amountIrr };
    }

    if (!Number.isFinite(tx.amountIrr) || tx.amountIrr <= 0) {
      return { found: true, verified: false, kind: 'wallet', amountIrr: 0 };
    }

    const refId = await verifyZarinpalGateway(authority, tx.amountIrr);
    await db.transaction(async (trx) => {
      const [claimed] = await trx
        .update(walletTransactions)
        .set({ status: 'paid', refId })
        .where(and(eq(walletTransactions.id, tx.id), ne(walletTransactions.status, 'paid')))
        .returning({ id: walletTransactions.id });

      if (claimed) {
        await trx
          .update(users)
          .set({
            walletBalanceIrr: sql`${users.walletBalanceIrr} + ${tx.amountIrr}`,
            walletBalanceUsd: sql`${users.walletBalanceUsd} + ${tx.amountUsd}`,
          })
          .where(eq(users.id, tx.userId));
      }
    });

    return { found: true, verified: true, refId, kind: 'wallet', amountIrr: tx.amountIrr };
  }

  // kind === 'order'
  const whereClause = expectedUserId
    ? and(eq(orders.zarinpalAuthority, authority), eq(orders.userId, expectedUserId))
    : eq(orders.zarinpalAuthority, authority);

  const [order] = await db.select().from(orders).where(whereClause).limit(1);
  if (!order) return { found: false, verified: false, kind: 'order' };

  if (order.paymentStatus === 'paid') {
    return {
      found: true,
      verified: true,
      refId: order.zarinpalRefId,
      orderNumber: order.orderNumber,
      kind: 'order',
      amountIrr: order.totalIrr,
    };
  }

  if (status !== 'OK') {
    await db
      .update(orders)
      .set({ paymentStatus: 'failed', status: 'awaiting_payment' })
      .where(and(eq(orders.id, order.id), ne(orders.paymentStatus, 'paid')));
    return {
      found: true,
      verified: false,
      orderNumber: order.orderNumber,
      kind: 'order',
      amountIrr: order.totalIrr,
    };
  }

  const refId = await verifyZarinpalGateway(authority, order.totalIrr || order.totalUsd * TOMAN_PER_USD_CENT);
  let newlyConfirmed = false;
  let refundedDueToStock = false;

  const confirmedAt = new Date().toISOString();
  const confirmedShippingDetails = {
    ...order.shippingDetails,
    stageTimestamps: {
      ...(order.shippingDetails?.stageTimestamps || {}),
      confirmed: confirmedAt,
    },
  };

  const txOutcome = await db.transaction(async (trx) => {
    const [claimed] = await trx
      .update(orders)
      .set({
        paymentStatus: 'paid',
        zarinpalRefId: refId,
        status: 'confirmed',
        shippingDetails: confirmedShippingDetails,
      })
      .where(and(eq(orders.id, order.id), ne(orders.paymentStatus, 'paid')))
      .returning({ id: orders.id });

    if (!claimed) {
      return { alreadyProcessed: true as const };
    }

    const decremented: Array<{ productId: number; quantity: number; prevStock: number; prevVariants: typeof products.$inferSelect.variants; productRow: typeof products.$inferSelect }> = [];
    let stockShortage = false;

    for (const item of order.items) {
      const [prodRow] = await trx.select().from(products).where(eq(products.id, item.productId)).limit(1);
      if (!prodRow) {
        stockShortage = true;
        break;
      }
      const [updatedProd] = await trx
        .update(products)
        .set({
          stock: sql`${products.stock} - ${item.quantity}`,
          isAvailable: sql`(${products.stock} - ${item.quantity}) > 0`,
        })
        .where(and(eq(products.id, item.productId), gte(products.stock, item.quantity)))
        .returning({
          id: products.id,
          stock: products.stock,
          variants: products.variants,
        });

      if (!updatedProd) {
        stockShortage = true;
        break;
      }

      const nextVariants =
        updatedProd.variants.length > 0
          ? updatedProd.variants.map((v, i) => (i === 0 ? { ...v, stock: updatedProd.stock } : v))
          : updatedProd.variants;
      await trx.update(products).set({ variants: nextVariants }).where(eq(products.id, updatedProd.id));

      decremented.push({
        productId: item.productId,
        quantity: item.quantity,
        prevStock: updatedProd.stock + item.quantity,
        prevVariants: prodRow.variants,
        productRow: prodRow,
      });

      await trx.insert(inventoryMovements).values({
        productId: item.productId,
        orderId: order.id,
        movementType: 'sale_decrement',
        delta: -item.quantity,
        stockBefore: updatedProd.stock + item.quantity,
        stockAfter: updatedProd.stock,
        reason: `کسر موجودی پس از تایید پرداخت سفارش ${order.orderNumber}`,
        actorUserId: order.userId,
      });
    }

    if (stockShortage) {
      // Restore any products decremented earlier in this loop
      for (const rev of decremented) {
        await trx
          .update(products)
          .set({
            stock: rev.prevStock,
            isAvailable: rev.prevStock > 0,
            variants: rev.prevVariants,
          })
          .where(eq(products.id, rev.productId));
        await trx.insert(inventoryMovements).values({
          productId: rev.productId,
          orderId: order.id,
          movementType: 'cancel_restore',
          delta: rev.quantity,
          stockBefore: rev.prevStock - rev.quantity,
          stockAfter: rev.prevStock,
          reason: `بازگشت موجودی به‌دلیل اتمام موجودی همزمان در سفارش ${order.orderNumber}`,
          actorUserId: order.userId,
        });
      }

      // Safely refund paid Zarinpal amount into user's wallet so funds are never lost
      const refundIrr = Math.max(0, order.totalIrr || order.totalUsd * TOMAN_PER_USD_CENT);
      const refundUsd = Math.max(0, order.totalUsd || Math.round(refundIrr / TOMAN_PER_USD_CENT));

      await trx
        .update(orders)
        .set({ paymentStatus: 'failed', status: 'cancelled', zarinpalRefId: refId, stockRestored: true })
        .where(eq(orders.id, order.id));

      await trx.insert(orderStatusHistory).values({
        orderId: order.id,
        fromStatus: order.status,
        toStatus: 'cancelled',
        changedByUserId: order.userId,
        actorRole: 'system',
        note: 'اتمام موجودی هم‌زمان پس از پرداخت؛ مبلغ به کیف پول مشتری برگشت داده شد.',
        smsTriggered: false,
      });

      await trx
        .update(users)
        .set({
          walletBalanceIrr: sql`${users.walletBalanceIrr} + ${refundIrr}`,
          walletBalanceUsd: sql`${users.walletBalanceUsd} + ${refundUsd}`,
        })
        .where(eq(users.id, order.userId));

      await trx.insert(walletTransactions).values({
        userId: order.userId,
        type: 'topup',
        amountUsd: refundUsd,
        amountIrr: refundIrr,
        method: 'zarinpal',
        status: 'paid',
        refId,
        descriptionEn: `Automatic wallet refund for out-of-stock order ${order.orderNumber}`,
        descriptionFa: `بازگشت خودکار مبلغ سفارش ${order.orderNumber} به کیف پول به‌دلیل اتمام موجودی`,
      });

      await trx.insert(auditLogs).values({
        userId: order.userId,
        action: 'order_auto_refunded_out_of_stock',
        resource: `order:${order.orderNumber}`,
      });

      return { alreadyProcessed: false as const, stockShortage: true as const };
    }

    // Record immutable financial snapshots using purchase cost at confirmation time
    const totalSubtotal = Math.max(1, order.subtotalIrr || 0);
    for (const dec of decremented) {
      const matchedItem = order.items.find((it) => it.productId === dec.productId);
      const unitSaleIrr = matchedItem?.unitPriceIrr || dec.productRow.priceIrr || 0;
      const lineGrossIrr = unitSaleIrr * dec.quantity;
      const lineDiscountIrr = order.discountIrr > 0 ? Math.round((lineGrossIrr / totalSubtotal) * order.discountIrr) : 0;
      const unitDiscountIrr = dec.quantity > 0 ? Math.round(lineDiscountIrr / dec.quantity) : 0;
      const lineRevenueIrr = Math.max(0, lineGrossIrr - lineDiscountIrr);
      const unitCostIrr = Math.max(0, dec.productRow.purchaseCostIrr || 0);
      const lineCostIrr = unitCostIrr * dec.quantity;
      await trx.insert(orderFinancialSnapshots).values({
        orderId: order.id,
        productId: dec.productId,
        productNameFa: matchedItem?.nameFa || dec.productRow.nameFa,
        productNameEn: matchedItem?.nameEn || dec.productRow.nameEn,
        category: dec.productRow.category,
        quantity: dec.quantity,
        unitCostIrr,
        unitSaleIrr,
        unitDiscountIrr,
        lineRevenueIrr,
        lineCostIrr,
        lineGrossProfitIrr: lineRevenueIrr - lineCostIrr,
      });
    }

    await trx.insert(orderStatusHistory).values({
      orderId: order.id,
      fromStatus: order.status,
      toStatus: 'confirmed',
      changedByUserId: order.userId,
      actorRole: 'system',
      note: `پرداخت درگاه زرین‌پال تایید شد (کد پیگیری: ${refId})`,
      smsTriggered: true,
    });

    if (order.promoCode) {
      await trx
        .update(promoCodes)
        .set({ usedCount: sql`${promoCodes.usedCount} + 1` })
        .where(eq(promoCodes.code, order.promoCode.toUpperCase()));
    }

    await trx.delete(cartItems).where(eq(cartItems.userId, order.userId));
    return { alreadyProcessed: false as const, stockShortage: false as const };
  });

  if (!txOutcome.alreadyProcessed && txOutcome.stockShortage) {
    refundedDueToStock = true;
  } else if (!txOutcome.alreadyProcessed) {
    newlyConfirmed = true;
    invalidateCatalogCaches();
    invalidateProductEngagementCache();
  }

  if (newlyConfirmed) {
    const opSettings = await getOrInitStoreSettings();
    void enqueueCustomerOrderSms({
      orderId: order.id,
      orderNumber: order.orderNumber,
      phone: order.shippingDetails?.phone,
      eventType: 'order_confirmed',
      refId,
      dedupeSuffix: 'zarinpal',
    });
    void maybeAutoSyncOrderToAccounting(order.id, 'confirmed');
    void enqueueAdminNewOrderSms({
      orderId: order.id,
      orderNumber: order.orderNumber,
      createdAt: order.createdAt,
      customerName: order.shippingDetails?.fullName || '',
      customerPhone: order.shippingDetails?.phone || '',
      province: order.province || order.shippingDetails?.province || '',
      city: order.shippingDetails?.city || '',
      address: order.shippingDetails?.address || '',
      postalCode: order.shippingDetails?.postalCode || '',
      items: order.items,
      subtotalIrr: order.subtotalIrr,
      shippingFeeIrr: order.shippingFeeIrr,
      discountIrr: order.discountIrr,
      totalIrr: order.totalIrr,
      paymentMethod: 'zarinpal',
      adminPhone: opSettings.adminSmsPhone,
      enabled: opSettings.adminSmsEnabled,
    });
  }

  return {
    found: true,
    verified: newlyConfirmed || txOutcome.alreadyProcessed,
    ...(refundedDueToStock ? { refundedToWallet: true } : {}),
    refId,
    orderNumber: order.orderNumber,
    kind: 'order',
    amountIrr: order.totalIrr,
  };
}

app.get('/api/wallet', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const [freshUser] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    const transactions = await db
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.userId, userId))
      .orderBy(desc(walletTransactions.createdAt))
      .limit(30);
    res.json({
      balanceUsd: freshUser?.walletBalanceUsd ?? 0,
      balanceIrr: freshUser?.walletBalanceIrr ?? 0,
      transactions,
    });
  } catch (error) {
    console.error('Wallet fetch error:', error);
    res.status(500).json({ error: 'Failed to load wallet' });
  }
});

app.post('/api/wallet/topup', paymentRateLimit, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      amountIrr: z.number().int().min(10000).max(100000000),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Top-up amount must be between 10,000 and 100,000,000 Toman' });
  }
  try {
    const user = req.dbUser!;
    const amountIrr = parsed.data.amountIrr;
    const amountUsd = Math.round(amountIrr / TOMAN_PER_USD_CENT);
    const appOrigin = resolveAppOrigin(req);
    const zp = await initiateZarinpalPayment({
      amountIrr,
      description: `cafebioty Wallet Top-Up (${amountIrr.toLocaleString()} Toman)`,
      callbackUrl: `${appOrigin}/api/payments/zarinpal/callback?kind=wallet`,
      mobile: user.phone,
      email: user.email,
    });

    const [tx] = await db
      .insert(walletTransactions)
      .values({
        userId: user.id,
        type: 'topup',
        amountUsd,
        amountIrr,
        method: 'zarinpal',
        status: 'pending',
        authority: zp.authority,
        descriptionEn: 'Wallet top-up via Zarinpal',
        descriptionFa: 'شارژ کیف پول از طریق درگاه زرین‌پال',
      })
      .returning();

    res.json({
      transactionId: tx.id,
      authority: zp.authority,
      mode: zp.mode,
      paymentUrl: zp.paymentUrl,
      amountIrr,
    });
  } catch (error) {
    console.error('Wallet top-up init error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Failed to start Zarinpal wallet charge',
    });
  }
});

app.get('/api/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, req.dbUser!.id))
      .orderBy(desc(orders.createdAt));
    res.json(rows);
  } catch (error) {
    console.error('Orders fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

const checkoutSchema = z.object({
  currency: z.enum(['USD', 'IRR']).default('IRR'),
  paymentMethod: z.enum(['zarinpal', 'wallet']).default('zarinpal'),
  promoCode: z.string().max(30).optional(),
  saveAddress: z.boolean().optional(),
  shippingMethod: z.string().trim().max(40).optional(),
  shippingDetails: z.object({
    fullName: z.string().min(2).max(120),
    phone: z.string().min(6).max(30).transform((v) => toEnglishDigits(v)),
    address: z.string().min(5).max(300),
    province: z.string().max(80).optional().default(''),
    city: z.string().min(2).max(80),
    postalCode: z.string().min(3).max(20).transform((v) => toEnglishDigits(v)),
  }),
});

async function loadUserPromoEvaluationStats(userId: number, normalizedCode: string) {
  const qualifyingOrderFilter = and(
    eq(orders.userId, userId),
    ne(orders.status, 'cancelled'),
    or(
      eq(orders.paymentStatus, 'paid'),
      inArray(orders.status, ['confirmed', 'preparing', 'shipped', 'delivered'])
    )
  );
  const [{ value: userCompletedOrdersCount }] = await db
    .select({ value: count() })
    .from(orders)
    .where(qualifyingOrderFilter);
  const [{ value: userPromoUsedCount }] = await db
    .select({ value: count() })
    .from(orders)
    .where(and(qualifyingOrderFilter, eq(orders.promoCode, normalizedCode)));
  return {
    userCompletedOrdersCount: Number(userCompletedOrdersCount) || 0,
    userPromoUsedCount: Number(userPromoUsedCount) || 0,
  };
}

app.post('/api/orders/validate-promo', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({ code: z.string().trim().min(1).max(40) }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ valid: false, discountPercent: 0, error: 'کد تخفیف معتبر وارد کنید' });
  }
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser!.id;
    const normalized = toEnglishDigits(parsed.data.code).trim().toUpperCase();
    const [promoRow] = await db
      .select()
      .from(promoCodes)
      .where(eq(promoCodes.code, normalized))
      .limit(1);

    if (!promoRow) {
      return res.status(404).json({
        valid: false,
        discountPercent: 0,
        error: 'کد تخفیف واردشده معتبر نیست یا وجود ندارد.',
      });
    }

    const cartRows = await db
      .select({ item: cartItems, product: products })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .where(eq(cartItems.userId, userId));

    const promoItems = cartRows.map((r) => {
      const variantPricing = resolveVariantPricing(r.product, r.item.variantLabel);
      const discounted = applyProductDiscount(
        variantPricing.unitPriceUsd,
        variantPricing.unitPriceIrr,
        r.product.discountPercent
      );
      return {
        productId: r.product.id,
        unitPriceUsd: discounted.finalUsd,
        unitPriceIrr: discounted.finalIrr,
        quantity: r.item.quantity,
      };
    });

    const storefront = await getOrInitStorefrontConfig();
    const stats = await loadUserPromoEvaluationStats(userId, normalized);
    const evaluation = evaluatePromoForCart({
      promo: promoRow,
      items: promoItems,
      shippingFeeIrr: storefront.filterConfig.shippingFeeIrr ?? 0,
      freeShippingThresholdIrr: storefront.filterConfig.freeShippingThresholdIrr ?? 0,
      userCompletedOrdersCount: stats.userCompletedOrdersCount,
      userPromoUsedCount: stats.userPromoUsedCount,
      tomanPerUsdCent: TOMAN_PER_USD_CENT,
    });

    if (!evaluation.valid) {
      return res.status(400).json({
        valid: false,
        discountPercent: 0,
        error: evaluation.errorFa || evaluation.errorEn || 'کد تخفیف قابل اعمال نیست.',
        errorEn: evaluation.errorEn,
      });
    }

    return res.json(evaluation);
  } catch (error) {
    console.error('Validate promo error:', error);
    return res.status(500).json({ valid: false, discountPercent: 0, error: 'خطا در بررسی کد تخفیف' });
  }
});

app.post('/api/orders', paymentRateLimit, requireAuth, async (req: AuthRequest, res) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid shipping details' });
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser!.id;
    const rows = await db
      .select({ item: cartItems, product: products })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .where(eq(cartItems.userId, userId));

    if (rows.length === 0) {
      return res.status(400).json({ error: 'Your cart is empty' });
    }

    let subtotalUsd = 0;
    let subtotalIrr = 0;
    const orderItems: Array<{
      productId: number;
      nameEn: string;
      nameFa: string;
      variantLabel: string;
      quantity: number;
      unitPriceUsd: number;
      unitPriceIrr: number;
    }> = [];
    const promoItems: Array<{
      productId: number;
      unitPriceUsd: number;
      unitPriceIrr: number;
      quantity: number;
    }> = [];

    for (const r of rows) {
      const variantPricing = resolveVariantPricing(r.product, r.item.variantLabel);
      if (!r.product.isAvailable || r.product.stock < r.item.quantity || variantPricing.availableStock < r.item.quantity) {
        return res.status(400).json({
          error: `${r.product.nameEn} has insufficient stock (${r.product.stock} available)`,
        });
      }
      const discounted = applyProductDiscount(
        variantPricing.unitPriceUsd,
        variantPricing.unitPriceIrr,
        r.product.discountPercent
      );
      subtotalUsd += discounted.finalUsd * r.item.quantity;
      subtotalIrr += discounted.finalIrr * r.item.quantity;
      orderItems.push({
        productId: r.product.id,
        nameEn: r.product.nameEn,
        nameFa: r.product.nameFa,
        variantLabel: r.item.variantLabel,
        quantity: r.item.quantity,
        unitPriceUsd: discounted.finalUsd,
        unitPriceIrr: discounted.finalIrr,
      });
      promoItems.push({
        productId: r.product.id,
        unitPriceUsd: discounted.finalUsd,
        unitPriceIrr: discounted.finalIrr,
        quantity: r.item.quantity,
      });
    }

    const storefront = await getOrInitStorefrontConfig();
    const opSettings = await getOrInitStoreSettings();
    const activeShippingRules = await getOrInitShippingRules();
    const configShippingFee = storefront.filterConfig.shippingFeeIrr ?? 0;
    const configFreeThreshold = storefront.filterConfig.freeShippingThresholdIrr ?? 0;

    const totalWeightGrams = rows.reduce(
      (sum, r) => sum + Math.max(50, r.product.weightGrams || 150) * r.item.quantity,
      0
    );
    const shippingMethod = (parsed.data.shippingMethod || 'pishtaz').trim().toLowerCase();
    const province = (parsed.data.shippingDetails.province || '').trim();
    const smartQuote = calculateShippingQuote({
      rules: activeShippingRules,
      province,
      city: parsed.data.shippingDetails.city,
      methodCode: shippingMethod,
      subtotalIrr,
      totalWeightGrams,
      fallbackFeeIrr: configShippingFee,
      fallbackFreeThresholdIrr: configFreeThreshold,
    });

    const rawPromoCode = parsed.data.promoCode ? toEnglishDigits(parsed.data.promoCode).trim().toUpperCase() : '';
    let appliedPromoRow: typeof promoCodes.$inferSelect | null = null;
    let discountUsd = 0;
    let discountIrr = 0;
    let shippingFeeIrr = smartQuote.finalShippingIrr;
    let freeShippingApplied = smartQuote.freeShippingApplied;
    let totalUsd = subtotalUsd + Math.round(shippingFeeIrr / TOMAN_PER_USD_CENT);
    let totalIrr = subtotalIrr + shippingFeeIrr;

    if (rawPromoCode) {
      const [foundPromo] = await db
        .select()
        .from(promoCodes)
        .where(eq(promoCodes.code, rawPromoCode))
        .limit(1);
      if (!foundPromo) {
        return res.status(400).json({ error: 'کد تخفیف واردشده معتبر نیست.' });
      }
      const stats = await loadUserPromoEvaluationStats(userId, rawPromoCode);
      const evaluation = evaluatePromoForCart({
        promo: foundPromo,
        items: promoItems,
        shippingFeeIrr: smartQuote.rawShippingIrr,
        freeShippingThresholdIrr: smartQuote.freeThresholdIrr,
        userCompletedOrdersCount: stats.userCompletedOrdersCount,
        userPromoUsedCount: stats.userPromoUsedCount,
        tomanPerUsdCent: TOMAN_PER_USD_CENT,
      });
      if (!evaluation.valid) {
        return res.status(400).json({ error: evaluation.errorFa || evaluation.errorEn || 'کد تخفیف معتبر نیست.' });
      }
      appliedPromoRow = foundPromo;
      discountUsd = evaluation.discountUsd;
      discountIrr = evaluation.discountIrr;
      shippingFeeIrr = evaluation.finalShippingFeeIrr;
      freeShippingApplied = evaluation.freeShipping;
      totalUsd = evaluation.totalUsd;
      totalIrr = evaluation.totalIrr;
    }

    const actualShippingCostIrr = Math.max(0, opSettings.defaultActualShippingShareIrr || smartQuote.rawShippingIrr);
    const packagingCostIrr = Math.max(0, opSettings.defaultPackagingCostIrr || 0);

    totalUsd = Math.max(0, Math.round(totalUsd));
    totalIrr = Math.max(0, Math.round(totalIrr));

    // Collision-resistant order number safe for high concurrency across 100k+ users
    const orderNumber = `CB-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    // Optionally save shipping address to profile
    if (parsed.data.saveAddress) {
      const existingAddrs = await db
        .select({ id: savedAddresses.id })
        .from(savedAddresses)
        .where(eq(savedAddresses.userId, userId));
      await db.insert(savedAddresses).values({
        userId,
        label: parsed.data.shippingDetails.city,
        ...parsed.data.shippingDetails,
        isDefault: existingAddrs.length === 0,
      });
    }

    if (parsed.data.paymentMethod === 'wallet') {
      const paidResult = await db.transaction(async (tx) => {
        // Debit wallet atomically FIRST so insufficient balance never consumes promo usage count
        if (totalIrr > 0) {
          const [debitedUser] = await tx
            .update(users)
            .set({
              walletBalanceIrr: sql`${users.walletBalanceIrr} - ${totalIrr}`,
              walletBalanceUsd: sql`GREATEST(0, ${users.walletBalanceUsd} - ${totalUsd})`,
            })
            .where(and(eq(users.id, userId), gte(users.walletBalanceIrr, totalIrr)))
            .returning();

          if (!debitedUser) {
            return { error: 'INSUFFICIENT_WALLET' as const };
          }
        }

        if (appliedPromoRow) {
          const [claimedPromo] = await tx
            .update(promoCodes)
            .set({ usedCount: sql`${promoCodes.usedCount} + 1` })
            .where(
              and(
                eq(promoCodes.id, appliedPromoRow.id),
                or(
                  isNull(promoCodes.usageLimit),
                  eq(promoCodes.usageLimit, 0),
                  lt(promoCodes.usedCount, promoCodes.usageLimit)
                )
              )
            )
            .returning({ id: promoCodes.id });
          if (!claimedPromo) {
            throw new Error('ظرفیت کل استفاده از این کد تخفیف به اتمام رسیده است.');
          }
        }

        for (const r of rows) {
          const [updatedProd] = await tx
            .update(products)
            .set({
              stock: sql`${products.stock} - ${r.item.quantity}`,
              isAvailable: sql`(${products.stock} - ${r.item.quantity}) > 0`,
            })
            .where(and(eq(products.id, r.product.id), gte(products.stock, r.item.quantity)))
            .returning({
              id: products.id,
              stock: products.stock,
              variants: products.variants,
            });
          if (!updatedProd) {
            throw new Error(`موجودی محصول ${r.product.nameFa || r.product.nameEn} کافی نیست.`);
          }
          const nextVariants =
            updatedProd.variants.length > 0
              ? updatedProd.variants.map((v, i) => (i === 0 ? { ...v, stock: updatedProd.stock } : v))
              : updatedProd.variants;
          await tx.update(products).set({ variants: nextVariants }).where(eq(products.id, updatedProd.id));
        }

        const [createdOrder] = await tx
          .insert(orders)
          .values({
            userId,
            orderNumber,
            items: orderItems,
            subtotalUsd,
            discountUsd,
            totalUsd,
            subtotalIrr,
            discountIrr,
            shippingFeeIrr,
            actualShippingCostIrr,
            packagingCostIrr,
            totalWeightGrams,
            shippingMethod,
            province,
            totalIrr,
            promoCode: appliedPromoRow ? appliedPromoRow.code : null,
            freeShippingApplied,
            currency: parsed.data.currency,
            paymentMethod: 'wallet',
            paymentStatus: 'paid',
            status: 'confirmed',
            carrierProvider: opSettings.postalCarrierDefault || 'iran_post',
            shippingDetails: {
              ...parsed.data.shippingDetails,
              province,
              shippingMethod,
              stageTimestamps: {
                awaiting_payment: new Date().toISOString(),
                confirmed: new Date().toISOString(),
              },
            },
          })
          .returning();

        // Inventory ledger & financial snapshots for wallet order
        const safeSub = Math.max(1, subtotalIrr);
        for (const r of rows) {
          const discounted = applyProductDiscount(
            resolveVariantPricing(r.product, r.item.variantLabel).unitPriceUsd,
            resolveVariantPricing(r.product, r.item.variantLabel).unitPriceIrr,
            r.product.discountPercent
          );
          const lineGrossIrr = discounted.finalIrr * r.item.quantity;
          const lineDiscountIrr = discountIrr > 0 ? Math.round((lineGrossIrr / safeSub) * discountIrr) : 0;
          const unitDiscountIrr = r.item.quantity > 0 ? Math.round(lineDiscountIrr / r.item.quantity) : 0;
          const lineRevenueIrr = Math.max(0, lineGrossIrr - lineDiscountIrr);
          const unitCostIrr = Math.max(0, r.product.purchaseCostIrr || 0);
          const lineCostIrr = unitCostIrr * r.item.quantity;

          await tx.insert(inventoryMovements).values({
            productId: r.product.id,
            orderId: createdOrder.id,
            movementType: 'sale_decrement',
            delta: -r.item.quantity,
            stockBefore: r.product.stock,
            stockAfter: Math.max(0, r.product.stock - r.item.quantity),
            reason: `فروش سفارش ${orderNumber} (کیف پول)`,
            actorUserId: userId,
          });

          await tx.insert(orderFinancialSnapshots).values({
            orderId: createdOrder.id,
            productId: r.product.id,
            productNameFa: r.product.nameFa,
            productNameEn: r.product.nameEn,
            category: r.product.category,
            quantity: r.item.quantity,
            unitCostIrr,
            unitSaleIrr: discounted.finalIrr,
            unitDiscountIrr,
            lineRevenueIrr,
            lineCostIrr,
            lineGrossProfitIrr: lineRevenueIrr - lineCostIrr,
          });
        }

        await tx.insert(orderStatusHistory).values({
          orderId: createdOrder.id,
          fromStatus: 'awaiting_payment',
          toStatus: 'confirmed',
          changedByUserId: userId,
          actorRole: 'system',
          note: 'پرداخت سفارش از کیف پول با موفقیت انجام شد.',
          smsTriggered: true,
        });

        await tx.insert(walletTransactions).values({
          userId,
          type: 'purchase',
          amountUsd: totalUsd,
          amountIrr: totalIrr,
          method: 'wallet',
          status: 'paid',
          refId: orderNumber,
          descriptionEn: `Order payment ${orderNumber}`,
          descriptionFa: `پرداخت سفارش ${orderNumber} از کیف پول`,
        });

        await tx.delete(cartItems).where(eq(cartItems.userId, userId));
        return { order: createdOrder };
      });

      if ('error' in paidResult) {
        return res.status(400).json({ error: 'Insufficient wallet balance. Please charge your wallet first.' });
      }
      invalidateCatalogCaches();
      invalidateProductEngagementCache();
      void enqueueCustomerOrderSms({
        orderId: paidResult.order.id,
        orderNumber: paidResult.order.orderNumber,
        phone: parsed.data.shippingDetails.phone,
        eventType: 'order_confirmed',
        dedupeSuffix: 'wallet',
      });
      void maybeAutoSyncOrderToAccounting(paidResult.order.id, 'confirmed');
      void enqueueAdminNewOrderSms({
        orderId: paidResult.order.id,
        orderNumber: paidResult.order.orderNumber,
        createdAt: paidResult.order.createdAt,
        customerName: parsed.data.shippingDetails.fullName,
        customerPhone: parsed.data.shippingDetails.phone,
        province,
        city: parsed.data.shippingDetails.city,
        address: parsed.data.shippingDetails.address,
        postalCode: parsed.data.shippingDetails.postalCode,
        items: orderItems,
        subtotalIrr,
        shippingFeeIrr,
        discountIrr,
        totalIrr,
        paymentMethod: 'wallet',
        adminPhone: opSettings.adminSmsPhone,
        enabled: opSettings.adminSmsEnabled,
      });
      return res.json({ order: paidResult.order, requiresGateway: false });
    }

    // Zarinpal online payment flow
    const payableIrr = Math.max(1000, totalIrr);
    const appOrigin = resolveAppOrigin(req);
    const zp = await initiateZarinpalPayment({
      amountIrr: payableIrr,
      description: `سفارش cafebioty شماره ${orderNumber}`,
      callbackUrl: `${appOrigin}/api/payments/zarinpal/callback?kind=order`,
      mobile: parsed.data.shippingDetails.phone,
      email: req.dbUser!.email,
    });

    const [createdOrder] = await db
      .insert(orders)
      .values({
        userId,
        orderNumber,
        items: orderItems,
        subtotalUsd,
        discountUsd,
        totalUsd,
        subtotalIrr,
        discountIrr,
        shippingFeeIrr,
        actualShippingCostIrr,
        packagingCostIrr,
        totalWeightGrams,
        shippingMethod,
        province,
        totalIrr: payableIrr,
        promoCode: appliedPromoRow ? appliedPromoRow.code : null,
        freeShippingApplied,
        currency: parsed.data.currency,
        paymentMethod: 'zarinpal',
        paymentStatus: 'pending',
        zarinpalAuthority: zp.authority,
        status: 'awaiting_payment',
        carrierProvider: opSettings.postalCarrierDefault || 'iran_post',
        shippingDetails: {
          ...parsed.data.shippingDetails,
          province,
          shippingMethod,
          stageTimestamps: { awaiting_payment: new Date().toISOString() },
        },
      })
      .returning();

    await db.insert(orderStatusHistory).values({
      orderId: createdOrder.id,
      fromStatus: 'awaiting_payment',
      toStatus: 'awaiting_payment',
      changedByUserId: userId,
      actorRole: 'customer',
      note: 'ثبت اولیه سفارش و انتقال به درگاه پرداخت زرین‌پال',
      smsTriggered: false,
    });

    res.json({
      order: createdOrder,
      requiresGateway: true,
      authority: zp.authority,
      mode: zp.mode,
      paymentUrl: zp.paymentUrl,
    });
  } catch (error) {
    console.error('Checkout error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Failed to place order',
    });
  }
});

app.post('/api/orders/:id/retry-payment', paymentRateLimit, requireAuth, async (req: AuthRequest, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: 'Invalid order ID' });
  }
  try {
    const userId = req.dbUser!.id;
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .limit(1);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    if (order.paymentStatus === 'paid') {
      return res.status(400).json({ error: 'Order is already paid' });
    }

    for (const item of order.items) {
      const [prod] = await db
        .select()
        .from(products)
        .where(eq(products.id, item.productId))
        .limit(1);
      if (!prod || !prod.isAvailable || prod.stock < item.quantity) {
        return res.status(400).json({
          error: `موجودی محصول ${item.nameFa || item.nameEn} در حال حاضر کافی نیست.`,
        });
      }
    }

    const payableIrr = Math.max(1000, order.totalIrr || order.totalUsd * TOMAN_PER_USD_CENT);
    const appOrigin = resolveAppOrigin(req);
    const zp = await initiateZarinpalPayment({
      amountIrr: payableIrr,
      description: `پرداخت مجدد سفارش cafebioty شماره ${order.orderNumber}`,
      callbackUrl: `${appOrigin}/api/payments/zarinpal/callback?kind=order`,
      mobile: order.shippingDetails?.phone || req.dbUser!.phone,
      email: req.dbUser!.email,
    });

    await db
      .update(orders)
      .set({
        totalIrr: payableIrr,
        paymentMethod: 'zarinpal',
        paymentStatus: 'pending',
        status: 'awaiting_payment',
        zarinpalAuthority: zp.authority,
      })
      .where(eq(orders.id, order.id));

    res.json({
      orderId: order.id,
      orderNumber: order.orderNumber,
      amountIrr: payableIrr,
      authority: zp.authority,
      mode: zp.mode,
      paymentUrl: zp.paymentUrl,
    });
  } catch (error) {
    console.error('Retry order payment error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'خطا در ایجاد لینک پرداخت مجدد زرین‌پال',
    });
  }
});

// Direct Zarinpal browser redirect callback (handles both same-tab & new-tab returns seamlessly)
app.get('/api/payments/zarinpal/callback', async (req, res) => {
  const authority = typeof req.query.Authority === 'string' ? req.query.Authority.trim() : '';
  const zpStatus = req.query.Status === 'OK' ? 'OK' : 'NOK';
  const kind = req.query.kind === 'wallet' ? 'wallet' : 'order';
  const targetTab = kind === 'wallet' ? 'wallet' : 'orders';
  const frontendBase = resolveFrontendBase();

  if (!authority) {
    return res.redirect(`${frontendBase}/profile?tab=${targetTab}&payment_result=failed`);
  }

  try {
    const result = await finalizeZarinpalTransaction({
      authority,
      status: zpStatus,
      kind,
    });
    if (!result.found || !result.verified) {
      return res.redirect(
        `${frontendBase}/profile?tab=${targetTab}&payment_result=failed${
          result.orderNumber ? `&order_number=${encodeURIComponent(result.orderNumber)}` : ''
        }`
      );
    }
    const qs = new URLSearchParams({
      tab: targetTab,
      payment_result: result.refundedToWallet ? 'refunded' : 'success',
      ...(result.refundedToWallet ? { refunded: '1' } : {}),
      ...(result.refId ? { ref_id: result.refId } : {}),
      ...(result.orderNumber ? { order_number: result.orderNumber } : {}),
    });
    return res.redirect(`${frontendBase}/profile?${qs.toString()}`);
  } catch (error) {
    console.error('Zarinpal GET callback verification error:', error);
    const msg = error instanceof Error ? error.message : 'Payment verification failed';
    return res.redirect(
      `${frontendBase}/profile?tab=${targetTab}&payment_result=error&payment_msg=${encodeURIComponent(msg.slice(0, 140))}`
    );
  }
});

app.post('/api/payments/zarinpal/verify', paymentRateLimit, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      authority: z.string().min(4).max(120),
      status: z.enum(['OK', 'NOK']).default('OK'),
      kind: z.enum(['order', 'wallet']),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payment verification payload' });
  }
  try {
    const result = await finalizeZarinpalTransaction({
      authority: parsed.data.authority,
      status: parsed.data.status,
      kind: parsed.data.kind,
      expectedUserId: req.dbUser!.id,
    });
    if (!result.found) {
      return res.status(404).json({
        error: parsed.data.kind === 'wallet' ? 'Wallet transaction not found' : 'Order not found',
      });
    }
    res.json({
      verified: result.verified,
      refundedToWallet: Boolean(result.refundedToWallet),
      refId: result.refId,
      orderNumber: result.orderNumber,
      amountIrr: result.amountIrr,
      kind: result.kind,
    });
  } catch (error) {
    console.error('Zarinpal verification error:', error);
    res.status(502).json({ error: error instanceof Error ? error.message : 'Payment verification failed' });
  }
});

// GDPR Data Export & Account Deletion
app.get('/api/me/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const [profile] = await db.select().from(skinProfiles).where(eq(skinProfiles.userId, userId));
    const userAssessments = await db.select().from(assessments).where(eq(assessments.userId, userId));
    const userRoutines = await db.select().from(routines).where(eq(routines.userId, userId));
    const userOrders = await db.select().from(orders).where(eq(orders.userId, userId));
    const userJourney = await db.select().from(skinJourneyEntries).where(eq(skinJourneyEntries.userId, userId));

    res.json({
      exportedAt: new Date().toISOString(),
      user: serializeUserForClient(req.dbUser!),
      skinProfile: profile || null,
      assessments: userAssessments,
      routines: userRoutines,
      orders: userOrders,
      skinJourney: userJourney,
    });
  } catch (error) {
    console.error('Data export error:', error);
    res.status(500).json({ error: 'Failed to export user data' });
  }
});

app.delete('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    await db.delete(users).where(eq(users.id, userId));
    await deleteAllUserTrackingPhotos(userId);
    res.json({ deleted: true });
  } catch (error) {
    console.error('Account deletion error:', error);
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

// Designated Admin Phone + Passcode Gate Routes
const adminLoginRateWindow = new Map<string, { count: number; resetAt: number }>();
function checkAdminGateRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = adminLoginRateWindow.get(key);
  if (!entry || entry.resetAt < now) {
    pruneRateWindowIfFull(adminLoginRateWindow, now);
    adminLoginRateWindow.set(key, { count: 1, resetAt: now + 10 * 60_000 });
    return true;
  }
  if (entry.count >= 10) return false;
  entry.count += 1;
  return true;
}

function getEnvAdminCredentials(): { phone: string; passcode: string } | null {
  const rawPhone = (process.env.ADMIN_DESIGNATED_PHONE || '').trim();
  const rawPasscode = (process.env.ADMIN_DESIGNATED_PASSCODE || '').trim();
  if (!rawPhone || !rawPasscode) return null;
  const normalized =
    normalizeAdminIdentifier(rawPhone) ||
    toEnglishDigits(rawPhone).replace(/\s+/g, '').toLowerCase();
  return { phone: normalized, passcode: toEnglishDigits(rawPasscode).trim() };
}

function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

app.get('/api/admin/access/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const envCreds = getEnvAdminCredentials();
    const token = extractAdminTokenFromRequest(req) || '';
    const verified = token ? verifyAdminSessionToken(token) : null;
    const unlocked = Boolean(verified && verified.uid === req.dbUser!.uid);

    if (envCreds) {
      return res.json({ configured: true, source: 'env', unlocked });
    }

    const [row] = await db
      .select({ id: adminAccessConfig.id })
      .from(adminAccessConfig)
      .limit(1);

    res.json({
      configured: Boolean(row),
      source: row ? 'db' : 'unconfigured',
      unlocked,
    });
  } catch (error) {
    console.error('Admin access status error:', error);
    res.status(500).json({ error: 'Failed to inspect admin gate status' });
  }
});

app.post('/api/admin/access/logout', (req, res) => {
  clearAdminAuthCookie(req, res);
  res.json({ unlocked: false });
});

function parseAdminGateBody(
  body: unknown,
  minIdentLen = 3,
  minPassLen = 4
): { identifier: string; passcode: string } | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  const rawIdent =
    typeof record.phone === 'string'
      ? record.phone
      : typeof record.username === 'string'
      ? record.username
      : typeof record.identifier === 'string'
      ? record.identifier
      : '';
  const rawPass = typeof record.passcode === 'string' ? toEnglishDigits(record.passcode).trim() : '';
  const cleanedIdent = toEnglishDigits(rawIdent).trim();
  const identifier =
    normalizeAdminIdentifier(cleanedIdent) ||
    (cleanedIdent.length >= minIdentLen ? cleanedIdent.replace(/\s+/g, '').toLowerCase() : null);
  if (!identifier || rawPass.length < minPassLen || rawPass.length > 128) {
    return null;
  }
  return { identifier, passcode: rawPass };
}

app.post('/api/admin/access/claim', requireAuth, async (req: AuthRequest, res) => {
  if (getEnvAdminCredentials()) {
    return res.status(409).json({
      error: 'Admin credentials are managed by server environment configuration',
    });
  }
  const creds = parseAdminGateBody(req.body);
  if (!creds) {
    return res.status(400).json({
      error: 'Enter a valid username or phone number (min 3 chars) and passcode (min 4 characters)',
    });
  }

  try {
    const salt = crypto.randomBytes(16).toString('hex');
    const passcodeHash = crypto.scryptSync(creds.passcode, salt, 64).toString('hex');

    const claimed = await db.transaction(async (tx) => {
      const existing = await tx.select({ id: adminAccessConfig.id }).from(adminAccessConfig).limit(1);
      if (existing.length > 0) return false;
      await tx.insert(adminAccessConfig).values({
        designatedPhone: creds.identifier,
        passcodeHash,
        salt,
        configuredByUserId: req.dbUser!.id,
      });
      return true;
    });

    if (!claimed) {
      return res.status(409).json({ error: 'Admin username & passcode are already configured' });
    }

    const adminToken = signAdminSessionToken(req.dbUser!.uid);
    setAdminAuthCookie(req, res, adminToken);
    res.status(201).json({ adminToken, source: 'db' });
  } catch (error) {
    console.error('Admin access claim error:', error);
    res.status(500).json({ error: 'Failed to configure admin access' });
  }
});

app.post('/api/admin/access/verify', requireAuth, async (req: AuthRequest, res) => {
  if (!checkAdminGateRateLimit(`${req.ip}:${req.dbUser!.id}`)) {
    return res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes.' });
  }
  const creds = parseAdminGateBody(req.body, 1, 1);
  if (!creds) {
    return res.status(400).json({
      error: 'Enter both username/phone and passcode',
    });
  }

  try {
    const envCreds = getEnvAdminCredentials();
    if (envCreds) {
      const phoneOk = safeCompareStrings(creds.identifier, envCreds.phone);
      const passOk = safeCompareStrings(creds.passcode, envCreds.passcode);
      if (!phoneOk || !passOk) {
        return res.status(401).json({ error: 'Admin username/phone or passcode is incorrect' });
      }
      const adminToken = signAdminSessionToken(req.dbUser!.uid);
      setAdminAuthCookie(req, res, adminToken);
      return res.json({ adminToken, source: 'env' });
    }

    const [row] = await db.select().from(adminAccessConfig).limit(1);
    if (!row) {
      return res.status(404).json({ error: 'Admin access has not been configured yet' });
    }

    const storedNormalized = normalizeAdminIdentifier(row.designatedPhone) || row.designatedPhone.trim().toLowerCase();
    const identMatch = safeCompareStrings(creds.identifier, storedNormalized);
    const derivedHash = crypto.scryptSync(creds.passcode, row.salt, 64).toString('hex');
    const passMatch = safeCompareStrings(derivedHash, row.passcodeHash);

    if (!identMatch || !passMatch) {
      return res.status(401).json({ error: 'Admin username/phone or passcode is incorrect' });
    }

    const adminToken = signAdminSessionToken(req.dbUser!.uid);
    setAdminAuthCookie(req, res, adminToken);
    res.json({ adminToken, source: 'db' });
  } catch (error) {
    console.error('Admin access verify error:', error);
    res.status(500).json({ error: 'Failed to verify admin credentials' });
  }
});

app.patch('/api/admin/access/credentials', requireAdmin, async (req: AuthRequest, res) => {
  if (getEnvAdminCredentials()) {
    return res.status(409).json({
      error: 'Credentials are controlled via server environment variables',
    });
  }
  const creds = parseAdminGateBody(req.body);
  if (!creds) {
    return res.status(400).json({ error: 'Valid username/phone (3+ chars) and passcode (4+ chars) required' });
  }

  try {
    const salt = crypto.randomBytes(16).toString('hex');
    const passcodeHash = crypto.scryptSync(creds.passcode, salt, 64).toString('hex');

    const [existing] = await db.select().from(adminAccessConfig).limit(1);
    if (existing) {
      await db
        .update(adminAccessConfig)
        .set({
          designatedPhone: creds.identifier,
          passcodeHash,
          salt,
          configuredByUserId: req.dbUser!.id,
          updatedAt: new Date(),
        })
        .where(eq(adminAccessConfig.id, existing.id));
    } else {
      await db.insert(adminAccessConfig).values({
        designatedPhone: creds.identifier,
        passcodeHash,
        salt,
        configuredByUserId: req.dbUser!.id,
      });
    }

    const adminToken = signAdminSessionToken(req.dbUser!.uid);
    setAdminAuthCookie(req, res, adminToken);
    res.json({
      updated: true,
      adminToken,
    });
  } catch (error) {
    console.error('Admin access update error:', error);
    res.status(500).json({ error: 'Failed to update admin credentials' });
  }
});

const storefrontHighlightSchema = z.object({
  id: z.string().trim().min(1).max(60),
  filterKind: z.enum(['all', 'category', 'brand', 'concern', 'skinType']),
  filterValue: z.string().trim().min(1).max(80),
  labelEn: z.string().trim().min(1).max(80),
  labelFa: z.string().trim().min(1).max(80),
  imageUrl: z.string().trim().min(1).max(500),
  enabled: z.boolean(),
});

const storefrontConfigPayloadSchema = z.object({
  highlights: z.array(storefrontHighlightSchema).min(1).max(80),
  filterConfig: z.object({
    storeTitleFa: z.string().trim().max(100).optional(),
    storeTitleEn: z.string().trim().max(100).optional(),
    storeSubtitleFa: z.string().trim().max(240).optional(),
    storeSubtitleEn: z.string().trim().max(240).optional(),
    showPromoBanner: z.boolean().optional(),
    promoBannerFa: z.string().trim().max(240).optional(),
    promoBannerEn: z.string().trim().max(240).optional(),
    showScienceTab: z.boolean().optional(),
    showGridColsToggle: z.boolean().optional(),
    showThemeToggle: z.boolean().optional(),
    defaultThemeMode: z.enum(['light', 'dark', 'system']).optional(),
    showSearchBar: z.boolean().optional(),
    searchPlaceholderFa: z.string().trim().max(140).optional(),
    searchPlaceholderEn: z.string().trim().max(140).optional(),
    defaultGridCols: z.union([z.literal(2), z.literal(3)]),
    defaultSortBy: z.enum(['recommended', 'price_asc', 'price_desc']).optional(),
    showHighlights: z.boolean(),
    showSkinTypeBar: z.boolean(),
    showBrandBar: z.boolean(),
    showCategoryPills: z.boolean().optional().default(false),
    showAdvancedFilters: z.boolean(),
    showSortControl: z.boolean(),
    showCountryFilter: z.boolean().optional().default(true),
    showSafetyToggles: z.boolean().optional().default(true),
    showCardBrand: z.boolean().optional(),
    showCardFlag: z.boolean().optional(),
    showCardShortDesc: z.boolean().optional(),
    showCardWishlist: z.boolean().optional(),
    showCardStockBadge: z.boolean().optional(),
    buyButtonLabelFa: z.string().trim().max(50).optional(),
    buyButtonLabelEn: z.string().trim().max(50).optional(),
    shippingFeeIrr: z.number().int().min(0).max(50_000_000).optional(),
    freeShippingThresholdIrr: z.number().int().min(0).max(500_000_000).optional(),
    enabledSkinTypes: z.array(z.string().trim().min(1).max(40)).max(30),
    enabledConcerns: z.array(z.string().trim().min(1).max(40)).max(30),
    enabledActives: z.array(z.string().trim().min(1).max(40)).max(30),
    hiddenBrands: z.array(z.string().trim().min(1).max(80)).max(80),
    hiddenCountries: z.array(z.string().trim().min(1).max(16)).max(50).optional().default([]),
    skinTypeOptions: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(40),
          labelEn: z.string().trim().min(1).max(80),
          labelFa: z.string().trim().min(1).max(80),
          iconKey: z.enum(['sparkles', 'droplets', 'wind', 'contrast', 'feather', 'smile']).default('sparkles'),
          enabled: z.boolean(),
        })
      )
      .max(30)
      .optional(),
    concernOptions: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(40),
          matchKeys: z.array(z.string().trim().min(1).max(50)).max(20),
          labelEn: z.string().trim().min(1).max(80),
          labelFa: z.string().trim().min(1).max(80),
          enabled: z.boolean(),
        })
      )
      .max(30)
      .optional(),
    activeOptions: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(40),
          keywords: z.array(z.string().trim().min(1).max(50)).max(20),
          labelEn: z.string().trim().min(1).max(80),
          labelFa: z.string().trim().min(1).max(80),
          enabled: z.boolean(),
        })
      )
      .max(30)
      .optional(),
    brandOptions: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(80),
          labelEn: z.string().trim().min(1).max(80),
          labelFa: z.string().trim().min(1).max(80),
          enabled: z.boolean(),
        })
      )
      .max(80)
      .optional(),
    categoryOptions: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(60),
          labelEn: z.string().trim().min(1).max(80),
          labelFa: z.string().trim().min(1).max(80),
        })
      )
      .max(100)
      .optional(),
  }),
});

const adminSenderInfoSchema = z.object({
  senderName: z.string().trim().min(1).max(120),
  senderPhone: z.string().trim().min(4).max(32),
  senderCity: z.string().trim().max(80).default(''),
  senderAddress: z.string().trim().min(4).max(500),
  senderPostalCode: z.string().trim().max(24).default(''),
});

function extractStoredSenderInfo(
  filterConfigRaw: unknown,
  fallbackPhone?: string | null
): AdminSenderInfo {
  const rawSender =
    filterConfigRaw && typeof filterConfigRaw === 'object'
      ? ((filterConfigRaw as Record<string, unknown>).senderInfo as Partial<AdminSenderInfo> | undefined)
      : undefined;
  return normalizeAdminSenderInfo(rawSender, fallbackPhone);
}

app.put('/api/admin/sender-info', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = adminSenderInfoSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please provide valid sender name, phone, and address' });
  }
  try {
    const nextSenderInfo = normalizeAdminSenderInfo(parsed.data);
    const [existing] = await db.select().from(storefrontConfig).orderBy(storefrontConfig.id).limit(1);
    if (existing) {
      const mergedFilterConfig = {
        ...normalizeStorefrontFilterConfig(existing.filterConfig),
        senderInfo: nextSenderInfo,
      } as StorefrontFilterConfig;
      await db
        .update(storefrontConfig)
        .set({
          filterConfig: mergedFilterConfig,
          updatedByUserId: req.dbUser!.id,
          updatedAt: new Date(),
        })
        .where(eq(storefrontConfig.id, existing.id));
    } else {
      await db.insert(storefrontConfig).values({
        highlights: DEFAULT_STOREFRONT_HIGHLIGHTS,
        filterConfig: {
          ...DEFAULT_STOREFRONT_FILTER_CONFIG,
          senderInfo: nextSenderInfo,
        } as StorefrontFilterConfig,
        updatedByUserId: req.dbUser!.id,
      });
    }
    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      action: 'admin_sender_info_updated',
      resource: 'storefront_config',
    });
    invalidateCatalogCaches();
    res.json({ senderInfo: nextSenderInfo });
  } catch (error) {
    console.error('Update sender info error:', error);
    res.status(500).json({ error: 'Failed to save sender postal information' });
  }
});

app.put('/api/admin/storefront-config', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = storefrontConfigPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid storefront configuration payload' });
  }
  try {
    const normalizedFilterConfig = normalizeStorefrontFilterConfig(parsed.data.filterConfig);
    const [existing] = await db.select().from(storefrontConfig).orderBy(storefrontConfig.id).limit(1);
    const existingRawSender =
      existing?.filterConfig && typeof existing.filterConfig === 'object'
        ? ((existing.filterConfig as unknown as Record<string, unknown>).senderInfo as
            | Partial<AdminSenderInfo>
            | undefined)
        : undefined;
    const filterConfigToPersist = (
      existingRawSender
        ? { ...normalizedFilterConfig, senderInfo: normalizeAdminSenderInfo(existingRawSender) }
        : normalizedFilterConfig
    ) as StorefrontFilterConfig;
    let saved;
    if (existing) {
      [saved] = await db
        .update(storefrontConfig)
        .set({
          highlights: parsed.data.highlights,
          filterConfig: filterConfigToPersist,
          updatedByUserId: req.dbUser!.id,
          updatedAt: new Date(),
        })
        .where(eq(storefrontConfig.id, existing.id))
        .returning();
    } else {
      [saved] = await db
        .insert(storefrontConfig)
        .values({
          highlights: parsed.data.highlights,
          filterConfig: filterConfigToPersist,
          updatedByUserId: req.dbUser!.id,
        })
        .returning();
    }
    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      action: 'admin_storefront_config_updated',
      resource: 'storefront_config',
    });
    invalidateCatalogCaches();
    res.json({
      highlights: saved.highlights,
      filterConfig: normalizeStorefrontFilterConfig(saved.filterConfig),
    });
  } catch (error) {
    console.error('Update storefront config error:', error);
    res.status(500).json({ error: 'Failed to save storefront configuration' });
  }
});

// Admin Dashboard Routes
app.get('/api/admin/overview', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    await ensureDatabaseSeeded();
    const [{ value: totalUsers }] = await db.select({ value: count() }).from(users);
    const [{ value: totalAssessments }] = await db.select({ value: count() }).from(assessments);
    const [{ value: totalRoutines }] = await db.select({ value: count() }).from(routines);
    const [{ value: totalOrders }] = await db.select({ value: count() }).from(orders);
    const [{ value: completedSteps }] = await db
      .select({ value: count() })
      .from(routineLogs)
      .where(eq(routineLogs.status, 'completed'));
    const [{ value: totalTokens }] = await db
      .select({ value: sql<number>`COALESCE(SUM(${aiUsageLogs.estimatedTokens}), 0)` })
      .from(aiUsageLogs);

    const allProducts = await db.select().from(products).orderBy(products.id);
    const recentOrders = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(100);
    const scienceRows = await db.select().from(scientificIngredients).orderBy(scientificIngredients.id);

    const userRows = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        phone: users.phone,
        displayName: users.displayName,
        role: users.role,
        walletBalanceUsd: users.walletBalanceUsd,
        walletBalanceIrr: users.walletBalanceIrr,
        preferredLanguage: users.preferredLanguage,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(100);

    const reviewRows = await db
      .select({
        id: productReviews.id,
        productId: productReviews.productId,
        userId: productReviews.userId,
        authorName: productReviews.authorName,
        skinTypeSnapshot: productReviews.skinTypeSnapshot,
        rating: productReviews.rating,
        comment: productReviews.comment,
        createdAt: productReviews.createdAt,
        productNameFa: products.nameFa,
        productNameEn: products.nameEn,
      })
      .from(productReviews)
      .leftJoin(products, eq(productReviews.productId, products.id))
      .orderBy(desc(productReviews.createdAt))
      .limit(60);

    const topicRows = await db
      .select()
      .from(communityTopics)
      .orderBy(desc(communityTopics.createdAt))
      .limit(60);

    const promoRows = await db.select().from(promoCodes).orderBy(desc(promoCodes.createdAt));

    const openAiKey = (process.env.OPENAI_API_KEY || process.env.GPT_API_KEY || '').trim();
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    const zarinpalId = (process.env.ZARINPAL_MERCHANT_ID || '').trim();
    const kavenegarKey = (process.env.KAVENEGAR_API_KEY || process.env.SMS_API_KEY || '').trim();
    const appUrlVal = (process.env.APP_URL || '').trim();
    const frontendUrlVal = (process.env.FRONTEND_URL || '').trim();
    const allowedOriginsVal = (process.env.ALLOWED_ORIGINS || '').trim();

    const configFlags = {
      openaiConfigured: Boolean(openAiKey && openAiKey !== 'MY_OPENAI_API_KEY' && openAiKey !== 'MY_GPT_API_KEY'),
      geminiConfigured: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
      zarinpalConfigured: Boolean(zarinpalId && zarinpalId !== 'MY_ZARINPAL_MERCHANT_ID'),
      zarinpalSandbox: process.env.ZARINPAL_SANDBOX !== 'false',
      kavenegarConfigured: Boolean(kavenegarKey && kavenegarKey !== 'MY_KAVENEGAR_API_KEY'),
      kavenegarHasOtpTemplate: Boolean((process.env.KAVENEGAR_OTP_TEMPLATE || '').trim()),
      kavenegarHasOrderTemplate: Boolean((process.env.KAVENEGAR_ORDER_TEMPLATE || '').trim()),
      appUrlConfigured: Boolean(appUrlVal && appUrlVal !== 'MY_APP_URL' && /^https?:\/\//i.test(appUrlVal)),
      frontendUrlConfigured: Boolean(frontendUrlVal && /^https?:\/\//i.test(frontendUrlVal)),
      allowedOriginsConfigured: Boolean(allowedOriginsVal),
      databaseConfigured: Boolean((process.env.SQL_HOST && process.env.SQL_DB_NAME) || process.env.DATABASE_URL),
      firebaseConfigured: Boolean(adminAuth),
    };

    const [sfRow] = await db.select().from(storefrontConfig).orderBy(storefrontConfig.id).limit(1);
    const [accessCfgRow] = await db
      .select({ designatedPhone: adminAccessConfig.designatedPhone })
      .from(adminAccessConfig)
      .orderBy(adminAccessConfig.id)
      .limit(1);
    const senderInfo = extractStoredSenderInfo(
      sfRow?.filterConfig,
      accessCfgRow?.designatedPhone || null
    );

    res.json({
      metrics: {
        totalUsers: Number(totalUsers),
        totalAssessments: Number(totalAssessments),
        totalRoutines: Number(totalRoutines),
        totalOrders: Number(totalOrders),
        completedSteps: Number(completedSteps),
        totalTokens: Number(totalTokens),
      },
      products: allProducts,
      orders: recentOrders,
      science: scienceRows,
      users: userRows,
      reviews: reviewRows,
      topics: topicRows,
      promoCodes: promoRows,
      senderInfo,
      configFlags,
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    res.status(500).json({ error: 'Failed to load admin overview' });
  }
});

// Live External Connections Test (PostgreSQL, AI, Zarinpal, Kavenegar, Firebase, Host URLs)
app.post('/api/admin/integrations/test', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const dbStart = Date.now();
    let dbResult: { ok: boolean; latencyMs: number; error?: string };
    try {
      await db.execute(sql`SELECT 1`);
      dbResult = { ok: true, latencyMs: Date.now() - dbStart };
    } catch (err) {
      dbResult = {
        ok: false,
        latencyMs: Date.now() - dbStart,
        error: err instanceof Error ? err.message : 'Database ping failed',
      };
    }

    const [aiResult, kavenegarResult, zarinpalResult] = await Promise.all([
      testAiProviderConnection(),
      checkKavenegarAccount(),
      testZarinpalGatewayConnection(),
    ]);

    const appOrigin = resolveAppOrigin(req);
    const frontendBase = resolveFrontendBase();

    res.json({
      checkedAt: new Date().toISOString(),
      database: dbResult,
      ai: aiResult,
      kavenegar: kavenegarResult,
      zarinpal: zarinpalResult,
      firebase: {
        ok: Boolean(adminAuth),
        projectId: adminAuth.app.options.projectId || 'configured',
      },
      host: {
        ok: Boolean(appOrigin && /^https?:\/\//i.test(appOrigin)),
        appOrigin,
        frontendBase: frontendBase || 'same-origin',
        allowedOriginsCount: (process.env.ALLOWED_ORIGINS || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean).length,
      },
    });
  } catch (error) {
    console.error('Admin live integration test error:', error);
    res.status(500).json({ error: 'Failed to test external integrations' });
  }
});

function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/')) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

const adminActiveIngredientSchema = z.object({
  name: z.string().trim().min(1).max(120),
  concentration: z.string().trim().max(60).default(''),
  slug: z.string().trim().max(80).default(''),
});

const adminProductSchema = z.object({
  sku: z.string().trim().min(1).max(64),
  nameEn: z.string().trim().min(1).max(240),
  nameFa: z.string().trim().min(1).max(240),
  shortDescEn: z.string().max(1000).default(''),
  shortDescFa: z.string().max(1000).default(''),
  longDescEn: z.string().max(6000).default(''),
  longDescFa: z.string().max(6000).default(''),
  originCountry: z.string().min(2).max(24).default('KR'),
  brand: z.string().trim().min(1).max(120),
  category: z.string().trim().min(2).max(80),
  imageUrl: z.string().min(1).max(1500).refine(isSafeImageUrl, 'Invalid image URL'),
  priceUsd: z.number().int().min(0),
  priceIrr: z.number().int().min(0),
  purchaseCostIrr: z.number().int().min(0).optional(),
  discountPercent: z.number().int().min(0).max(95).default(0),
  stock: z.number().int().min(0),
  lowStockThreshold: z.number().int().min(0).max(500).optional(),
  weightGrams: z.number().int().min(1).max(50000).optional(),
  volumeMl: z.number().int().min(1).max(10000).optional(),
  disablePurchaseOutOfStock: z.boolean().optional(),
  isAvailable: z.boolean().default(true),
  status: z.enum(['active', 'draft', 'archived']).default('active'),
  skinSuitability: z.array(z.string()).default(['normal', 'combination']),
  intendedConcerns: z.array(z.string()).default(['dryness']),
  fullIngredients: z.array(z.string().trim().min(1).max(120)).max(120).optional(),
  activeIngredients: z.array(adminActiveIngredientSchema).max(30).optional(),
  contraindicatedFlags: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  waitingSeconds: z.number().int().min(0).max(1800).optional(),
  applicationMethodEn: z.string().default('Apply gently as directed.'),
  applicationMethodFa: z.string().default('طبق دستور روی پوست تمیز استفاده شود.'),
  quantityEn: z.string().default('Pea size'),
  quantityFa: z.string().default('به اندازه یک نخود'),
  frequency: z.string().default('daily_am_pm'),
  warningsEn: z.string().default('For external cosmetic use only.'),
  warningsFa: z.string().default('فقط برای مصرف خارجی.'),
  sizeMl: z.number().int().min(1).max(10000).optional(),
  hasPriceUsd: z.boolean().optional(),
  hasPriceIrr: z.boolean().optional(),
  hasDiscountPercent: z.boolean().optional(),
  hasStock: z.boolean().optional(),
  hasIsAvailable: z.boolean().optional(),
  hasSkinSuitability: z.boolean().optional(),
  hasIntendedConcerns: z.boolean().optional(),
  hasFrequency: z.boolean().optional(),
  hasQuantity: z.boolean().optional(),
  hasWarnings: z.boolean().optional(),
  hasContraindications: z.boolean().optional(),
  hasWaitingSeconds: z.boolean().optional(),
  hasFullIngredients: z.boolean().optional(),
  hasActiveIngredients: z.boolean().optional(),
  hasSizeMl: z.boolean().optional(),
});

app.post('/api/admin/upload-image', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      base64Data: z.string().min(20).max(15_000_000),
      mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid image payload (max 10MB JPG/PNG/WEBP)' });
  }
  try {
    const buf = Buffer.from(parsed.data.base64Data, 'base64');
    if (buf.length > 10 * 1024 * 1024) {
      return res.status(400).json({ error: 'Image size exceeds 10MB limit' });
    }
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isWebp = buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
    if (!isJpeg && !isPng && !isWebp) {
      return res.status(400).json({ error: 'File content does not match allowed image format' });
    }
    const ext = isPng ? 'png' : isWebp ? 'webp' : 'jpg';
    const fileName = `prod-${crypto.randomUUID()}.${ext}`;
    const resolved = path.resolve(UPLOAD_DIR, fileName);
    if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
      return res.status(400).json({ error: 'Invalid upload path' });
    }
    fs.writeFileSync(resolved, buf);
    res.json({ imageUrl: `/uploads/${fileName}` });
  } catch (error) {
    console.error('Image upload error:', error);
    res.status(500).json({ error: 'Failed to store uploaded image' });
  }
});

app.post('/api/admin/products', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = adminProductSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      error: firstIssue
        ? `Invalid product field "${firstIssue.path.join('.')}": ${firstIssue.message}`
        : 'Invalid product data',
    });
  }
  try {
    const {
      fullIngredients,
      activeIngredients,
      contraindicatedFlags,
      waitingSeconds,
      sizeMl,
      hasPriceUsd: _hpu,
      hasPriceIrr: _hpi,
      hasDiscountPercent: _hdp,
      hasStock: _hs,
      hasIsAvailable: _ha,
      hasSkinSuitability: _hss,
      hasIntendedConcerns: _hic,
      hasFrequency: _hf,
      hasQuantity: _hq,
      hasWarnings: _hw,
      hasContraindications: _hc,
      hasWaitingSeconds: _hws,
      hasFullIngredients: _hfi,
      hasActiveIngredients: _hai,
      hasSizeMl: _hsm,
      ...rest
    } = parsed.data;

    const normalizedActives =
      activeIngredients && activeIngredients.length > 0
        ? activeIngredients.map((a) => ({
            name: a.name,
            concentration: a.concentration || '',
            slug:
              a.slug ||
              a.name
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, ''),
          }))
        : [{ name: 'Panthenol', concentration: '2%', slug: 'panthenol' }];

    const [created] = await db
      .insert(products)
      .values({
        ...rest,
        fullIngredients:
          fullIngredients && fullIngredients.length > 0
            ? fullIngredients
            : ['Aqua', 'Glycerin', 'Panthenol'],
        activeIngredients: normalizedActives,
        waitingSeconds: waitingSeconds ?? 0,
        contraindicatedFlags: contraindicatedFlags ?? [],
        variants: [
          {
            label: sizeMl ? `${sizeMl} ml` : 'Standard',
            sizeMl: sizeMl ?? 50,
            priceUsd: rest.priceUsd,
            priceIrr: rest.priceIrr,
            stock: rest.stock,
          },
        ],
      })
      .returning();
    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      action: 'admin_product_created',
      resource: `product:${created.sku}`,
    });
    invalidateCatalogCaches();
    res.json(created);
  } catch (error) {
    console.error('Admin create product error:', error);
    const msg = error instanceof Error && error.message.toLowerCase().includes('unique')
      ? 'SKU already exists. Use a unique SKU.'
      : 'Failed to create product';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/admin/products/import-csv', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      items: z.array(adminProductSchema).min(1).max(1000),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      error: firstIssue
        ? `Invalid spreadsheet row (${firstIssue.path.join('.')}): ${firstIssue.message}`
        : 'Invalid CSV/Excel product rows. Verify SKU, names, category, and prices.',
    });
  }
  try {
    let importedCount = 0;
    for (const item of parsed.data.items) {
      const {
        fullIngredients,
        activeIngredients,
        contraindicatedFlags,
        waitingSeconds,
        sizeMl,
        hasPriceUsd,
        hasPriceIrr,
        hasDiscountPercent,
        hasStock,
        hasIsAvailable,
        hasSkinSuitability,
        hasIntendedConcerns,
        hasFrequency,
        hasQuantity,
        hasWarnings,
        hasContraindications,
        hasWaitingSeconds,
        hasFullIngredients,
        hasActiveIngredients,
        hasSizeMl,
        ...rest
      } = item;

      const [existing] = await db
        .select()
        .from(products)
        .where(eq(products.sku, rest.sku))
        .limit(1);

      if (existing) {
        const nextPriceUsd = hasPriceUsd === false ? existing.priceUsd : rest.priceUsd;
        const nextPriceIrr = hasPriceIrr === false ? existing.priceIrr : rest.priceIrr;
        const nextDiscountPercent =
          hasDiscountPercent === false ? existing.discountPercent : rest.discountPercent;
        const nextStock = hasStock === false ? existing.stock : rest.stock;
        const nextIsAvailable =
          hasIsAvailable === false && hasStock === false
            ? existing.isAvailable
            : hasIsAvailable === false
            ? nextStock > 0
            : rest.isAvailable;

        const nextVariants =
          existing.variants.length > 0
            ? existing.variants.map((v, idx) =>
                idx === 0
                  ? {
                      ...v,
                      sizeMl: hasSizeMl && sizeMl ? sizeMl : v.sizeMl,
                      label: hasSizeMl && sizeMl ? `${sizeMl} ml` : v.label,
                      priceUsd: nextPriceUsd,
                      priceIrr: nextPriceIrr,
                      stock: nextStock,
                    }
                  : v
              )
            : [
                {
                  label: sizeMl ? `${sizeMl} ml` : 'Standard',
                  sizeMl: sizeMl ?? 50,
                  priceUsd: nextPriceUsd,
                  priceIrr: nextPriceIrr,
                  stock: nextStock,
                },
              ];

        const nextActives =
          hasActiveIngredients && activeIngredients && activeIngredients.length > 0
            ? activeIngredients.map((a) => ({
                name: a.name,
                concentration: a.concentration || '',
                slug:
                  a.slug ||
                  a.name
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, ''),
              }))
            : existing.activeIngredients;

        await db
          .update(products)
          .set({
            nameEn: rest.nameEn,
            nameFa: rest.nameFa,
            shortDescEn: rest.shortDescEn,
            shortDescFa: rest.shortDescFa,
            longDescEn: rest.longDescEn,
            longDescFa: rest.longDescFa,
            originCountry: rest.originCountry,
            brand: rest.brand,
            category: rest.category,
            imageUrl: rest.imageUrl,
            priceUsd: nextPriceUsd,
            priceIrr: nextPriceIrr,
            discountPercent: nextDiscountPercent,
            stock: nextStock,
            isAvailable: nextIsAvailable,
            status: rest.status,
            applicationMethodEn: rest.applicationMethodEn,
            applicationMethodFa: rest.applicationMethodFa,
            skinSuitability: hasSkinSuitability ? rest.skinSuitability : existing.skinSuitability,
            intendedConcerns: hasIntendedConcerns ? rest.intendedConcerns : existing.intendedConcerns,
            frequency: hasFrequency ? rest.frequency : existing.frequency,
            quantityEn: hasQuantity ? rest.quantityEn : existing.quantityEn,
            quantityFa: hasQuantity ? rest.quantityFa : existing.quantityFa,
            warningsEn: hasWarnings ? rest.warningsEn : existing.warningsEn,
            warningsFa: hasWarnings ? rest.warningsFa : existing.warningsFa,
            contraindicatedFlags: hasContraindications
              ? contraindicatedFlags ?? []
              : existing.contraindicatedFlags,
            waitingSeconds: hasWaitingSeconds
              ? waitingSeconds ?? 0
              : existing.waitingSeconds,
            fullIngredients:
              hasFullIngredients && fullIngredients && fullIngredients.length > 0
                ? fullIngredients
                : existing.fullIngredients,
            activeIngredients: nextActives,
            variants: nextVariants,
          })
          .where(eq(products.id, existing.id));
      } else {
        await db.insert(products).values({
          ...rest,
          fullIngredients:
            fullIngredients && fullIngredients.length > 0
              ? fullIngredients
              : ['Aqua', 'Glycerin', 'Panthenol'],
          activeIngredients:
            activeIngredients && activeIngredients.length > 0
              ? activeIngredients.map((a) => ({
                  name: a.name,
                  concentration: a.concentration || '',
                  slug:
                    a.slug ||
                    a.name
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, ''),
                }))
              : [{ name: 'Panthenol', concentration: '2%', slug: 'panthenol' }],
          waitingSeconds: waitingSeconds ?? 0,
          contraindicatedFlags: contraindicatedFlags ?? [],
          variants: [
            {
              label: sizeMl ? `${sizeMl} ml` : 'Standard',
              sizeMl: sizeMl ?? 50,
              priceUsd: rest.priceUsd,
              priceIrr: rest.priceIrr,
              stock: rest.stock,
            },
          ],
        });
      }
      importedCount += 1;
    }
    invalidateCatalogCaches();
    res.json({ importedCount });
  } catch (error) {
    console.error('Admin bulk import error:', error);
    res.status(500).json({ error: 'Failed to import CSV/Excel products' });
  }
});

app.patch('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = adminProductSchema.partial().safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    return res.status(400).json({ error: 'Invalid product update' });
  }
  try {
    const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Product not found' });

    const nextPriceUsd = parsed.data.priceUsd ?? existing.priceUsd;
    const nextPriceIrr = parsed.data.priceIrr ?? existing.priceIrr;
    const nextStock = parsed.data.stock ?? existing.stock;
    const nextVariants =
      existing.variants.length > 0
        ? existing.variants.map((v, i) =>
            i === 0 ? { ...v, priceUsd: nextPriceUsd, priceIrr: nextPriceIrr, stock: nextStock } : v
          )
        : [{ label: 'Standard', sizeMl: 50, priceUsd: nextPriceUsd, priceIrr: nextPriceIrr, stock: nextStock }];

    const {
      hasPriceUsd: _hpu,
      hasPriceIrr: _hpi,
      hasDiscountPercent: _hdp,
      hasStock: _hs,
      hasIsAvailable: _ha,
      ...patchRest
    } = parsed.data;

    const normalizedPatch = {
      ...patchRest,
      ...(patchRest.activeIngredients
        ? {
            activeIngredients: patchRest.activeIngredients.map((a) => ({
              name: a.name,
              concentration: a.concentration || '',
              slug:
                a.slug ||
                a.name
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .replace(/^-|-$/g, ''),
            })),
          }
        : {}),
      variants: nextVariants,
    };

    const [updated] = await db
      .update(products)
      .set(normalizedPatch)
      .where(eq(products.id, id))
      .returning();
    invalidateCatalogCaches();
    res.json(updated);
  } catch (error) {
    console.error('Admin update product error:', error);
    res.status(500).json({ error: 'Failed to update product' });
  }
});

app.post('/api/admin/products/bulk-edit', requireAdmin, async (req: AuthRequest, res) => {
  const bulkEditActionSchema = z.discriminatedUnion('type', [
    z.object({
      type: z.literal('make_available'),
      defaultStockIfZero: z.number().int().min(1).max(10000).default(10),
      activateStatus: z.boolean().default(true),
    }),
    z.object({
      type: z.literal('make_unavailable'),
    }),
    z.object({
      type: z.literal('set_status'),
      status: z.enum(['active', 'draft', 'archived']),
    }),
    z.object({
      type: z.literal('adjust_stock'),
      mode: z.enum(['add', 'subtract', 'set']),
      amount: z.number().int().min(0).max(100000),
      autoEnableWhenInStock: z.boolean().default(true),
    }),
    z.object({
      type: z.literal('adjust_price'),
      mode: z.enum(['percent_increase', 'percent_decrease', 'add_irr', 'subtract_irr', 'set_irr']),
      value: z.number().min(0).max(500_000_000),
      roundToThousand: z.boolean().default(true),
    }),
    z.object({
      type: z.literal('set_discount'),
      discountPercent: z.number().int().min(0).max(95),
    }),
    z.object({
      type: z.literal('set_category'),
      category: z.string().trim().min(1).max(80),
    }),
    z.object({
      type: z.literal('set_brand'),
      brand: z.string().trim().min(1).max(120),
    }),
    z.object({
      type: z.literal('set_country'),
      originCountry: z.string().trim().min(2).max(10),
    }),
    z.object({
      type: z.literal('set_pregnancy_safe'),
      pregnancySafe: z.boolean(),
    }),
  ]);

  const parsed = z
    .object({
      ids: z.array(z.number().int().positive()).max(2000).optional(),
      applyToAll: z.boolean().default(false),
      category: z.string().max(80).optional(),
      status: z.enum(['all', 'active', 'draft', 'archived']).optional(),
      action: bulkEditActionSchema,
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid bulk edit request' });
  }

  try {
    const { ids, applyToAll, category, status, action } = parsed.data;
    if (
      action.type === 'adjust_price' &&
      (action.mode === 'percent_increase' || action.mode === 'percent_decrease') &&
      action.value > 95 &&
      action.mode === 'percent_decrease'
    ) {
      return res.status(400).json({ error: 'Percentage decrease cannot exceed 95%' });
    }

    let targetRows: Array<typeof products.$inferSelect> = [];
    if (ids && ids.length > 0) {
      const uniqueIds = Array.from(new Set(ids));
      targetRows = await db.select().from(products).where(inArray(products.id, uniqueIds));
    } else if (applyToAll) {
      const conditions = [];
      if (category && category !== 'all') conditions.push(eq(products.category, category));
      if (status && status !== 'all') conditions.push(eq(products.status, status));
      targetRows =
        conditions.length > 0
          ? await db.select().from(products).where(and(...conditions))
          : await db.select().from(products);
    } else {
      return res.status(400).json({ error: 'Select products or choose target group' });
    }

    if (targetRows.length === 0) {
      return res.json({ updatedCount: 0, actionType: action.type });
    }

    const syncFirstVariant = (
      variants: typeof products.$inferSelect.variants,
      priceUsd: number,
      priceIrr: number,
      stock: number
    ) =>
      variants.length > 0
        ? variants.map((v, i) => (i === 0 ? { ...v, priceUsd, priceIrr, stock } : v))
        : [{ label: 'Standard', sizeMl: 50, priceUsd, priceIrr, stock }];

    const TOMAN_PER_USD_CENT = 680;
    const roundIrr = (val: number, roundThousand: boolean) => {
      const clamped = Math.max(0, Math.round(val));
      if (!roundThousand || clamped < 1000) return clamped;
      return Math.round(clamped / 1000) * 1000;
    };

    const targetIds = targetRows.map((r) => r.id);
    let updatedCount = 0;

    await db.transaction(async (tx) => {
      if (action.type === 'make_unavailable') {
        const updated = await tx
          .update(products)
          .set({ isAvailable: false })
          .where(inArray(products.id, targetIds))
          .returning({ id: products.id });
        updatedCount = updated.length;
        return;
      }

      if (action.type === 'set_discount') {
        const updated = await tx
          .update(products)
          .set({ discountPercent: action.discountPercent })
          .where(inArray(products.id, targetIds))
          .returning({ id: products.id });
        updatedCount = updated.length;
        return;
      }

      if (action.type === 'set_category') {
        const updated = await tx
          .update(products)
          .set({ category: action.category })
          .where(inArray(products.id, targetIds))
          .returning({ id: products.id });
        updatedCount = updated.length;
        return;
      }

      if (action.type === 'set_brand') {
        const updated = await tx
          .update(products)
          .set({ brand: action.brand })
          .where(inArray(products.id, targetIds))
          .returning({ id: products.id });
        updatedCount = updated.length;
        return;
      }

      if (action.type === 'set_country') {
        const updated = await tx
          .update(products)
          .set({ originCountry: action.originCountry.toUpperCase() })
          .where(inArray(products.id, targetIds))
          .returning({ id: products.id });
        updatedCount = updated.length;
        return;
      }

      // Per-row computed updates (make_available, set_status, adjust_stock, adjust_price, set_pregnancy_safe)
      for (const row of targetRows) {
        if (action.type === 'set_pregnancy_safe') {
          const currentFlags = Array.isArray(row.contraindicatedFlags)
            ? row.contraindicatedFlags
            : [];
          const nextFlags = action.pregnancySafe
            ? currentFlags.filter((f) => f !== 'pregnancy' && f !== 'pregnancy_unsafe')
            : Array.from(new Set([...currentFlags, 'pregnancy']));
          await tx
            .update(products)
            .set({ contraindicatedFlags: nextFlags })
            .where(eq(products.id, row.id));
          updatedCount += 1;
        } else if (action.type === 'make_available') {
          const nextStock = row.stock > 0 ? row.stock : action.defaultStockIfZero;
          await tx
            .update(products)
            .set({
              isAvailable: true,
              status: action.activateStatus ? 'active' : row.status,
              stock: nextStock,
              variants: syncFirstVariant(row.variants, row.priceUsd, row.priceIrr, nextStock),
            })
            .where(eq(products.id, row.id));
          updatedCount += 1;
        } else if (action.type === 'set_status') {
          await tx
            .update(products)
            .set({
              status: action.status,
              isAvailable: action.status === 'active' ? row.stock > 0 : false,
            })
            .where(eq(products.id, row.id));
          updatedCount += 1;
        } else if (action.type === 'adjust_stock') {
          const nextStock =
            action.mode === 'add'
              ? row.stock + action.amount
              : action.mode === 'subtract'
              ? Math.max(0, row.stock - action.amount)
              : Math.max(0, action.amount);
          const nextIsAvailable =
            nextStock <= 0
              ? false
              : action.autoEnableWhenInStock
              ? true
              : row.isAvailable;
          const nextStatus =
            action.autoEnableWhenInStock && nextStock > 0 && row.status !== 'active'
              ? 'active'
              : row.status;
          await tx
            .update(products)
            .set({
              stock: nextStock,
              isAvailable: nextIsAvailable,
              status: nextStatus,
              variants: syncFirstVariant(row.variants, row.priceUsd, row.priceIrr, nextStock),
            })
            .where(eq(products.id, row.id));
          updatedCount += 1;
        } else if (action.type === 'adjust_price') {
          let rawIrr = row.priceIrr;
          if (action.mode === 'percent_increase') {
            rawIrr = row.priceIrr * (1 + action.value / 100);
          } else if (action.mode === 'percent_decrease') {
            rawIrr = row.priceIrr * Math.max(0.05, 1 - action.value / 100);
          } else if (action.mode === 'add_irr') {
            rawIrr = row.priceIrr + action.value;
          } else if (action.mode === 'subtract_irr') {
            rawIrr = Math.max(0, row.priceIrr - action.value);
          } else if (action.mode === 'set_irr') {
            rawIrr = action.value;
          }
          const nextPriceIrr = roundIrr(rawIrr, action.roundToThousand);
          const nextPriceUsd = Math.max(100, Math.round(nextPriceIrr / TOMAN_PER_USD_CENT));
          await tx
            .update(products)
            .set({
              priceIrr: nextPriceIrr,
              priceUsd: nextPriceUsd,
              variants: syncFirstVariant(row.variants, nextPriceUsd, nextPriceIrr, row.stock),
            })
            .where(eq(products.id, row.id));
          updatedCount += 1;
        }
      }
    });

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      action: 'admin_products_bulk_edit',
      resource: `type:${action.type};count:${updatedCount}`,
    });
    invalidateCatalogCaches();

    res.json({ updatedCount, actionType: action.type });
  } catch (error) {
    console.error('Admin bulk edit error:', error);
    res.status(500).json({ error: 'Failed to apply bulk edit' });
  }
});

app.post('/api/admin/products/bulk-discount', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      ids: z.array(z.number().int().positive()).max(2000).optional(),
      applyToAll: z.boolean().default(false),
      category: z.string().max(80).optional(),
      status: z.enum(['all', 'active', 'draft', 'archived']).optional(),
      discountPercent: z.number().int().min(0).max(95),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid discount request (must be 0% to 95%)' });
  }
  try {
    const { ids, applyToAll, category, status, discountPercent } = parsed.data;
    let updatedRows: Array<{ id: number }> = [];
    if (applyToAll) {
      const conditions = [];
      if (category && category !== 'all') conditions.push(eq(products.category, category));
      if (status && status !== 'all') conditions.push(eq(products.status, status));
      updatedRows =
        conditions.length > 0
          ? await db
              .update(products)
              .set({ discountPercent })
              .where(and(...conditions))
              .returning({ id: products.id })
          : await db.update(products).set({ discountPercent }).returning({ id: products.id });
    } else if (ids && ids.length > 0) {
      updatedRows = await db
        .update(products)
        .set({ discountPercent })
        .where(inArray(products.id, ids))
        .returning({ id: products.id });
    } else {
      return res.status(400).json({ error: 'Select products or choose Apply to All' });
    }

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      action: 'admin_products_bulk_discount',
      resource: `count:${updatedRows.length};discount:${discountPercent}%`,
    });
    invalidateCatalogCaches();
    res.json({ updatedCount: updatedRows.length, discountPercent });
  } catch (error) {
    console.error('Admin bulk discount error:', error);
    res.status(500).json({ error: 'Failed to apply discount' });
  }
});

app.post('/api/admin/products/bulk-delete', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      ids: z.array(z.number().int().positive()).max(2000).optional(),
      deleteAll: z.boolean().default(false),
      permanent: z.boolean().default(true),
      category: z.string().max(80).optional(),
      status: z.enum(['all', 'active', 'draft', 'archived']).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid bulk delete request' });
  }
  try {
    const { ids, deleteAll, permanent, category, status } = parsed.data;
    let targetIds: number[] = [];
    if (deleteAll) {
      const conditions = [];
      if (category && category !== 'all') conditions.push(eq(products.category, category));
      if (status && status !== 'all') conditions.push(eq(products.status, status));
      const rows =
        conditions.length > 0
          ? await db.select({ id: products.id }).from(products).where(and(...conditions))
          : await db.select({ id: products.id }).from(products);
      targetIds = rows.map((r) => r.id);
    } else if (ids && ids.length > 0) {
      targetIds = Array.from(new Set(ids));
    } else {
      return res.status(400).json({ error: 'Select at least one product to delete' });
    }

    if (targetIds.length === 0) {
      return res.json({ deletedCount: 0, archivedCount: 0 });
    }

    let deletedCount = 0;
    let archivedCount = 0;

    if (!permanent) {
      const archived = await db
        .update(products)
        .set({ status: 'archived', isAvailable: false })
        .where(inArray(products.id, targetIds))
        .returning({ id: products.id });
      archivedCount = archived.length;
    } else {
      const linkedRows = await db
        .select({ productId: routineSteps.productId })
        .from(routineSteps)
        .where(inArray(routineSteps.productId, targetIds));
      const linkedSet = new Set(linkedRows.map((r) => r.productId));
      const toArchive = targetIds.filter((pid) => linkedSet.has(pid));
      const toDelete = targetIds.filter((pid) => !linkedSet.has(pid));

      if (toArchive.length > 0) {
        const archived = await db
          .update(products)
          .set({ status: 'archived', isAvailable: false })
          .where(inArray(products.id, toArchive))
          .returning({ id: products.id });
        archivedCount = archived.length;
      }
      if (toDelete.length > 0) {
        const deleted = await db
          .delete(products)
          .where(inArray(products.id, toDelete))
          .returning({ id: products.id });
        deletedCount = deleted.length;
      }
    }

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      action: permanent ? 'admin_products_bulk_delete' : 'admin_products_bulk_archive',
      resource: `deleted:${deletedCount};archived:${archivedCount}`,
    });
    invalidateCatalogCaches();

    res.json({ deletedCount, archivedCount });
  } catch (error) {
    console.error('Admin bulk delete error:', error);
    res.status(500).json({ error: 'Failed to bulk delete products' });
  }
});

app.delete('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const permanent = req.query.permanent === 'true';
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid product ID' });
  try {
    if (permanent) {
      const [linkedStep] = await db
        .select({ id: routineSteps.id })
        .from(routineSteps)
        .where(eq(routineSteps.productId, id))
        .limit(1);
      if (linkedStep) {
        await db
          .update(products)
          .set({ status: 'archived', isAvailable: false })
          .where(eq(products.id, id));
        invalidateCatalogCaches();
        return res.json({
          archived: true,
          deleted: false,
          message: 'Product is used in user routines and was archived instead of permanently deleted.',
        });
      }
      await db.delete(products).where(eq(products.id, id));
      invalidateCatalogCaches();
      return res.json({ deleted: true, archived: false });
    }

    await db
      .update(products)
      .set({ status: 'archived', isAvailable: false })
      .where(eq(products.id, id));
    invalidateCatalogCaches();
    res.json({ archived: true, deleted: false });
  } catch (error) {
    console.error('Admin delete product error:', error);
    res.status(500).json({ error: 'Failed to archive or delete product' });
  }
});

app.patch('/api/admin/orders/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = z
    .object({
      status: z
        .enum([
          'awaiting_payment',
          'confirmed',
          'preparing',
          'handed_to_carrier',
          'shipped',
          'out_for_delivery',
          'delivered',
          'cancelled',
          'returned',
        ])
        .optional(),
      paymentStatus: z.enum(['pending', 'paid', 'failed']).optional(),
      trackingCode: z.string().trim().max(64).optional(),
      carrierProvider: z.enum(['iran_post', 'tipax', 'manual']).optional(),
      adminNote: z.string().max(1000).optional(),
      historyNote: z.string().max(500).optional(),
    })
    .safeParse(req.body);
  if (
    !Number.isInteger(id) ||
    !parsed.success ||
    (!parsed.data.status &&
      !parsed.data.paymentStatus &&
      parsed.data.trackingCode === undefined &&
      parsed.data.carrierProvider === undefined &&
      parsed.data.adminNote === undefined)
  ) {
    return res.status(400).json({ error: 'Invalid order update' });
  }
  try {
    const [existing] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Order not found' });

    const nextStatus =
      parsed.data.status ||
      (parsed.data.paymentStatus === 'paid' && existing.status === 'awaiting_payment'
        ? 'confirmed'
        : undefined);

    if (nextStatus && nextStatus !== existing.status && !canTransitionOrderStatus(existing.status, nextStatus)) {
      return res.status(400).json({
        error: `تغییر وضعیت از «${getOrderStatusLabelFa(existing.status)}» به «${getOrderStatusLabelFa(nextStatus)}» مجاز نیست.`,
      });
    }

    const opSettings = await getOrInitStoreSettings();
    const shouldRestoreStock =
      Boolean(nextStatus) &&
      nextStatus !== existing.status &&
      !existing.stockRestored &&
      existing.paymentStatus === 'paid' &&
      ((nextStatus === 'cancelled' && opSettings.autoRestoreStockOnCancel) ||
        (nextStatus === 'returned' && opSettings.autoRestoreStockOnReturn));

    const existingShipping = existing.shippingDetails || {
      fullName: '',
      phone: '',
      address: '',
      city: '',
      postalCode: '',
    };
    const nextStageTimestamps = { ...(existingShipping.stageTimestamps || {}) };
    if (nextStatus && nextStatus !== existing.status) {
      nextStageTimestamps[nextStatus] = new Date().toISOString();
    }
    const nextTrackingCode =
      parsed.data.trackingCode !== undefined
        ? parsed.data.trackingCode.trim()
        : existingShipping.trackingCode;

    const patchData: Record<string, unknown> = {
      shippingDetails: {
        ...existingShipping,
        ...(nextTrackingCode ? { trackingCode: nextTrackingCode } : {}),
        ...(parsed.data.trackingCode === '' ? { trackingCode: undefined } : {}),
        stageTimestamps: nextStageTimestamps,
      },
    };
    if (nextStatus) patchData.status = nextStatus;
    if (parsed.data.paymentStatus) patchData.paymentStatus = parsed.data.paymentStatus;
    if (parsed.data.carrierProvider) patchData.carrierProvider = parsed.data.carrierProvider;
    if (parsed.data.trackingCode !== undefined) {
      patchData.carrierTrackingCode = nextTrackingCode || null;
    }
    if (parsed.data.adminNote !== undefined) patchData.adminNote = parsed.data.adminNote.trim();
    if (shouldRestoreStock) patchData.stockRestored = true;

    const updated = await db.transaction(async (trx) => {
      if (shouldRestoreStock) {
        for (const item of existing.items || []) {
          const [prod] = await trx.select().from(products).where(eq(products.id, item.productId)).limit(1);
          if (!prod) continue;
          const nextStock = prod.stock + item.quantity;
          const nextVariants =
            prod.variants.length > 0
              ? prod.variants.map((v, i) => (i === 0 ? { ...v, stock: nextStock } : v))
              : prod.variants;
          await trx
            .update(products)
            .set({ stock: nextStock, isAvailable: nextStock > 0, variants: nextVariants })
            .where(eq(products.id, prod.id));
          await trx.insert(inventoryMovements).values({
            productId: prod.id,
            orderId: existing.id,
            movementType: nextStatus === 'returned' ? 'return_restore' : 'cancel_restore',
            delta: item.quantity,
            stockBefore: prod.stock,
            stockAfter: nextStock,
            reason:
              nextStatus === 'returned'
                ? `بازگشت موجودی مرجوعی سفارش ${existing.orderNumber}`
                : `بازگشت موجودی لغو سفارش ${existing.orderNumber}`,
            actorUserId: req.dbUser?.id ?? null,
          });
        }
      }

      const [row] = await trx.update(orders).set(patchData).where(eq(orders.id, id)).returning();
      if (row && nextStatus && nextStatus !== existing.status) {
        const smsImportant = isValidOrderStatus(nextStatus) ? ORDER_STATUS_META[nextStatus].smsImportant : false;
        await trx.insert(orderStatusHistory).values({
          orderId: row.id,
          fromStatus: existing.status,
          toStatus: nextStatus,
          changedByUserId: req.dbUser?.id ?? null,
          actorRole: 'admin',
          note: (parsed.data.historyNote || parsed.data.adminNote || '').trim(),
          smsTriggered: smsImportant,
        });
      }
      return row;
    });

    if (!updated) return res.status(404).json({ error: 'Order not found' });
    if (shouldRestoreStock) invalidateCatalogCaches();

    if (nextStatus && nextStatus !== existing.status && isValidOrderStatus(nextStatus) && ORDER_STATUS_META[nextStatus].smsImportant) {
      void enqueueCustomerOrderSms({
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        phone: updated.shippingDetails?.phone,
        eventType: 'status_change',
        status: nextStatus,
        trackingCode: nextTrackingCode || undefined,
        dedupeSuffix: `${nextStatus}:${Date.now()}`,
      });
    } else if (
      parsed.data.trackingCode !== undefined &&
      nextTrackingCode &&
      nextTrackingCode !== existing.carrierTrackingCode &&
      nextTrackingCode !== existing.shippingDetails?.trackingCode
    ) {
      void enqueueCustomerOrderSms({
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        phone: updated.shippingDetails?.phone,
        eventType: 'tracking_code',
        trackingCode: nextTrackingCode,
        dedupeSuffix: nextTrackingCode,
      });
    }

    if (nextStatus && nextStatus !== existing.status && (nextStatus === 'confirmed' || nextStatus === 'delivered')) {
      void maybeAutoSyncOrderToAccounting(updated.id, nextStatus);
    }

    res.json(updated);
  } catch (error) {
    console.error('Admin update order error:', error);
    res.status(500).json({ error: 'Failed to update order status' });
  }
});

app.patch('/api/admin/users/:id', requireAdmin, async (req: AuthRequest, res) => {
  const targetUserId = Number(req.params.id);
  const parsed = z
    .object({
      role: z.enum(['user', 'admin']).optional(),
      walletDeltaIrr: z.number().int().min(-50000000).max(50000000).optional(),
      reason: z.string().trim().max(160).optional(),
    })
    .safeParse(req.body);

  if (!Number.isInteger(targetUserId) || targetUserId <= 0 || !parsed.success) {
    return res.status(400).json({ error: 'Invalid user update payload' });
  }

  try {
    const result = await db.transaction(async (trx) => {
      const [existing] = await trx
        .select({
          id: users.id,
          role: users.role,
          walletBalanceIrr: users.walletBalanceIrr,
        })
        .from(users)
        .where(eq(users.id, targetUserId))
        .for('update')
        .limit(1);
      if (!existing) return null;

      const nextRole = parsed.data.role ?? existing.role;
      const deltaIrr = parsed.data.walletDeltaIrr ?? 0;

      const [updatedUser] = await trx
        .update(users)
        .set({
          role: nextRole,
          ...(deltaIrr !== 0
            ? {
                walletBalanceIrr: sql`GREATEST(0, ${users.walletBalanceIrr} + ${deltaIrr})`,
                walletBalanceUsd: sql`ROUND(GREATEST(0, ${users.walletBalanceIrr} + ${deltaIrr})::numeric / ${TOMAN_PER_USD_CENT})::integer`,
              }
            : {}),
        })
        .where(eq(users.id, targetUserId))
        .returning({
          id: users.id,
          uid: users.uid,
          email: users.email,
          phone: users.phone,
          displayName: users.displayName,
          role: users.role,
          walletBalanceUsd: users.walletBalanceUsd,
          walletBalanceIrr: users.walletBalanceIrr,
          preferredLanguage: users.preferredLanguage,
          createdAt: users.createdAt,
        });

      const appliedDeltaIrr = updatedUser.walletBalanceIrr - existing.walletBalanceIrr;
      if (appliedDeltaIrr !== 0) {
        const absIrr = Math.abs(appliedDeltaIrr);
        const note =
          parsed.data.reason?.trim() ||
          (appliedDeltaIrr > 0 ? 'Admin wallet credit' : 'Admin wallet adjustment');
        await trx.insert(walletTransactions).values({
          userId: targetUserId,
          type: appliedDeltaIrr > 0 ? 'topup' : 'purchase',
          amountUsd: Math.round(absIrr / TOMAN_PER_USD_CENT),
          amountIrr: absIrr,
          method: 'admin',
          status: 'paid',
          descriptionEn: note,
          descriptionFa:
            parsed.data.reason?.trim() ||
            (appliedDeltaIrr > 0 ? 'افزایش اعتبار توسط مدیریت' : 'کسر اعتبار توسط مدیریت'),
        });
      }

      await trx.insert(auditLogs).values({
        userId: req.dbUser!.id,
        action: 'admin_user_updated',
        resource: `user:${targetUserId}`,
      });

      return updatedUser;
    });

    if (!result) return res.status(404).json({ error: 'User not found' });
    res.json(result);
  } catch (error) {
    console.error('Admin update user error:', error);
    res.status(500).json({ error: 'Failed to update user' });
  }
});

app.delete('/api/admin/reviews/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid review ID' });
  try {
    await db.delete(productReviews).where(eq(productReviews.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Admin delete review error:', error);
    res.status(500).json({ error: 'Failed to delete review' });
  }
});

app.delete('/api/admin/topics/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid topic ID' });
  try {
    await db.delete(communityTopics).where(eq(communityTopics.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Admin delete topic error:', error);
    res.status(500).json({ error: 'Failed to delete community topic' });
  }
});

const adminScienceSchema = z.object({
  slug: z.string().trim().min(2).max(60),
  nameEn: z.string().trim().min(2).max(120),
  nameFa: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(80),
  evidenceLevel: z.enum(['strong', 'moderate', 'emerging']).default('strong'),
  knownConcentrations: z.string().trim().min(1).max(200),
  suitableConcerns: z.array(z.string().trim()).default([]),
  contraindications: z.array(z.string().trim()).default([]),
  interactions: z.array(z.string().trim()).default([]),
  safetyNotesEn: z.string().trim().min(2).max(1000),
  safetyNotesFa: z.string().trim().min(2).max(1000),
  pregnancySafe: z.boolean().default(true),
  lastVerifiedDate: z.string().trim().min(4).max(20).default(new Date().toISOString().slice(0, 10)),
});

app.post('/api/admin/science', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = adminScienceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid scientific ingredient payload' });
  try {
    const [created] = await db
      .insert(scientificIngredients)
      .values({
        ...parsed.data,
        references: [
          {
            source: 'cafebioty Clinical Review',
            title: parsed.data.nameEn,
            year: new Date().getFullYear(),
          },
        ],
      })
      .returning();
    invalidateCatalogCaches();
    res.status(201).json(created);
  } catch (error) {
    console.error('Admin create science error:', error);
    res.status(400).json({ error: 'Failed to add scientific ingredient (ensure slug is unique)' });
  }
});

app.patch('/api/admin/science/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = adminScienceSchema.partial().safeParse(req.body);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    return res.status(400).json({ error: 'Invalid scientific ingredient update' });
  }
  try {
    const [updated] = await db
      .update(scientificIngredients)
      .set(parsed.data)
      .where(eq(scientificIngredients.id, id))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Ingredient not found' });
    invalidateCatalogCaches();
    res.json(updated);
  } catch (error) {
    console.error('Admin update science error:', error);
    res.status(500).json({ error: 'Failed to update scientific ingredient' });
  }
});

app.delete('/api/admin/science/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid ingredient ID' });
  try {
    await db.delete(scientificIngredients).where(eq(scientificIngredients.id, id));
    invalidateCatalogCaches();
    res.json({ deleted: true });
  } catch (error) {
    console.error('Admin delete science error:', error);
    res.status(500).json({ error: 'Failed to delete scientific ingredient' });
  }
});

// Admin Promo Codes CRUD
const adminPromoSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((v) => toEnglishDigits(v).toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
    .refine((v) => v.length >= 2, 'کد تخفیف باید حداقل ۲ کاراکتر انگلیسی/عدد باشد'),
  titleFa: z.string().trim().max(120).optional().default(''),
  titleEn: z.string().trim().max(120).optional().default(''),
  discountType: z.enum(['percent', 'fixed_irr', 'free_shipping']).default('percent'),
  discountPercent: z.number().int().min(0).max(95).default(0),
  discountAmountIrr: z.number().int().min(0).max(500_000_000).default(0),
  maxDiscountIrr: z.number().int().min(1).max(500_000_000).nullable().optional().default(null),
  freeShipping: z.boolean().default(false),
  scope: z.enum(['all', 'selected']).default('all'),
  productIds: z.array(z.number().int().positive()).max(1000).default([]),
  minOrderIrr: z.number().int().min(0).max(500_000_000).default(0),
  maxOrderIrr: z.number().int().min(1).max(500_000_000).nullable().optional().default(null),
  usageLimit: z.number().int().min(1).max(1_000_000).nullable().optional().default(null),
  perUserLimit: z.number().int().min(0).max(10000).nullable().optional().default(1),
  firstOrderOnly: z.boolean().default(false),
  startsAt: z.string().nullable().optional().default(null),
  expiresAt: z.string().nullable().optional().default(null),
  isActive: z.boolean().default(true),
});

function normalizePromoMutationValues(raw: z.infer<typeof adminPromoSchema>) {
  const freeShipping = raw.discountType === 'free_shipping' ? true : raw.freeShipping;
  const discountPercent = raw.discountType === 'percent' ? Math.min(95, Math.max(0, raw.discountPercent)) : 0;
  const discountAmountIrr = raw.discountType === 'fixed_irr' ? Math.max(0, raw.discountAmountIrr) : 0;
  const parseDateOrNull = (val: string | null | undefined): Date | null => {
    if (!val || !val.trim()) return null;
    const d = new Date(val);
    return Number.isFinite(d.getTime()) ? d : null;
  };
  const startsAt = parseDateOrNull(raw.startsAt);
  const expiresAt = parseDateOrNull(raw.expiresAt);
  if (startsAt && expiresAt && expiresAt.getTime() <= startsAt.getTime()) {
    throw new Error('تاریخ انقضا باید بعد از تاریخ شروع باشد.');
  }
  if (raw.maxOrderIrr !== null && raw.maxOrderIrr > 0 && raw.minOrderIrr > raw.maxOrderIrr) {
    throw new Error('کف مبلغ خرید نمی‌تواند بیشتر از سقف مبلغ خرید باشد.');
  }
  if (raw.discountType === 'percent' && discountPercent <= 0 && !freeShipping) {
    throw new Error('درصد تخفیف یا ارسال رایگان را مشخص کنید.');
  }
  if (raw.discountType === 'fixed_irr' && discountAmountIrr <= 0 && !freeShipping) {
    throw new Error('مبلغ تخفیف یا ارسال رایگان را مشخص کنید.');
  }
  if (raw.scope === 'selected' && raw.productIds.length === 0) {
    throw new Error('برای کد محصولات انتخابی، حداقل یک محصول انتخاب کنید.');
  }

  return {
    code: raw.code,
    titleFa: raw.titleFa,
    titleEn: raw.titleEn,
    discountType: raw.discountType,
    discountPercent,
    discountAmountIrr,
    maxDiscountIrr: raw.maxDiscountIrr && raw.maxDiscountIrr > 0 ? raw.maxDiscountIrr : null,
    freeShipping,
    scope: raw.scope,
    productIds: raw.scope === 'selected' ? Array.from(new Set(raw.productIds)) : [],
    minOrderIrr: Math.max(0, raw.minOrderIrr),
    maxOrderIrr: raw.maxOrderIrr && raw.maxOrderIrr > 0 ? raw.maxOrderIrr : null,
    usageLimit: raw.usageLimit && raw.usageLimit > 0 ? raw.usageLimit : null,
    perUserLimit: raw.perUserLimit !== null && raw.perUserLimit !== undefined ? Math.max(0, raw.perUserLimit) : 0,
    firstOrderOnly: Boolean(raw.firstOrderOnly),
    startsAt,
    expiresAt,
    isActive: Boolean(raw.isActive),
  };
}

app.get('/api/admin/promos', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    await ensureDatabaseSeeded();
    const rows = await db.select().from(promoCodes).orderBy(desc(promoCodes.createdAt));
    res.json(rows);
  } catch (error) {
    console.error('Admin fetch promos error:', error);
    res.status(500).json({ error: 'Failed to fetch promo codes' });
  }
});

app.post('/api/admin/promos', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = adminPromoSchema.safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return res.status(400).json({
      error: issue ? `${issue.path.join('.')}: ${issue.message}` : 'اطلاعات کد تخفیف معتبر نیست.',
    });
  }
  try {
    const values = normalizePromoMutationValues(parsed.data);
    const [created] = await db.insert(promoCodes).values(values).returning();
    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      action: 'admin_promo_created',
      resource: `promo:${created.code}`,
    });
    res.status(201).json(created);
  } catch (error) {
    console.error('Admin create promo error:', error);
    const msg = error instanceof Error ? error.message : 'Failed to create promo code';
    res.status(400).json({
      error: msg.toLowerCase().includes('unique')
        ? 'این کد تخفیف قبلاً ثبت شده است. کد دیگری انتخاب کنید.'
        : msg,
    });
  }
});

app.patch('/api/admin/promos/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid promo ID' });
  }
  const parsed = adminPromoSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return res.status(400).json({
      error: issue ? `${issue.path.join('.')}: ${issue.message}` : 'اطلاعات ویرایش کد تخفیف معتبر نیست.',
    });
  }
  try {
    const [existing] = await db.select().from(promoCodes).where(eq(promoCodes.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Promo code not found' });

    const mergedRaw = {
      code: parsed.data.code ?? existing.code,
      titleFa: parsed.data.titleFa ?? existing.titleFa,
      titleEn: parsed.data.titleEn ?? existing.titleEn,
      discountType: (parsed.data.discountType ?? existing.discountType) as 'percent' | 'fixed_irr' | 'free_shipping',
      discountPercent: parsed.data.discountPercent ?? existing.discountPercent,
      discountAmountIrr: parsed.data.discountAmountIrr ?? existing.discountAmountIrr,
      maxDiscountIrr:
        parsed.data.maxDiscountIrr !== undefined ? parsed.data.maxDiscountIrr : existing.maxDiscountIrr,
      freeShipping: parsed.data.freeShipping ?? existing.freeShipping,
      scope: (parsed.data.scope ?? existing.scope) as 'all' | 'selected',
      productIds: parsed.data.productIds ?? existing.productIds,
      minOrderIrr: parsed.data.minOrderIrr ?? existing.minOrderIrr,
      maxOrderIrr:
        parsed.data.maxOrderIrr !== undefined ? parsed.data.maxOrderIrr : existing.maxOrderIrr,
      usageLimit: parsed.data.usageLimit !== undefined ? parsed.data.usageLimit : existing.usageLimit,
      perUserLimit:
        parsed.data.perUserLimit !== undefined ? parsed.data.perUserLimit : existing.perUserLimit,
      firstOrderOnly: parsed.data.firstOrderOnly ?? existing.firstOrderOnly,
      startsAt:
        parsed.data.startsAt !== undefined
          ? parsed.data.startsAt
          : existing.startsAt
          ? existing.startsAt.toISOString()
          : null,
      expiresAt:
        parsed.data.expiresAt !== undefined
          ? parsed.data.expiresAt
          : existing.expiresAt
          ? existing.expiresAt.toISOString()
          : null,
      isActive: parsed.data.isActive ?? existing.isActive,
    };

    const values = normalizePromoMutationValues(mergedRaw);
    const [updated] = await db
      .update(promoCodes)
      .set(values)
      .where(eq(promoCodes.id, id))
      .returning();

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      action: 'admin_promo_updated',
      resource: `promo:${updated.code}`,
    });
    res.json(updated);
  } catch (error) {
    console.error('Admin update promo error:', error);
    const msg = error instanceof Error ? error.message : 'Failed to update promo code';
    res.status(400).json({
      error: msg.toLowerCase().includes('unique')
        ? 'این کد تخفیف قبلاً ثبت شده است. کد دیگری انتخاب کنید.'
        : msg,
    });
  }
});

app.delete('/api/admin/promos/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid promo ID' });
  }
  try {
    const [deleted] = await db.delete(promoCodes).where(eq(promoCodes.id, id)).returning();
    if (!deleted) return res.status(404).json({ error: 'Promo code not found' });
    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      action: 'admin_promo_deleted',
      resource: `promo:${deleted.code}`,
    });
    res.json({ deleted: true });
  } catch (error) {
    console.error('Admin delete promo error:', error);
    res.status(500).json({ error: 'Failed to delete promo code' });
  }
});

// =========================================================================
// cafebioty Operational Commerce & Smart Beauty APIs (Single-Vendor)
// =========================================================================

const DEFAULT_STORE_OPERATIONAL_SETTINGS: StoreOperationalSettings = {
  adminSmsEnabled: false,
  adminSmsPhone: '',
  defaultPackagingCostIrr: 0,
  defaultActualShippingShareIrr: 0,
  activeShippingMethods: ['pishtaz', 'special', 'tipax', 'express_city'],
  postalCarrierDefault: 'iran_post',
  autoRestoreStockOnCancel: true,
  autoRestoreStockOnReturn: false,
};

async function getOrInitStoreSettings(): Promise<StoreOperationalSettings> {
  try {
    const [row] = await db.select().from(storeSettings).where(eq(storeSettings.key, 'default')).limit(1);
    if (row) return { ...DEFAULT_STORE_OPERATIONAL_SETTINGS, ...(row.config || {}) };
    const [inserted] = await db
      .insert(storeSettings)
      .values({ key: 'default', config: DEFAULT_STORE_OPERATIONAL_SETTINGS })
      .onConflictDoNothing({ target: storeSettings.key })
      .returning();
    return inserted ? { ...DEFAULT_STORE_OPERATIONAL_SETTINGS, ...(inserted.config || {}) } : DEFAULT_STORE_OPERATIONAL_SETTINGS;
  } catch {
    return DEFAULT_STORE_OPERATIONAL_SETTINGS;
  }
}

async function getOrInitShippingRules() {
  const existing = await db.select().from(shippingRules).orderBy(asc(shippingRules.sortOrder), asc(shippingRules.id));
  if (existing.length > 0) return existing;
  const defaults = [
    {
      nameFa: 'پست پیشتاز سراسری',
      nameEn: 'Nationwide Pishtaz Post',
      methodCode: 'pishtaz',
      province: '',
      city: '',
      baseFeeIrr: 65000,
      perKgFeeIrr: 25000,
      freeThresholdIrr: 2000000,
      estimatedDaysFa: '۲ تا ۴ روز کاری',
      estimatedDaysEn: '2-4 business days',
      isActive: true,
      isDefault: true,
      sortOrder: 1,
    },
    {
      nameFa: 'پست ویژه',
      nameEn: 'Special Express Post',
      methodCode: 'special',
      province: '',
      city: '',
      baseFeeIrr: 95000,
      perKgFeeIrr: 35000,
      freeThresholdIrr: 0,
      estimatedDaysFa: '۱ تا ۲ روز کاری',
      estimatedDaysEn: '1-2 business days',
      isActive: true,
      isDefault: true,
      sortOrder: 2,
    },
    {
      nameFa: 'تیپاکس',
      nameEn: 'Tipax Courier',
      methodCode: 'tipax',
      province: '',
      city: '',
      baseFeeIrr: 110000,
      perKgFeeIrr: 40000,
      freeThresholdIrr: 0,
      estimatedDaysFa: '۱ تا ۳ روز کاری',
      estimatedDaysEn: '1-3 business days',
      isActive: true,
      isDefault: true,
      sortOrder: 3,
    },
    {
      nameFa: 'پیک شهری',
      nameEn: 'Same-Day City Courier',
      methodCode: 'express_city',
      province: '',
      city: '',
      baseFeeIrr: 85000,
      perKgFeeIrr: 0,
      freeThresholdIrr: 2500000,
      estimatedDaysFa: 'همان روز کاری',
      estimatedDaysEn: 'Same business day',
      isActive: true,
      isDefault: true,
      sortOrder: 4,
    },
  ];
  await db.insert(shippingRules).values(defaults);
  return db.select().from(shippingRules).orderBy(asc(shippingRules.sortOrder), asc(shippingRules.id));
}

// Public shipping options & quote calculator
app.get('/api/shipping/options', async (_req, res) => {
  try {
    const [rules, settings] = await Promise.all([getOrInitShippingRules(), getOrInitStoreSettings()]);
    const enabledMethods = SHIPPING_METHODS.filter((m) => settings.activeShippingMethods.includes(m.code));
    res.json({ methods: enabledMethods, rules: rules.filter((r) => r.isActive) });
  } catch (error) {
    console.error('Shipping options error:', error);
    res.status(500).json({ error: 'Failed to load shipping options' });
  }
});

app.post('/api/shipping/quote', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      province: z.string().max(80).optional().default(''),
      city: z.string().max(80).optional().default(''),
      methodCode: z.string().max(40).optional(),
      subtotalIrr: z.number().min(0).optional(),
      totalWeightGrams: z.number().min(0).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid shipping quote request' });

  try {
    const [rules, settings, storefront] = await Promise.all([
      getOrInitShippingRules(),
      getOrInitStoreSettings(),
      getOrInitStorefrontConfig(),
    ]);

    let subtotalIrr = parsed.data.subtotalIrr ?? 0;
    let totalWeightGrams = parsed.data.totalWeightGrams ?? 0;

    if (req.dbUser && (parsed.data.subtotalIrr === undefined || parsed.data.totalWeightGrams === undefined)) {
      const cartRows = await db
        .select({ item: cartItems, product: products })
        .from(cartItems)
        .innerJoin(products, eq(cartItems.productId, products.id))
        .where(eq(cartItems.userId, req.dbUser.id));
      if (cartRows.length > 0) {
        if (parsed.data.subtotalIrr === undefined) {
          subtotalIrr = cartRows.reduce((sum, r) => {
            const vp = resolveVariantPricing(r.product, r.item.variantLabel);
            const disc = applyProductDiscount(vp.unitPriceUsd, vp.unitPriceIrr, r.product.discountPercent);
            return sum + disc.finalIrr * r.item.quantity;
          }, 0);
        }
        if (parsed.data.totalWeightGrams === undefined) {
          totalWeightGrams = cartRows.reduce(
            (sum, r) => sum + Math.max(50, r.product.weightGrams || 150) * r.item.quantity,
            0
          );
        }
      }
    }

    const activeCodes = settings.activeShippingMethods.length > 0 ? settings.activeShippingMethods : ['pishtaz'];
    const quotes = activeCodes.map((code) =>
      calculateShippingQuote({
        rules,
        province: parsed.data.province,
        city: parsed.data.city,
        methodCode: code,
        subtotalIrr,
        totalWeightGrams,
        fallbackFeeIrr: storefront.filterConfig.shippingFeeIrr ?? 65000,
        fallbackFreeThresholdIrr: storefront.filterConfig.freeShippingThresholdIrr ?? 0,
      })
    );
    const selected = parsed.data.methodCode
      ? quotes.find((q) => q.methodCode === parsed.data.methodCode) || quotes[0]
      : quotes[0];

    res.json({ selected, quotes, subtotalIrr, totalWeightGrams });
  } catch (error) {
    console.error('Shipping quote error:', error);
    res.status(500).json({ error: 'Failed to calculate shipping quote' });
  }
});

// Order status history (customer + admin)
app.get('/api/orders/:id/history', requireAuth, async (req: AuthRequest, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) return res.status(400).json({ error: 'Invalid order ID' });
  try {
    const [order] = await db
      .select({ id: orders.id, userId: orders.userId })
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order || (order.userId !== req.dbUser!.id && req.dbUser!.role !== 'admin')) {
      return res.status(404).json({ error: 'Order not found' });
    }
    const rows = await db
      .select()
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, orderId))
      .orderBy(asc(orderStatusHistory.createdAt));
    res.json(rows);
  } catch (error) {
    console.error('Order history fetch error:', error);
    res.status(500).json({ error: 'Failed to load order history' });
  }
});

app.get('/api/admin/orders/:id/history', requireAdmin, async (req: AuthRequest, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) return res.status(400).json({ error: 'Invalid order ID' });
  try {
    const rows = await db
      .select()
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, orderId))
      .orderBy(desc(orderStatusHistory.createdAt));
    res.json(rows);
  } catch (error) {
    console.error('Admin order history error:', error);
    res.status(500).json({ error: 'Failed to load order history' });
  }
});

// Admin Store Operational Settings
app.get('/api/admin/store-settings', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const config = await getOrInitStoreSettings();
    res.json({ config, smsConfigured: isKavenegarConfigured(), carriers: getCarrierStatuses() });
  } catch (error) {
    console.error('Get store settings error:', error);
    res.status(500).json({ error: 'Failed to load store settings' });
  }
});

app.put('/api/admin/store-settings', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      adminSmsEnabled: z.boolean().optional(),
      adminSmsPhone: z.string().max(24).optional(),
      defaultPackagingCostIrr: z.number().int().min(0).max(50_000_000).optional(),
      defaultActualShippingShareIrr: z.number().int().min(0).max(50_000_000).optional(),
      activeShippingMethods: z.array(z.string().max(40)).min(1).max(10).optional(),
      postalCarrierDefault: z.enum(['iran_post', 'tipax', 'manual']).optional(),
      autoRestoreStockOnCancel: z.boolean().optional(),
      autoRestoreStockOnReturn: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid settings payload' });

  try {
    const current = await getOrInitStoreSettings();
    const nextConfig: StoreOperationalSettings = {
      ...current,
      ...parsed.data,
      adminSmsPhone:
        parsed.data.adminSmsPhone !== undefined
          ? toEnglishDigits(parsed.data.adminSmsPhone).trim()
          : current.adminSmsPhone,
    };
    const [existing] = await db.select().from(storeSettings).where(eq(storeSettings.key, 'default')).limit(1);
    if (existing) {
      await db
        .update(storeSettings)
        .set({ config: nextConfig, updatedByUserId: req.dbUser?.id ?? null, updatedAt: new Date() })
        .where(eq(storeSettings.id, existing.id));
    } else {
      await db
        .insert(storeSettings)
        .values({ key: 'default', config: nextConfig, updatedByUserId: req.dbUser?.id ?? null });
    }
    res.json({ config: nextConfig });
  } catch (error) {
    console.error('Update store settings error:', error);
    res.status(500).json({ error: 'Failed to save store settings' });
  }
});

// Admin Shipping Rules CRUD
const shippingRuleSchema = z.object({
  nameFa: z.string().trim().min(2).max(120),
  nameEn: z.string().trim().min(1).max(120).optional().default(''),
  methodCode: z.string().trim().min(2).max(40).default('pishtaz'),
  province: z.string().trim().max(80).optional().default(''),
  city: z.string().trim().max(80).optional().default(''),
  baseFeeIrr: z.number().int().min(0).max(50_000_000),
  perKgFeeIrr: z.number().int().min(0).max(50_000_000).default(0),
  freeThresholdIrr: z.number().int().min(0).max(500_000_000).default(0),
  estimatedDaysFa: z.string().trim().max(80).default('۲ تا ۴ روز کاری'),
  estimatedDaysEn: z.string().trim().max(80).default('2-4 business days'),
  isActive: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(999).default(10),
});

app.get('/api/admin/shipping-rules', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const rows = await getOrInitShippingRules();
    res.json(rows);
  } catch (error) {
    console.error('Admin shipping rules fetch error:', error);
    res.status(500).json({ error: 'Failed to load shipping rules' });
  }
});

app.post('/api/admin/shipping-rules', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = shippingRuleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid shipping rule' });
  try {
    const [created] = await db
      .insert(shippingRules)
      .values({ ...parsed.data, nameEn: parsed.data.nameEn || parsed.data.nameFa })
      .returning();
    res.json(created);
  } catch (error) {
    console.error('Create shipping rule error:', error);
    res.status(500).json({ error: 'Failed to create shipping rule' });
  }
});

app.patch('/api/admin/shipping-rules/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = shippingRuleSchema.partial().safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) return res.status(400).json({ error: 'Invalid shipping rule update' });
  try {
    const [updated] = await db.update(shippingRules).set(parsed.data).where(eq(shippingRules.id, id)).returning();
    if (!updated) return res.status(404).json({ error: 'Shipping rule not found' });
    res.json(updated);
  } catch (error) {
    console.error('Update shipping rule error:', error);
    res.status(500).json({ error: 'Failed to update shipping rule' });
  }
});

app.delete('/api/admin/shipping-rules/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid shipping rule ID' });
  try {
    await db.delete(shippingRules).where(eq(shippingRules.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete shipping rule error:', error);
    res.status(500).json({ error: 'Failed to delete shipping rule' });
  }
});

// Admin Postal Carrier Status / Submit / Sync
app.get('/api/admin/carriers/status', requireAdmin, async (_req: AuthRequest, res) => {
  res.json({ carriers: getCarrierStatuses() });
});

app.post('/api/admin/orders/:id/carrier/submit', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = z
    .object({
      provider: z.enum(['iran_post', 'tipax', 'manual']),
      manualTrackingCode: z.string().trim().max(64).optional(),
    })
    .safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) return res.status(400).json({ error: 'Invalid carrier request' });

  try {
    const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    const storefront = await getOrInitStorefrontConfig();
    const sender = extractStoredSenderInfo(storefront.filterConfig);

    const result = await submitShipmentToCarrier({
      provider: parsed.data.provider as CarrierProvider,
      orderNumber: order.orderNumber,
      senderName: sender.senderName || 'cafebioty',
      senderPhone: sender.senderPhone || '',
      senderAddress: sender.senderAddress || '',
      senderPostalCode: sender.senderPostalCode || '',
      recipientName: order.shippingDetails?.fullName || '',
      recipientPhone: order.shippingDetails?.phone || '',
      recipientProvince: order.province || order.shippingDetails?.province || '',
      recipientCity: order.shippingDetails?.city || '',
      recipientAddress: order.shippingDetails?.address || '',
      recipientPostalCode: order.shippingDetails?.postalCode || '',
      weightGrams: order.totalWeightGrams || 300,
      declaredValueIrr: order.totalIrr || 0,
      manualTrackingCode: parsed.data.manualTrackingCode,
    });

    if (result.ok && result.trackingCode) {
      const nextStatus =
        result.suggestedOrderStatus && canTransitionOrderStatus(order.status, result.suggestedOrderStatus)
          ? result.suggestedOrderStatus
          : order.status;
      const nextTimestamps = { ...(order.shippingDetails?.stageTimestamps || {}) };
      if (nextStatus !== order.status) nextTimestamps[nextStatus] = new Date().toISOString();

      await db
        .update(orders)
        .set({
          carrierProvider: result.provider,
          carrierTrackingCode: result.trackingCode,
          carrierStatus: result.carrierStatus,
          carrierLastSyncedAt: new Date(),
          status: nextStatus,
          shippingDetails: {
            ...order.shippingDetails,
            trackingCode: result.trackingCode,
            stageTimestamps: nextTimestamps,
          },
        })
        .where(eq(orders.id, order.id));

      if (nextStatus !== order.status) {
        await db.insert(orderStatusHistory).values({
          orderId: order.id,
          fromStatus: order.status,
          toStatus: nextStatus,
          changedByUserId: req.dbUser?.id ?? null,
          actorRole: 'admin',
          note: `ثبت مرسوله با کد رهگیری ${result.trackingCode} (${result.provider})`,
          smsTriggered: true,
        });
      }

      void enqueueCustomerOrderSms({
        orderId: order.id,
        orderNumber: order.orderNumber,
        phone: order.shippingDetails?.phone,
        eventType: 'tracking_code',
        trackingCode: result.trackingCode,
        dedupeSuffix: result.trackingCode,
      });
    }

    res.json(result);
  } catch (error) {
    console.error('Carrier submit error:', error);
    res.status(500).json({ error: 'Failed to submit shipment to carrier' });
  }
});

app.post('/api/admin/orders/:id/carrier/sync', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid order ID' });
  try {
    const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    const trackingCode = order.carrierTrackingCode || order.shippingDetails?.trackingCode || '';
    const provider = (['iran_post', 'tipax', 'manual'].includes(order.carrierProvider)
      ? order.carrierProvider
      : 'manual') as CarrierProvider;

    const result = await syncShipmentStatusFromCarrier({ provider, trackingCode });
    if (result.ok) {
      const nextStatus =
        result.mappedOrderStatus && canTransitionOrderStatus(order.status, result.mappedOrderStatus)
          ? result.mappedOrderStatus
          : order.status;
      const nextTimestamps = { ...(order.shippingDetails?.stageTimestamps || {}) };
      if (nextStatus !== order.status) nextTimestamps[nextStatus] = new Date().toISOString();

      await db
        .update(orders)
        .set({
          carrierStatus: result.carrierStatus,
          carrierLastSyncedAt: new Date(),
          status: nextStatus,
          shippingDetails: { ...order.shippingDetails, stageTimestamps: nextTimestamps },
        })
        .where(eq(orders.id, order.id));

      if (nextStatus !== order.status) {
        await db.insert(orderStatusHistory).values({
          orderId: order.id,
          fromStatus: order.status,
          toStatus: nextStatus,
          changedByUserId: req.dbUser?.id ?? null,
          actorRole: 'system',
          note: `همگام‌سازی خودکار وضعیت از ${provider}: ${result.carrierStatus}`,
          smsTriggered: true,
        });
        void enqueueCustomerOrderSms({
          orderId: order.id,
          orderNumber: order.orderNumber,
          phone: order.shippingDetails?.phone,
          eventType: 'status_change',
          status: nextStatus,
          trackingCode,
          dedupeSuffix: `${nextStatus}:sync`,
        });
      }
    }
    res.json(result);
  } catch (error) {
    console.error('Carrier sync error:', error);
    res.status(500).json({ error: 'Failed to sync shipment status' });
  }
});

// Admin Inventory Alerts & Ledger
app.get('/api/admin/inventory/alerts', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const allProds = await db.select().from(products).orderBy(asc(products.stock), asc(products.id));
    const active = allProds.filter((p) => p.status === 'active');
    const outOfStock = active.filter((p) => p.stock <= 0);
    const lowStock = active.filter((p) => p.stock > 0 && p.stock <= (p.lowStockThreshold ?? 5));
    const recentMovements = await db
      .select()
      .from(inventoryMovements)
      .orderBy(desc(inventoryMovements.createdAt))
      .limit(40);
    res.json({
      outOfStockCount: outOfStock.length,
      lowStockCount: lowStock.length,
      outOfStock,
      lowStock,
      recentMovements,
    });
  } catch (error) {
    console.error('Inventory alerts error:', error);
    res.status(500).json({ error: 'Failed to load inventory alerts' });
  }
});

app.get('/api/admin/inventory/movements', requireAdmin, async (req: AuthRequest, res) => {
  const productId = req.query.productId ? Number(req.query.productId) : null;
  try {
    const rows = productId && Number.isInteger(productId)
      ? await db
          .select()
          .from(inventoryMovements)
          .where(eq(inventoryMovements.productId, productId))
          .orderBy(desc(inventoryMovements.createdAt))
          .limit(100)
      : await db.select().from(inventoryMovements).orderBy(desc(inventoryMovements.createdAt)).limit(100);
    res.json(rows);
  } catch (error) {
    console.error('Inventory movements error:', error);
    res.status(500).json({ error: 'Failed to load inventory movements' });
  }
});

app.post('/api/admin/inventory/adjust', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      productId: z.number().int().positive(),
      delta: z.number().int().min(-10000).max(10000),
      reason: z.string().trim().min(2).max(240),
    })
    .safeParse(req.body);
  if (!parsed.success || parsed.data.delta === 0) {
    return res.status(400).json({ error: 'Invalid stock adjustment' });
  }
  try {
    const updated = await db.transaction(async (trx) => {
      const [prod] = await trx.select().from(products).where(eq(products.id, parsed.data.productId)).limit(1);
      if (!prod) return null;
      const nextStock = Math.max(0, prod.stock + parsed.data.delta);
      const nextVariants =
        prod.variants.length > 0
          ? prod.variants.map((v, i) => (i === 0 ? { ...v, stock: nextStock } : v))
          : prod.variants;
      const [row] = await trx
        .update(products)
        .set({ stock: nextStock, isAvailable: nextStock > 0, variants: nextVariants })
        .where(eq(products.id, prod.id))
        .returning();
      await trx.insert(inventoryMovements).values({
        productId: prod.id,
        orderId: null,
        movementType: 'manual_adjust',
        delta: nextStock - prod.stock,
        stockBefore: prod.stock,
        stockAfter: nextStock,
        reason: parsed.data.reason,
        actorUserId: req.dbUser?.id ?? null,
      });
      return row;
    });
    if (!updated) return res.status(404).json({ error: 'Product not found' });
    invalidateCatalogCaches();
    res.json(updated);
  } catch (error) {
    console.error('Inventory adjust error:', error);
    res.status(500).json({ error: 'Failed to adjust inventory' });
  }
});

// Admin Real Profit & Financial Reports + Best/Slow/Zero-Sale Analytics
app.get('/api/admin/analytics/profit', requireAdmin, async (req: AuthRequest, res) => {
  const rawPeriod = String(req.query.period || 'monthly');
  const period: ReportPeriod = ['daily', 'weekly', 'monthly', 'yearly'].includes(rawPeriod)
    ? (rawPeriod as ReportPeriod)
    : 'monthly';
  try {
    const [allOrders, allSnapshots] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(orderFinancialSnapshots),
    ]);
    const report = computeProfitReport({
      period,
      orders: allOrders,
      snapshots: allSnapshots,
    });
    res.json(report);
  } catch (error) {
    console.error('Profit analytics error:', error);
    res.status(500).json({ error: 'Failed to compute profit report' });
  }
});

const accountingEntrySchema = z.object({
  entryType: z.enum(['expense', 'income']),
  category: z.string().trim().min(1).max(60).default('other'),
  title: z.string().trim().min(1).max(160),
  amountIrr: z.number().int().positive().max(100_000_000_000),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(500).optional().default(''),
});

app.get('/api/admin/accounting/summary', requireAdmin, async (req: AuthRequest, res) => {
  const rawPeriod = String(req.query.period || 'monthly');
  const period: ReportPeriod = ['daily', 'weekly', 'monthly', 'yearly'].includes(rawPeriod)
    ? (rawPeriod as ReportPeriod)
    : 'monthly';
  const rawFrom = typeof req.query.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from)
    ? req.query.from
    : undefined;
  const rawTo = typeof req.query.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to)
    ? req.query.to
    : undefined;
  try {
    const [allOrders, allSnapshots, allEntries] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(orderFinancialSnapshots),
      db.select().from(accountingEntries).orderBy(desc(accountingEntries.entryDate), desc(accountingEntries.id)),
    ]);
    const summary = computeAccountingSummary({
      period,
      fromDate: rawFrom,
      toDate: rawTo,
      orders: allOrders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod,
        customerName: o.shippingDetails?.fullName || '',
        subtotalIrr: o.subtotalIrr,
        discountIrr: o.discountIrr,
        shippingFeeIrr: o.shippingFeeIrr,
        actualShippingCostIrr: o.actualShippingCostIrr,
        packagingCostIrr: o.packagingCostIrr,
        totalIrr: o.totalIrr,
        createdAt: o.createdAt,
      })),
      snapshots: allSnapshots,
      entries: allEntries.map((e) => ({
        id: e.id,
        entryType: e.entryType === 'income' ? 'income' : 'expense',
        category: e.category,
        title: e.title,
        amountIrr: e.amountIrr,
        entryDate: e.entryDate,
        notes: e.notes,
        createdAt: e.createdAt,
      })),
    });
    res.json(summary);
  } catch (error) {
    console.error('Accounting summary error:', error);
    res.status(500).json({ error: 'Failed to compute accounting summary' });
  }
});

app.post('/api/admin/accounting/entries', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = accountingEntrySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid accounting entry', details: parsed.error.flatten() });
  }
  try {
    const [created] = await db
      .insert(accountingEntries)
      .values({
        entryType: parsed.data.entryType,
        category: parsed.data.category,
        title: parsed.data.title,
        amountIrr: parsed.data.amountIrr,
        entryDate: parsed.data.entryDate,
        notes: parsed.data.notes || '',
        createdByUserId: req.dbUser?.id ?? null,
      })
      .returning();
    void maybeAutoSyncEntryToAccounting(created, req.dbUser?.id ?? null);
    res.status(201).json(created);
  } catch (error) {
    console.error('Accounting entry create error:', error);
    res.status(500).json({ error: 'Failed to create accounting entry' });
  }
});

app.delete('/api/admin/accounting/entries/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid entry id' });
  }
  try {
    const deleted = await db
      .delete(accountingEntries)
      .where(eq(accountingEntries.id, id))
      .returning({ id: accountingEntries.id });
    if (deleted.length === 0) {
      return res.status(404).json({ error: 'Accounting entry not found' });
    }
    res.json({ ok: true, id: deleted[0].id });
  } catch (error) {
    console.error('Accounting entry delete error:', error);
    res.status(500).json({ error: 'Failed to delete accounting entry' });
  }
});

// ---------------- External Accounting Integrations ----------------
const VALID_ACCOUNTING_PROVIDERS = new Set<AccountingProvider>([
  'hesabfa',
  'holoo',
  'sepidar',
  'bazarjoo',
  'webhook',
  'export_only',
]);

function normalizeAccountingIntegrationRow(
  row: typeof accountingIntegrationConfig.$inferSelect | undefined
): AccountingIntegrationSettings & {
  lastTestedAt: string | null;
  lastTestStatus: string | null;
  lastTestMessage: string | null;
  updatedAt: string | null;
} {
  if (!row) {
    return {
      ...DEFAULT_ACCOUNTING_INTEGRATION,
      lastTestedAt: null,
      lastTestStatus: null,
      lastTestMessage: null,
      updatedAt: null,
    };
  }
  const provider: AccountingProvider = VALID_ACCOUNTING_PROVIDERS.has(row.provider as AccountingProvider)
    ? (row.provider as AccountingProvider)
    : 'export_only';
  return {
    provider,
    enabled: Boolean(row.enabled),
    autoSyncOrders: Boolean(row.autoSyncOrders),
    autoSyncEntries: Boolean(row.autoSyncEntries),
    syncTriggerStatus: row.syncTriggerStatus === 'delivered' ? 'delivered' : 'confirmed',
    invoicePrefix: row.invoicePrefix || 'CB',
    currencyUnit: row.currencyUnit === 'rial' ? 'rial' : 'toman',
    taxPercent: Math.max(0, Math.min(25, Number(row.taxPercent) || 0)),
    defaultBankCode: row.defaultBankCode || '',
    defaultIncomeAccountCode: row.defaultIncomeAccountCode || '',
    defaultExpenseAccountCode: row.defaultExpenseAccountCode || '',
    lastTestedAt: row.lastTestedAt ? row.lastTestedAt.toISOString() : null,
    lastTestStatus: row.lastTestStatus || null,
    lastTestMessage: row.lastTestMessage || null,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

async function getOrInitAccountingIntegration() {
  const [row] = await db
    .select()
    .from(accountingIntegrationConfig)
    .where(eq(accountingIntegrationConfig.key, 'default'))
    .limit(1);
  return normalizeAccountingIntegrationRow(row);
}

async function syncSingleOrderToAccounting(
  orderRow: typeof orders.$inferSelect,
  settings: AccountingIntegrationSettings,
  syncedByUserId: number | null,
  force = false
) {
  if (!force) {
    const [already] = await db
      .select()
      .from(accountingSyncLogs)
      .where(
        and(
          eq(accountingSyncLogs.entityType, 'order'),
          eq(accountingSyncLogs.entityId, orderRow.id),
          eq(accountingSyncLogs.status, 'synced')
        )
      )
      .orderBy(desc(accountingSyncLogs.id))
      .limit(1);
    if (already) {
      return {
        ok: true,
        skipped: true,
        status: 'synced' as const,
        provider: settings.provider,
        externalDocId: already.externalDocId || undefined,
        messageFa: 'این سفارش قبلاً در سیستم حسابداری ثبت شده است.',
        messageEn: 'Order already synced to external accounting.',
      };
    }
  }

  const payload = buildOrderAccountingPayload({
    settings,
    order: {
      id: orderRow.id,
      orderNumber: orderRow.orderNumber,
      status: orderRow.status,
      paymentMethod: orderRow.paymentMethod,
      subtotalIrr: orderRow.subtotalIrr,
      discountIrr: orderRow.discountIrr,
      shippingFeeIrr: orderRow.shippingFeeIrr,
      totalIrr: orderRow.totalIrr,
      items: (orderRow.items || []).map((it) => ({
        productId: it.productId,
        nameFa: it.nameFa,
        nameEn: it.nameEn,
        quantity: it.quantity,
        unitPriceIrr: it.unitPriceIrr,
      })),
      shippingDetails: orderRow.shippingDetails,
      createdAt: orderRow.createdAt,
    },
  });

  const result = await pushOrderToExternalAccounting(settings.provider, payload);
  await db.insert(accountingSyncLogs).values({
    provider: settings.provider,
    entityType: 'order',
    entityId: orderRow.id,
    entityRef: payload.invoiceRef,
    externalDocId: result.externalDocId || null,
    status: result.status,
    httpStatus: result.httpStatus ?? null,
    message: result.messageFa,
    payloadSummary: {
      currency: payload.currency,
      grandTotal: payload.grandTotal,
      itemCount: payload.items.length,
    },
    syncedByUserId,
  });
  return { ...result, skipped: false };
}

async function syncSingleEntryToAccounting(
  entryRow: typeof accountingEntries.$inferSelect,
  settings: AccountingIntegrationSettings,
  syncedByUserId: number | null,
  force = false
) {
  if (!force) {
    const [already] = await db
      .select()
      .from(accountingSyncLogs)
      .where(
        and(
          eq(accountingSyncLogs.entityType, 'entry'),
          eq(accountingSyncLogs.entityId, entryRow.id),
          eq(accountingSyncLogs.status, 'synced')
        )
      )
      .orderBy(desc(accountingSyncLogs.id))
      .limit(1);
    if (already) {
      return {
        ok: true,
        skipped: true,
        status: 'synced' as const,
        provider: settings.provider,
        externalDocId: already.externalDocId || undefined,
        messageFa: 'این سند قبلاً در سیستم حسابداری ثبت شده است.',
        messageEn: 'Entry already synced.',
      };
    }
  }

  const payload = buildEntryAccountingPayload({
    settings,
    entry: {
      id: entryRow.id,
      entryType: entryRow.entryType,
      category: entryRow.category,
      title: entryRow.title,
      amountIrr: entryRow.amountIrr,
      entryDate: entryRow.entryDate,
      notes: entryRow.notes,
    },
  });
  const result = await pushEntryToExternalAccounting(settings.provider, payload);
  await db.insert(accountingSyncLogs).values({
    provider: settings.provider,
    entityType: 'entry',
    entityId: entryRow.id,
    entityRef: payload.entryRef,
    externalDocId: result.externalDocId || null,
    status: result.status,
    httpStatus: result.httpStatus ?? null,
    message: result.messageFa,
    payloadSummary: {
      entryType: payload.entryType,
      currency: payload.currency,
      amount: payload.amount,
    },
    syncedByUserId,
  });
  return { ...result, skipped: false };
}

async function maybeAutoSyncOrderToAccounting(orderId: number, triggerEvent: 'confirmed' | 'delivered') {
  try {
    const settings = await getOrInitAccountingIntegration();
    if (!settings.enabled || !settings.autoSyncOrders || settings.provider === 'export_only') return;
    if (settings.syncTriggerStatus !== triggerEvent) return;
    const [orderRow] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!orderRow) return;
    await syncSingleOrderToAccounting(orderRow, settings, null, false);
  } catch (err) {
    console.error('Auto accounting order sync error:', err);
  }
}

async function maybeAutoSyncEntryToAccounting(
  entryRow: typeof accountingEntries.$inferSelect,
  actorUserId: number | null
) {
  try {
    const settings = await getOrInitAccountingIntegration();
    if (!settings.enabled || !settings.autoSyncEntries || settings.provider === 'export_only') return;
    await syncSingleEntryToAccounting(entryRow, settings, actorUserId, false);
  } catch (err) {
    console.error('Auto accounting entry sync error:', err);
  }
}

const accountingIntegrationUpdateSchema = z.object({
  provider: z.enum(['hesabfa', 'holoo', 'sepidar', 'bazarjoo', 'webhook', 'export_only']),
  enabled: z.boolean(),
  autoSyncOrders: z.boolean(),
  autoSyncEntries: z.boolean(),
  syncTriggerStatus: z.enum(['confirmed', 'delivered']),
  invoicePrefix: z.string().trim().max(12).regex(/^[A-Za-z0-9_-]*$/),
  currencyUnit: z.enum(['toman', 'rial']),
  taxPercent: z.number().int().min(0).max(25),
  defaultBankCode: z.string().trim().max(60),
  defaultIncomeAccountCode: z.string().trim().max(60),
  defaultExpenseAccountCode: z.string().trim().max(60),
});

app.get('/api/admin/accounting/integration', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const [config, logs, allPaidOrders, syncedOrderLogs] = await Promise.all([
      getOrInitAccountingIntegration(),
      db.select().from(accountingSyncLogs).orderBy(desc(accountingSyncLogs.createdAt)).limit(50),
      db
        .select({ id: orders.id, status: orders.status })
        .from(orders)
        .where(and(eq(orders.paymentStatus, 'paid'), ne(orders.status, 'cancelled'), ne(orders.status, 'returned'))),
      db
        .select({ entityId: accountingSyncLogs.entityId })
        .from(accountingSyncLogs)
        .where(and(eq(accountingSyncLogs.entityType, 'order'), eq(accountingSyncLogs.status, 'synced'))),
    ]);
    const syncedSet = new Set(syncedOrderLogs.map((l) => l.entityId).filter((x): x is number => x != null));
    const eligibleOrders =
      config.syncTriggerStatus === 'delivered'
        ? allPaidOrders.filter((o) => o.status === 'delivered')
        : allPaidOrders;
    const pendingOrdersCount = eligibleOrders.filter((o) => !syncedSet.has(o.id)).length;
    const syncedCount = logs.filter((l) => l.status === 'synced' && l.entityType !== 'test').length;
    const failedCount = logs.filter((l) => l.status === 'failed' || l.status === 'requires_credentials').length;

    res.json({
      config,
      connectors: getAccountingConnectorStatuses(),
      stats: {
        pendingOrdersCount,
        syncedOrdersTotal: syncedSet.size,
        recentSyncedCount: syncedCount,
        recentFailedCount: failedCount,
      },
      logs,
    });
  } catch (error) {
    console.error('Get accounting integration error:', error);
    res.status(500).json({ error: 'Failed to load accounting integration settings' });
  }
});

app.put('/api/admin/accounting/integration', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = accountingIntegrationUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid integration settings', details: parsed.error.flatten() });
  }
  try {
    const data = parsed.data;
    const [existing] = await db
      .select()
      .from(accountingIntegrationConfig)
      .where(eq(accountingIntegrationConfig.key, 'default'))
      .limit(1);
    const values = {
      provider: data.provider,
      enabled: data.enabled,
      autoSyncOrders: data.autoSyncOrders,
      autoSyncEntries: data.autoSyncEntries,
      syncTriggerStatus: data.syncTriggerStatus,
      invoicePrefix: data.invoicePrefix || 'CB',
      currencyUnit: data.currencyUnit,
      taxPercent: data.taxPercent,
      defaultBankCode: data.defaultBankCode,
      defaultIncomeAccountCode: data.defaultIncomeAccountCode,
      defaultExpenseAccountCode: data.defaultExpenseAccountCode,
      updatedByUserId: req.dbUser?.id ?? null,
      updatedAt: new Date(),
    };
    const [saved] = existing
      ? await db
          .update(accountingIntegrationConfig)
          .set(values)
          .where(eq(accountingIntegrationConfig.id, existing.id))
          .returning()
      : await db
          .insert(accountingIntegrationConfig)
          .values({ key: 'default', ...values })
          .returning();
    res.json({
      config: normalizeAccountingIntegrationRow(saved),
      connectors: getAccountingConnectorStatuses(),
    });
  } catch (error) {
    console.error('Save accounting integration error:', error);
    res.status(500).json({ error: 'Failed to save accounting integration settings' });
  }
});

app.post('/api/admin/accounting/integration/test', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const config = await getOrInitAccountingIntegration();
    const rawProvider = typeof req.body?.provider === 'string' ? req.body.provider : config.provider;
    const provider: AccountingProvider = VALID_ACCOUNTING_PROVIDERS.has(rawProvider as AccountingProvider)
      ? (rawProvider as AccountingProvider)
      : config.provider;
    const result = await testAccountingConnection(provider);
    await db.insert(accountingSyncLogs).values({
      provider,
      entityType: 'test',
      entityId: null,
      entityRef: 'CONNECTION-TEST',
      externalDocId: result.externalDocId || null,
      status: result.status,
      httpStatus: result.httpStatus ?? null,
      message: result.messageFa,
      syncedByUserId: req.dbUser?.id ?? null,
    });
    const [existing] = await db
      .select()
      .from(accountingIntegrationConfig)
      .where(eq(accountingIntegrationConfig.key, 'default'))
      .limit(1);
    if (existing) {
      await db
        .update(accountingIntegrationConfig)
        .set({
          lastTestedAt: new Date(),
          lastTestStatus: result.status,
          lastTestMessage: result.messageFa,
        })
        .where(eq(accountingIntegrationConfig.id, existing.id));
    }
    res.json(result);
  } catch (error) {
    console.error('Test accounting connection error:', error);
    res.status(500).json({ error: 'Failed to test accounting connection' });
  }
});

app.post('/api/admin/accounting/integration/sync-order/:orderId', requireAdmin, async (req: AuthRequest, res) => {
  const orderId = Number(req.params.orderId);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: 'Invalid order id' });
  }
  try {
    const [orderRow] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!orderRow) return res.status(404).json({ error: 'Order not found' });
    const config = await getOrInitAccountingIntegration();
    const force = Boolean(req.body?.force);
    const result = await syncSingleOrderToAccounting(orderRow, config, req.dbUser?.id ?? null, force);
    res.json(result);
  } catch (error) {
    console.error('Sync order accounting error:', error);
    res.status(500).json({ error: 'Failed to sync order to external accounting' });
  }
});

app.post('/api/admin/accounting/integration/sync-pending', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const config = await getOrInitAccountingIntegration();
    if (config.provider === 'export_only') {
      return res.json({
        ok: false,
        status: 'requires_credentials',
        attempted: 0,
        synced: 0,
        failed: 0,
        messageFa: 'برای همگام‌سازی خودکار، ابتدا یک سرویس خارجی (حسابفا، هلو، سپیدار، بازارجو یا وب‌هوک) انتخاب کنید.',
      });
    }
    const [paidOrders, syncedLogs] = await Promise.all([
      db
        .select()
        .from(orders)
        .where(and(eq(orders.paymentStatus, 'paid'), ne(orders.status, 'cancelled'), ne(orders.status, 'returned')))
        .orderBy(desc(orders.createdAt))
        .limit(60),
      db
        .select({ entityId: accountingSyncLogs.entityId })
        .from(accountingSyncLogs)
        .where(and(eq(accountingSyncLogs.entityType, 'order'), eq(accountingSyncLogs.status, 'synced'))),
    ]);
    const syncedSet = new Set(syncedLogs.map((l) => l.entityId).filter((x): x is number => x != null));
    const eligible = paidOrders
      .filter((o) => !syncedSet.has(o.id))
      .filter((o) => (config.syncTriggerStatus === 'delivered' ? o.status === 'delivered' : true))
      .slice(0, 25);

    let synced = 0;
    let failed = 0;
    let requiresCredentials = false;
    for (const o of eligible) {
      const r = await syncSingleOrderToAccounting(o, config, req.dbUser?.id ?? null, false);
      if (r.ok && r.status === 'synced') synced += 1;
      else if (r.status === 'requires_credentials') {
        requiresCredentials = true;
        failed += 1;
        break; // Stop immediately if server credentials are missing
      } else {
        failed += 1;
      }
    }
    res.json({
      ok: failed === 0 && !requiresCredentials,
      status: requiresCredentials ? 'requires_credentials' : failed > 0 ? 'partial' : 'synced',
      attempted: eligible.length,
      synced,
      failed,
      messageFa: requiresCredentials
        ? 'کلیدهای API سرویس حسابداری انتخاب‌شده روی سرور تنظیم نشده‌اند.'
        : eligible.length === 0
        ? 'سفارش در انتظار همگام‌سازی وجود ندارد.'
        : `نتیجه همگام‌سازی: ${synced} موفق، ${failed} ناموفق.`,
    });
  } catch (error) {
    console.error('Batch accounting sync error:', error);
    res.status(500).json({ error: 'Failed to sync pending orders' });
  }
});

app.post('/api/admin/accounting/integration/sync-entry/:entryId', requireAdmin, async (req: AuthRequest, res) => {
  const entryId = Number(req.params.entryId);
  if (!Number.isInteger(entryId) || entryId <= 0) {
    return res.status(400).json({ error: 'Invalid entry id' });
  }
  try {
    const [entryRow] = await db
      .select()
      .from(accountingEntries)
      .where(eq(accountingEntries.id, entryId))
      .limit(1);
    if (!entryRow) return res.status(404).json({ error: 'Accounting entry not found' });
    const config = await getOrInitAccountingIntegration();
    const result = await syncSingleEntryToAccounting(
      entryRow,
      config,
      req.dbUser?.id ?? null,
      Boolean(req.body?.force)
    );
    res.json(result);
  } catch (error) {
    console.error('Sync entry accounting error:', error);
    res.status(500).json({ error: 'Failed to sync entry to external accounting' });
  }
});

app.get('/api/admin/accounting/integration/export-json', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const [config, allPaidOrders, allEntries] = await Promise.all([
      getOrInitAccountingIntegration(),
      db
        .select()
        .from(orders)
        .where(and(eq(orders.paymentStatus, 'paid'), ne(orders.status, 'cancelled'), ne(orders.status, 'returned')))
        .orderBy(desc(orders.createdAt)),
      db.select().from(accountingEntries).orderBy(desc(accountingEntries.entryDate)),
    ]);

    const invoices = allPaidOrders.map((o) =>
      buildOrderAccountingPayload({
        settings: config,
        order: {
          id: o.id,
          orderNumber: o.orderNumber,
          status: o.status,
          paymentMethod: o.paymentMethod,
          subtotalIrr: o.subtotalIrr,
          discountIrr: o.discountIrr,
          shippingFeeIrr: o.shippingFeeIrr,
          totalIrr: o.totalIrr,
          items: (o.items || []).map((it) => ({
            productId: it.productId,
            nameFa: it.nameFa,
            nameEn: it.nameEn,
            quantity: it.quantity,
            unitPriceIrr: it.unitPriceIrr,
          })),
          shippingDetails: o.shippingDetails,
          createdAt: o.createdAt,
        },
      })
    );
    const journalEntries = allEntries.map((e) =>
      buildEntryAccountingPayload({
        settings: config,
        entry: {
          id: e.id,
          entryType: e.entryType,
          category: e.category,
          title: e.title,
          amountIrr: e.amountIrr,
          entryDate: e.entryDate,
          notes: e.notes,
        },
      })
    );

    const filename = `cafebioty-accounting-bundle-${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(
      JSON.stringify(
        {
          schemaVersion: '1.0',
          source: 'cafebioty',
          exportedAt: new Date().toISOString(),
          currency: config.currencyUnit === 'rial' ? 'IRR' : 'IRT',
          taxPercent: config.taxPercent,
          invoicePrefix: config.invoicePrefix,
          invoices,
          journalEntries,
        },
        null,
        2
      )
    );
  } catch (error) {
    console.error('Export accounting JSON error:', error);
    res.status(500).json({ error: 'Failed to export accounting bundle' });
  }
});

app.get('/api/admin/analytics/products', requireAdmin, async (req: AuthRequest, res) => {
  const rawPeriod = String(req.query.period || 'monthly');
  const period: ReportPeriod = ['daily', 'weekly', 'monthly', 'yearly'].includes(rawPeriod)
    ? (rawPeriod as ReportPeriod)
    : 'monthly';
  try {
    const [catalog, allOrders, allSnapshots] = await Promise.all([
      db
        .select({
          id: products.id,
          nameFa: products.nameFa,
          nameEn: products.nameEn,
          category: products.category,
          stock: products.stock,
          status: products.status,
        })
        .from(products),
      db.select().from(orders),
      db.select().from(orderFinancialSnapshots),
    ]);
    res.json(
      computeProductSalesAnalytics({
        period,
        catalog,
        orders: allOrders,
        snapshots: allSnapshots,
      })
    );
  } catch (error) {
    console.error('Product analytics error:', error);
    res.status(500).json({ error: 'Failed to compute product sales analytics' });
  }
});

// Admin SMS Delivery Logs & Retry
app.get('/api/admin/sms-logs', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const rows = await db.select().from(smsDeliveryLogs).orderBy(desc(smsDeliveryLogs.createdAt)).limit(80);
    res.json({ logs: rows, smsConfigured: isKavenegarConfigured() });
  } catch (error) {
    console.error('SMS logs fetch error:', error);
    res.status(500).json({ error: 'Failed to load SMS delivery logs' });
  }
});

app.post('/api/admin/sms-logs/:id/retry', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid SMS log ID' });
  try {
    await db
      .update(smsDeliveryLogs)
      .set({ status: 'pending', nextRetryAt: null })
      .where(eq(smsDeliveryLogs.id, id));
    const outcome = await attemptSendSmsLog(id);
    const [updated] = await db.select().from(smsDeliveryLogs).where(eq(smsDeliveryLogs.id, id)).limit(1);
    res.json({ outcome, log: updated });
  } catch (error) {
    console.error('SMS retry error:', error);
    res.status(500).json({ error: 'Failed to retry SMS' });
  }
});

// Customer Smart Refill Tracker CRUD
app.get('/api/refill', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const rows = await db
      .select({ tracker: refillTrackers, product: products })
      .from(refillTrackers)
      .innerJoin(products, eq(refillTrackers.productId, products.id))
      .where(and(eq(refillTrackers.userId, userId), eq(refillTrackers.isActive, true)))
      .orderBy(desc(refillTrackers.updatedAt));

    const enriched = rows.map(({ tracker, product }) => {
      const estimate = calculateSmartRefill({
        volumeMl: tracker.volumeMl || product.volumeMl || 50,
        firstUsedDate: tracker.firstUsedDate,
        usesPerDay: tracker.usesPerDay,
        doseMlPerUse: Number(tracker.doseMlPerUse) || 1,
        notifyBeforeDays: tracker.notifyBeforeDays,
      });
      return {
        ...tracker,
        product: {
          id: product.id,
          nameFa: product.nameFa,
          nameEn: product.nameEn,
          imageUrl: product.imageUrl,
          priceIrr: product.priceIrr,
          stock: product.stock,
          isAvailable: product.isAvailable,
          volumeMl: product.volumeMl,
        },
        estimate,
      };
    });
    res.json(enriched);
  } catch (error) {
    console.error('Refill list error:', error);
    res.status(500).json({ error: 'Failed to load refill trackers' });
  }
});

app.post('/api/refill', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      productId: z.number().int().positive(),
      volumeMl: z.number().int().min(1).max(5000).optional(),
      firstUsedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      usesPerDay: z.number().int().min(1).max(10).default(1),
      doseMlPerUse: z.number().min(0.05).max(100).default(1),
      notifyBeforeDays: z.number().int().min(1).max(60).default(7),
      notes: z.string().max(300).optional().default(''),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'اطلاعات پیگیری اتمام محصول معتبر نیست.' });
  try {
    const userId = req.dbUser!.id;
    const [prod] = await db.select().from(products).where(eq(products.id, parsed.data.productId)).limit(1);
    if (!prod) return res.status(404).json({ error: 'Product not found' });

    const vol = parsed.data.volumeMl || prod.volumeMl || 50;
    const [existing] = await db
      .select()
      .from(refillTrackers)
      .where(and(eq(refillTrackers.userId, userId), eq(refillTrackers.productId, prod.id)))
      .limit(1);

    let row;
    if (existing) {
      [row] = await db
        .update(refillTrackers)
        .set({
          volumeMl: vol,
          firstUsedDate: parsed.data.firstUsedDate,
          usesPerDay: parsed.data.usesPerDay,
          doseMlPerUse: String(parsed.data.doseMlPerUse),
          notifyBeforeDays: parsed.data.notifyBeforeDays,
          notes: parsed.data.notes,
          isActive: true,
          updatedAt: new Date(),
        })
        .where(eq(refillTrackers.id, existing.id))
        .returning();
    } else {
      [row] = await db
        .insert(refillTrackers)
        .values({
          userId,
          productId: prod.id,
          volumeMl: vol,
          firstUsedDate: parsed.data.firstUsedDate,
          usesPerDay: parsed.data.usesPerDay,
          doseMlPerUse: String(parsed.data.doseMlPerUse),
          notifyBeforeDays: parsed.data.notifyBeforeDays,
          notes: parsed.data.notes,
          isActive: true,
        })
        .returning();
    }

    const estimate = calculateSmartRefill({
      volumeMl: row.volumeMl,
      firstUsedDate: row.firstUsedDate,
      usesPerDay: row.usesPerDay,
      doseMlPerUse: Number(row.doseMlPerUse) || 1,
      notifyBeforeDays: row.notifyBeforeDays,
    });
    res.json({ ...row, estimate });
  } catch (error) {
    console.error('Refill save error:', error);
    res.status(500).json({ error: 'Failed to save refill tracker' });
  }
});

app.patch('/api/refill/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = z
    .object({
      volumeMl: z.number().int().min(1).max(5000).optional(),
      firstUsedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      usesPerDay: z.number().int().min(1).max(10).optional(),
      doseMlPerUse: z.number().min(0.05).max(100).optional(),
      notifyBeforeDays: z.number().int().min(1).max(60).optional(),
      notes: z.string().max(300).optional(),
      isActive: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) return res.status(400).json({ error: 'Invalid refill update' });
  try {
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.volumeMl !== undefined) patch.volumeMl = parsed.data.volumeMl;
    if (parsed.data.firstUsedDate !== undefined) patch.firstUsedDate = parsed.data.firstUsedDate;
    if (parsed.data.usesPerDay !== undefined) patch.usesPerDay = parsed.data.usesPerDay;
    if (parsed.data.doseMlPerUse !== undefined) patch.doseMlPerUse = String(parsed.data.doseMlPerUse);
    if (parsed.data.notifyBeforeDays !== undefined) patch.notifyBeforeDays = parsed.data.notifyBeforeDays;
    if (parsed.data.notes !== undefined) patch.notes = parsed.data.notes;
    if (parsed.data.isActive !== undefined) patch.isActive = parsed.data.isActive;

    const [updated] = await db
      .update(refillTrackers)
      .set(patch)
      .where(and(eq(refillTrackers.id, id), eq(refillTrackers.userId, req.dbUser!.id)))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Refill tracker not found' });
    const estimate = calculateSmartRefill({
      volumeMl: updated.volumeMl,
      firstUsedDate: updated.firstUsedDate,
      usesPerDay: updated.usesPerDay,
      doseMlPerUse: Number(updated.doseMlPerUse) || 1,
      notifyBeforeDays: updated.notifyBeforeDays,
    });
    res.json({ ...updated, estimate });
  } catch (error) {
    console.error('Refill update error:', error);
    res.status(500).json({ error: 'Failed to update refill tracker' });
  }
});

app.delete('/api/refill/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid refill ID' });
  try {
    await db
      .delete(refillTrackers)
      .where(and(eq(refillTrackers.id, id), eq(refillTrackers.userId, req.dbUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Refill delete error:', error);
    res.status(500).json({ error: 'Failed to delete refill tracker' });
  }
});

// Deterministic Routine Optimizer (extends scienceEngine safety rules)
app.post('/api/routines/optimize', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      currentProductIds: z.array(z.number().int().positive()).max(30).optional().default([]),
      ownedProductIds: z.array(z.number().int().positive()).max(30).optional().default([]),
      satisfaction: z.number().int().min(1).max(5).default(3),
      dryness: z.boolean().default(false),
      oiliness: z.boolean().default(false),
      redness: z.boolean().default(false),
      sensitivity: z.boolean().default(false),
      irritation: z.boolean().default(false),
      severeReaction: z.boolean().default(false),
      weeksOnRoutine: z.number().int().min(0).max(520).default(2),
      notes: z.string().max(600).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'اطلاعات بهینه‌سازی روتین نامعتبر است.' });
  try {
    const userId = req.dbUser!.id;
    const [[profileRow], catalogRows, userOrders, activeRoutines] = await Promise.all([
      db.select().from(skinProfiles).where(eq(skinProfiles.userId, userId)).limit(1),
      db.select().from(products),
      db
        .select({ items: orders.items, paymentStatus: orders.paymentStatus })
        .from(orders)
        .where(and(eq(orders.userId, userId), eq(orders.paymentStatus, 'paid'))),
      db
        .select({ id: routines.id })
        .from(routines)
        .where(and(eq(routines.userId, userId), eq(routines.isActive, true)))
        .limit(1),
    ]);

    let routineProdIds: number[] = [];
    if (activeRoutines[0]?.id) {
      const steps = await db
        .select({ productId: routineSteps.productId })
        .from(routineSteps)
        .where(eq(routineSteps.routineId, activeRoutines[0].id));
      routineProdIds = steps.map((s) => s.productId);
    }
    const purchasedIds = userOrders.flatMap((o) => (o.items || []).map((it) => it.productId));

    const result = optimizeRoutineDeterministically(
      {
        profile: profileRow || null,
        currentProductIds:
          parsed.data.currentProductIds.length > 0 ? parsed.data.currentProductIds : routineProdIds,
        ownedProductIds: [...new Set([...parsed.data.ownedProductIds, ...purchasedIds])],
        satisfaction: parsed.data.satisfaction,
        dryness: parsed.data.dryness,
        oiliness: parsed.data.oiliness,
        redness: parsed.data.redness,
        sensitivity: parsed.data.sensitivity,
        irritation: parsed.data.irritation,
        severeReaction: parsed.data.severeReaction,
        weeksOnRoutine: parsed.data.weeksOnRoutine,
        notes: parsed.data.notes,
      },
      catalogRows
    );
    res.json(result);
  } catch (error) {
    console.error('Routine optimize error:', error);
    res.status(500).json({ error: 'Failed to optimize routine' });
  }
});

// Smart Product Finder (strictly in-stock active DB products)
app.post('/api/products/smart-find', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      skinType: z.string().max(40).optional(),
      concerns: z.array(z.string().max(60)).max(20).optional(),
      goals: z.array(z.string().max(60)).max(20).optional(),
      budgetMaxIrr: z.number().min(0).max(500_000_000).optional(),
      allergies: z.array(z.string().max(80)).max(20).optional(),
      desiredIngredients: z.array(z.string().max(80)).max(20).optional(),
      avoidedIngredients: z.array(z.string().max(80)).max(20).optional(),
      preferredCategories: z.array(z.string().max(60)).max(15).optional(),
      currentProductIds: z.array(z.number().int().positive()).max(30).optional(),
      isPregnant: z.boolean().optional(),
      isBreastfeeding: z.boolean().optional(),
      sensitivityLevel: z.string().max(30).optional(),
      limit: z.number().int().min(1).max(20).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'اطلاعات فیلتر محصول‌یاب نامعتبر است.' });
  try {
    const catalogRows = await db.select().from(products);
    const result = findSmartProducts(parsed.data, catalogRows);
    res.json(result);
  } catch (error) {
    console.error('Smart product finder error:', error);
    res.status(500).json({ error: 'Failed to find matching products' });
  }
});

// JSON 404 for unknown /api routes so frontend errors never receive HTML pages
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

async function runMaintenanceCleanup() {
  try {
    const now = new Date();
    for (const map of [aiRateWindow, paymentRateWindow, otpRateWindow, adminLoginRateWindow]) {
      for (const [k, v] of map.entries()) {
        if (v.resetAt < Date.now()) map.delete(k);
      }
    }
    await db.delete(assessments).where(lt(assessments.expiresAt, now));
    await db.delete(otpCodes).where(lt(otpCodes.expiresAt, new Date(now.getTime() - 24 * 60 * 60_000)));
    await retryDueSmsLogs(20);
  } catch (err) {
    console.warn('Scheduled maintenance cleanup notice:', err instanceof Error ? err.message : err);
  }
}

// Vite / Static Entrypoint
async function startServer() {
  const PORT = 3000;
  const httpServer = http.createServer(app);
  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(APP_ROOT, 'dist');
    const staticGzipCache = new Map<string, { br?: Buffer; gzip?: Buffer; contentType: string; mtimeMs: number }>();
    const compressibleMimeMap: Record<string, string> = {
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.html': 'text/html; charset=utf-8',
      '.svg': 'image/svg+xml; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.webmanifest': 'application/manifest+json; charset=utf-8',
    };

    // High-speed compressed static middleware for prebuilt dist/ on Node / cPanel / Cloud Run hosts
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      const urlPath = req.path;
      const ext = path.extname(urlPath).toLowerCase();
      const contentType = compressibleMimeMap[ext];
      if (!contentType) return next();
      const accept = String(req.headers['accept-encoding'] || '').toLowerCase();
      const useBr = accept.includes('br');
      const useGzip = accept.includes('gzip');
      if (!useBr && !useGzip) return next();

      const safeRel = urlPath.replace(/^\/+/, '');
      const absPath = path.resolve(distPath, safeRel);
      if (!absPath.startsWith(distPath + path.sep) || !fs.existsSync(absPath)) {
        return next();
      }
      try {
        const stat = fs.statSync(absPath);
        if (!stat.isFile() || stat.size < 512 || stat.size > 4 * 1024 * 1024) return next();
        let entry = staticGzipCache.get(absPath);
        if (!entry || entry.mtimeMs !== stat.mtimeMs) {
          const raw = fs.readFileSync(absPath);
          entry = {
            br: zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }),
            gzip: zlib.gzipSync(raw, { level: 6 }),
            contentType,
            mtimeMs: stat.mtimeMs,
          };
          if (staticGzipCache.size >= 150) {
            const oldestKey = staticGzipCache.keys().next().value;
            if (oldestKey !== undefined) staticGzipCache.delete(oldestKey);
          }
          staticGzipCache.set(absPath, entry);
        }
        const isImmutable = urlPath.startsWith('/assets/');
        const isManifestOrSw = urlPath === '/sw.js' || urlPath === '/manifest.webmanifest' || urlPath === '/index.html';
        res.setHeader('Content-Type', entry.contentType);
        res.setHeader(
          'Cache-Control',
          isImmutable
            ? 'public, max-age=31536000, immutable'
            : isManifestOrSw
            ? 'no-cache, must-revalidate'
            : 'public, max-age=300, stale-while-revalidate=600'
        );
        res.vary('Accept-Encoding');
        res.setHeader('Content-Encoding', useBr ? 'br' : 'gzip');
        return res.send(useBr ? entry.br : entry.gzip);
      } catch {
        return next();
      }
    });

    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '365d',
        immutable: true,
        fallthrough: true,
      })
    );
    app.use(
      '/src/assets',
      express.static(path.join(distPath, 'src', 'assets'), {
        maxAge: '365d',
        immutable: true,
        fallthrough: true,
      })
    );
    app.use(
      '/static-data',
      express.static(path.join(distPath, 'static-data'), {
        maxAge: '5m',
        fallthrough: true,
      })
    );
    app.use(
      express.static(distPath, {
        maxAge: '1d',
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'index.html' || base === 'sw.js' || base === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const maintenanceTimer = setInterval(() => {
    void runMaintenanceCleanup();
  }, 30 * 60_000);
  maintenanceTimer.unref?.();

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; shutting down cafebioty server gracefully...`);
    clearInterval(maintenanceTimer);
    httpServer.close(() => {
      createPool()
        .end()
        .catch(() => {})
        .finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 8000).unref?.();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`cafebioty server listening on http://0.0.0.0:${PORT}`);
    void ensureDatabaseSeeded()
      .then(() => runMaintenanceCleanup())
      .catch((err) => console.warn('Initial warmup notice:', err instanceof Error ? err.message : err));
  });
}

const isServerlessRuntime =
  process.env.VERCEL === '1' ||
  Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME) ||
  process.env.SERVERLESS_IMPORT === 'true';

if (!isServerlessRuntime) {
  void startServer();
}

export { app, ensureDatabaseSeeded, startServer };
