import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type SupabaseKeyType = 'publishable' | 'anon_jwt' | 'secret_blocked' | 'unknown' | 'missing';

const HEALTH_CHECK_TIMEOUT_MS = 8000;

function cleanEnvValue(value: string | undefined): string {
  const trimmed = (value ?? '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

const rawUrl = cleanEnvValue(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const rawAnonKey = cleanEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined);

function normalizeSupabaseUrl(url: string): string {
  return url.replace(/\/+$/, '');
}

function getSafeSupabaseHost(url: string): string | null {
  try {
    const parsed = new URL(url);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname) {
      return parsed.host;
    }
    return null;
  } catch {
    return null;
  }
}

function getProjectRefFromHost(host: string | null): string | null {
  if (!host) return null;
  const match = host.match(/^([a-z0-9-]+)\.supabase\.co$/i);
  return match ? match[1].toLowerCase() : null;
}

function decodeJwtPayload(token: string): { role?: string; ref?: string } | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { role?: unknown; ref?: unknown };
    return {
      role: typeof payload.role === 'string' ? payload.role.toLowerCase() : undefined,
      ref: typeof payload.ref === 'string' ? payload.ref.toLowerCase() : undefined,
    };
  } catch {
    return null;
  }
}

function classifySupabaseKey(key: string): SupabaseKeyType {
  if (!key) return 'missing';
  if (key.startsWith('sb_secret_')) return 'secret_blocked';
  if (key.startsWith('sb_publishable_')) return 'publishable';

  const payload = decodeJwtPayload(key);
  if (payload?.role === 'service_role') return 'secret_blocked';
  if (payload?.role === 'anon') return 'anon_jwt';

  return 'unknown';
}

function hasJwtProjectMismatch(host: string | null, key: string): boolean {
  const urlRef = getProjectRefFromHost(host);
  const jwtRef = decodeJwtPayload(key)?.ref;
  return Boolean(urlRef && jwtRef && urlRef !== jwtRef);
}

const normalizedUrl = normalizeSupabaseUrl(rawUrl);

export const supabaseProjectHost = getSafeSupabaseHost(normalizedUrl);
export const supabaseKeyType: SupabaseKeyType = classifySupabaseKey(rawAnonKey);
export const isSupabaseKeySafeForBrowser = supabaseKeyType !== 'secret_blocked';
const projectRefMismatch = hasJwtProjectMismatch(supabaseProjectHost, rawAnonKey);
export const isSupabaseClientConfigured = Boolean(
  normalizedUrl &&
    rawAnonKey &&
    supabaseProjectHost &&
    isSupabaseKeySafeForBrowser &&
    !projectRefMismatch
);

let clientInstance: SupabaseClient | null = null;
let clientInitError: string | null = null;

