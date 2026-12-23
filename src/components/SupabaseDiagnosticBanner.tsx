import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, X, XCircle } from 'lucide-react';
import { checkSupabaseConnection, type SupabaseConnectionCheck } from '../lib/supabase';

interface SupabaseDiagnosticBannerProps {
  dismissible?: boolean;
  variant?: 'bar' | 'card';
}

export function SupabaseDiagnosticBanner({
  dismissible = true,
  variant = 'bar',
}: SupabaseDiagnosticBannerProps) {
  const [status, setStatus] = useState<SupabaseConnectionCheck | null>(null);
  const [checking, setChecking] = useState(true);
  const [dismissed, setDismissed] = useState(false);

  const runCheck = useCallback(async () => {
    setChecking(true);
    try {
      const result = await checkSupabaseConnection();
      setStatus(result);
    } catch (err) {
      setStatus({
        ok: false,
        configured: false,
        clientReady: false,
        message: err instanceof Error ? `Supabase check failed: ${err.message}` : 'Unexpected error checking Supabase connection.',
        checkedAt: new Date().toISOString(),
      });
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    runCheck();
  }, [runCheck]);

  if (dismissible && dismissed) return null;

  const tone = checking && !status
    ? {
        box: 'bg-neutral-100 border-neutral-200 text-neutral-700',
        label: 'Checking Supabase…',
        Icon: RefreshCw,
        iconClass: 'text-neutral-500 animate-spin',
      }
    : status?.ok
      ? {
          box: 'bg-emerald-50 border-emerald-200 text-emerald-900',
          label: 'Supabase Connected',
          Icon: CheckCircle2,
          iconClass: 'text-emerald-600',
        }
      : status?.configured
        ? {
            box: 'bg-red-50 border-red-200 text-red-900',
            label: 'Supabase Connection Error',
            Icon: XCircle,
            iconClass: 'text-red-600',
          }
        : {
            box: 'bg-amber-50 border-amber-200 text-amber-950',
            label: 'Supabase Not Connected',
            Icon: AlertTriangle,
            iconClass: 'text-amber-600',
          };

  const { Icon } = tone;

  if (variant === 'card') {
    return (
      <div className={`rounded-xl border p-5 space-y-2.5 text-xs ${tone.box}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 font-bold text-sm">
            <Icon className={`w-4 h-4 shrink-0 ${tone.iconClass}`} />
            <span>Supabase JS Client Diagnostic — {tone.label}</span>
          </div>
          <button
            type="button"
            onClick={runCheck}
            disabled={checking}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-current/20 bg-white/70 hover:bg-white font-semibold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Checking…' : 'Re-check'}</span>
          </button>
        </div>

        <p className="leading-relaxed">
          {status?.message || 'Testing VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY…'}
        </p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-num text-[11px] opacity-80">
          <span>Client: {status?.clientReady ? 'Initialized' : 'Not initialized'}</span>
          {status?.host && <span>Host: {status.host}</span>}
          {status?.status !== undefined && <span>HTTP: {status.status}</span>}
          <span>Env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY</span>
        </div>

        {status && !status.configured && (
          <p className="text-[11px] opacity-85">
            Add <strong>VITE_SUPABASE_URL</strong> and <strong>VITE_SUPABASE_ANON_KEY</strong> in AI Studio <strong>Settings / Secrets</strong> (or a local <code>.env.local</code> file), then restart the preview.
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`border-b px-4 py-2 text-xs ${tone.box}`}
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className={`w-4 h-4 shrink-0 ${tone.iconClass}`} />
          <span className="font-semibold shrink-0">{tone.label}:</span>
          <span className="truncate">
            {status?.message || 'Verifying VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY…'}
          </span>
          {status?.status !== undefined && (
            <span className="font-mono-num text-[11px] opacity-75 shrink-0">(HTTP {status.status})</span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={runCheck}
            disabled={checking}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-current/20 bg-white/75 hover:bg-white font-semibold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
            <span>Re-check</span>
          </button>
          {dismissible && (
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="Dismiss Supabase diagnostic banner"
              className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
