import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { apiUrl } from '../lib/api';
import { BrandLogo } from '../components/BrandLogo';
import { PasswordInput } from '../components/PasswordInput';

interface AdwafaAuthPagesProps {
  mode: 'login' | 'register' | 'admin-login';
  onNavigate: (path: string) => void;
}

export function AdwafaAuthPages({ mode, onNavigate }: AdwafaAuthPagesProps) {
  const { setSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [adminNeedsBootstrap, setAdminNeedsBootstrap] = useState(false);
  const [hasEnvPasscode, setHasEnvPasscode] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [recoveryPasscode, setRecoveryPasscode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshAdminStatus = () => {
    fetch(apiUrl('/api/auth/admin-status'))
      .then((r) => r.json())
      .then((j) => {
        setAdminNeedsBootstrap(Boolean(j.needsBootstrap));
        setHasEnvPasscode(Boolean(j.hasEnvPasscode));
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (mode === 'admin-login') {
      refreshAdminStatus();
    }
  }, [mode, showReset]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      let endpoint = '/api/auth/login';
      let payload: Record<string, string> = { email, password };

      if (mode === 'register') {
        endpoint = '/api/auth/register';
        payload = { email, password, fullName, companyName, phone };
      } else if (mode === 'admin-login') {
        if (showReset) {
          endpoint = '/api/auth/admin-reset-password';
          payload = { email, recoveryPasscode, newPassword };
        } else {
          endpoint = adminNeedsBootstrap ? '/api/auth/bootstrap-admin' : '/api/auth/admin-login';
          payload = adminNeedsBootstrap ? { email, fullName: fullName || 'Platform Owner', password } : { email, password };
        }
      }

      const resp = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setError(json.error || 'Authentication failed.');
      } else {
        setSession(json.token, json.user);
        onNavigate(json.user.role === 'admin' ? '/admin' : '/dashboard');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0E12] text-white flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <BrandLogo dark onClick={() => onNavigate('/')} />
        </div>

        <form onSubmit={handleSubmit} className="bg-[#16181F] border border-neutral-800 rounded-2xl p-6 sm:p-8 space-y-4">
          <div className="space-y-1">
            {mode === 'admin-login' && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF5A1F]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {showReset
                    ? 'Owner Password Recovery'
                    : adminNeedsBootstrap
                      ? 'First-Run Owner Setup'
                      : 'Owner-Only Portal'}
                </span>
              </div>
            )}
            <h1 className="font-display text-2xl font-bold">
              {mode === 'admin-login'
                ? showReset
                  ? 'Reset Admin Password'
                  : adminNeedsBootstrap
                    ? 'Claim ADWAFA Owner Account'
                    : 'Admin Portal Sign In'
                : mode === 'register'
                  ? 'Create Advertiser Account'
                  : 'Advertiser Sign In'}
            </h1>
            <p className="text-xs text-neutral-400">
              {mode === 'admin-login' && showReset
                ? hasEnvPasscode
                  ? 'Enter your private ADMIN_PASSCODE from AI Studio Secrets to set a new owner password.'
                  : 'To recover access safely, set ADMIN_PASSCODE in AI Studio Secrets (server-side only), then use it here to reset your password.'
                : mode === 'admin-login' && adminNeedsBootstrap
                  ? 'Set your private owner email and password once to lock the /admin portal.'
                  : mode === 'register'
                    ? 'Launch banner, reminder, and video ad campaigns with INR billing.'
                    : 'Access your campaign dashboard, analytics, and invoices.'}
            </p>
          </div>

          {(mode === 'register' || (mode === 'admin-login' && adminNeedsBootstrap && !showReset)) && (
            <input
              required
              placeholder="Full Name *"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-neutral-700 text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
            />
          )}

          {mode === 'register' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                placeholder="Company / Brand"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-neutral-700 text-sm text-white"
              />
              <input
                placeholder="Phone / WhatsApp"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-neutral-700 text-sm text-white"
              />
            </div>
          )}

          <input
            required={!showReset}
            type="email"
            placeholder={showReset ? 'Owner Email (optional)' : 'Email Address *'}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-neutral-700 text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
          />

          {mode === 'admin-login' && showReset ? (
            <>
              <PasswordInput
                dark
                required
                placeholder="Recovery Passcode (ADMIN_PASSCODE) *"
                value={recoveryPasscode}
                onChange={(e) => setRecoveryPasscode(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-neutral-700 text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
              />
              <PasswordInput
                dark
                required
                minLength={8}
                placeholder="New Owner Password (min 8 chars) *"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-neutral-700 text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
              />
            </>
          ) : (
            <PasswordInput
              dark
              required
              minLength={mode === 'register' || adminNeedsBootstrap ? 8 : 1}
              placeholder={mode === 'register' || adminNeedsBootstrap ? 'Password (min 8 chars) *' : 'Password *'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-neutral-700 text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
            />
          )}

          {mode === 'admin-login' && showReset && !hasEnvPasscode && (
            <div className="p-3 rounded-lg bg-amber-950/60 border border-amber-700 text-xs text-amber-100 space-y-2">
              <div>
                <strong>Setup needed:</strong> <code className="font-mono-num">ADMIN_PASSCODE</code> is not set in AI Studio <strong>Secrets</strong> yet.
              </div>
              <div className="text-amber-200/90">
                1. Add <code className="font-mono-num">ADMIN_PASSCODE</code> in AI Studio Secrets.<br />
                2. Restart/reopen preview and click <strong>Check Again</strong> below.
              </div>
              <button
                type="button"
                onClick={refreshAdminStatus}
                className="px-2.5 py-1 rounded bg-amber-700/60 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer"
              >
                Check Again
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-950/60 border border-red-800 text-xs text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'admin-login'
                ? showReset
                  ? 'Reset Password & Sign In'
                  : adminNeedsBootstrap
                    ? 'Create Owner Account'
                    : 'Sign In to Admin'
                : mode === 'register'
                  ? 'Register Account'
                  : 'Sign In'}
          </button>

          <div className="pt-2 border-t border-neutral-800 flex items-center justify-between gap-2 text-xs text-neutral-400">
            {mode === 'login' ? (
              <button type="button" onClick={() => onNavigate('/register')} className="hover:text-white cursor-pointer">
                Need an advertiser account? Register
              </button>
            ) : mode === 'register' ? (
              <button type="button" onClick={() => onNavigate('/login')} className="hover:text-white cursor-pointer">
                Already registered? Sign In
              </button>
            ) : !adminNeedsBootstrap ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setShowReset((v) => !v);
                }}
                className="hover:text-white text-[#FF5A1F] cursor-pointer"
              >
                {showReset ? '← Back to Sign In' : 'Forgot password?'}
              </button>
            ) : (
              <button type="button" onClick={() => onNavigate('/')} className="hover:text-white cursor-pointer">
                ← Back to Public Website
              </button>
            )}
            <button type="button" onClick={() => onNavigate('/')} className="hover:text-white cursor-pointer">
              Home
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
