import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { BrandLogo } from '../components/BrandLogo';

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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (mode === 'admin-login') {
      fetch('/api/auth/admin-status')
        .then((r) => r.json())
        .then((j) => setAdminNeedsBootstrap(Boolean(j.needsBootstrap)))
        .catch(() => {});
    }
  }, [mode]);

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
        endpoint = adminNeedsBootstrap ? '/api/auth/bootstrap-admin' : '/api/auth/admin-login';
        payload = adminNeedsBootstrap ? { email, fullName: fullName || 'Platform Owner', password } : { email, password };
      }

      const resp = await fetch(endpoint, {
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
                <span>{adminNeedsBootstrap ? 'First-Run Owner Setup' : 'Owner-Only Portal'}</span>
              </div>
            )}
            <h1 className="font-display text-2xl font-bold">
              {mode === 'admin-login'
                ? adminNeedsBootstrap
                  ? 'Claim ADWAFA Owner Account'
                  : 'Admin Portal Sign In'
                : mode === 'register'
                  ? 'Create Advertiser Account'
                  : 'Advertiser Sign In'}
            </h1>
            <p className="text-xs text-neutral-400">
              {mode === 'admin-login' && adminNeedsBootstrap
                ? 'Set your private owner email and password once to lock the /admin portal.'
                : mode === 'register'
                  ? 'Launch banner, reminder, and video ad campaigns with INR billing.'
                  : 'Access your campaign dashboard, analytics, and invoices.'}
            </p>
          </div>

          {(mode === 'register' || (mode === 'admin-login' && adminNeedsBootstrap)) && (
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
            required
            type="email"
            placeholder="Email Address *"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-neutral-700 text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
          />

          <input
            required
            type="password"
            minLength={mode === 'register' || adminNeedsBootstrap ? 8 : 1}
            placeholder={mode === 'register' || adminNeedsBootstrap ? 'Password (min 8 chars) *' : 'Password *'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-neutral-700 text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
          />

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
                ? adminNeedsBootstrap
                  ? 'Create Owner Account'
                  : 'Sign In to Admin'
                : mode === 'register'
                  ? 'Register Account'
                  : 'Sign In'}
          </button>

          <div className="pt-2 border-t border-neutral-800 flex items-center justify-between text-xs text-neutral-400">
            {mode === 'login' ? (
              <button type="button" onClick={() => onNavigate('/register')} className="hover:text-white cursor-pointer">
                Need an advertiser account? Register
              </button>
            ) : mode === 'register' ? (
              <button type="button" onClick={() => onNavigate('/login')} className="hover:text-white cursor-pointer">
                Already registered? Sign In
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
