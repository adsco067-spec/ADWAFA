import type { NextFunction, Request, Response } from 'express';

// ---------------------------------------------------------------------------
// Trusted Client IP helper (relies on Express `trust proxy` instead of raw
// client-spoofable X-Forwarded-For[0]).
// ---------------------------------------------------------------------------
export function getTrustedClientIp(req: Request): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return String(ip).replace(/^::ffff:/, '').trim() || 'unknown';
}

// ---------------------------------------------------------------------------
// Security Headers Middleware (iframe-compatible for preview environments)
// ---------------------------------------------------------------------------
export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self)');

  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (process.env.NODE_ENV === 'production' && isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // Compatible CSP: allows Google Fonts, Supabase, Razorpay Checkout, and self media.
  // Avoids 'unsafe-eval' on script-src; keeps 'unsafe-inline' on style-src for Tailwind/React styles.
  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "script-src 'self' https://checkout.razorpay.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https: http:",
    "media-src 'self' blob: https: http:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://lumberjack.razorpay.com",
    "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com",
    "form-action 'self'",
  ].join('; ');
  res.setHeader('Content-Security-Policy', csp);
  next();
}

// ---------------------------------------------------------------------------
// Explicit CORS Allowlist Middleware (never uses wildcard `*`)
// ---------------------------------------------------------------------------
function getAllowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>();
  const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  const extraOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const o of extraOrigins) {
    try {
      allowed.add(new URL(o).origin);
    } catch {
      // Ignore invalid origin
    }
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (host) {
    allowed.add(`${proto}://${host}`);
  }
  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:3000');
    allowed.add('http://127.0.0.1:3000');
  }
  return allowed;
}

export function corsAllowlistMiddleware(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }
  const allowed = getAllowedOrigins(req);
  if (allowed.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-File-Name, X-Media-Title');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') {
    if (allowed.has(origin)) {
      res.status(204).end();
    } else {
      res.status(403).json({ error: 'Origin not allowed by CORS policy.' });
    }
    return;
  }
  next();
}

// ---------------------------------------------------------------------------
// Bounded In-Memory Sliding-Window Rate Limiter (per trusted IP)
// ---------------------------------------------------------------------------
export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  message: string;
}) {
  const hits = new Map<string, number[]>();
  const { windowMs, max, message } = options;

  const cleanup = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, list] of hits.entries()) {
      const kept = list.filter((ts) => ts > cutoff);
      if (kept.length === 0) hits.delete(key);
      else hits.set(key, kept);
    }
  }, Math.max(60_000, windowMs));
  if (typeof cleanup.unref === 'function') cleanup.unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = getTrustedClientIp(req);
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: message });
      return;
    }
    recent.push(now);
    hits.set(ip, recent);
    if (hits.size > 20_000) {
      const cutoff = now - windowMs;
      for (const [k, list] of hits.entries()) {
        if (list.length === 0 || list[list.length - 1] < cutoff) hits.delete(k);
      }
    }
    next();
  };
}

// ---------------------------------------------------------------------------
// Binary Magic-Byte Signature Verification for Image & Video Uploads
// ---------------------------------------------------------------------------
export function verifyMediaMagicBytes(buffer: Buffer, ext: string): boolean {
  if (!buffer || buffer.length < 12) return false;
  const e = ext.toLowerCase();

  if (e === 'png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (e === 'jpg' || e === 'jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (e === 'gif') {
    const sig = buffer.subarray(0, 6).toString('ascii');
    return sig === 'GIF87a' || sig === 'GIF89a';
  }
  if (e === 'webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (e === 'mp4' || e === 'm4v' || e === 'mov') {
    // ISO BMFF containers carry 'ftyp' at bytes 4..7 (or rare 'moov'/'mdat'/'wide'/'free' atoms for legacy MOV)
    const box = buffer.subarray(4, 8).toString('ascii');
    return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(box);
  }
  if (e === 'webm' || e === 'mkv') {
    return buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
  }
  if (e === 'ogv') {
    return buffer.subarray(0, 4).toString('ascii') === 'OggS';
  }
  return false;
}

// ---------------------------------------------------------------------------
// CSV Formula-Injection Safe Cell Escaping
// ---------------------------------------------------------------------------
export function escapeCsvCell(val: string | number | null | undefined): string {
  let s = String(val ?? '');
  // Neutralize spreadsheet formula triggers (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}
