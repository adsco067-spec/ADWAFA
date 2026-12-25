import express, { type Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import {
  createInitialSlots,
  getDb,
  isServerlessRuntime,
  makeId,
  saveDb,
  type AdwafaDatabase,
  type StoredAdwafaUser,
} from './adwafaStore.ts';
import { formatSupabaseDbError, getServerSupabaseClient } from './supabaseServer.ts';
import {
  checkSupabaseStorageObjectExists,
  createSignedUploadUrlForSupabase,
  deleteFromSupabaseStorageByUrl,
  ensurePublicMediaBucket,
  resolveCanonicalContentType,
  uploadToSupabaseStorage,
} from './supabaseStorage.ts';
import {
  deleteCampaignInSupabase,
  deleteMediaAssetInSupabase,
  ensureUserInSupabase,
  getCampaignByIdFromSupabase,
  getMediaAssetByIdFromSupabase,
  insertMediaAssetInSupabase,
  listBannerSlotsFromSupabase,
  listCampaignsFromSupabase,
  listMediaAssetsFromSupabase,
  listUsersFromSupabase,
  loadSiteBundleFromSupabase,
  saveSiteBundleToSupabase,
  updateUserPasswordInSupabase,
  upsertBannerSlotInSupabase,
  upsertCampaignInSupabase,
} from './supabaseMediaSync.ts';
import {
  deleteInquiryInSupabase,
  deleteServiceRequestInSupabase,
  getNextInvoiceCounterFromSupabase,
  getPaymentByIdFromSupabase,
  getPaymentByRazorpayOrderIdFromSupabase,
  insertActivityLogInSupabase,
  insertPaymentInSupabase,
  insertTrackingEventInSupabase,
  listActivityLogsFromSupabase,
  listInquiriesFromSupabase,
  listInvoicesFromSupabase,
  listPaymentsFromSupabase,
  listTrackingEventsFromSupabase,
  loadPricingFromSupabase,
  loadUpiConfigFromSupabase,
  mapServiceRequestRow,
  markPaymentPaidAtomicallyInSupabase,
  savePricingToSupabase,
  saveUpiConfigToSupabase,
  updateInquiryInSupabase,
  updateInvoiceStatusByPaymentIdInSupabase,
  updatePaymentStatusInSupabase,
  upsertInvoiceInSupabase,
  withKeyLock,
} from './supabaseDataSync.ts';
import {
  corsAllowlistMiddleware,
  createRateLimiter,
  escapeCsvCell,
  getTrustedClientIp,
  securityHeadersMiddleware,
  verifyMediaMagicBytes,
} from './security.ts';
import {
  hashPassword,
  requireAdmin,
  requireAuth,
  revokeSessionToken,
  safeCompareStrings,
  signSessionToken,
  verifyPassword,
  type AuthedRequest,
} from './auth.ts';
import {
  createRazorpayOrder,
  getAdwafaIntegrationStatus,
  verifyRazorpaySignature,
  verifyRazorpayWebhookSignature,
} from './adwafaIntegrations.ts';
import { evaluateTrackingEvent } from './adwafaBotFilter.ts';
import type {
  AdFormat,
  Campaign,
  CampaignStatus,
  ContactInquiry,
  InvoiceRecord,
  MediaAsset,
  OwnerVideoAd,
  PaymentRecord,
  PricingModel,
  ServiceRequest,
  UserAccount,
} from '../src/types/adwafa.ts';

const UPLOADS_DIR = path.resolve(process.cwd(), 'server', 'uploads');
if (!isServerlessRuntime() && !fs.existsSync(UPLOADS_DIR)) {
  try {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  } catch {
    // Read-only filesystem fallback
  }
}

const IMAGE_MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const VIDEO_MIME_EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/x-mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-m4v': 'm4v',
  'video/ogg': 'ogv',
  'video/x-matroska': 'mkv',
};

const EXT_MEDIA_TYPE: Record<string, { ext: string; mediaType: 'image' | 'video' }> = {
  png: { ext: 'png', mediaType: 'image' },
  jpg: { ext: 'jpg', mediaType: 'image' },
  jpeg: { ext: 'jpg', mediaType: 'image' },
  webp: { ext: 'webp', mediaType: 'image' },
  gif: { ext: 'gif', mediaType: 'image' },
  mp4: { ext: 'mp4', mediaType: 'video' },
  m4v: { ext: 'm4v', mediaType: 'video' },
  webm: { ext: 'webm', mediaType: 'video' },
  mov: { ext: 'mov', mediaType: 'video' },
  ogv: { ext: 'ogv', mediaType: 'video' },
  mkv: { ext: 'mkv', mediaType: 'video' },
};

const VIDEO_EXT_PATTERN = /\.(mp4|m4v|webm|mov|ogv|mkv)(\?|$)/i;

function resolveUploadType(rawMime: string, fileName: string): { ext: string; mediaType: 'image' | 'video' } | null {
  const mime = String(rawMime || '').split(';')[0].trim().toLowerCase();
  if (IMAGE_MIME_EXT[mime]) return { ext: IMAGE_MIME_EXT[mime], mediaType: 'image' };
  if (VIDEO_MIME_EXT[mime]) return { ext: VIDEO_MIME_EXT[mime], mediaType: 'video' };
  const extMatch = /\.([a-z0-9]+)$/i.exec(String(fileName || '').trim());
  if (extMatch) {
    const mapped = EXT_MEDIA_TYPE[extMatch[1].toLowerCase()];
    if (mapped) return mapped;
  }
  return null;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_VIDEO_AD_SLOTS = 3; // Up to 3 advertisers can run large video ads at a time

function calcDaysLeft(endDate?: string | null): number | null {
  if (!endDate) return null;
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
  const endMs = new Date(`${endDate.slice(0, 10)}T00:00:00`).getTime();
  if (Number.isNaN(endMs)) return null;
  return Math.max(0, Math.ceil((endMs - todayMs) / 86_400_000));
}

function sanitizeUser(u: StoredAdwafaUser): UserAccount {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    companyName: u.companyName,
    phone: u.phone,
    role: u.role,
    createdAt: u.createdAt,
  };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function isSafeCtaLink(raw: string): boolean {
  const val = raw.trim();
  if (!val) return true;
  if (val.startsWith('/') && !val.startsWith('//')) return true;
  return isValidHttpUrl(val);
}

function isSafeMediaUrl(raw: string): boolean {
  const val = raw.trim();
  if (!val) return false;
  if (val.startsWith('/src/assets/') || val.startsWith('/assets/') || val.startsWith('/uploads/')) return true;
  return isValidHttpUrl(val);
}

function logActivity(actorEmail: string, actorRole: string, action: string, details: string): void {
  const db = getDb();
  const entry = {
    id: makeId('log'),
    actorEmail,
    actorRole,
    action,
    details,
    createdAt: new Date().toISOString(),
  };
  db.activityLogs.unshift(entry);
  if (db.activityLogs.length > 400) {
    db.activityLogs = db.activityLogs.slice(0, 400);
  }
  const sb = getServerSupabaseClient();
  if (sb.configured && sb.client) {
    void insertActivityLogInSupabase(entry).then((res) => {
      if (!res.ok) console.error('activity_logs sync error:', res.error);
    });
  }
}

async function recordActivity(actorEmail: string, actorRole: string, action: string, details: string): Promise<void> {
  const db = getDb();
  const entry = {
    id: makeId('log'),
    actorEmail,
    actorRole,
    action,
    details,
    createdAt: new Date().toISOString(),
  };
  db.activityLogs.unshift(entry);
  if (db.activityLogs.length > 400) {
    db.activityLogs = db.activityLogs.slice(0, 400);
  }
  const sb = getServerSupabaseClient();
  if (sb.configured && sb.client) {
    const res = await insertActivityLogInSupabase(entry);
    if (!res.ok) console.error('activity_logs sync error:', res.error);
  }
}

function sendCsv(res: Response, filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
}

// Short-lived cache for GET /api/public/site-data (invalidated on admin/campaign writes)
const PUBLIC_SITE_DATA_TTL_MS = 20_000;
let publicSiteDataCache: { payload: Record<string, unknown>; expiresAt: number } | null = null;
function invalidatePublicSiteDataCache(): void {
  publicSiteDataCache = null;
}

// Processed Razorpay webhook event IDs (bounded memory deduplication)
const processedWebhookEvents = new Set<string>();
function markWebhookEventProcessed(eventId: string): boolean {
  if (!eventId) return true;
  if (processedWebhookEvents.has(eventId)) return false;
  processedWebhookEvents.add(eventId);
  if (processedWebhookEvents.size > 5000) {
    const first = processedWebhookEvents.values().next().value;
    if (first) processedWebhookEvents.delete(first);
  }
  return true;
}

function isCampaignEligible(c: Campaign): boolean {
  if (c.status !== 'active') return false;
  if (c.paymentStatus !== 'paid') return false;
  const today = new Date().toISOString().slice(0, 10);
  if (c.startDate && today < c.startDate) return false;
  if (c.endDate && today > c.endDate) return false;
  if (c.pricingModel !== 'monthly' && c.remainingBalance < c.unitRate) return false;
  return true;
}

async function generateInvoiceForPayment(
  db: ReturnType<typeof getDb>,
  payment: PaymentRecord
): Promise<{ ok: true; invoice: InvoiceRecord } | { ok: false; error: string }> {
  const existing = db.invoices.find((i) => i.paymentId === payment.id);
  if (existing) {
    if (payment.status === 'paid' && existing.status !== 'paid') {
      existing.status = 'paid';
      const sb = getServerSupabaseClient();
      if (sb.configured && sb.client) {
        const up = await updateInvoiceStatusByPaymentIdInSupabase(payment.id, 'paid');
        if (!up.ok) return { ok: false, error: up.error };
      }
    }
    return { ok: true, invoice: existing };
  }
  const gstRate = 18;
  const subtotalInr = Number((payment.amountInr / (1 + gstRate / 100)).toFixed(2));
  const gstAmountInr = Number((payment.amountInr - subtotalInr).toFixed(2));

  const sb = getServerSupabaseClient();
  if (sb.configured && sb.client) {
    const remoteNext = await getNextInvoiceCounterFromSupabase();
    if (remoteNext && remoteNext > db.invoiceCounter) {
      db.invoiceCounter = remoteNext;
    }
  }
  const invNumber = `ADW-${new Date().getFullYear()}-${db.invoiceCounter++}`;
  const inv: InvoiceRecord = {
    id: makeId('inv'),
    invoiceNumber: invNumber,
    paymentId: payment.id,
    advertiserId: payment.advertiserId,
    advertiserEmail: payment.advertiserEmail,
    companyName: payment.companyName,
    lineDescription: payment.description,
    subtotalInr,
    gstRate,
    gstAmountInr,
    totalInr: payment.amountInr,
    status: payment.status === 'paid' ? 'paid' : 'pending',
    issuedAt: new Date().toISOString(),
  };
  if (sb.configured && sb.client) {
    const saved = await upsertInvoiceInSupabase(inv);
    if (!saved.ok) return { ok: false, error: saved.error };
    db.invoices.unshift(saved.invoice);
    return { ok: true, invoice: saved.invoice };
  }
  db.invoices.unshift(inv);
  return { ok: true, invoice: inv };
}

async function activateCampaignAfterPayment(
  db: ReturnType<typeof getDb>,
  campaignId: string | null,
  amountInr: number
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!campaignId) return { ok: true };
  const sb = getServerSupabaseClient();
  let camp: Campaign | undefined;
  if (sb.configured && sb.client) {
    const remote = await getCampaignByIdFromSupabase(campaignId);
    if (!remote.ok) return { ok: false, error: remote.error };
    if (remote.campaign) {
      camp = remote.campaign;
      const idx = db.campaigns.findIndex((c) => c.id === campaignId);
      if (idx !== -1) db.campaigns[idx] = camp;
      else db.campaigns.unshift(camp);
    }
  }
  if (!camp) camp = db.campaigns.find((c) => c.id === campaignId);
  if (!camp) return { ok: true };

  camp.paymentStatus = 'paid';
  if (camp.pricingModel !== 'monthly') {
    const shouldAddToBudget = !(camp.amountSpent === 0 && camp.remainingBalance === 0 && camp.budget >= amountInr);
    if (shouldAddToBudget) {
      camp.budget = Number((camp.budget + amountInr).toFixed(2));
    }
    camp.remainingBalance = Number((camp.remainingBalance + amountInr).toFixed(2));
  }
  if (camp.status === 'pending_payment') {
    camp.status = 'pending_review';
  } else if (camp.status === 'budget_exhausted' && camp.remainingBalance >= camp.unitRate) {
    camp.status = 'active';
  }
  camp.updatedAt = new Date().toISOString();

  if (sb.configured && sb.client) {
    const saved = await upsertCampaignInSupabase(camp);
    if (!saved.ok) return { ok: false, error: saved.error };
    const idx = db.campaigns.findIndex((c) => c.id === campaignId);
    if (idx !== -1) db.campaigns[idx] = saved.campaign;
  }
  invalidatePublicSiteDataCache();
  return { ok: true };
}

function getMinimumRequiredPaymentInr(camp: Campaign): number {
  if (camp.pricingModel === 'monthly') {
    return Math.max(1, Number(camp.monthlyPackagePrice || camp.budget || 100));
  }
  return Math.max(100, Number(camp.budget || 500));
}

function buildSanitizedMediaName(rawTitle: string | undefined, fallbackName: string, ext: string): string {
  const base = String(rawTitle || fallbackName || `media.${ext}`)
    .trim()
    .replace(/[^a-zA-Z0-9 ._-]/g, '_')
    .replace(/\s+/g, ' ')
    .slice(0, 110);
  if (!base) return `media.${ext}`;
  return base.toLowerCase().endsWith(`.${ext.toLowerCase()}`) ? base : `${base}.${ext}`;
}

export async function syncLocalUsersAndHydrateFromSupabase(): Promise<void> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) return;

  await ensurePublicMediaBucket().catch(() => {});

  const db = getDb();
  // 1. Push any local-only users to Supabase so FK constraints succeed
  for (const u of db.users) {
    await ensureUserInSupabase(u).catch(() => {});
  }
  // 2. Pull Supabase users into memory if missing locally (keeps logins across restarts)
  const remoteUsers = await listUsersFromSupabase();
  if (remoteUsers.ok) {
    let changed = false;
    for (const ru of remoteUsers.users) {
      if (!db.users.some((lu) => lu.id === ru.id || lu.email.toLowerCase() === ru.email.toLowerCase())) {
        db.users.push(ru);
        changed = true;
      }
    }
    if (changed) saveDb(db);
  }
  // 3. Hydrate all 13 Supabase tables into server memory (Supabase is source of truth)
  const [
    slotsRes,
    campRes,
    mediaRes,
    siteRes,
    pricingRes,
    upiRes,
    inqRes,
    payRes,
    invRes,
    trkRes,
    logRes,
    nextCounter,
  ] = await Promise.all([
    listBannerSlotsFromSupabase(),
    listCampaignsFromSupabase(),
    listMediaAssetsFromSupabase(),
    loadSiteBundleFromSupabase(),
    loadPricingFromSupabase(),
    loadUpiConfigFromSupabase(),
    listInquiriesFromSupabase(),
    listPaymentsFromSupabase(),
    listInvoicesFromSupabase(),
    listTrackingEventsFromSupabase(200),
    listActivityLogsFromSupabase(100),
    getNextInvoiceCounterFromSupabase(),
  ]);
  let metaChanged = false;
  if (slotsRes.ok && slotsRes.slots.length > 0) {
    db.mainBannerSlots = slotsRes.slots;
    metaChanged = true;
  }
  if (campRes.ok) {
    db.campaigns = campRes.campaigns;
    metaChanged = true;
  }
  if (mediaRes.ok) {
    db.mediaAssets = mediaRes.assets;
    metaChanged = true;
  }
  if (siteRes.ok && siteRes.exists) {
    if (siteRes.bundle.content) {
      db.siteContent = { ...db.siteContent, ...siteRes.bundle.content };
    }
    db.ownerVideoAds = siteRes.bundle.ownerVideoAds;
    metaChanged = true;
  } else if (siteRes.ok && !siteRes.exists) {
    await saveSiteBundleToSupabase({ content: db.siteContent, ownerVideoAds: db.ownerVideoAds }).catch(() => {});
  }
  if (pricingRes.ok && pricingRes.pricing) {
    db.pricing = {
      ...db.pricing,
      ...pricingRes.pricing,
      main_banner: { ...db.pricing.main_banner, ...(pricingRes.pricing.main_banner ?? {}) },
    };
    metaChanged = true;
  } else if (pricingRes.ok && !pricingRes.pricing) {
    await savePricingToSupabase(db.pricing).catch(() => {});
  }
  if (upiRes.ok && upiRes.config) {
    db.upiConfig = { ...db.upiConfig, ...upiRes.config };
    metaChanged = true;
  } else if (upiRes.ok && !upiRes.config) {
    await saveUpiConfigToSupabase(db.upiConfig).catch(() => {});
  }
  if (inqRes.ok) {
    db.inquiries = inqRes.inquiries;
    metaChanged = true;
  }
  if (payRes.ok) {
    db.payments = payRes.payments;
    metaChanged = true;
  }
  if (invRes.ok) {
    db.invoices = invRes.invoices;
    metaChanged = true;
  }
  if (trkRes.ok) {
    db.trackingEvents = trkRes.events;
    metaChanged = true;
  }
  if (logRes.ok) {
    db.activityLogs = logRes.logs;
    metaChanged = true;
  }
  if (nextCounter && nextCounter > db.invoiceCounter) {
    db.invoiceCounter = nextCounter;
    metaChanged = true;
  }
  if (metaChanged) saveDb(db);
  invalidatePublicSiteDataCache();
}

