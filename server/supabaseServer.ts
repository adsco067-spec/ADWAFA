import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface ServerSupabaseStatus {
  configured: boolean;
  client: SupabaseClient | null;
  url: string;
  error?: string;
}

function cleanEnv(value: string | undefined): string {
  const trimmed = (value ?? '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed.replace(/\/+$/, '');
}

function redactSecret(text: string, secret: string): string {
  if (!text) return text;
  if (!secret) return text;
  return text.split(secret).join('[redacted]');
}

let cachedKey = '';
let cachedClient: SupabaseClient | null = null;

/**
 * Returns a server-only Supabase admin client using SUPABASE_URL (or VITE_SUPABASE_URL)
 * and SUPABASE_SERVICE_ROLE_KEY. Never imported into frontend bundles.
 */
export function getServerSupabaseClient(): ServerSupabaseStatus {
  const url = cleanEnv(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
  const serviceKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (!url) {
    return {
      configured: false,
      client: null,
      url: '',
      error: 'Missing server environment variable: SUPABASE_URL (or VITE_SUPABASE_URL).',
    };
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        configured: false,
        client: null,
        url: '',
        error: 'Invalid SUPABASE_URL protocol. Must start with https:// or http://.',
      };
    }
  } catch {
    return {
      configured: false,
      client: null,
      url: '',
      error: 'SUPABASE_URL is not a valid URL.',
    };
  }

  if (!serviceKey) {
    return {
      configured: false,
      client: null,
      url,
      error:
        'Missing server environment variable: SUPABASE_SERVICE_ROLE_KEY. Add your Supabase secret/service_role key in AI Studio Secrets (server-side only, never VITE_*).',
    };
  }

  const cacheSignature = `${url}|${serviceKey}`;
  if (cachedClient && cachedKey === cacheSignature) {
    return { configured: true, client: cachedClient, url };
  }

  try {
    cachedClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedKey = cacheSignature;
    return { configured: true, client: cachedClient, url };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to initialize server Supabase client.';
    return {
      configured: false,
      client: null,
      url,
      error: redactSecret(msg, serviceKey),
    };
  }
}

export function formatSupabaseDbError(
  err: { code?: string; message?: string; details?: string | null; hint?: string | null },
  fallbackStatus = 502
): { status: number; body: { error: string; code?: string; details?: string | null; hint?: string | null } } {
  const serviceKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const code = err.code || undefined;
  const message = redactSecret(err.message || 'Database insert failed.', serviceKey);
  const details = err.details ? redactSecret(err.details, serviceKey) : null;
  const hint = err.hint ? redactSecret(err.hint, serviceKey) : null;

  let status = fallbackStatus;
  if (code === '42501') status = 403;
  else if (code === '23505') status = 409;
  else if (code === '23502' || code === '23503' || code === '23514' || code === '22P02' || code === '42703') {
    status = 400;
  } else if (code === 'PGRST204' || code === 'PGRST205' || code === '42P01') {
    status = 400;
  }

  const combined = [
    message,
    code ? `(code: ${code})` : '',
    hint ? `Hint: ${hint}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return {
    status,
    body: {
      error: combined,
      code,
      details,
      hint,
    },
  };
}