if (isSupabaseClientConfigured && supabaseProjectHost) {
  try {
    clientInstance = createClient(normalizedUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  } catch (err) {
    clientInstance = null;
    clientInitError =
      err instanceof Error ? err.message : 'Unexpected error while creating the Supabase client.';
  }
}

export const supabase: SupabaseClient | null = clientInstance;
export const supabaseInitError: string | null = clientInitError;

export interface SupabaseConnectionCheck {
  ok: boolean;
  configured: boolean;
  clientReady: boolean;
  keyType?: SupabaseKeyType;
  host?: string;
  status?: number;
  message: string;
  checkedAt: string;
}

/**
 * Verifies the @supabase/supabase-js client and Supabase Auth health endpoint
 * without reading, creating, or modifying any database tables.
 */
export async function checkSupabaseConnection(): Promise<SupabaseConnectionCheck> {
  const checkedAt = new Date().toISOString();

  if (!rawUrl || !rawAnonKey) {
    const missing: string[] = [];
    if (!rawUrl) missing.push('VITE_SUPABASE_URL');
    if (!rawAnonKey) missing.push('VITE_SUPABASE_ANON_KEY');
    return {
      ok: false,
      configured: false,
      clientReady: false,
      keyType: supabaseKeyType,
      message: `Missing environment variable(s): ${missing.join(', ')}.`,
      checkedAt,
    };
  }

  if (supabaseKeyType === 'secret_blocked') {
    return {
      ok: false,
      configured: true,
      clientReady: false,
      keyType: supabaseKeyType,
      host: supabaseProjectHost ?? undefined,
      message:
        'Blocked unsafe key in VITE_SUPABASE_ANON_KEY. Never use a service_role or sb_secret_ key in frontend code — replace it with your publishable/anon key.',
      checkedAt,
    };
  }

  if (!supabaseProjectHost) {
    return {
      ok: false,
      configured: false,
      clientReady: false,
      keyType: supabaseKeyType,
      message:
        'VITE_SUPABASE_URL must be a valid http(s) URL (for example: https://your-project.supabase.co).',
      checkedAt,
    };
  }

  if (projectRefMismatch) {
    return {
      ok: false,
      configured: true,
      clientReady: false,
      keyType: supabaseKeyType,
      host: supabaseProjectHost,
      message:
        'Project mismatch: VITE_SUPABASE_ANON_KEY belongs to a different Supabase project than VITE_SUPABASE_URL.',
      checkedAt,
    };
  }

  if (!supabase) {
    return {
      ok: false,
      configured: true,
      clientReady: false,
      keyType: supabaseKeyType,
      host: supabaseProjectHost,
      message: clientInitError
        ? `Supabase JS client init failed: ${clientInitError}`
        : 'Supabase JS client could not be initialized.',
      checkedAt,
    };
  }

  let clientReady = false;
  try {
    const { error } = await supabase.auth.getSession();
    if (error) {
      return {
        ok: false,
        configured: true,
        clientReady: false,
        keyType: supabaseKeyType,
        host: supabaseProjectHost,
        message: `Supabase browser auth check failed: ${error.message}`,
        checkedAt,
      };
    }
    clientReady = true;
  } catch (err) {
    return {
      ok: false,
      configured: true,
      clientReady: false,
      keyType: supabaseKeyType,
      host: supabaseProjectHost,
      message:
        err instanceof Error
          ? `Supabase JS client init failed: ${err.message}`
          : 'Supabase JS client init failed.',
      checkedAt,
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT_MS);

  try {
    const endpoint = `${normalizedUrl}/auth/v1/health`;
    const resp = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: rawAnonKey,
      },
      signal: controller.signal,
    });

    if (!resp.ok) {
      let apiReason = '';
      try {
        const body = (await resp.json()) as { message?: unknown; hint?: unknown; error_description?: unknown };
        const parts: string[] = [];
        if (typeof body.message === 'string' && body.message.trim()) parts.push(body.message.trim());
        else if (typeof body.error_description === 'string' && body.error_description.trim()) {
          parts.push(body.error_description.trim());
        }
        if (typeof body.hint === 'string' && body.hint.trim()) parts.push(body.hint.trim());
        apiReason = parts.join(' — ').replace(rawAnonKey, '[redacted]');
      } catch {
        // Non-JSON error body; fall back to HTTP status guidance below.
      }

      let detail = apiReason
        ? `/auth/v1/health returned HTTP ${resp.status}: ${apiReason}`
        : `Supabase /auth/v1/health returned HTTP ${resp.status}.`;
      if (!apiReason) {
        if (resp.status === 401) {
          detail =
            'Supabase /auth/v1/health returned 401 Unauthorized. Check that VITE_SUPABASE_ANON_KEY is your project publishable (sb_publishable_) or anon key.';
        } else if (resp.status === 403) {
          detail =
            'Supabase /auth/v1/health returned 403 Forbidden. Confirm this project allows browser requests with your publishable/anon key.';
        } else if (resp.status === 404) {
          detail =
            'Supabase /auth/v1/health returned 404 Not Found. Verify that VITE_SUPABASE_URL points to the exact project URL.';
        } else if (resp.status >= 500) {
          detail = `Supabase Auth service (/auth/v1/health) returned a server error (HTTP ${resp.status}). Please retry shortly.`;
        }
      }

      return {
        ok: false,
        configured: true,
        clientReady,
        keyType: supabaseKeyType,
        host: supabaseProjectHost,
        status: resp.status,
        message: detail,
        checkedAt,
      };
    }

    const keyLabel =
      supabaseKeyType === 'publishable'
        ? 'publishable key'
        : supabaseKeyType === 'anon_jwt'
          ? 'anon key'
          : 'public key';

    return {
      ok: true,
      configured: true,
      clientReady,
      keyType: supabaseKeyType,
      host: supabaseProjectHost,
      status: resp.status,
      message: `Connected to Supabase (${supabaseProjectHost}) using ${keyLabel} — client initialized & Auth health OK.`,
      checkedAt,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    const message = isTimeout
      ? `Supabase health check timed out after ${HEALTH_CHECK_TIMEOUT_MS / 1000}s while reaching ${supabaseProjectHost}.`
      : err instanceof TypeError
        ? `Network or CORS error reaching Supabase (${supabaseProjectHost}). Check your connection and VITE_SUPABASE_URL.`
        : err instanceof Error
          ? `Supabase connection failed: ${err.message}`
          : 'Supabase connection failed.';

    return {
      ok: false,
      configured: true,
      clientReady,
      keyType: supabaseKeyType,
      host: supabaseProjectHost,
      message,
      checkedAt,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
