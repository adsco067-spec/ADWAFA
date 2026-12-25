import crypto from 'crypto';
import type { IntegrationStatus } from '../src/types/adwafa.ts';

export function getAdwafaIntegrationStatus(): IntegrationStatus {
  const hasPostgres = Boolean(process.env.DATABASE_URL || (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY));
  const hasRazorpayKey = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_ID.trim());
  const hasRazorpaySecret = Boolean(process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_KEY_SECRET.trim());
  const hasSupabaseStorage = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  const hasCloudStorage = Boolean(
    hasSupabaseStorage ||
      process.env.CLOUDINARY_URL ||
      (process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY)
  );

  return {
    postgres: {
      configured: hasPostgres,
      message: hasPostgres
        ? 'PostgreSQL / Supabase credentials detected on server.'
        : 'Running on local atomic JSON store (server/data/adwafa-db.json). Add DATABASE_URL or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY to connect managed PostgreSQL using supabase/migrations/002_adwafa_postgres_schema.sql.',
      envVars: ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'],
    },
    razorpay: {
      configured: hasRazorpayKey && hasRazorpaySecret,
      keyIdPresent: hasRazorpayKey,
      message:
        hasRazorpayKey && hasRazorpaySecret
          ? 'Razorpay server-side order creation & HMAC signature verification enabled (CONFIGURATION REQUIRED for live webhook secret if unset).'
          : 'Online Razorpay payment is not configured yet. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET in server environment variables to activate it later. Direct UPI / Bank UTR payment remains available.',
      envVars: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'],
    },
    cloudStorage: {
      configured: hasCloudStorage,
      message: hasSupabaseStorage
        ? 'Persistent Supabase Storage (adwafa-media bucket) active for image and video uploads.'
        : hasCloudStorage
          ? 'External cloud media storage credentials detected.'
          : 'Uploads save to server/uploads on local disk (temporary across restarts). Connect Supabase Storage for permanent cloud uploads.',
      envVars: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'CLOUDINARY_URL'],
    },
    botProtection: {
      active: true,
      message: 'Active server-side bot User-Agent filtering, IP+campaign cooldown deduplication, and rate limiting.',
    },
  };
}

export async function createRazorpayOrder(params: {
  amountInr: number;
  receipt: string;
  notes: Record<string, string>;
}): Promise<{ ok: true; orderId: string; keyId: string; amountPaise: number } | { ok: false; error: string }> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    return {
      ok: false,
      error:
        'Online Razorpay payment is not configured yet. Please use Direct UPI / Bank UTR transfer or contact ADWAFA support.',
    };
  }

  const amountPaise = Math.round(params.amountInr * 100);
  const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;

  try {
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: params.receipt.slice(0, 40),
        notes: params.notes,
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      return { ok: false, error: `Razorpay order creation failed (${resp.status}): ${errText.slice(0, 160)}` };
    }
    const order = (await resp.json()) as { id: string; amount: number };
    return { ok: true, orderId: order.id, keyId, amountPaise: order.amount };
  } catch {
    return { ok: false, error: 'Could not reach Razorpay API endpoint.' };
  }
}

export function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keySecret) return false;
  const payload = `${params.orderId}|${params.paymentId}`;
  const expected = crypto.createHmac('sha256', keySecret).update(payload).digest('hex');
  const bufA = Buffer.from(expected, 'utf-8');
  const bufB = Buffer.from(params.signature, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyRazorpayWebhookSignature(rawBody: Buffer | string, signature: string): {
  configured: boolean;
  valid: boolean;
} {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) return { configured: false, valid: false };
  if (!signature || !rawBody) return { configured: true, valid: false };
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  const bufA = Buffer.from(expected, 'utf-8');
  const bufB = Buffer.from(signature, 'utf-8');
  if (bufA.length !== bufB.length) return { configured: true, valid: false };
  return { configured: true, valid: crypto.timingSafeEqual(bufA, bufB) };
}