async function resolveSupabaseOwnerId(userId: string): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const db = getDb();
  const user = db.users.find((u) => u.id === userId);
  if (user) {
    return ensureUserInSupabase(user);
  }
  const remoteUsers = await listUsersFromSupabase();
  if (remoteUsers.ok) {
    const found = remoteUsers.users.find((u) => u.id === userId);
    if (found) {
      db.users.push(found);
      saveDb(db);
      return { ok: true, userId: found.id };
    }
  }
  return { ok: false, error: 'Authenticated user record not found in Supabase users table.' };
}

/**
 * Pulls latest users from Supabase into memory and overwrites stale password hashes
 * so cold starts and password resets stay consistent across serverless containers.
 */
async function hydrateUsersFromSupabase(db: AdwafaDatabase): Promise<void> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) return;
  const remoteUsers = await listUsersFromSupabase();
  if (!remoteUsers.ok) return;
  for (const ru of remoteUsers.users) {
    const idx = db.users.findIndex(
      (lu) => lu.id === ru.id || lu.email.toLowerCase() === ru.email.toLowerCase()
    );
    if (idx === -1) {
      db.users.push(ru);
    } else {
      db.users[idx] = { ...db.users[idx], ...ru };
    }
  }
}

export function createAdwafaApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(corsAllowlistMiddleware);

  // Lightweight zero-DB health-check endpoint for Netlify / Render / load balancers
  app.get('/health', (_req, res) => {
    const sb = getServerSupabaseClient();
    const razorpayConfigured = Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()
    );
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      status: 'ok',
      service: 'adwafa',
      runtime: isServerlessRuntime() ? 'serverless' : 'node',
      supabaseConfigured: sb.configured,
      razorpayConfigured,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Rate limiters (bounded in-memory per trusted IP)
  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 25,
    message: 'Too many authentication attempts. Please wait a few minutes and try again.',
  });
  const resetLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: 'Too many password reset attempts. Please try again later.',
  });
  const publicFormLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 20,
    message: 'Too many submissions from this IP. Please try again in a few minutes.',
  });
  const uploadLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 40,
    message: 'Upload rate limit reached. Please wait a moment before uploading again.',
  });
  const upiSubmitLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 10,
    message: 'Too many submissions from this IP. Please try again in a few minutes.',
  });

  // Prepared Razorpay webhook endpoint (CONFIGURATION REQUIRED: RAZORPAY_WEBHOOK_SECRET)
  // Must be mounted BEFORE express.json() so HMAC verifies the exact raw body bytes.
  app.post(
    '/api/webhooks/razorpay',
    express.raw({ type: 'application/json', limit: '2mb' }),
    async (req, res) => {
      const signature = String(req.headers['x-razorpay-signature'] || '').trim();
      const maybeRaw = (req as unknown as { rawBody?: Buffer }).rawBody;
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.isBuffer(maybeRaw)
          ? maybeRaw
          : Buffer.from(
              typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}),
              'utf-8'
            );
      const check = verifyRazorpayWebhookSignature(rawBody, signature);
      if (!check.configured) {
        res.status(503).json({
          error:
            'Online Razorpay webhooks are not configured yet (RAZORPAY_WEBHOOK_SECRET is missing).',
        });
        return;
      }
      if (!check.valid) {
        res.status(400).json({ error: 'Invalid Razorpay webhook signature.' });
        return;
      }

      let payload: {
        event?: string;
        payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number; status?: string } } };
      };
      try {
        payload = JSON.parse(rawBody.toString('utf-8'));
      } catch {
        res.status(400).json({ error: 'Malformed webhook JSON payload.' });
        return;
      }

      const eventId = String(req.headers['x-razorpay-event-id'] || '');
      if (eventId && !markWebhookEventProcessed(eventId)) {
        res.json({ ok: true, duplicate: true });
        return;
      }

      const eventType = String(payload?.event || '');
      const entity = payload?.payload?.payment?.entity;
      const orderId = entity?.order_id ? String(entity.order_id) : '';
      const rzpPaymentId = entity?.id ? String(entity.id) : '';
      if (!orderId) {
        res.json({ ok: true, ignored: true });
        return;
      }

      const sb = getServerSupabaseClient();
      const db = getDb();
      let payment: PaymentRecord | null = null;
      if (sb.configured && sb.client) {
        const found = await getPaymentByRazorpayOrderIdFromSupabase(orderId);
        if (!found.ok) {
          res.status(502).json({ error: found.error });
          return;
        }
        payment = found.payment;
      } else {
        payment = db.payments.find((p) => p.razorpayOrderId === orderId) || null;
      }
      if (!payment) {
        res.json({ ok: true, ignored: true });
        return;
      }

      await withKeyLock(`pay:${payment.id}`, async () => {
        if (eventType === 'payment.captured') {
          const verifiedAt = new Date().toISOString();
          if (sb.configured && sb.client) {
            const atomic = await markPaymentPaidAtomicallyInSupabase({
              id: payment!.id,
              razorpayPaymentId: rzpPaymentId || undefined,
              referenceNumber: rzpPaymentId || payment!.referenceNumber,
              verifiedAt,
            });
            if (!atomic.ok) {
              res.status(502).json({ error: atomic.error });
              return;
            }
            if (!atomic.transitioned) {
              res.json({ ok: true, alreadyPaid: true });
              return;
            }
            payment = atomic.payment;
          } else {
            if (payment!.status === 'paid') {
              res.json({ ok: true, alreadyPaid: true });
              return;
            }
            payment!.status = 'paid';
            payment!.razorpayPaymentId = rzpPaymentId || payment!.razorpayPaymentId;
            payment!.referenceNumber = rzpPaymentId || payment!.referenceNumber;
            payment!.verifiedAt = verifiedAt;
          }

          const act = await activateCampaignAfterPayment(db, payment!.campaignId, payment!.amountInr);
          if (!act.ok) {
            res.status(502).json({ error: act.error });
            return;
          }
          await generateInvoiceForPayment(db, payment!);
          await recordActivity(
            payment!.advertiserEmail,
            'razorpay_webhook',
            'RAZORPAY_WEBHOOK_CAPTURED',
            `Webhook verified ₹${payment!.amountInr} (${rzpPaymentId || orderId})`
          );
          saveDb(db);
          res.json({ ok: true, processed: true });
          return;
        }

        if (eventType === 'payment.failed' && payment!.status !== 'paid') {
          if (sb.configured && sb.client) {
            await updatePaymentStatusInSupabase(payment!.id, 'failed', { razorpayPaymentId: rzpPaymentId || undefined });
            await updateInvoiceStatusByPaymentIdInSupabase(payment!.id, 'cancelled');
          }
          payment!.status = 'failed';
          await recordActivity(
            payment!.advertiserEmail,
            'razorpay_webhook',
            'RAZORPAY_WEBHOOK_FAILED',
            `Webhook payment failed (${rzpPaymentId || orderId})`
          );
          saveDb(db);
        }
        res.json({ ok: true });
      });
    }
  );

  // Tight default JSON body limit (1 MB); base64 /api/upload sets its own 30 MB limit.
  app.use(express.json({ limit: '1mb' }));
  app.use((err: { type?: string; status?: number }, _req: express.Request, res: Response, next: express.NextFunction) => {
    if (err && (err.type === 'entity.too.large' || err.status === 413)) {
      res.status(413).json({ error: 'Request payload is too large. Please use streaming upload for large media.' });
      return;
    }
    next(err);
  });
  if (!isServerlessRuntime()) {
    app.use(
      '/uploads',
      express.static(UPLOADS_DIR, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          const lower = filePath.toLowerCase();
          if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) res.setHeader('Content-Type', 'video/mp4');
          else if (lower.endsWith('.webm')) res.setHeader('Content-Type', 'video/webm');
          else if (lower.endsWith('.mov')) res.setHeader('Content-Type', 'video/quicktime');
          else if (lower.endsWith('.ogv')) res.setHeader('Content-Type', 'video/ogg');
        },
      })
    );
  }
  app.use('/uploads', (_req, res) => {
    res.status(404).json({ error: 'Uploaded media file not found.' });
  });

  // =========================================================================
  // PUBLIC SITE DATA & INTEGRATIONS
  // =========================================================================
  app.get('/api/public/site-data', async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=10, stale-while-revalidate=30');
    if (publicSiteDataCache && Date.now() < publicSiteDataCache.expiresAt) {
      res.json(publicSiteDataCache.payload);
      return;
    }

    const db = getDb();
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      try {
        const [slotsRes, campRes, siteRes, pricingRes, upiRes] = await Promise.all([
          listBannerSlotsFromSupabase(),
          listCampaignsFromSupabase(),
          loadSiteBundleFromSupabase(),
          loadPricingFromSupabase(),
          loadUpiConfigFromSupabase(),
        ]);
        if (slotsRes.ok && slotsRes.slots.length > 0) db.mainBannerSlots = slotsRes.slots;
        if (campRes.ok) db.campaigns = campRes.campaigns;
        if (siteRes.ok && siteRes.exists) {
          if (siteRes.bundle.content) db.siteContent = { ...db.siteContent, ...siteRes.bundle.content };
          db.ownerVideoAds = siteRes.bundle.ownerVideoAds;
        }
        if (pricingRes.ok && pricingRes.pricing) {
          db.pricing = {
            ...db.pricing,
            ...pricingRes.pricing,
            main_banner: { ...db.pricing.main_banner, ...(pricingRes.pricing.main_banner ?? {}) },
          };
        }
        if (upiRes.ok && upiRes.config) {
          db.upiConfig = { ...db.upiConfig, ...upiRes.config };
        }
      } catch (err) {
        console.error(
          'Supabase read error in /api/public/site-data:',
          err instanceof Error ? err.message : err
        );
      }
    }

    const slots = db.mainBannerSlots.map((slot) => {
      const assigned = slot.campaignId ? db.campaigns.find((c) => c.id === slot.campaignId) : undefined;
      const validCampaign = assigned && isCampaignEligible(assigned) ? assigned : null;
      const pairedVideoCampaign =
        validCampaign && validCampaign.mediaType !== 'video'
          ? db.campaigns.find(
              (c) =>
                c.format === 'main_banner' &&
                c.mediaType === 'video' &&
                c.slotNumber === slot.slotNumber &&
                c.advertiserId === validCampaign.advertiserId &&
                c.id !== validCampaign.id &&
                isCampaignEligible(c)
            ) || null
          : null;
      return {
        ...slot,
        campaign: validCampaign,
        pairedVideoCampaign,
      };
    });

    const smallBannerAds = db.campaigns
      .filter((c) => c.format === 'small_banner' && isCampaignEligible(c))
      .sort((a, b) => b.unitRate - a.unitRate || b.createdAt.localeCompare(a.createdAt));

    const nativeAds = db.campaigns
      .filter((c) => c.format === 'native_ad' && isCampaignEligible(c))
      .sort((a, b) => b.unitRate - a.unitRate || b.createdAt.localeCompare(a.createdAt));

    const stickyAds = db.campaigns
      .filter((c) => c.format === 'sticky_ad' && isCampaignEligible(c))
      .sort((a, b) => b.unitRate - a.unitRate || b.createdAt.localeCompare(a.createdAt));

    const interstitialAds = db.campaigns
      .filter((c) => c.format === 'interstitial_ad' && isCampaignEligible(c))
      .sort((a, b) => b.unitRate - a.unitRate || b.createdAt.localeCompare(a.createdAt));

    const sponsoredReminderAds = db.campaigns
      .filter((c) => c.format === 'sponsored_reminder' && isCampaignEligible(c))
      .sort((a, b) => b.unitRate - a.unitRate || b.createdAt.localeCompare(a.createdAt));

    const videoAds = db.campaigns
      .filter((c) => c.format === 'video_ad' && isCampaignEligible(c))
      .sort((a, b) => b.unitRate - a.unitRate || b.createdAt.localeCompare(a.createdAt))
      .slice(0, MAX_VIDEO_AD_SLOTS);

    const payload = {
      content: db.siteContent,
      pricing: db.pricing,
      upiConfig: db.upiConfig,
      mainBannerSlots: slots,
      smallBannerAds,
      nativeAds,
      stickyAds,
      interstitialAds,
      sponsoredReminderAds,
      videoAds,
      ownerVideoAds: db.ownerVideoAds.filter((v) => v.enabled),
      integrations: getAdwafaIntegrationStatus(),
    };
    publicSiteDataCache = { payload, expiresAt: Date.now() + PUBLIC_SITE_DATA_TTL_MS };
    res.json(payload);
  });

  // =========================================================================
  // REAL TRACKING WITH INVALID CLICK / BOT DETECTION & AUTO BUDGET CONTROL
  // =========================================================================
  app.post('/api/track', async (req, res) => {
    const { campaignId, eventType } = req.body ?? {};
    if (!campaignId || !['impression', 'click', 'video_view'].includes(eventType)) {
      res.status(400).json({ error: 'Valid campaignId and eventType are required.' });
      return;
    }

    const safeCampaignId = String(campaignId).trim();
    await withKeyLock(`camp:${safeCampaignId}`, async () => {
      const db = getDb();
      const sb = getServerSupabaseClient();
      let camp: Campaign | undefined;
      if (sb.configured && sb.client) {
        const remote = await getCampaignByIdFromSupabase(safeCampaignId);
        if (!remote.ok) {
          res.status(502).json({ error: `Could not read campaign from Supabase: ${remote.error}` });
          return;
        }
        if (remote.campaign) {
          camp = remote.campaign;
          const idx = db.campaigns.findIndex((c) => c.id === safeCampaignId);
          if (idx !== -1) db.campaigns[idx] = camp;
          else db.campaigns.unshift(camp);
        }
      }
      if (!camp) camp = db.campaigns.find((c) => c.id === safeCampaignId);
      if (!camp) {
        res.status(404).json({ error: 'Campaign not found.' });
        return;
      }

      const clientIp = getTrustedClientIp(req);
      const userAgent = String(req.headers['user-agent'] ?? '');
      const check = evaluateTrackingEvent({
        ip: clientIp,
        userAgent,
        campaignId: camp.id,
        eventType,
      });

      let amountCharged = 0;
      let exhaustedNow = false;
      let dirty = false;
      if (!check.valid) {
        if (eventType === 'click') {
          camp.blockedClicks += 1;
          dirty = true;
        }
        if (eventType === 'impression') {
          camp.blockedImpressions += 1;
          dirty = true;
        }
      } else if (isCampaignEligible(camp)) {
        dirty = true;
        if (eventType === 'impression') {
          camp.impressions += 1;
        } else if (eventType === 'click') {
          camp.clicks += 1;
          if (camp.pricingModel === 'cpc' && camp.unitRate > 0) {
            amountCharged = Number(Math.min(camp.unitRate, Math.max(0, camp.remainingBalance)).toFixed(2));
            camp.amountSpent = Number((camp.amountSpent + amountCharged).toFixed(2));
            camp.remainingBalance = Number(Math.max(0, camp.remainingBalance - amountCharged).toFixed(2));
            if (camp.remainingBalance < camp.unitRate) {
              camp.status = 'budget_exhausted';
              exhaustedNow = true;
            }
          }
        } else if (eventType === 'video_view') {
          camp.videoViews += 1;
          if (camp.pricingModel === 'cpv' && camp.unitRate > 0) {
            amountCharged = Number(Math.min(camp.unitRate, Math.max(0, camp.remainingBalance)).toFixed(2));
            camp.amountSpent = Number((camp.amountSpent + amountCharged).toFixed(2));
            camp.remainingBalance = Number(Math.max(0, camp.remainingBalance - amountCharged).toFixed(2));
            if (camp.remainingBalance < camp.unitRate) {
              camp.status = 'budget_exhausted';
              exhaustedNow = true;
            }
          }
        }
      }

      if (dirty) {
        camp.updatedAt = new Date().toISOString();
      }

      const trackingEvent = {
        id: makeId('trk'),
        campaignId: camp.id,
        campaignTitle: camp.title,
        format: camp.format,
        eventType,
        valid: check.valid,
        blockReason: check.blockReason,
        ipHash: check.ipHash,
        userAgentSummary: check.uaSummary,
        amountCharged,
        createdAt: new Date().toISOString(),
      };

      if (sb.configured && sb.client) {
        if (dirty) {
          const savedCamp = await upsertCampaignInSupabase(camp);
          if (!savedCamp.ok) {
            res.status(502).json({ error: `Could not persist campaign tracking to Supabase: ${savedCamp.error}` });
            return;
          }
          const idx = db.campaigns.findIndex((c) => c.id === camp!.id);
          if (idx !== -1) db.campaigns[idx] = savedCamp.campaign;
        }
        const savedEvt = await insertTrackingEventInSupabase(trackingEvent);
        if (!savedEvt.ok) {
          res.status(502).json({ error: `Could not persist tracking event to Supabase: ${savedEvt.error}` });
          return;
        }
      }

      db.trackingEvents.unshift(trackingEvent);
      if (db.trackingEvents.length > 2000) {
        db.trackingEvents = db.trackingEvents.slice(0, 2000);
      }
      if (exhaustedNow) invalidatePublicSiteDataCache();
      saveDb(db);
      res.json({
        ok: true,
        valid: check.valid,
        blockReason: check.blockReason,
        status: camp.status,
        targetWebsiteUrl: camp.targetWebsiteUrl,
      });
    });
  });

  // =========================================================================
  // PUBLIC INQUIRIES & SERVICE REQUESTS
  // =========================================================================
  app.post('/api/public/inquiries', publicFormLimiter, async (req, res) => {
    const { name, email, phone, company, topic, budgetRange, message } = req.body ?? {};
    if (!name || !email || !isValidEmail(String(email)) || !message) {
      res.status(400).json({ error: 'Name, valid email address, and message are required.' });
      return;
    }

    const inquiry: ContactInquiry = {
      id: makeId('inq'),
      name: String(name).trim().slice(0, 120),
      email: String(email).trim().toLowerCase().slice(0, 160),
      phone: String(phone ?? '').trim().slice(0, 40),
      company: String(company ?? '').trim().slice(0, 140),
      topic: String(topic ?? 'General Advertising Inquiry').trim().slice(0, 120),
      budgetRange: String(budgetRange ?? 'Not specified').trim().slice(0, 80),
      message: String(message).trim().slice(0, 2000),
      status: 'new',
      adminNotes: '',
      createdAt: new Date().toISOString(),
    };

    const sb = getServerSupabaseClient();
    if (!sb.configured || !sb.client) {
      res.status(503).json({
        error: sb.error || 'Supabase server credentials are not configured.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
      return;
    }

    try {
      const { data: insertedRow, error: insertError } = await sb.client
        .from('inquiries')
        .insert({
          id: inquiry.id,
          name: inquiry.name,
          email: inquiry.email,
          phone: inquiry.phone,
          company: inquiry.company,
          topic: inquiry.topic,
          budget_range: inquiry.budgetRange,
          message: inquiry.message,
          status: inquiry.status,
          admin_notes: inquiry.adminNotes,
          created_at: inquiry.createdAt,
        })
        .select('*')
        .single();

      if (insertError || !insertedRow) {
        const formatted = formatSupabaseDbError(
          insertError ?? { message: 'Supabase insert returned no row.' }
        );
        res.status(formatted.status).json(formatted.body);
        return;
      }

      const persisted: ContactInquiry = {
        id: String(insertedRow.id),
        name: String(insertedRow.name),
        email: String(insertedRow.email),
        phone: String(insertedRow.phone ?? ''),
        company: String(insertedRow.company ?? ''),
        topic: String(insertedRow.topic ?? ''),
        budgetRange: String(insertedRow.budget_range ?? ''),
        message: String(insertedRow.message ?? ''),
        status: insertedRow.status as ContactInquiry['status'],
        adminNotes: String(insertedRow.admin_notes ?? ''),
        createdAt: String(insertedRow.created_at),
      };

      const db = getDb();
      db.inquiries.unshift(persisted);
      logActivity(persisted.email, 'public', 'CONTACT_INQUIRY', `Inquiry from ${persisted.name} (${persisted.topic})`);
      saveDb(db);

      res.status(201).json({
        inquiry: persisted,
        persistedTo: 'supabase',
        message: 'Inquiry submitted and saved to Supabase.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected error inserting inquiry into Supabase.';
      res.status(502).json({ error: msg, code: 'SUPABASE_REQUEST_FAILED' });
    }
  });

  app.post('/api/public/service-requests', publicFormLimiter, async (req, res) => {
    const b = req.body ?? {};
    const serviceType = b.serviceType === 'youtube_instagram_ads' ? 'youtube_instagram_ads' : 'ai_video_creation';
    if (!b.fullName || !b.email || !isValidEmail(String(b.email)) || !b.brief) {
      res.status(400).json({ error: 'Full name, valid email, and project brief are required.' });
      return;
    }

    const parsedBudget = Number(b.budgetInr || 0);
    const sr: ServiceRequest = {
      id: makeId('srv'),
      serviceType,
      fullName: String(b.fullName).trim().slice(0, 120),
      email: String(b.email).trim().toLowerCase().slice(0, 160),
      phone: String(b.phone ?? '').trim().slice(0, 40),
      companyName: String(b.companyName ?? '').trim().slice(0, 140),
      platformFocus: String(b.platformFocus ?? '').trim().slice(0, 120),
      budgetInr: Number.isFinite(parsedBudget) ? Math.max(0, parsedBudget) : 0,
      packageSelected: String(b.packageSelected ?? '').trim().slice(0, 120),
      brief: String(b.brief).trim().slice(0, 2500),
      status: 'new',
      adminNotes: '',
      createdAt: new Date().toISOString(),
    };

    const sb = getServerSupabaseClient();
    if (!sb.configured || !sb.client) {
      res.status(503).json({
        error: sb.error || 'Supabase server credentials are not configured.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
      return;
    }

    try {
      const { data: insertedRow, error: insertError } = await sb.client
        .from('service_requests')
        .insert({
          id: sr.id,
          user_id: null,
          service_type: sr.serviceType,
          full_name: sr.fullName,
          email: sr.email,
          phone: sr.phone,
          company_name: sr.companyName,
          platform_focus: sr.platformFocus || null,
          budget_inr: sr.budgetInr,
          package_selected: sr.packageSelected,
          brief: sr.brief,
          status: sr.status,
          admin_notes: sr.adminNotes,
          created_at: sr.createdAt,
        })
        .select('*')
        .single();

      if (insertError || !insertedRow) {
        const formatted = formatSupabaseDbError(
          insertError ?? { message: 'Supabase insert returned no row.' }
        );
        res.status(formatted.status).json(formatted.body);
        return;
      }

      const persisted = mapServiceRequestRow(insertedRow as Record<string, unknown>);
      const db = getDb();
      db.serviceRequests.unshift(persisted);
      logActivity(
        persisted.email,
        'public',
        'SERVICE_REQUEST',
        `Requested ${serviceType}: ${persisted.packageSelected || 'Custom'}`
      );
      saveDb(db);

      res.status(201).json({
        request: persisted,
        persistedTo: 'supabase',
        message: 'Brief received and saved to Supabase! Our creative team will reach out with a timeline and invoice.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected error inserting service request into Supabase.';
      res.status(502).json({ error: msg, code: 'SUPABASE_REQUEST_FAILED' });
    }
  });

  app.post('/api/public/payments/upi-submit', upiSubmitLimiter, async (req, res) => {
    const db = getDb();
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const upiRes = await loadUpiConfigFromSupabase();
      if (upiRes.ok && upiRes.config) db.upiConfig = { ...db.upiConfig, ...upiRes.config };
    }
    if (!db.upiConfig.enabled || (!db.upiConfig.upiId.trim() && !db.upiConfig.customQrUrl.trim())) {
      res.status(503).json({ error: 'UPI payments are not configured by the site owner yet.' });
      return;
    }

    const { payerName, payerEmail, payerPhone, companyName, purpose, amountInr, referenceNumber } = req.body ?? {};
    const cleanRef = String(referenceNumber || '').trim().slice(0, 120);
    const cleanName = String(payerName || '').trim().slice(0, 120);
    const cleanEmail = String(payerEmail || '').trim().toLowerCase().slice(0, 160);
    const cleanPhone = String(payerPhone || '').trim().slice(0, 24);
    const cleanCompany = String(companyName || cleanName).trim().slice(0, 120);
    const cleanPurpose = String(purpose || 'ADWAFA Direct UPI Payment').trim().slice(0, 160);
    const amt = Number(amountInr);

    if (!cleanName || !isValidEmail(cleanEmail)) {
      res.status(400).json({ error: 'Valid name and email address are required.' });
      return;
    }
    if (!Number.isFinite(amt) || amt < 1 || amt > 500000) {
      res.status(400).json({ error: 'Payment amount must be between ₹1 and ₹5,00,000.' });
      return;
    }
    if (cleanRef.length < 6) {
      res.status(400).json({ error: 'Please enter a valid 12-digit UPI UTR / Transaction Reference ID.' });
      return;
    }

    if (sb.configured && sb.client) {
      const remotePays = await listPaymentsFromSupabase();
      if (remotePays.ok) db.payments = remotePays.payments;
    }
    const dup = db.payments.find(
      (p) => p.status !== 'failed' && p.referenceNumber.toLowerCase() === cleanRef.toLowerCase()
    );
    if (dup) {
      res.status(409).json({ error: 'This UTR / Transaction Reference ID has already been submitted.' });
      return;
    }

    let payment: PaymentRecord = {
      id: makeId('pay'),
      campaignId: null,
      advertiserId: 'public_guest',
      advertiserEmail: cleanEmail,
      companyName: cleanCompany,
      payerName: cleanName,
      payerPhone: cleanPhone,
      description: cleanPurpose,
      amountInr: Math.round(amt * 100) / 100,
      provider: 'manual_upi_bank',
      upiIdUsed: db.upiConfig.upiId.trim() || 'QR Scan Payment',
      referenceNumber: cleanRef,
      status: 'pending_verification',
      createdAt: new Date().toISOString(),
    };

    if (sb.configured && sb.client) {
      const savedPay = await insertPaymentInSupabase(payment);
      if (!savedPay.ok) {
        if (savedPay.code === '23505') {
          res.status(409).json({ error: 'This UTR / Transaction Reference ID has already been submitted.' });
          return;
        }
        res.status(502).json({ error: `Could not save UPI payment to Supabase: ${savedPay.error}` });
        return;
      }
      payment = savedPay.payment;
    }
    db.payments.unshift(payment);

    const invRes = await generateInvoiceForPayment(db, payment);
    if (!invRes.ok) {
      res.status(502).json({ error: `Payment saved, but invoice creation failed: ${invRes.error}` });
      return;
    }
    await recordActivity(cleanEmail, 'public', 'UPI_PAYMENT_SUBMITTED', `Public UPI ₹${payment.amountInr} ref ${cleanRef}`);
    saveDb(db);

    res.status(201).json({
      payment,
      invoice: invRes.invoice,
      message: 'UPI payment details submitted! The Owner will verify your UTR reference and mark your invoice paid.',
    });
  });

  // =========================================================================
  // AUTHENTICATION (ADVERTISER + OWNER-ONLY ADMIN)
  // =========================================================================
  app.get('/api/auth/admin-status', async (_req, res) => {
    const db = getDb();
    await hydrateUsersFromSupabase(db);
    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const hasClaimedAdmin = db.users.some((u) => u.role === 'admin');
    res.json({
      hasEnvPasscode,
      hasClaimedAdmin,
      needsBootstrap: !hasEnvPasscode && !hasClaimedAdmin,
    });
  });

  app.post('/api/auth/bootstrap-admin', authLimiter, async (req, res) => {
    const db = getDb();
    const sb = getServerSupabaseClient();
    await hydrateUsersFromSupabase(db);
    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const hasClaimedAdmin = db.users.some((u) => u.role === 'admin');
    if (hasEnvPasscode || hasClaimedAdmin) {
      res.status(409).json({ error: 'Owner admin access is already configured. Please sign in.' });
      return;
    }
    const { email, fullName, password } = req.body ?? {};
    if (!email || !isValidEmail(String(email)) || !password || String(password).length < 8) {
      res.status(400).json({ error: 'Valid owner email and password (minimum 8 characters) are required.' });
      return;
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const { hash, salt } = hashPassword(String(password));
    const owner: StoredAdwafaUser = {
      id: makeId('usr'),
      email: normalizedEmail,
      fullName: String(fullName || 'Platform Owner').trim().slice(0, 100),
      companyName: 'ADWAFA',
      phone: '',
      role: 'admin',
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
    };
    if (sb.configured && sb.client) {
      const saved = await ensureUserInSupabase(owner);
      if (!saved.ok) {
        res.status(502).json({ error: `Could not persist owner account in Supabase: ${saved.error}` });
        return;
      }
      owner.id = saved.userId;
    }
    db.users.push(owner);
    logActivity(owner.email, 'admin', 'BOOTSTRAP_OWNER', 'Claimed first-run owner admin credentials.');
    saveDb(db);
    const token = signSessionToken({ userId: owner.id, email: owner.email, role: 'admin' });
    res.status(201).json({ token, user: sanitizeUser(owner) });
  });

  app.post('/api/auth/admin-login', authLimiter, async (req, res) => {
    const { email, password } = req.body ?? {};
    const db = getDb();
    const sb = getServerSupabaseClient();
    await hydrateUsersFromSupabase(db);
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode && typeof password === 'string' && safeCompareStrings(password, envPasscode)) {
      const normalizedEmail = email && isValidEmail(String(email)) ? String(email).trim().toLowerCase() : 'owner@adwafa.com';
      let owner = db.users.find((u) => u.role === 'admin' && u.email === normalizedEmail);
      if (!owner) {
        const { hash, salt } = hashPassword(crypto.randomBytes(24).toString('hex'));
        owner = {
          id: makeId('usr'),
          email: normalizedEmail,
          fullName: 'Platform Owner',
          companyName: 'ADWAFA',
          phone: '',
          role: 'admin',
          passwordHash: hash,
          passwordSalt: salt,
          createdAt: new Date().toISOString(),
        };
        db.users.push(owner);
      }
      if (sb.configured && sb.client) {
        const synced = await ensureUserInSupabase(owner);
        if (synced.ok) owner.id = synced.userId;
      }
      saveDb(db);
      const token = signSessionToken({ userId: owner.id, email: owner.email, role: 'admin' });
      logActivity(owner.email, 'admin', 'ADMIN_LOGIN', 'Signed in via ADMIN_PASSCODE.');
      saveDb(db);
      res.json({ token, user: sanitizeUser(owner) });
      return;
    }

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const adminUser = db.users.find((u) => u.email === normalizedEmail && u.role === 'admin');
    if (!adminUser || !verifyPassword(String(password), adminUser.passwordHash, adminUser.passwordSalt)) {
      res.status(401).json({ error: 'Invalid owner credentials.' });
      return;
    }
    if (sb.configured && sb.client) {
      await ensureUserInSupabase(adminUser).catch(() => {});
    }
    const token = signSessionToken({ userId: adminUser.id, email: adminUser.email, role: 'admin' });
    logActivity(adminUser.email, 'admin', 'ADMIN_LOGIN', 'Signed in to Owner Admin Portal.');
    saveDb(db);
    res.json({ token, user: sanitizeUser(adminUser) });
  });

  // Owner password recovery: strictly requires server-side ADMIN_PASSCODE (never open/unauthenticated).
  app.post('/api/auth/admin-reset-password', resetLimiter, async (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (!envPasscode) {
      res.status(403).json({
        error:
          'Recovery passcode (ADMIN_PASSCODE) is not configured in server Secrets. Add ADMIN_PASSCODE in AI Studio Secrets first, then reset your password.',
      });
      return;
    }
    const { recoveryPasscode, email, newPassword } = req.body ?? {};
    if (typeof recoveryPasscode !== 'string' || !safeCompareStrings(recoveryPasscode, envPasscode)) {
      res.status(401).json({ error: 'Invalid recovery passcode (ADMIN_PASSCODE).' });
      return;
    }
    if (!newPassword || String(newPassword).length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }
    const db = getDb();
    const sb = getServerSupabaseClient();
    await hydrateUsersFromSupabase(db);
    const normalizedEmail = email && isValidEmail(String(email)) ? String(email).trim().toLowerCase() : '';
    const adminUser =
      (normalizedEmail ? db.users.find((u) => u.role === 'admin' && u.email.toLowerCase() === normalizedEmail) : undefined) ||
      db.users.find((u) => u.role === 'admin');
    if (!adminUser) {
      res.status(404).json({ error: 'Owner admin account not found.' });
      return;
    }
    const { hash, salt } = hashPassword(String(newPassword));
    adminUser.passwordHash = hash;
    adminUser.passwordSalt = salt;
    if (sb.configured && sb.client) {
      const synced = await updateUserPasswordInSupabase(adminUser.id, hash, salt);
      if (!synced.ok) {
        res.status(502).json({ error: `Could not update password in Supabase: ${synced.error}` });
        return;
      }
    }
    logActivity(adminUser.email, 'admin', 'ADMIN_PASSWORD_RESET', 'Reset owner password using ADMIN_PASSCODE.');
    saveDb(db);
    const token = signSessionToken({ userId: adminUser.id, email: adminUser.email, role: 'admin' });
    res.json({ token, user: sanitizeUser(adminUser), message: 'Admin password updated and synced successfully.' });
  });

  // Logged-in owner changes their own password anytime (requires currentPassword or ADMIN_PASSCODE).
  app.post('/api/admin/change-password', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    if (!newPassword || String(newPassword).length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }
    const db = getDb();
    await hydrateUsersFromSupabase(db);
    const adminUser = db.users.find((u) => u.id === req.session!.userId && u.role === 'admin');
    if (!adminUser) {
      res.status(404).json({ error: 'Owner admin account not found.' });
      return;
    }
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const matchesCurrent =
      typeof currentPassword === 'string' &&
      currentPassword.length > 0 &&
      verifyPassword(currentPassword, adminUser.passwordHash, adminUser.passwordSalt);
    const matchesEnv =
      Boolean(envPasscode) &&
      typeof currentPassword === 'string' &&
      safeCompareStrings(currentPassword, envPasscode!);
    if (!matchesCurrent && !matchesEnv) {
      res.status(401).json({ error: 'Current password (or ADMIN_PASSCODE) is incorrect.' });
      return;
    }
    const { hash, salt } = hashPassword(String(newPassword));
    adminUser.passwordHash = hash;
    adminUser.passwordSalt = salt;
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const synced = await updateUserPasswordInSupabase(adminUser.id, hash, salt);
      if (!synced.ok) {
        res.status(502).json({ error: `Could not update password in Supabase: ${synced.error}` });
        return;
      }
    }
    logActivity(adminUser.email, 'admin', 'ADMIN_PASSWORD_CHANGED', 'Owner updated admin portal password.');
    saveDb(db);
    res.json({ ok: true, message: 'Admin password updated successfully.' });
  });

  app.post('/api/auth/register', authLimiter, async (req, res) => {
    const { email, password, fullName, companyName, phone } = req.body ?? {};
    if (!email || !isValidEmail(String(email)) || !password || String(password).length < 8 || !fullName) {
      res.status(400).json({ error: 'Full name, valid email, and password (minimum 8 characters) are required.' });
      return;
    }
    const db = getDb();
    const normalizedEmail = String(email).trim().toLowerCase();
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const remoteUsers = await listUsersFromSupabase();
      if (remoteUsers.ok && remoteUsers.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
    }
    if (db.users.some((u) => u.email === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const { hash, salt } = hashPassword(String(password));
    const user: StoredAdwafaUser = {
      id: makeId('usr'),
      email: normalizedEmail,
      fullName: String(fullName).trim().slice(0, 100),
      companyName: String(companyName || fullName).trim().slice(0, 140),
      phone: String(phone ?? '').trim().slice(0, 40),
      role: 'advertiser',
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
    };
    if (sb.configured && sb.client) {
      const saved = await ensureUserInSupabase(user);
      if (!saved.ok) {
        res.status(502).json({ error: `Could not create account in Supabase: ${saved.error}` });
        return;
      }
      user.id = saved.userId;
    }
    db.users.push(user);
    logActivity(user.email, 'advertiser', 'REGISTER', `New advertiser registered: ${user.companyName}`);
    saveDb(db);
    const token = signSessionToken({ userId: user.id, email: user.email, role: 'advertiser' });
    res.status(201).json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const db = getDb();
    const sb = getServerSupabaseClient();
    await hydrateUsersFromSupabase(db);
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = db.users.find((u) => u.email === normalizedEmail);
    if (!user || !verifyPassword(String(password), user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (sb.configured && sb.client) {
      await ensureUserInSupabase(user).catch(() => {});
    }
    const token = signSessionToken({ userId: user.id, email: user.email, role: user.role });
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      revokeSessionToken(header.slice('Bearer '.length).trim());
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    await hydrateUsersFromSupabase(db);
    const user = db.users.find((u) => u.id === req.session!.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });

  // =========================================================================
  // SECURE MEDIA UPLOAD (STREAMING BINARY + BASE64 FALLBACK FOR IMAGES & VIDEOS)
  // =========================================================================
  app.post('/api/upload-binary', uploadLimiter, requireAuth, (req: AuthedRequest, res) => {
    const rawHeaderName = String(req.headers['x-file-name'] || 'upload.bin');
    let decodedFileName = rawHeaderName;
    try {
      decodedFileName = decodeURIComponent(rawHeaderName);
    } catch {
      decodedFileName = rawHeaderName;
    }
    const rawTitleHeader = String(req.headers['x-media-title'] || '');
    let decodedTitle = '';
    try {
      decodedTitle = decodeURIComponent(rawTitleHeader).trim();
    } catch {
      decodedTitle = rawTitleHeader.trim();
    }
    const contentType = String(req.headers['content-type'] || '');
    const resolvedType = resolveUploadType(contentType, decodedFileName);
    if (!resolvedType) {
      res.status(400).json({
        error: 'Unsupported file format. Allowed: PNG, JPG, WebP, GIF, MP4, WebM, MOV, M4V, OGV, MKV.',
      });
      return;
    }

    const maxBytes = resolvedType.mediaType === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    const declaredLength = Number(req.headers['content-length'] || 0);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      res.status(413).json({
        error:
          resolvedType.mediaType === 'video'
            ? 'Video size must be 50 MB or less.'
            : 'Image size must be 10 MB or less.',
      });
      return;
    }

    const safeName = `${crypto.randomUUID()}.${resolvedType.ext}`;
    const chunks: Buffer[] = [];
    let receivedBytes = 0;
    let settled = false;

    const failRequest = (status: number, message: string) => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      }
    };

    const processUploadBuffer = async (fileBuffer: Buffer) => {
      const receivedBytes = fileBuffer.length;
      if (receivedBytes === 0) {
        res.status(400).json({ error: 'Empty file received. Please select a valid image or video file.' });
        return;
      }
      if (receivedBytes > maxBytes) {
        res.status(413).json({
          error:
            resolvedType.mediaType === 'video'
              ? 'Video size must be 50 MB or less.'
              : 'Image size must be 10 MB or less.',
        });
        return;
      }
      if (!verifyMediaMagicBytes(fileBuffer, resolvedType.ext)) {
        res.status(400).json({
          error: 'File contents do not match the declared image/video format. Please upload a valid file.',
        });
        return;
      }
      const displayName = buildSanitizedMediaName(decodedTitle, decodedFileName, resolvedType.ext);
      const sb = getServerSupabaseClient();

      if (sb.configured && sb.client) {
        const ownerRes = await resolveSupabaseOwnerId(req.session!.userId);
        if (!ownerRes.ok) {
          res.status(502).json({ error: `Upload failed (owner sync error): ${ownerRes.error}` });
          return;
        }
        const uploaded = await uploadToSupabaseStorage({
          objectName: safeName,
          buffer: fileBuffer,
          contentType: resolveCanonicalContentType(resolvedType.ext),
        });
        if (!uploaded.ok) {
          res.status(502).json({ error: `Supabase Storage upload failed: ${uploaded.error}` });
          return;
        }

        const candidate: MediaAsset = {
          id: makeId('med'),
          ownerId: ownerRes.userId,
          fileName: displayName,
          fileUrl: uploaded.publicUrl,
          storagePath: uploaded.storagePath,
          mediaType: resolvedType.mediaType,
          sizeBytes: receivedBytes,
          storageProvider: 'cloud_storage',
          createdAt: new Date().toISOString(),
        };
        const inserted = await insertMediaAssetInSupabase(candidate);
        if (!inserted.ok) {
          await deleteFromSupabaseStorageByUrl(uploaded.publicUrl).catch(() => {});
          res.status(502).json({ error: `Saved file cleanup triggered — media_assets insert failed: ${inserted.error}` });
          return;
        }

        const db = getDb();
        db.mediaAssets.unshift(inserted.asset);
        saveDb(db);
        res.status(201).json({ asset: inserted.asset });
        return;
      }

      if (isServerlessRuntime()) {
        res.status(503).json({
          error: 'Supabase Storage is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on Netlify to persist uploads.',
        });
        return;
      }

      // Only reached in local dev when Supabase credentials are NOT configured
      const resolvedPath = path.resolve(UPLOADS_DIR, safeName);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid target file path.' });
        return;
      }
      fs.writeFileSync(resolvedPath, fileBuffer);
      const db = getDb();
      const asset: MediaAsset = {
        id: makeId('med'),
        ownerId: req.session!.userId,
        fileName: displayName,
        fileUrl: `/uploads/${safeName}`,
        mediaType: resolvedType.mediaType,
        sizeBytes: receivedBytes,
        storageProvider: 'local_disk',
        createdAt: new Date().toISOString(),
      };
      db.mediaAssets.unshift(asset);
      saveDb(db);
      res.status(201).json({ asset });
    };

    // Support serverless-http environments where binary body is already buffered
    if (Buffer.isBuffer(req.body)) {
      void processUploadBuffer(req.body).catch((err) => {
        console.error('Upload error:', err);
        if (!res.headersSent) res.status(500).json({ error: 'Upload failed. Please try again.' });
      });
      return;
    }

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      receivedBytes += chunk.length;
      if (receivedBytes > maxBytes) {
        req.pause();
        failRequest(
          413,
          resolvedType.mediaType === 'video'
            ? 'Video size must be 50 MB or less.'
            : 'Image size must be 10 MB or less.'
        );
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const fileBuffer = Buffer.concat(chunks, receivedBytes);
      chunks.length = 0;
      void processUploadBuffer(fileBuffer).catch((err) => {
        console.error('Upload error:', err);
        if (!res.headersSent) res.status(500).json({ error: 'Upload failed. Please try again.' });
      });
    });

    req.on('error', () => {
      failRequest(500, 'Upload interrupted. Please try again.');
    });
  });

  app.post('/api/upload', uploadLimiter, express.json({ limit: '30mb' }), requireAuth, async (req: AuthedRequest, res) => {
    const { dataUrl, fileName, title } = req.body ?? {};
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
      res.status(400).json({ error: 'Valid base64 dataUrl is required.' });
      return;
    }
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) {
      res.status(400).json({ error: 'Malformed file data payload.' });
      return;
    }
    const header = dataUrl.slice(5, commaIdx);
    const base64Body = dataUrl.slice(commaIdx + 1);
    if (!/;base64$/i.test(header)) {
      res.status(400).json({ error: 'Malformed base64 file encoding.' });
      return;
    }
    const mime = header.split(';')[0].trim().toLowerCase();
    const resolvedType = resolveUploadType(mime, String(fileName || ''));
    if (!resolvedType) {
      res.status(400).json({
        error: 'Unsupported file format. Allowed: PNG, JPG, WebP, GIF, MP4, WebM, MOV, M4V, OGV, MKV.',
      });
      return;
    }
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.length === 0) {
      res.status(400).json({ error: 'Empty file payload.' });
      return;
    }
    if (!verifyMediaMagicBytes(buffer, resolvedType.ext)) {
      res.status(400).json({
        error: 'File contents do not match the declared image/video format. Please upload a valid file.',
      });
      return;
    }
    const maxBytes = resolvedType.mediaType === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (buffer.length > maxBytes) {
      res.status(413).json({
        error:
          resolvedType.mediaType === 'video'
            ? 'Video size must be 50 MB or less.'
            : 'Image size must be 10 MB or less.',
      });
      return;
    }

    const safeName = `${crypto.randomUUID()}.${resolvedType.ext}`;
    const displayName = buildSanitizedMediaName(
      typeof title === 'string' ? title : undefined,
      String(fileName || safeName),
      resolvedType.ext
    );
    const sb = getServerSupabaseClient();

    if (sb.configured && sb.client) {
      const ownerRes = await resolveSupabaseOwnerId(req.session!.userId);
      if (!ownerRes.ok) {
        res.status(502).json({ error: `Upload failed (owner sync error): ${ownerRes.error}` });
        return;
      }
      const uploaded = await uploadToSupabaseStorage({
        objectName: safeName,
        buffer,
        contentType: resolveCanonicalContentType(resolvedType.ext),
      });
      if (!uploaded.ok) {
        res.status(502).json({ error: `Supabase Storage upload failed: ${uploaded.error}` });
        return;
      }
      const candidate: MediaAsset = {
        id: makeId('med'),
        ownerId: ownerRes.userId,
        fileName: displayName,
        fileUrl: uploaded.publicUrl,
        storagePath: uploaded.storagePath,
        mediaType: resolvedType.mediaType,
        sizeBytes: buffer.length,
        storageProvider: 'cloud_storage',
        createdAt: new Date().toISOString(),
      };
      const inserted = await insertMediaAssetInSupabase(candidate);
      if (!inserted.ok) {
        await deleteFromSupabaseStorageByUrl(uploaded.publicUrl).catch(() => {});
        res.status(502).json({ error: `Saved file cleanup triggered — media_assets insert failed: ${inserted.error}` });
        return;
      }
      const db = getDb();
      db.mediaAssets.unshift(inserted.asset);
      saveDb(db);
      res.status(201).json({ asset: inserted.asset });
      return;
    }

    if (isServerlessRuntime()) {
      res.status(503).json({
        error: 'Supabase Storage is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on Netlify to persist uploads.',
      });
      return;
    }

    const resolved = path.resolve(UPLOADS_DIR, safeName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid target file path.' });
      return;
    }
    fs.writeFileSync(resolved, buffer);

    const db = getDb();
    const asset: MediaAsset = {
      id: makeId('med'),
      ownerId: req.session!.userId,
      fileName: displayName,
      fileUrl: `/uploads/${safeName}`,
      mediaType: resolvedType.mediaType,
      sizeBytes: buffer.length,
      storageProvider: 'local_disk',
      createdAt: new Date().toISOString(),
    };
    db.mediaAssets.unshift(asset);
    saveDb(db);
    res.status(201).json({ asset });
  });

  // Direct-to-Supabase signed upload URL (bypasses Netlify Functions ~6 MB payload cap safely)
  app.post('/api/upload/signed-url', uploadLimiter, requireAuth, async (req: AuthedRequest, res) => {
    const { fileName, contentType, sizeBytes } = req.body ?? {};
    const resolvedType = resolveUploadType(String(contentType || ''), String(fileName || ''));
    if (!resolvedType) {
      res.status(400).json({
        error: 'Unsupported file format. Allowed: PNG, JPG, WebP, GIF, MP4, WebM, MOV, M4V, OGV, MKV.',
      });
      return;
    }
    const numericSize = Number(sizeBytes || 0);
    const maxBytes = resolvedType.mediaType === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (!Number.isFinite(numericSize) || numericSize <= 0 || numericSize > maxBytes) {
      res.status(numericSize > maxBytes ? 413 : 400).json({
        error:
          resolvedType.mediaType === 'video'
            ? 'Video size must be between 1 byte and 50 MB.'
            : 'Image size must be between 1 byte and 10 MB.',
      });
      return;
    }
    const sb = getServerSupabaseClient();
    if (!sb.configured || !sb.client) {
      res.status(503).json({
        error: 'Supabase Storage is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.',
      });
      return;
    }
    const objectName = `${crypto.randomUUID()}.${resolvedType.ext}`;
    const signed = await createSignedUploadUrlForSupabase({ objectName });
    if (!signed.ok) {
      res.status(502).json({ error: `Could not prepare Supabase upload URL: ${signed.error}` });
      return;
    }
    res.json({
      signedUrl: signed.signedUrl,
      token: signed.token,
      objectName: signed.objectName,
      publicUrl: signed.publicUrl,
      storagePath: signed.storagePath,
      contentType: resolveCanonicalContentType(resolvedType.ext),
      mediaType: resolvedType.mediaType,
      ext: resolvedType.ext,
    });
  });

  app.post('/api/upload/complete', uploadLimiter, requireAuth, async (req: AuthedRequest, res) => {
    const { objectName, fileName, title, sizeBytes } = req.body ?? {};
    const cleanObject = String(objectName || '').trim();
    if (!/^[a-f0-9-]{16,}\.[a-z0-9]{2,5}$/i.test(cleanObject)) {
      res.status(400).json({ error: 'Invalid upload object reference.' });
      return;
    }
    const ext = cleanObject.split('.').pop()!.toLowerCase();
    const resolvedType = EXT_MEDIA_TYPE[ext];
    if (!resolvedType) {
      res.status(400).json({ error: 'Unsupported uploaded file extension.' });
      return;
    }
    const sb = getServerSupabaseClient();
    if (!sb.configured || !sb.client) {
      res.status(503).json({ error: 'Supabase Storage is not configured on the server.' });
      return;
    }
    const check = await checkSupabaseStorageObjectExists(cleanObject);
    if (!check.ok) {
      res.status(502).json({ error: `Could not verify uploaded object: ${check.error}` });
      return;
    }
    if (!check.exists) {
      res.status(404).json({ error: 'Uploaded file was not found in Supabase Storage.' });
      return;
    }
    const ownerRes = await resolveSupabaseOwnerId(req.session!.userId);
    if (!ownerRes.ok) {
      res.status(502).json({ error: `Upload failed (owner sync error): ${ownerRes.error}` });
      return;
    }
    const { data: pub } = sb.client.storage.from('adwafa-media').getPublicUrl(cleanObject);
    const displayName = buildSanitizedMediaName(
      typeof title === 'string' ? title : undefined,
      String(fileName || cleanObject),
      resolvedType.ext
    );
    const verifiedSize = check.sizeBytes ?? (Number.isFinite(Number(sizeBytes)) ? Math.max(0, Number(sizeBytes)) : 0);
    const candidate: MediaAsset = {
      id: makeId('med'),
      ownerId: ownerRes.userId,
      fileName: displayName,
      fileUrl: pub.publicUrl,
      storagePath: `adwafa-media/${cleanObject}`,
      mediaType: resolvedType.mediaType,
      sizeBytes: verifiedSize,
      storageProvider: 'cloud_storage',
      createdAt: new Date().toISOString(),
    };
    const inserted = await insertMediaAssetInSupabase(candidate);
    if (!inserted.ok) {
      await deleteFromSupabaseStorageByUrl(pub.publicUrl).catch(() => {});
      res.status(502).json({ error: `Saved file cleanup triggered — media_assets insert failed: ${inserted.error}` });
      return;
    }
    const db = getDb();
    db.mediaAssets.unshift(inserted.asset);
    saveDb(db);
    res.status(201).json({ asset: inserted.asset });
  });

  // =========================================================================
  // ADVERTISER DASHBOARD API
  // =========================================================================
  app.get('/api/advertiser/overview', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const [slotsRes, campRes, mediaRes, payRes, invRes, trkRes, pricingRes, upiRes] = await Promise.all([
        listBannerSlotsFromSupabase(),
        listCampaignsFromSupabase(),
        listMediaAssetsFromSupabase(),
        listPaymentsFromSupabase(),
        listInvoicesFromSupabase(),
        listTrackingEventsFromSupabase(200),
        loadPricingFromSupabase(),
        loadUpiConfigFromSupabase(),
      ]);
      if (slotsRes.ok && slotsRes.slots.length > 0) db.mainBannerSlots = slotsRes.slots;
      if (campRes.ok) db.campaigns = campRes.campaigns;
      if (mediaRes.ok) db.mediaAssets = mediaRes.assets;
      if (payRes.ok) db.payments = payRes.payments;
      if (invRes.ok) db.invoices = invRes.invoices;
      if (trkRes.ok) db.trackingEvents = trkRes.events;
      if (pricingRes.ok && pricingRes.pricing) {
        db.pricing = {
          ...db.pricing,
          ...pricingRes.pricing,
          main_banner: { ...db.pricing.main_banner, ...(pricingRes.pricing.main_banner ?? {}) },
        };
      }
      if (upiRes.ok && upiRes.config) db.upiConfig = { ...db.upiConfig, ...upiRes.config };
    }
    const uid = req.session!.userId;
    const campaigns = db.campaigns.filter((c) => c.advertiserId === uid);
    const payments = db.payments.filter((p) => p.advertiserId === uid);
    const invoices = db.invoices.filter((i) => i.advertiserId === uid);
    const mediaAssets = db.mediaAssets.filter((m) => m.ownerId === uid);
    const campIds = new Set(campaigns.map((c) => c.id));
    const events = db.trackingEvents.filter((t) => campIds.has(t.campaignId)).slice(0, 100);

    const slots = db.mainBannerSlots.map((s) => {
      const assigned = s.campaignId ? db.campaigns.find((c) => c.id === s.campaignId && isCampaignEligible(c)) : undefined;
      return {
        slotNumber: s.slotNumber,
        occupied: Boolean(assigned),
        ownedByMe: Boolean(assigned && campIds.has(assigned.id)),
        startDate: assigned?.startDate ?? null,
        endDate: assigned?.endDate ?? null,
        daysLeft: assigned ? calcDaysLeft(assigned.endDate) : null,
      };
    });

    const activeVideos = db.campaigns
      .filter(
        (c) =>
          c.format === 'video_ad' &&
          c.paymentStatus === 'paid' &&
          ['active', 'paused', 'pending_review'].includes(c.status)
      )
      .sort((a, b) => a.endDate.localeCompare(b.endDate));
    const videoSchedule = {
      activeCount: activeVideos.length,
      maxSlots: MAX_VIDEO_AD_SLOTS,
      availableSlots: Math.max(0, MAX_VIDEO_AD_SLOTS - activeVideos.length),
      isFull: activeVideos.length >= MAX_VIDEO_AD_SLOTS,
      earliestEndDate: activeVideos[0]?.endDate ?? null,
      latestEndDate: activeVideos[activeVideos.length - 1]?.endDate ?? null,
      earliestDaysLeft: activeVideos[0] ? calcDaysLeft(activeVideos[0].endDate) : null,
      occupiedSlots: activeVideos.slice(0, MAX_VIDEO_AD_SLOTS).map((c, idx) => ({
        slot: idx + 1,
        startDate: c.startDate,
        endDate: c.endDate,
        daysLeft: calcDaysLeft(c.endDate),
        ownedByMe: c.advertiserId === req.session!.userId,
      })),
    };

    const eligibleVideoBannerSlots = Array.from(
      new Set(
        campaigns
          .filter(
            (c) =>
              c.format === 'main_banner' &&
              c.mediaType === 'image' &&
              c.paymentStatus === 'paid' &&
              ['active', 'paused', 'pending_review'].includes(c.status) &&
              typeof c.slotNumber === 'number' &&
              c.slotNumber >= 1 &&
              c.slotNumber <= 6
          )
          .map((c) => c.slotNumber as number)
      )
    ).sort((a, b) => a - b);

    res.json({
      campaigns,
      payments,
      invoices,
      mediaAssets,
      events,
      slots,
      eligibleVideoBannerSlots,
      videoSchedule,
      pricing: db.pricing,
      upiConfig: db.upiConfig,
      integrations: getAdwafaIntegrationStatus(),
    });
  });

  app.post('/api/advertiser/campaigns', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.session!.userId);
    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    const b = req.body ?? {};
    const validFormats: AdFormat[] = [
      'main_banner',
      'small_banner',
      'native_ad',
      'sticky_ad',
      'interstitial_ad',
      'sponsored_reminder',
      'video_ad',
    ];
    const format: AdFormat = validFormats.includes(b.format) ? b.format : 'main_banner';
    const pricingModel: PricingModel =
      format === 'video_ad'
        ? b.pricingModel === 'monthly' ? 'monthly' : 'cpv'
        : b.pricingModel === 'monthly' ? 'monthly' : 'cpc';

    const title = String(b.title ?? '').trim().slice(0, 120);
    const description = String(b.description ?? '').trim().slice(0, 300);
    const targetWebsiteUrl = String(b.targetWebsiteUrl ?? '').trim().slice(0, 500);
    const mediaUrl = String(b.mediaUrl ?? '').trim();
    const thumbnailUrl = b.thumbnailUrl ? String(b.thumbnailUrl).trim() : '';

    if (!title || !isValidHttpUrl(targetWebsiteUrl)) {
      res.status(400).json({ error: 'Campaign headline and valid destination URL (http:// or https://) are required.' });
      return;
    }
    if (!isSafeMediaUrl(mediaUrl)) {
      res.status(400).json({ error: 'Please upload an image/video or provide a valid http(s) media URL.' });
      return;
    }

    const isVideoMedia = b.mediaType === 'video' || VIDEO_EXT_PATTERN.test(mediaUrl);
    const pricingTier = db.pricing[format];
    const monthlyPackagePrice =
      format === 'main_banner' && isVideoMedia
        ? (db.pricing.main_banner.videoMonthlyPrice ?? 1800)
        : pricingTier.monthlyPrice;
    const unitRate =
      pricingModel === 'monthly'
        ? 0
        : format === 'video_ad'
          ? db.pricing.video_ad.cpvPrice
          : format === 'main_banner' && isVideoMedia
            ? (db.pricing.main_banner.videoCpcPrice ?? db.pricing.main_banner.cpcPrice)
            : db.pricing[format].cpcPrice;

    const requestedBudget = Number(b.budget || 0);
    const requiredAmount = pricingModel === 'monthly' ? monthlyPackagePrice : Math.max(500, requestedBudget);

    let slotNumber: number | null = null;
    if (format === 'main_banner') {
      const sn = Number(b.slotNumber);
      if (sn >= 1 && sn <= 6) slotNumber = Math.floor(sn);
    }

    // Strict business rule: Main Banner video add-on is only allowed for advertisers
    // who already have a paid Main Banner image ad (separate charges apply).
    if (format === 'main_banner' && isVideoMedia) {
      const sbCheck = getServerSupabaseClient();
      if (sbCheck.configured && sbCheck.client) {
        const remoteCamps = await listCampaignsFromSupabase();
        if (remoteCamps.ok) db.campaigns = remoteCamps.campaigns;
      }
      const myImageBanners = db.campaigns.filter(
        (c) =>
          c.advertiserId === user.id &&
          c.format === 'main_banner' &&
          c.mediaType === 'image' &&
          c.paymentStatus === 'paid' &&
          ['active', 'paused', 'pending_review'].includes(c.status)
      );
      if (myImageBanners.length === 0) {
        res.status(403).json({
          error:
            'To add a Video on Main Banner, you must first place and pay for a Main Banner Image ad. Both carry separate charges.',
        });
        return;
      }
      const eligibleSlots = Array.from(
        new Set(myImageBanners.map((c) => c.slotNumber).filter((n): n is number => typeof n === 'number' && n >= 1 && n <= 6))
      ).sort((a, b) => a - b);
      if (slotNumber !== null && eligibleSlots.length > 0 && !eligibleSlots.includes(slotNumber)) {
        res.status(403).json({
          error: `Main Banner Video add-on can only be attached to your booked Main Banner image slot(s): #${eligibleSlots.join(', #')}.`,
        });
        return;
      }
      if (slotNumber === null && eligibleSlots.length > 0) {
        slotNumber = eligibleSlots[0];
      }
    }

    // Strict business rule: Up to 3 paid video_ad advertisers can run simultaneously.
    if (format === 'video_ad') {
      const sbCheck = getServerSupabaseClient();
      if (sbCheck.configured && sbCheck.client) {
        const remoteCamps = await listCampaignsFromSupabase();
        if (remoteCamps.ok) db.campaigns = remoteCamps.campaigns;
      }
      const activeVideoAds = db.campaigns
        .filter(
          (c) =>
            c.format === 'video_ad' &&
            c.paymentStatus === 'paid' &&
            ['active', 'paused', 'pending_review'].includes(c.status)
        )
        .sort((a, b) => a.endDate.localeCompare(b.endDate));
      if (activeVideoAds.length >= MAX_VIDEO_AD_SLOTS) {
        const earliest = activeVideoAds[0];
        const daysLeft = calcDaysLeft(earliest.endDate) ?? 0;
        res.status(409).json({
          error: `All ${MAX_VIDEO_AD_SLOTS} Video Ad slots are currently occupied. Next slot opens after ${earliest.endDate} (${daysLeft} day${daysLeft === 1 ? '' : 's'} left).`,
        });
        return;
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    const nextMonth = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

    const camp: Campaign = {
      id: makeId('cmp'),
      advertiserId: user.id,
      advertiserName: user.fullName,
      advertiserEmail: user.email,
      companyName: user.companyName || user.fullName,
      title,
      description,
      ctaLabel: String(b.ctaLabel || 'Visit Website').trim().slice(0, 40),
      targetWebsiteUrl,
      format,
      pricingModel,
      slotNumber,
      mediaUrl,
      thumbnailUrl: thumbnailUrl && isSafeMediaUrl(thumbnailUrl) ? thumbnailUrl : undefined,
      mediaType:
        b.mediaType === 'video' || VIDEO_EXT_PATTERN.test(mediaUrl)
          ? 'video'
          : 'image',
      frequencyCapPerSession: Math.min(20, Math.max(1, Number(b.frequencyCapPerSession || 10))),
      cooldownSeconds: Math.max(60, Number(b.cooldownMinutes || 2) * 60),
      unitRate,
      monthlyPackagePrice,
      budget: requiredAmount,
      amountSpent: 0,
      remainingBalance: 0, // funded only after verified payment!
      impressions: 0,
      clicks: 0,
      videoViews: 0,
      blockedClicks: 0,
      blockedImpressions: 0,
      startDate: String(b.startDate || today),
      endDate: String(b.endDate || nextMonth),
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      adminNote: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const ownerRes = await ensureUserInSupabase(user);
      if (!ownerRes.ok) {
        res.status(502).json({ error: `Could not sync advertiser account to Supabase: ${ownerRes.error}` });
        return;
      }
      camp.advertiserId = ownerRes.userId;
      const saved = await upsertCampaignInSupabase(camp);
      if (!saved.ok) {
        res.status(502).json({ error: `Could not save campaign in Supabase: ${saved.error}` });
        return;
      }
      db.campaigns.unshift(saved.campaign);
      logActivity(user.email, 'advertiser', 'CREATE_CAMPAIGN', `Created ${format} campaign "${saved.campaign.title}" (₹${requiredAmount})`);
      saveDb(db);
      res.status(201).json({ campaign: saved.campaign, requiredAmountInr: requiredAmount });
      return;
    }

    db.campaigns.unshift(camp);
    logActivity(user.email, 'advertiser', 'CREATE_CAMPAIGN', `Created ${format} campaign "${camp.title}" (₹${requiredAmount})`);
    saveDb(db);
    res.status(201).json({ campaign: camp, requiredAmountInr: requiredAmount });
  });

  app.patch('/api/advertiser/campaigns/:id', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const camp = db.campaigns.find((c) => c.id === req.params.id && c.advertiserId === req.session!.userId);
    if (!camp) {
      res.status(404).json({ error: 'Campaign not found.' });
      return;
    }
    const { status } = req.body ?? {};
    if (status === 'paused' && camp.status === 'active') {
      camp.status = 'paused';
    } else if (status === 'active' && camp.status === 'paused' && camp.paymentStatus === 'paid') {
      camp.status = 'active';
    }
    camp.updatedAt = new Date().toISOString();
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const saved = await upsertCampaignInSupabase(camp);
      if (!saved.ok) {
        res.status(502).json({ error: `Could not update campaign in Supabase: ${saved.error}` });
        return;
      }
    }
    invalidatePublicSiteDataCache();
    saveDb(db);
    res.json({ campaign: camp });
  });

  // Razorpay Order Creation
  app.post('/api/advertiser/payments/razorpay/order', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const sb = getServerSupabaseClient();
    await hydrateUsersFromSupabase(db);
    const { campaignId, amountInr } = req.body ?? {};
    const user = db.users.find((u) => u.id === req.session!.userId);
    let camp: Campaign | null = null;
    if (campaignId && sb.configured && sb.client) {
      const remote = await getCampaignByIdFromSupabase(String(campaignId));
      if (!remote.ok) {
        res.status(502).json({ error: `Could not read campaign from Supabase: ${remote.error}` });
        return;
      }
      if (remote.campaign && remote.campaign.advertiserId === req.session!.userId) {
        camp = remote.campaign;
      }
    } else if (campaignId) {
      camp = db.campaigns.find((c) => c.id === campaignId && c.advertiserId === req.session!.userId) || null;
    }
    if (!user || (campaignId && !camp)) {
      res.status(404).json({ error: 'Campaign or account not found.' });
      return;
    }
    const amt = Number(amountInr ?? camp?.budget ?? 0);
    if (!Number.isFinite(amt) || amt < 100) {
      res.status(400).json({ error: 'Minimum payment amount is ₹100.' });
      return;
    }
    if (camp) {
      const minRequired = getMinimumRequiredPaymentInr(camp);
      if (amt < minRequired) {
        res.status(400).json({
          error: `Minimum payment required for this campaign is ₹${minRequired.toLocaleString('en-IN')}.`,
        });
        return;
      }
    }

    const orderRes = await createRazorpayOrder({
      amountInr: amt,
      receipt: `adw_${camp?.id ?? user.id}_${Date.now()}`,
      notes: { advertiserEmail: user.email, campaignId: camp?.id ?? '' },
    });

    if (!orderRes.ok) {
      res.status(503).json({ error: orderRes.error, razorpayConfigured: false });
      return;
    }

    let payment: PaymentRecord = {
      id: makeId('pay'),
      campaignId: camp?.id ?? null,
      advertiserId: user.id,
      advertiserEmail: user.email,
      companyName: user.companyName || user.fullName,
      description: camp ? `${camp.title} (${camp.format.replace(/_/g, ' ')})` : 'ADWAFA Ad Wallet Deposit',
      amountInr: Math.round(amt * 100) / 100,
      provider: 'razorpay',
      razorpayOrderId: orderRes.orderId,
      referenceNumber: orderRes.orderId,
      status: 'created',
      createdAt: new Date().toISOString(),
    };
    if (sb.configured && sb.client) {
      const saved = await insertPaymentInSupabase(payment);
      if (!saved.ok) {
        res.status(502).json({ error: `Could not persist Razorpay order in Supabase: ${saved.error}` });
        return;
      }
      payment = saved.payment;
    }
    db.payments.unshift(payment);
    saveDb(db);

    res.json({
      paymentId: payment.id,
      orderId: orderRes.orderId,
      keyId: orderRes.keyId,
      amountPaise: orderRes.amountPaise,
      currency: 'INR',
      prefill: { name: user.fullName, email: user.email, contact: user.phone },
    });
  });

  // Razorpay Server-Side Signature Verification (idempotent + atomic)
  app.post('/api/advertiser/payments/razorpay/verify', requireAuth, async (req: AuthedRequest, res) => {
    const { paymentId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body ?? {};
    if (!paymentId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      res.status(400).json({ error: 'Missing Razorpay verification parameters.' });
      return;
    }
    const safePayId = String(paymentId);
    await withKeyLock(`pay:${safePayId}`, async () => {
      const db = getDb();
      const sb = getServerSupabaseClient();
      let payment: PaymentRecord | null = null;
      if (sb.configured && sb.client) {
        const found = await getPaymentByIdFromSupabase(safePayId);
        if (!found.ok) {
          res.status(502).json({ error: `Could not load payment from Supabase: ${found.error}` });
          return;
        }
        payment = found.payment;
      } else {
        payment = db.payments.find((p) => p.id === safePayId) || null;
      }
      if (!payment || payment.advertiserId !== req.session!.userId || payment.razorpayOrderId !== razorpay_order_id) {
        res.status(404).json({ error: 'Payment record not found.' });
        return;
      }
      const valid = verifyRazorpaySignature({
        orderId: String(razorpay_order_id),
        paymentId: String(razorpay_payment_id),
        signature: String(razorpay_signature),
      });
      if (!valid) {
        if (payment.status !== 'paid') {
          payment.status = 'failed';
          if (sb.configured && sb.client) {
            await updatePaymentStatusInSupabase(payment.id, 'failed');
          }
          saveDb(db);
        }
        res.status(400).json({ error: 'Razorpay signature verification failed.' });
        return;
      }

      // Strict idempotency guard: never credit a campaign twice for the same payment
      if (payment.status === 'paid') {
        const existingInv = db.invoices.find((i) => i.paymentId === payment!.id) || null;
        res.json({ payment, invoice: existingInv, alreadyVerified: true });
        return;
      }

      const verifiedAt = new Date().toISOString();
      if (sb.configured && sb.client) {
        const atomic = await markPaymentPaidAtomicallyInSupabase({
          id: payment.id,
          razorpayPaymentId: String(razorpay_payment_id),
          referenceNumber: String(razorpay_payment_id),
          verifiedAt,
        });
        if (!atomic.ok) {
          res.status(502).json({ error: `Could not verify payment in Supabase: ${atomic.error}` });
          return;
        }
        if (!atomic.transitioned) {
          const existingInv = db.invoices.find((i) => i.paymentId === payment!.id) || null;
          res.json({ payment: atomic.payment || payment, invoice: existingInv, alreadyVerified: true });
          return;
        }
        payment = atomic.payment;
      } else {
        payment.status = 'paid';
        payment.razorpayPaymentId = String(razorpay_payment_id);
        payment.referenceNumber = String(razorpay_payment_id);
        payment.verifiedAt = verifiedAt;
      }

      const idx = db.payments.findIndex((p) => p.id === payment!.id);
      if (idx !== -1) db.payments[idx] = payment;
      else db.payments.unshift(payment);

      const act = await activateCampaignAfterPayment(db, payment.campaignId, payment.amountInr);
      if (!act.ok) {
        res.status(502).json({ error: `Payment verified, but campaign activation sync failed: ${act.error}` });
        return;
      }
      const invRes = await generateInvoiceForPayment(db, payment);
      if (!invRes.ok) {
        res.status(502).json({ error: `Payment verified, but invoice sync failed: ${invRes.error}` });
        return;
      }
      await recordActivity(
        payment.advertiserEmail,
        'advertiser',
        'RAZORPAY_VERIFIED',
        `Verified ₹${payment.amountInr} (${payment.razorpayPaymentId})`
      );
      saveDb(db);
      res.json({ payment, invoice: invRes.invoice });
    });
  });

  // Manual UPI / Bank Payment Reference Submission (Direct UPI QR + UTR verification)
  app.post('/api/advertiser/payments/manual', requireAuth, async (req: AuthedRequest, res) => {
    const { campaignId, amountInr, referenceNumber, screenshotUrl } = req.body ?? {};
    const cleanRef = String(referenceNumber || '').trim().slice(0, 120);
    if (cleanRef.length < 6) {
      res.status(400).json({ error: 'Valid UPI UTR / Bank transaction reference (min 6 characters) is required.' });
      return;
    }
    const db = getDb();
    const sb = getServerSupabaseClient();
    const user = db.users.find((u) => u.id === req.session!.userId);
    let camp: Campaign | null = null;
    if (campaignId && sb.configured && sb.client) {
      const remote = await getCampaignByIdFromSupabase(String(campaignId));
      if (!remote.ok) {
        res.status(502).json({ error: `Could not read campaign from Supabase: ${remote.error}` });
        return;
      }
      if (remote.campaign && remote.campaign.advertiserId === req.session!.userId) {
        camp = remote.campaign;
      }
    } else if (campaignId) {
      camp = db.campaigns.find((c) => c.id === campaignId && c.advertiserId === req.session!.userId) || null;
    }
    if (!user || (campaignId && !camp)) {
      res.status(404).json({ error: 'Campaign or user not found.' });
      return;
    }
    const amt = Number(amountInr ?? camp?.budget ?? 0);
    if (!Number.isFinite(amt) || amt < 1 || amt > 500000) {
      res.status(400).json({ error: 'Payment amount must be between ₹1 and ₹5,00,000.' });
      return;
    }
    if (camp) {
      const minRequired = getMinimumRequiredPaymentInr(camp);
      if (amt < minRequired) {
        res.status(400).json({
          error: `Minimum payment required for this campaign is ₹${minRequired.toLocaleString('en-IN')}.`,
        });
        return;
      }
    }
    if (sb.configured && sb.client) {
      const remotePays = await listPaymentsFromSupabase();
      if (remotePays.ok) db.payments = remotePays.payments;
    }
    const dup = db.payments.find(
      (p) => p.status !== 'failed' && p.referenceNumber.toLowerCase() === cleanRef.toLowerCase()
    );
    if (dup) {
      res.status(409).json({ error: 'This UTR / Transaction Reference ID has already been submitted.' });
      return;
    }
    let safeScreenshot: string | undefined;
    if (typeof screenshotUrl === 'string' && screenshotUrl.trim()) {
      if (!isSafeMediaUrl(screenshotUrl)) {
        res.status(400).json({ error: 'Payment screenshot must be a valid uploaded image or https URL.' });
        return;
      }
      safeScreenshot = screenshotUrl.trim().slice(0, 1000);
    }

    let payment: PaymentRecord = {
      id: makeId('pay'),
      campaignId: camp?.id ?? null,
      advertiserId: user.id,
      advertiserEmail: user.email,
      companyName: user.companyName || user.fullName,
      payerName: user.fullName,
      payerPhone: user.phone,
      description: camp ? `${camp.title} (${camp.format.replace(/_/g, ' ')})` : 'ADWAFA Ad Deposit',
      amountInr: Math.round(amt * 100) / 100,
      provider: 'manual_upi_bank',
      upiIdUsed: db.upiConfig.upiId || undefined,
      screenshotUrl: safeScreenshot,
      referenceNumber: cleanRef,
      status: 'pending_verification',
      createdAt: new Date().toISOString(),
    };

    if (sb.configured && sb.client) {
      const savedPay = await insertPaymentInSupabase(payment);
      if (!savedPay.ok) {
        if (savedPay.code === '23505') {
          res.status(409).json({ error: 'This UTR / Transaction Reference ID has already been submitted.' });
          return;
        }
        res.status(502).json({ error: `Could not save manual payment in Supabase: ${savedPay.error}` });
        return;
      }
      payment = savedPay.payment;
    }
    db.payments.unshift(payment);

    if (camp) {
      camp.paymentStatus = 'pending_verification';
      if (camp.status === 'pending_payment') camp.status = 'pending_review';
      camp.updatedAt = new Date().toISOString();
      if (sb.configured && sb.client) {
        const savedCamp = await upsertCampaignInSupabase(camp);
        if (!savedCamp.ok) {
          res.status(502).json({ error: `Payment saved, but campaign status sync failed: ${savedCamp.error}` });
          return;
        }
        camp = savedCamp.campaign;
      }
      const cIdx = db.campaigns.findIndex((c) => c.id === camp!.id);
      if (cIdx !== -1) db.campaigns[cIdx] = camp;
      invalidatePublicSiteDataCache();
    }

    const invRes = await generateInvoiceForPayment(db, payment);
    if (!invRes.ok) {
      res.status(502).json({ error: `Payment saved, but invoice sync failed: ${invRes.error}` });
      return;
    }
    await recordActivity(
      user.email,
      'advertiser',
      'MANUAL_PAYMENT_SUBMITTED',
      `Submitted ₹${payment.amountInr} ref ${payment.referenceNumber}`
    );
    saveDb(db);
    res.status(201).json({
      payment,
      invoice: invRes.invoice,
      message: 'UPI payment reference submitted for Owner verification. Your ad will go live once verified and approved.',
    });
  });

  // =========================================================================
  // OWNER-ONLY ADMIN PORTAL API
  // =========================================================================
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
    const db = getDb();
    const now = new Date();
    const thisMonth = now.toISOString().slice(0, 7);

    let serviceRequests = db.serviceRequests;
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const [
        srRes,
        slotsRes,
        campRes,
        mediaRes,
        siteRes,
        usersRes,
        inqRes,
        payRes,
        invRes,
        trkRes,
        logRes,
        pricingRes,
        upiRes,
      ] = await Promise.all([
        sb.client.from('service_requests').select('*').order('created_at', { ascending: false }),
        listBannerSlotsFromSupabase(),
        listCampaignsFromSupabase(),
        listMediaAssetsFromSupabase(),
        loadSiteBundleFromSupabase(),
        listUsersFromSupabase(),
        listInquiriesFromSupabase(),
        listPaymentsFromSupabase(),
        listInvoicesFromSupabase(),
        listTrackingEventsFromSupabase(200),
        listActivityLogsFromSupabase(100),
        loadPricingFromSupabase(),
        loadUpiConfigFromSupabase(),
      ]);
      if (!srRes.error && Array.isArray(srRes.data)) {
        serviceRequests = srRes.data.map((row) => mapServiceRequestRow(row as Record<string, unknown>));
      }
      if (slotsRes.ok && slotsRes.slots.length > 0) db.mainBannerSlots = slotsRes.slots;
      if (campRes.ok) db.campaigns = campRes.campaigns;
      if (mediaRes.ok) db.mediaAssets = mediaRes.assets;
      if (siteRes.ok && siteRes.exists) {
        if (siteRes.bundle.content) db.siteContent = { ...db.siteContent, ...siteRes.bundle.content };
        db.ownerVideoAds = siteRes.bundle.ownerVideoAds;
      }
      if (usersRes.ok) {
        for (const ru of usersRes.users) {
          if (!db.users.some((lu) => lu.id === ru.id || lu.email.toLowerCase() === ru.email.toLowerCase())) {
            db.users.push(ru);
          }
        }
      }
      if (inqRes.ok) db.inquiries = inqRes.inquiries;
      if (payRes.ok) db.payments = payRes.payments;
      if (invRes.ok) db.invoices = invRes.invoices;
      if (trkRes.ok) db.trackingEvents = trkRes.events;
      if (logRes.ok) db.activityLogs = logRes.logs;
      if (pricingRes.ok && pricingRes.pricing) {
        db.pricing = {
          ...db.pricing,
          ...pricingRes.pricing,
          main_banner: { ...db.pricing.main_banner, ...(pricingRes.pricing.main_banner ?? {}) },
        };
      }
      if (upiRes.ok && upiRes.config) db.upiConfig = { ...db.upiConfig, ...upiRes.config };
    }

    const paidPayments = db.payments.filter((p) => p.status === 'paid');
    const totalRevenueInr = paidPayments.reduce((s, p) => s + p.amountInr, 0);
    const monthlyIncomeInr = paidPayments
      .filter((p) => (p.verifiedAt || p.createdAt).startsWith(thisMonth))
      .reduce((s, p) => s + p.amountInr, 0);

    const totalImpressions = db.campaigns.reduce((s, c) => s + c.impressions, 0);
    const totalClicks = db.campaigns.reduce((s, c) => s + c.clicks, 0);
    const totalVideoViews = db.campaigns.reduce((s, c) => s + c.videoViews, 0);
    const totalBlockedClicks = db.campaigns.reduce((s, c) => s + c.blockedClicks, 0);

    res.json({
      metrics: {
        totalRevenueInr,
        monthlyIncomeInr,
        pendingPaymentsCount: db.payments.filter((p) => p.status === 'pending_verification').length,
        totalAdvertisers: db.users.filter((u) => u.role === 'advertiser').length,
        totalCampaigns: db.campaigns.length,
        activeCampaigns: db.campaigns.filter((c) => c.status === 'active').length,
        pendingReviewCount: db.campaigns.filter((c) => c.status === 'pending_review').length,
        totalImpressions,
        totalClicks,
        totalVideoViews,
        totalBlockedClicks,
        newInquiriesCount: db.inquiries.filter((i) => i.status === 'new').length,
        newServiceRequestsCount: serviceRequests.filter((s) => s.status === 'new').length,
      },
      advertisers: db.users.filter((u) => u.role === 'advertiser').map(sanitizeUser),
      campaigns: db.campaigns,
      mainBannerSlots: db.mainBannerSlots,
      payments: db.payments,
      invoices: db.invoices,
      inquiries: db.inquiries,
      serviceRequests,
      mediaAssets: db.mediaAssets,
      ownerVideoAds: db.ownerVideoAds,
      trackingEvents: db.trackingEvents.slice(0, 200),
      pricing: db.pricing,
      content: db.siteContent,
      upiConfig: db.upiConfig,
      activityLogs: db.activityLogs.slice(0, 100),
      integrations: getAdwafaIntegrationStatus(),
    });
  });

  app.patch('/api/admin/campaigns/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const camp = db.campaigns.find((c) => c.id === req.params.id);
    if (!camp) {
      res.status(404).json({ error: 'Campaign not found.' });
      return;
    }
    const b = req.body ?? {};
    let touchedSlot: typeof db.mainBannerSlots[number] | null = null;
    if (b.status && ['pending_payment', 'pending_review', 'active', 'paused', 'rejected', 'budget_exhausted', 'completed'].includes(b.status)) {
      if (b.status === 'active' && camp.paymentStatus !== 'paid') {
        res.status(402).json({
          error: 'Payment required before activation. Verify this advertiser\'s payment in Payments & UPI QR first.',
        });
        return;
      }
      camp.status = b.status as CampaignStatus;
      if (camp.status === 'active' && camp.pricingModel !== 'monthly' && camp.remainingBalance <= 0 && camp.amountSpent === 0) {
        camp.remainingBalance = camp.budget;
      }
      if (camp.status === 'active' && camp.format === 'main_banner' && camp.slotNumber) {
        const slot = db.mainBannerSlots.find((s) => s.slotNumber === camp.slotNumber);
        if (slot && (!slot.campaignId || b.assignSlot)) {
          slot.campaignId = camp.id;
          touchedSlot = slot;
        }
      }
    }
    if (b.slotNumber !== undefined) {
      const sn = b.slotNumber === null ? null : Number(b.slotNumber);
      camp.slotNumber = sn && sn >= 1 && sn <= 6 ? Math.floor(sn) : null;
    }
    if (b.mediaUrl !== undefined) {
      const candidateMedia = String(b.mediaUrl).trim();
      if (!candidateMedia || !isSafeMediaUrl(candidateMedia)) {
        res.status(400).json({ error: 'Invalid campaign media URL. Provide an uploaded file or valid http(s) URL.' });
        return;
      }
      camp.mediaUrl = candidateMedia;
    }
    if (b.adminNote !== undefined) camp.adminNote = String(b.adminNote).slice(0, 500);
    if (typeof b.addBudgetInr === 'number' && b.addBudgetInr > 0) {
      camp.budget = Number((camp.budget + b.addBudgetInr).toFixed(2));
      camp.remainingBalance = Number((camp.remainingBalance + b.addBudgetInr).toFixed(2));
      if (camp.status === 'budget_exhausted' && camp.remainingBalance >= camp.unitRate) {
        camp.status = 'active';
      }
    }
    camp.updatedAt = new Date().toISOString();

    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const saved = await upsertCampaignInSupabase(camp);
      if (!saved.ok) {
        res.status(502).json({ error: `Could not update campaign in Supabase: ${saved.error}` });
        return;
      }
      if (touchedSlot) {
        const slotSaved = await upsertBannerSlotInSupabase(touchedSlot);
        if (!slotSaved.ok) {
          res.status(502).json({ error: `Campaign saved, but banner slot sync failed: ${slotSaved.error}` });
          return;
        }
      }
    }

    invalidatePublicSiteDataCache();
    await recordActivity(req.session!.email, 'admin', 'UPDATE_CAMPAIGN', `Campaign "${camp.title}" -> status: ${camp.status}`);
    saveDb(db);
    res.json({ campaign: camp });
  });

  app.delete('/api/admin/campaigns/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const target = db.campaigns.find((c) => c.id === req.params.id);
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      for (const slot of db.mainBannerSlots) {
        if (slot.campaignId === req.params.id) {
          slot.campaignId = null;
          await upsertBannerSlotInSupabase(slot);
        }
      }
      const del = await deleteCampaignInSupabase(req.params.id);
      if (!del.ok) {
        res.status(502).json({ error: `Could not delete campaign from Supabase: ${del.error}` });
        return;
      }
    } else {
      for (const slot of db.mainBannerSlots) {
        if (slot.campaignId === req.params.id) slot.campaignId = null;
      }
    }
    db.campaigns = db.campaigns.filter((c) => c.id !== req.params.id);
    if (target) {
      logActivity(req.session!.email, 'admin', 'DELETE_CAMPAIGN', `Deleted campaign "${target.title}"`);
    }
    invalidatePublicSiteDataCache();
    saveDb(db);
    res.json({ ok: true });
  });

  app.put('/api/admin/slots/:slotNumber', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const sn = Number(req.params.slotNumber);
    const db = getDb();
    const slot = db.mainBannerSlots.find((s) => s.slotNumber === sn);
    if (!slot) {
      res.status(404).json({ error: 'Slot must be between 1 and 6.' });
      return;
    }
    const b = req.body ?? {};
    let touchedCampaign: Campaign | null = null;
    if (b.campaignId === null || b.campaignId === '') {
      slot.campaignId = null;
    } else if (typeof b.campaignId === 'string') {
      const camp = db.campaigns.find((c) => c.id === b.campaignId);
      if (!camp) {
        res.status(404).json({ error: 'Assigned campaign not found.' });
        return;
      }
      if (camp.paymentStatus !== 'paid') {
        res.status(402).json({
          error: 'Cannot place an unpaid ad on a homepage banner slot. Verify payment first.',
        });
        return;
      }
      slot.campaignId = camp.id;
      camp.slotNumber = sn;
      camp.updatedAt = new Date().toISOString();
      touchedCampaign = camp;
    }
    if (b.fallbackTag !== undefined) slot.fallbackTag = String(b.fallbackTag).trim().slice(0, 100);
    if (b.fallbackHeading !== undefined) slot.fallbackHeading = String(b.fallbackHeading).trim().slice(0, 140);
    if (b.fallbackDescription !== undefined) slot.fallbackDescription = String(b.fallbackDescription).trim().slice(0, 320);
    if (b.fallbackCtaLabel !== undefined) slot.fallbackCtaLabel = String(b.fallbackCtaLabel).trim().slice(0, 50);
    if (b.fallbackCtaPath !== undefined) {
      const candidateLink = String(b.fallbackCtaPath).trim();
      if (!isSafeCtaLink(candidateLink)) {
        res.status(400).json({
          error: 'Banner website link must be an internal path (e.g. /banner-ads) or a valid https:// / http:// URL.',
        });
        return;
      }
      slot.fallbackCtaPath = (candidateLink || '/banner-ads').slice(0, 500);
    }
    if (b.fallbackImageUrl !== undefined) {
      const candidateMedia = String(b.fallbackImageUrl).trim();
      if (candidateMedia && !isSafeMediaUrl(candidateMedia)) {
        res.status(400).json({
          error: 'Banner image/video URL must be an uploaded file (/uploads/...), site asset (/assets/...), or valid http(s) URL.',
        });
        return;
      }
      if (candidateMedia) {
        slot.fallbackImageUrl = candidateMedia.slice(0, 1000);
      }
    }
    if (b.fallbackMediaType === 'video' || b.fallbackMediaType === 'image') {
      slot.fallbackMediaType = b.fallbackMediaType;
    } else if (slot.fallbackImageUrl && VIDEO_EXT_PATTERN.test(slot.fallbackImageUrl)) {
      slot.fallbackMediaType = 'video';
    }

    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      if (touchedCampaign) {
        const cSaved = await upsertCampaignInSupabase(touchedCampaign);
        if (!cSaved.ok) {
          res.status(502).json({ error: `Could not update campaign slot in Supabase: ${cSaved.error}` });
          return;
        }
      }
      const saved = await upsertBannerSlotInSupabase(slot);
      if (!saved.ok) {
        res.status(502).json({ error: `Could not save banner slot in Supabase: ${saved.error}` });
        return;
      }
      const idx = db.mainBannerSlots.findIndex((s) => s.slotNumber === sn);
      if (idx !== -1) db.mainBannerSlots[idx] = saved.slot;
      invalidatePublicSiteDataCache();
      logActivity(req.session!.email, 'admin', 'UPDATE_BANNER_SLOT', `Updated main banner slot #${sn} in Supabase`);
      saveDb(db);
      res.json({ slot: saved.slot });
      return;
    }

    invalidatePublicSiteDataCache();
    logActivity(req.session!.email, 'admin', 'UPDATE_BANNER_SLOT', `Updated main banner slot #${sn}`);
    saveDb(db);
    res.json({ slot });
  });

  app.delete('/api/admin/slots/:slotNumber/clear', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const sn = Number(req.params.slotNumber);
    const db = getDb();
    const idx = db.mainBannerSlots.findIndex((s) => s.slotNumber === sn);
    if (idx === -1) {
      res.status(404).json({ error: 'Slot must be between 1 and 6.' });
      return;
    }
    const defaults = createInitialSlots();
    const def = defaults.find((s) => s.slotNumber === sn);
    const nextSlot = def ? { ...def } : { ...db.mainBannerSlots[idx], campaignId: null };

    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const saved = await upsertBannerSlotInSupabase(nextSlot);
      if (!saved.ok) {
        res.status(502).json({ error: `Could not reset banner slot in Supabase: ${saved.error}` });
        return;
      }
      db.mainBannerSlots[idx] = saved.slot;
      invalidatePublicSiteDataCache();
      logActivity(req.session!.email, 'admin', 'RESET_BANNER_SLOT', `Reset main banner slot #${sn} to default in Supabase`);
      saveDb(db);
      res.json({ slot: saved.slot });
      return;
    }

    db.mainBannerSlots[idx] = nextSlot;
    invalidatePublicSiteDataCache();
    logActivity(req.session!.email, 'admin', 'RESET_BANNER_SLOT', `Reset main banner slot #${sn} to default`);
    saveDb(db);
    res.json({ slot: db.mainBannerSlots[idx] });
  });

  // Owner Fallback Video Ads (persisted in existing public.site_content JSONB singleton id = 1)
  app.post('/api/admin/owner-video-ads', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const b = req.body ?? {};
    const title = String(b.title ?? '').trim().slice(0, 120);
    const mediaUrl = String(b.mediaUrl ?? '').trim();
    const targetWebsiteUrl = String(b.targetWebsiteUrl ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Video ad title is required.' });
      return;
    }
    if (!isSafeMediaUrl(mediaUrl)) {
      res.status(400).json({ error: 'Upload a video/image or provide a valid http(s) media URL.' });
      return;
    }
    if (targetWebsiteUrl && !isSafeCtaLink(targetWebsiteUrl)) {
      res.status(400).json({ error: 'Target website URL must be an internal path (e.g. /contact) or valid http(s) URL.' });
      return;
    }
    const item: OwnerVideoAd = {
      id: makeId('ovd'),
      title,
      description: String(b.description ?? '').trim().slice(0, 300),
      ctaLabel: String(b.ctaLabel ?? 'Visit Website').trim().slice(0, 50) || 'Visit Website',
      targetWebsiteUrl: (targetWebsiteUrl || '/contact').slice(0, 500),
      mediaUrl: mediaUrl.slice(0, 1000),
      mediaType:
        b.mediaType === 'image'
          ? 'image'
          : b.mediaType === 'video' || VIDEO_EXT_PATTERN.test(mediaUrl)
            ? 'video'
            : 'image',
      enabled: b.enabled !== false,
      createdAt: new Date().toISOString(),
    };
    const db = getDb();
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const bundleRes = await loadSiteBundleFromSupabase();
      const baseContent = bundleRes.ok && bundleRes.bundle.content ? { ...db.siteContent, ...bundleRes.bundle.content } : db.siteContent;
      const baseVideos = bundleRes.ok && bundleRes.exists ? bundleRes.bundle.ownerVideoAds : db.ownerVideoAds;
      const nextVideos = [item, ...baseVideos];
      const saved = await saveSiteBundleToSupabase({ content: baseContent, ownerVideoAds: nextVideos });
      if (!saved.ok) {
        res.status(502).json({ error: `Could not save owner video ad in Supabase: ${saved.error}` });
        return;
      }
      db.siteContent = baseContent;
      db.ownerVideoAds = nextVideos;
    } else {
      db.ownerVideoAds.unshift(item);
    }
    invalidatePublicSiteDataCache();
    await recordActivity(req.session!.email, 'admin', 'CREATE_OWNER_VIDEO_AD', `Added owner video ad "${item.title}"`);
    saveDb(db);
    res.status(201).json({ ownerVideoAd: item });
  });

  app.patch('/api/admin/owner-video-ads/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const bundleRes = await loadSiteBundleFromSupabase();
      if (bundleRes.ok && bundleRes.exists) {
        if (bundleRes.bundle.content) db.siteContent = { ...db.siteContent, ...bundleRes.bundle.content };
        db.ownerVideoAds = bundleRes.bundle.ownerVideoAds;
      }
    }
    const item = db.ownerVideoAds.find((v) => v.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Owner video ad not found.' });
      return;
    }
    const b = req.body ?? {};
    if (typeof b.title === 'string' && b.title.trim()) item.title = b.title.trim().slice(0, 120);
    if (typeof b.description === 'string') item.description = b.description.trim().slice(0, 300);
    if (typeof b.ctaLabel === 'string') item.ctaLabel = b.ctaLabel.trim().slice(0, 50) || 'Visit Website';
    if (typeof b.targetWebsiteUrl === 'string') {
      if (!isSafeCtaLink(b.targetWebsiteUrl)) {
        res.status(400).json({ error: 'Website URL must be an internal path or valid http(s) URL.' });
        return;
      }
      item.targetWebsiteUrl = (b.targetWebsiteUrl.trim() || '/contact').slice(0, 500);
    }
    if (typeof b.mediaUrl === 'string' && b.mediaUrl.trim()) {
      if (!isSafeMediaUrl(b.mediaUrl)) {
        res.status(400).json({ error: 'Media URL must be an uploaded file or valid http(s) URL.' });
        return;
      }
      item.mediaUrl = b.mediaUrl.trim().slice(0, 1000);
    }
    if (b.mediaType === 'video' || b.mediaType === 'image') item.mediaType = b.mediaType;
    if (typeof b.enabled === 'boolean') item.enabled = b.enabled;

    if (sb.configured && sb.client) {
      const saved = await saveSiteBundleToSupabase({ content: db.siteContent, ownerVideoAds: db.ownerVideoAds });
      if (!saved.ok) {
        res.status(502).json({ error: `Could not update owner video ad in Supabase: ${saved.error}` });
        return;
      }
    }
    invalidatePublicSiteDataCache();
    saveDb(db);
    res.json({ ownerVideoAd: item });
  });

  app.delete('/api/admin/owner-video-ads/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const bundleRes = await loadSiteBundleFromSupabase();
      if (bundleRes.ok && bundleRes.exists) {
        if (bundleRes.bundle.content) db.siteContent = { ...db.siteContent, ...bundleRes.bundle.content };
        db.ownerVideoAds = bundleRes.bundle.ownerVideoAds;
      }
    }
    const target = db.ownerVideoAds.find((v) => v.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Owner video ad not found.' });
      return;
    }
    const nextVideos = db.ownerVideoAds.filter((v) => v.id !== req.params.id);
    if (sb.configured && sb.client) {
      const saved = await saveSiteBundleToSupabase({ content: db.siteContent, ownerVideoAds: nextVideos });
      if (!saved.ok) {
        res.status(502).json({ error: `Could not delete owner video ad from Supabase: ${saved.error}` });
        return;
      }
    }
    db.ownerVideoAds = nextVideos;
    invalidatePublicSiteDataCache();
    await recordActivity(req.session!.email, 'admin', 'DELETE_OWNER_VIDEO_AD', `Deleted owner video ad "${target.title}"`);
    saveDb(db);
    res.json({ ok: true });
  });

  // Delete Media Asset from Library (+ Supabase Storage adwafa-media bucket or local disk if unreferenced)
  app.delete('/api/admin/media/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const sb = getServerSupabaseClient();
    let asset: MediaAsset | null | undefined = null;

    if (sb.configured && sb.client) {
      const [assetRes, slotsRes, campRes, siteRes] = await Promise.all([
        getMediaAssetByIdFromSupabase(req.params.id),
        listBannerSlotsFromSupabase(),
        listCampaignsFromSupabase(),
        loadSiteBundleFromSupabase(),
      ]);
      if (!assetRes.ok) {
        res.status(502).json({ error: `Could not query media_assets in Supabase: ${assetRes.error}` });
        return;
      }
      asset = assetRes.asset;
      if (slotsRes.ok && slotsRes.slots.length > 0) db.mainBannerSlots = slotsRes.slots;
      if (campRes.ok) db.campaigns = campRes.campaigns;
      if (siteRes.ok && siteRes.exists) {
        if (siteRes.bundle.content) db.siteContent = { ...db.siteContent, ...siteRes.bundle.content };
        db.ownerVideoAds = siteRes.bundle.ownerVideoAds;
      }
    } else {
      asset = db.mediaAssets.find((m) => m.id === req.params.id) || null;
    }

    if (!asset) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }

    const url = asset.fileUrl;
    const stillUsed =
      db.campaigns.some((c) => c.mediaUrl === url || c.thumbnailUrl === url) ||
      db.mainBannerSlots.some((s) => s.fallbackImageUrl === url) ||
      db.ownerVideoAds.some((v) => v.mediaUrl === url) ||
      db.siteContent.logoUrl === url ||
      db.upiConfig.customQrUrl === url;

    if (sb.configured && sb.client) {
      const delRes = await deleteMediaAssetInSupabase(req.params.id);
      if (!delRes.ok) {
        res.status(502).json({ error: `Could not delete media_assets row from Supabase: ${delRes.error}` });
        return;
      }
    }

    db.mediaAssets = db.mediaAssets.filter((m) => m.id !== req.params.id);
    let fileDeleted = false;
    if (!stillUsed && url.startsWith('/uploads/')) {
      const fileName = path.basename(url);
      const resolved = path.resolve(UPLOADS_DIR, fileName);
      if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
        try {
          fs.unlinkSync(resolved);
          fileDeleted = true;
        } catch {
          // Leave metadata deleted even if unlink failed
        }
      }
    } else if (!stillUsed && url.includes('/storage/v1/object/public/adwafa-media/')) {
      const rm = await deleteFromSupabaseStorageByUrl(url);
      fileDeleted = rm.deleted;
    }
    logActivity(req.session!.email, 'admin', 'DELETE_MEDIA_ASSET', `Deleted media "${asset.fileName}"`);
    saveDb(db);
    res.json({ ok: true, fileDeleted, keptFileBecauseReferenced: stillUsed });
  });

  app.put('/api/admin/pricing', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const b = req.body ?? {};
    const parseFiniteNonNegative = (raw: unknown, fallback: number, label: string): number | null => {
      if (raw === undefined || raw === null || raw === '') return fallback;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || n > 10_000_000) {
        res.status(400).json({ error: `Invalid pricing value for ${label}. Must be a finite number >= 0.` });
        return null;
      }
      return Math.round(n * 100) / 100;
    };

    const nextPricing = structuredClone(db.pricing);
    if (b.main_banner) {
      const m1 = parseFiniteNonNegative(b.main_banner.monthlyPrice, nextPricing.main_banner.monthlyPrice, 'main_banner.monthlyPrice');
      if (m1 === null) return;
      const m2 = parseFiniteNonNegative(b.main_banner.cpcPrice, nextPricing.main_banner.cpcPrice, 'main_banner.cpcPrice');
      if (m2 === null) return;
      const m3 = parseFiniteNonNegative(b.main_banner.videoMonthlyPrice, nextPricing.main_banner.videoMonthlyPrice ?? 1800, 'main_banner.videoMonthlyPrice');
      if (m3 === null) return;
      const m4 = parseFiniteNonNegative(b.main_banner.videoCpcPrice, nextPricing.main_banner.videoCpcPrice ?? 5, 'main_banner.videoCpcPrice');
      if (m4 === null) return;
      nextPricing.main_banner.monthlyPrice = m1;
      nextPricing.main_banner.cpcPrice = m2;
      nextPricing.main_banner.videoMonthlyPrice = m3;
      nextPricing.main_banner.videoCpcPrice = m4;
    }
    const stdKeys: Array<'small_banner' | 'native_ad' | 'sticky_ad' | 'interstitial_ad' | 'sponsored_reminder'> = [
      'small_banner',
      'native_ad',
      'sticky_ad',
      'interstitial_ad',
      'sponsored_reminder',
    ];
    for (const k of stdKeys) {
      if (b[k]) {
        const monthly = parseFiniteNonNegative(b[k].monthlyPrice, nextPricing[k].monthlyPrice, `${k}.monthlyPrice`);
        if (monthly === null) return;
        const cpc = parseFiniteNonNegative(b[k].cpcPrice, nextPricing[k].cpcPrice, `${k}.cpcPrice`);
        if (cpc === null) return;
        nextPricing[k].monthlyPrice = monthly;
        nextPricing[k].cpcPrice = cpc;
      }
    }
    if (b.video_ad) {
      const v1 = parseFiniteNonNegative(b.video_ad.monthlyPrice, nextPricing.video_ad.monthlyPrice, 'video_ad.monthlyPrice');
      if (v1 === null) return;
      const v2 = parseFiniteNonNegative(b.video_ad.cpvPrice, nextPricing.video_ad.cpvPrice, 'video_ad.cpvPrice');
      if (v2 === null) return;
      nextPricing.video_ad.monthlyPrice = v1;
      nextPricing.video_ad.cpvPrice = v2;
    }
    if (b.ai_video_creation) {
      const a1 = parseFiniteNonNegative(b.ai_video_creation.startingPrice, nextPricing.ai_video_creation.startingPrice, 'ai_video_creation.startingPrice');
      if (a1 === null) return;
      nextPricing.ai_video_creation.startingPrice = a1;
    }
    if (b.social_media_ads) {
      const s1 = parseFiniteNonNegative(b.social_media_ads.startingPrice, nextPricing.social_media_ads.startingPrice, 'social_media_ads.startingPrice');
      if (s1 === null) return;
      nextPricing.social_media_ads.startingPrice = s1;
    }

    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const saved = await savePricingToSupabase(nextPricing);
      if (!saved.ok) {
        res.status(502).json({ error: `Could not save pricing to Supabase: ${saved.error}` });
        return;
      }
    }
    db.pricing = nextPricing;
    invalidatePublicSiteDataCache();
    await recordActivity(req.session!.email, 'admin', 'UPDATE_PRICING', 'Updated platform INR pricing table.');
    saveDb(db);
    res.json({ pricing: db.pricing });
  });

  app.put('/api/admin/content', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const bundleRes = await loadSiteBundleFromSupabase();
      if (bundleRes.ok && bundleRes.exists) {
        if (bundleRes.bundle.content) db.siteContent = { ...db.siteContent, ...bundleRes.bundle.content };
        db.ownerVideoAds = bundleRes.bundle.ownerVideoAds;
      }
    }
    const stringKeys: Array<keyof typeof db.siteContent> = [
      'brandName',
      'tagline',
      'logoAlt',
      'heroTitle',
      'heroSubtitle',
      'aboutHeading',
      'aboutBody',
      'missionText',
      'visionText',
      'aiVideoHeading',
      'aiVideoBody',
      'socialAdsHeading',
      'socialAdsBody',
      'contactEmail',
      'contactPhone',
      'whatsappNumber',
      'businessAddress',
      'footerCopyright',
    ];
    for (const k of stringKeys) {
      if (typeof req.body?.[k] === 'string') {
        (db.siteContent as unknown as Record<string, unknown>)[k] = req.body[k].slice(0, 2000);
      }
    }
    if (typeof req.body?.logoUrl === 'string') {
      const candidate = req.body.logoUrl.trim();
      if (!candidate) {
        db.siteContent.logoUrl = '/assets/aistudio/adwafa-logo-transparent.png';
      } else if (!isSafeMediaUrl(candidate)) {
        res.status(400).json({ error: 'Logo URL must be an uploaded image (/uploads/...), site asset (/assets/...), or valid http(s) URL.' });
        return;
      } else {
        db.siteContent.logoUrl = candidate.slice(0, 1000);
      }
    }
    if (typeof req.body?.logoDarkBadge === 'boolean') {
      db.siteContent.logoDarkBadge = req.body.logoDarkBadge;
    }
    if (typeof req.body?.logoHeightPx === 'number' && Number.isFinite(req.body.logoHeightPx)) {
      db.siteContent.logoHeightPx = Math.max(24, Math.min(64, Math.round(req.body.logoHeightPx)));
    }
    if (sb.configured && sb.client) {
      const saved = await saveSiteBundleToSupabase({ content: db.siteContent, ownerVideoAds: db.ownerVideoAds });
      if (!saved.ok) {
        res.status(502).json({ error: `Could not save site content in Supabase: ${saved.error}` });
        return;
      }
    }
    invalidatePublicSiteDataCache();
    await recordActivity(req.session!.email, 'admin', 'UPDATE_CMS_CONTENT', 'Updated public website CMS & brand logo settings.');
    saveDb(db);
    res.json({ content: db.siteContent });
  });

  app.put('/api/admin/upi-config', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const nextConfig = structuredClone(db.upiConfig);
    const b = req.body ?? {};
    if (typeof b.enabled === 'boolean') {
      nextConfig.enabled = b.enabled;
    }
    if (typeof b.upiId === 'string') {
      const upi = b.upiId.trim();
      if (upi && !/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$/.test(upi)) {
        res.status(400).json({ error: 'Enter a valid UPI ID (for example: 9876543210@ybl or name@okaxis).' });
        return;
      }
      nextConfig.upiId = upi;
    }
    if (typeof b.mobileNumber === 'string') {
      nextConfig.mobileNumber = b.mobileNumber.trim().slice(0, 20);
    }
    if (typeof b.payeeName === 'string') {
      nextConfig.payeeName = (b.payeeName.trim() || 'ADWAFA').slice(0, 80);
    }
    if (typeof b.customQrUrl === 'string') {
      const qr = b.customQrUrl.trim();
      if (qr && !isSafeMediaUrl(qr)) {
        res.status(400).json({ error: 'Custom QR URL must be an uploaded image (/uploads/...) or valid http(s) URL.' });
        return;
      }
      nextConfig.customQrUrl = qr.slice(0, 1000);
    }
    if (typeof b.preferCustomQr === 'boolean') {
      nextConfig.preferCustomQr = b.preferCustomQr;
    }
    if (typeof b.instructions === 'string') {
      nextConfig.instructions = b.instructions.trim().slice(0, 600);
    }

    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const saved = await saveUpiConfigToSupabase(nextConfig);
      if (!saved.ok) {
        res.status(502).json({ error: `Could not save UPI settings to Supabase: ${saved.error}` });
        return;
      }
    }
    db.upiConfig = nextConfig;
    invalidatePublicSiteDataCache();
    await recordActivity(
      req.session!.email,
      'admin',
      'UPDATE_UPI_CONFIG',
      `Updated UPI payment config (${db.upiConfig.upiId || 'cleared'})`
    );
    saveDb(db);
    res.json({ upiConfig: db.upiConfig });
  });

  app.post('/api/admin/payments/:id/verify', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const payId = String(req.params.id);
    await withKeyLock(`pay:${payId}`, async () => {
      const db = getDb();
      const sb = getServerSupabaseClient();
      let payment: PaymentRecord | null = null;
      if (sb.configured && sb.client) {
        const found = await getPaymentByIdFromSupabase(payId);
        if (!found.ok) {
          res.status(502).json({ error: `Could not read payment from Supabase: ${found.error}` });
          return;
        }
        payment = found.payment;
      } else {
        payment = db.payments.find((p) => p.id === payId) || null;
      }
      if (!payment) {
        res.status(404).json({ error: 'Payment not found.' });
        return;
      }

      // Strict idempotency guard: prevent double-crediting on repeated Verify clicks
      if (payment.status === 'paid') {
        res.json({ payment, alreadyVerified: true });
        return;
      }

      const verifiedAt = new Date().toISOString();
      if (sb.configured && sb.client) {
        const atomic = await markPaymentPaidAtomicallyInSupabase({
          id: payment.id,
          verifiedAt,
        });
        if (!atomic.ok) {
          res.status(502).json({ error: `Could not verify payment in Supabase: ${atomic.error}` });
          return;
        }
        if (!atomic.transitioned) {
          res.json({ payment: atomic.payment || payment, alreadyVerified: true });
          return;
        }
        payment = atomic.payment;
      } else {
        payment.status = 'paid';
        payment.verifiedAt = verifiedAt;
      }

      const pIdx = db.payments.findIndex((p) => p.id === payment!.id);
      if (pIdx !== -1) db.payments[pIdx] = payment;
      else db.payments.unshift(payment);

      const act = await activateCampaignAfterPayment(db, payment.campaignId, payment.amountInr);
      if (!act.ok) {
        res.status(502).json({ error: `Payment verified, but campaign activation sync failed: ${act.error}` });
        return;
      }
      const invRes = await generateInvoiceForPayment(db, payment);
      if (!invRes.ok) {
        res.status(502).json({ error: `Payment verified, but invoice sync failed: ${invRes.error}` });
        return;
      }
      invalidatePublicSiteDataCache();
      await recordActivity(
        req.session!.email,
        'admin',
        'VERIFY_PAYMENT',
        `Verified ₹${payment.amountInr} (${payment.referenceNumber})`
      );
      saveDb(db);
      res.json({ payment, invoice: invRes.invoice });
    });
  });

  app.post('/api/admin/payments/:id/reject', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const payId = String(req.params.id);
    await withKeyLock(`pay:${payId}`, async () => {
      const db = getDb();
      const sb = getServerSupabaseClient();
      let payment: PaymentRecord | null = null;
      if (sb.configured && sb.client) {
        const found = await getPaymentByIdFromSupabase(payId);
        if (!found.ok) {
          res.status(502).json({ error: `Could not read payment from Supabase: ${found.error}` });
          return;
        }
        payment = found.payment;
      } else {
        payment = db.payments.find((p) => p.id === payId) || null;
      }
      if (!payment) {
        res.status(404).json({ error: 'Payment not found.' });
        return;
      }
      if (payment.status === 'paid') {
        res.status(409).json({ error: 'Cannot reject a payment that has already been verified as paid.' });
        return;
      }

      if (sb.configured && sb.client) {
        const up = await updatePaymentStatusInSupabase(payment.id, 'failed');
        if (!up.ok) {
          res.status(502).json({ error: `Could not reject payment in Supabase: ${up.error}` });
          return;
        }
        if (up.payment) payment = up.payment;
        await updateInvoiceStatusByPaymentIdInSupabase(payment.id, 'cancelled');
      } else {
        payment.status = 'failed';
      }

      const pIdx = db.payments.findIndex((p) => p.id === payment!.id);
      if (pIdx !== -1) db.payments[pIdx] = payment;

      if (payment.campaignId) {
        let camp: Campaign | undefined;
        if (sb.configured && sb.client) {
          const remote = await getCampaignByIdFromSupabase(payment.campaignId);
          if (remote.ok && remote.campaign) camp = remote.campaign;
        }
        if (!camp) camp = db.campaigns.find((c) => c.id === payment!.campaignId);
        if (camp && camp.paymentStatus === 'pending_verification') {
          camp.paymentStatus = 'unpaid';
          camp.status = 'pending_payment';
          camp.updatedAt = new Date().toISOString();
          if (sb.configured && sb.client) {
            const savedCamp = await upsertCampaignInSupabase(camp);
            if (!savedCamp.ok) {
              res.status(502).json({ error: `Payment rejected, but campaign sync failed: ${savedCamp.error}` });
              return;
            }
          }
          const cIdx = db.campaigns.findIndex((c) => c.id === camp!.id);
          if (cIdx !== -1) db.campaigns[cIdx] = camp;
        }
      }
      const inv = db.invoices.find((i) => i.paymentId === payment!.id);
      if (inv) inv.status = 'cancelled';
      invalidatePublicSiteDataCache();
      await recordActivity(
        req.session!.email,
        'admin',
        'REJECT_PAYMENT',
        `Rejected ₹${payment.amountInr} (${payment.referenceNumber})`
      );
      saveDb(db);
      res.json({ payment });
    });
  });

  app.patch('/api/admin/inquiries/:id', requireAuth, requireAdmin, async (req, res) => {
    const id = String(req.params.id);
    const updates: { status?: ContactInquiry['status']; admin_notes?: string } = {};
    if (['new', 'replied', 'closed'].includes(req.body?.status)) updates.status = req.body.status;
    if (typeof req.body?.adminNotes === 'string') updates.admin_notes = req.body.adminNotes.slice(0, 1000);

    const sb = getServerSupabaseClient();
    let updatedFromSupabase: ContactInquiry | null = null;
    if (sb.configured && sb.client) {
      const up = await updateInquiryInSupabase(id, updates);
      if (!up.ok) {
        res.status(502).json({ error: `Could not update inquiry in Supabase: ${up.error}` });
        return;
      }
      updatedFromSupabase = up.inquiry;
    }

    const db = getDb();
    const inq = db.inquiries.find((i) => i.id === id);
    if (!inq && !updatedFromSupabase) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    if (inq) {
      if (updates.status) inq.status = updates.status;
      if (typeof updates.admin_notes === 'string') inq.adminNotes = updates.admin_notes;
      saveDb(db);
    }
    res.json({ inquiry: updatedFromSupabase || inq });
  });

  app.delete('/api/admin/inquiries/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const id = String(req.params.id);
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const del = await deleteInquiryInSupabase(id);
      if (!del.ok) {
        res.status(502).json({ error: `Could not delete inquiry from Supabase: ${del.error}` });
        return;
      }
    }
    const db = getDb();
    db.inquiries = db.inquiries.filter((i) => i.id !== id);
    await recordActivity(req.session!.email, 'admin', 'DELETE_INQUIRY', `Deleted inquiry ${id}`);
    saveDb(db);
    res.json({ ok: true });
  });

  app.patch('/api/admin/service-requests/:id', requireAuth, requireAdmin, async (req, res) => {
    const id = String(req.params.id);
    const updates: Record<string, string> = {};
    if (['new', 'in_progress', 'quoted', 'completed', 'cancelled'].includes(req.body?.status)) {
      updates.status = req.body.status;
    }
    if (typeof req.body?.adminNotes === 'string') {
      updates.admin_notes = req.body.adminNotes.slice(0, 1000);
    }

    const sb = getServerSupabaseClient();
    let updatedFromSupabase: ServiceRequest | null = null;
    if (sb.configured && sb.client) {
      if (Object.keys(updates).length > 0) {
        const { data: row, error } = await sb.client
          .from('service_requests')
          .update(updates)
          .eq('id', id)
          .select('*')
          .single();
        if (error) {
          const formatted = formatSupabaseDbError(error);
          res.status(formatted.status).json(formatted.body);
          return;
        }
        if (row) {
          updatedFromSupabase = mapServiceRequestRow(row as Record<string, unknown>);
        }
      }
    }

    const db = getDb();
    const sr = db.serviceRequests.find((s) => s.id === id);
    if (!sr && !updatedFromSupabase) {
      res.status(404).json({ error: 'Service request not found.' });
      return;
    }
    if (sr) {
      if (updates.status) sr.status = updates.status as ServiceRequest['status'];
      if (typeof updates.admin_notes === 'string') sr.adminNotes = updates.admin_notes;
      saveDb(db);
    }
    res.json({ request: updatedFromSupabase || sr });
  });

  app.delete('/api/admin/service-requests/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const id = String(req.params.id);
    const sb = getServerSupabaseClient();
    if (sb.configured && sb.client) {
      const del = await deleteServiceRequestInSupabase(id);
      if (!del.ok) {
        res.status(502).json({ error: `Could not delete service request from Supabase: ${del.error}` });
        return;
      }
    }
    const db = getDb();
    db.serviceRequests = db.serviceRequests.filter((s) => s.id !== id);
    await recordActivity(req.session!.email, 'admin', 'DELETE_SERVICE_REQUEST', `Deleted service request ${id}`);
    saveDb(db);
    res.json({ ok: true });
  });

  app.get('/api/admin/export/:type', requireAuth, requireAdmin, async (req, res) => {
    const db = getDb();
    const sb = getServerSupabaseClient();
    const type = req.params.type;
    if (sb.configured && sb.client) {
      if (type === 'campaigns') {
        const r = await listCampaignsFromSupabase();
        if (r.ok) db.campaigns = r.campaigns;
      } else if (type === 'payments') {
        const r = await listPaymentsFromSupabase();
        if (r.ok) db.payments = r.payments;
      } else if (type === 'inquiries') {
        const r = await listInquiriesFromSupabase();
        if (r.ok) db.inquiries = r.inquiries;
      } else {
        const r = await listTrackingEventsFromSupabase();
        if (r.ok) db.trackingEvents = r.events;
      }
    }
    if (type === 'campaigns') {
      sendCsv(
        res,
        'adwafa-campaigns.csv',
        ['ID', 'Title', 'Advertiser', 'Format', 'Model', 'Slot', 'Status', 'Budget (INR)', 'Spent (INR)', 'Remaining (INR)', 'Impressions', 'Clicks', 'Video Views', 'Blocked Clicks'],
        db.campaigns.map((c) => [
          c.id,
          c.title,
          c.companyName,
          c.format,
          c.pricingModel,
          c.slotNumber ?? '',
          c.status,
          c.budget,
          c.amountSpent,
          c.remainingBalance,
          c.impressions,
          c.clicks,
          c.videoViews,
          c.blockedClicks,
        ])
      );
      return;
    }
    if (type === 'payments') {
      sendCsv(
        res,
        'adwafa-payments.csv',
        ['ID', 'Advertiser', 'Email', 'Description', 'Amount (INR)', 'Provider', 'Reference', 'Status', 'Created At'],
        db.payments.map((p) => [
          p.id,
          p.companyName,
          p.advertiserEmail,
          p.description,
          p.amountInr,
          p.provider,
          p.referenceNumber,
          p.status,
          p.createdAt,
        ])
      );
      return;
    }
    if (type === 'inquiries') {
      sendCsv(
        res,
        'adwafa-inquiries.csv',
        ['ID', 'Name', 'Email', 'Phone', 'Company', 'Topic', 'Budget', 'Status', 'Message', 'Created At'],
        db.inquiries.map((i) => [
          i.id,
          i.name,
          i.email,
          i.phone,
          i.company,
          i.topic,
          i.budgetRange,
          i.status,
          i.message,
          i.createdAt,
        ])
      );
      return;
    }
    sendCsv(
      res,
      'adwafa-tracking.csv',
      ['ID', 'Campaign', 'Format', 'Event', 'Valid', 'Block Reason', 'IP Hash', 'Charged (INR)', 'Timestamp'],
      db.trackingEvents.map((t) => [
        t.id,
        t.campaignTitle,
        t.format,
        t.eventType,
        t.valid ? 'yes' : 'no',
        t.blockReason ?? '',
        t.ipHash,
        t.amountCharged,
        t.createdAt,
      ])
    );
  });

  // Global API error handler (never leaks stack traces or secret env values)
  app.use((err: unknown, req: express.Request, res: Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    console.error(`API error on ${req.method} ${req.path}:`, err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'An unexpected server error occurred. Please try again shortly.' });
  });

  return app;
}
