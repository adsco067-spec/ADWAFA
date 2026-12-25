import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './lib/authContext';
import { apiUrl } from './lib/api';
import { applyRouteSeo, normalizeAppPath } from './lib/seo';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { BrandLogoProvider } from './components/BrandLogo';
import { SponsoredReminderWidget } from './components/SponsoredReminderWidget';
import { StickyAdBar } from './components/StickyAdBar';
import { InterstitialAdModal } from './components/InterstitialAdModal';
import { WhatsAppApplyButton } from './components/WhatsAppApplyButton';
import { AdwafaHome } from './pages/AdwafaHome';
import {
  AboutPage,
  AdvertisePage,
  AiVideoPage,
  BannerAdsPage,
  ContactPage,
  PricingPage,
  SmallBannerAdsPage,
  SocialAdsPage,
  SponsoredAdsPage,
  VideoAdsPage,
} from './pages/AdwafaPublicPages';
import { PayPage } from './pages/PayPage';
import type { PublicSiteData } from './types/adwafa';

// Code-split heavy authenticated portals and charts out of the initial public bundle
const AdwafaAuthPages = lazy(() =>
  import('./pages/AdwafaAuthPages').then((m) => ({ default: m.AdwafaAuthPages }))
);
const AdvertiserDashboard = lazy(() =>
  import('./pages/AdvertiserDashboard').then((m) => ({ default: m.AdvertiserDashboard }))
);
const AdwafaAdminPortal = lazy(() =>
  import('./pages/AdwafaAdminPortal').then((m) => ({ default: m.AdwafaAdminPortal }))
);

const KNOWN_PUBLIC_ROUTES = new Set([
  '/',
  '/about',
  '/advertise',
  '/banner-ads',
  '/small-banner-ads',
  '/sponsored-ads',
  '/video-ads',
  '/ai-video-creation',
  '/social-ads',
  '/pricing',
  '/pay',
  '/contact',
]);

function PortalFallback() {
  return (
    <div className="min-h-screen bg-[#0D0E12] flex items-center justify-center text-white">
      <div className="text-center space-y-2">
        <div className="font-display text-2xl font-bold tracking-tight">
          ADWAFA<span className="text-[#FF5A1F]">.</span>
        </div>
        <p className="text-xs text-neutral-400">Loading workspace...</p>
      </div>
    </div>
  );
}

function NotFoundPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center space-y-6">
      <div className="inline-block px-3 py-1 rounded-full bg-[#FF5A1F]/10 text-[#FF5A1F] text-xs font-semibold">
        Error 404
      </div>
      <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#0D0E12] tracking-tight">
        Page Not Found
      </h1>
      <p className="text-sm sm:text-base text-neutral-600 max-w-lg mx-auto leading-relaxed">
        The ADWAFA page you requested does not exist or may have moved. Explore our live ad placements or return to the homepage.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          Back to Homepage
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/pricing')}
          className="px-5 py-2.5 rounded-lg border border-neutral-300 bg-white hover:border-[#0D0E12] text-[#0D0E12] text-sm font-semibold transition-colors cursor-pointer"
        >
          View Ad Pricing
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/contact')}
          className="px-5 py-2.5 rounded-lg border border-neutral-300 bg-white hover:border-[#0D0E12] text-[#0D0E12] text-sm font-semibold transition-colors cursor-pointer"
        >
          Contact Support
        </button>
      </div>
    </main>
  );
}

function PublicLoadingShell({ retrying }: { retrying?: boolean }) {
  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8" aria-busy="true" aria-live="polite">
      <div className="rounded-2xl bg-[#14161D] border border-white/10 p-8 sm:p-12 min-h-[340px] flex flex-col justify-center gap-5 text-white">
        <div className="flex items-center gap-2.5 text-xs font-semibold text-[#FF5A1F]">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#FF5A1F] animate-pulse" aria-hidden="true" />
          <span>{retrying ? 'Reconnecting to ADWAFA server...' : 'ADWAFA Digital Advertising Platform'}</span>
        </div>
        <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight max-w-2xl leading-[1.08]">
          Your Business. Our Advertising Platform.
        </h1>
        <p className="text-sm sm:text-base text-neutral-300 max-w-xl leading-relaxed">
          {retrying
            ? 'The server is waking up after inactivity. Loading your live campaigns and pricing shortly...'
            : 'Loading live homepage banner slots, video placements, and transparent INR advertising rates...'}
        </p>
        <div className="w-48 h-1.5 rounded-full bg-white/10 overflow-hidden" aria-hidden="true">
          <div className="h-full w-2/3 rounded-full bg-[#FF5A1F] animate-pulse" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-xl bg-neutral-200/70 animate-pulse" />
        ))}
      </div>
    </main>
  );
}

function AppRouter() {
  const { user, token } = useAuth();
  const [route, setRoute] = useState<string>(() => normalizeAppPath(window.location.pathname));
  const [publicData, setPublicData] = useState<PublicSiteData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const fetchSiteData = useCallback(async (isInitial = false) => {
    const maxAttempts = isInitial ? 3 : 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 12_000);
      try {
        if (attempt > 1) setRetrying(true);
        const resp = await fetch(apiUrl('/api/public/site-data'), { signal: controller.signal });
        if (!resp.ok) throw new Error(`HTTP ${resp.status} ${resp.statusText}`.trim());
        const contentType = resp.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error(`Expected JSON from /api/public/site-data but received ${contentType || 'unknown content-type'}`);
        }
        setPublicData((await resp.json()) as PublicSiteData);
        setError(null);
        setRetrying(false);
        return;
      } catch (err) {
        if (attempt < maxAttempts) {
          await new Promise((resolve) => window.setTimeout(resolve, attempt * 1500));
        } else {
          console.error('ADWAFA site-data load failed:', err instanceof Error ? err.message : err);
          setRetrying(false);
          setError('ADWAFA is temporarily unable to reach the server. Please tap Retry in a moment.');
        }
      } finally {
        window.clearTimeout(timer);
      }
    }
  }, []);

  const refreshSiteData = useCallback(() => {
    void fetchSiteData(false);
  }, [fetchSiteData]);

  const handleManualRetry = useCallback(() => {
    setError(null);
    setRetrying(true);
    void fetchSiteData(true);
  }, [fetchSiteData]);

  useEffect(() => {
    void fetchSiteData(true);
  }, [fetchSiteData]);

  useEffect(() => {
    const onPop = () => setRoute(normalizeAppPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const normalizedRoute = normalizeAppPath(route);
  const isAuthRoute =
    normalizedRoute === '/admin' ||
    normalizedRoute === '/dashboard' ||
    normalizedRoute === '/login' ||
    normalizedRoute === '/register';
  const isKnownPublic = KNOWN_PUBLIC_ROUTES.has(normalizedRoute);
  const isNotFound = !isAuthRoute && !isKnownPublic;

  useEffect(() => {
    applyRouteSeo(normalizedRoute, isNotFound);
  }, [normalizedRoute, isNotFound]);

  const navigate = useCallback((path: string) => {
    const target = normalizeAppPath(path);
    if (normalizeAppPath(window.location.pathname) !== target) {
      window.history.pushState({}, '', target);
      setRoute(target);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const isAuthenticated = Boolean(token && user);
  const isAdmin = Boolean(token && user && user.role === 'admin');

  const wrap = (node: React.ReactNode) => (
    <BrandLogoProvider content={publicData?.content}>{node}</BrandLogoProvider>
  );

  if (normalizedRoute === '/admin') {
    return wrap(
      <Suspense fallback={<PortalFallback />}>
        {!isAdmin ? (
          <AdwafaAuthPages mode="admin-login" onNavigate={navigate} />
        ) : (
          <AdwafaAdminPortal onNavigate={navigate} onPublicRefresh={refreshSiteData} />
        )}
      </Suspense>
    );
  }

  if (normalizedRoute === '/dashboard') {
    return wrap(
      <Suspense fallback={<PortalFallback />}>
        {!isAuthenticated ? (
          <AdwafaAuthPages mode="login" onNavigate={navigate} />
        ) : isAdmin ? (
          <AdwafaAdminPortal onNavigate={navigate} onPublicRefresh={refreshSiteData} />
        ) : (
          <AdvertiserDashboard onNavigate={navigate} onPublicRefresh={refreshSiteData} />
        )}
      </Suspense>
    );
  }

  if (normalizedRoute === '/login') {
    return wrap(
      <Suspense fallback={<PortalFallback />}>
        <AdwafaAuthPages mode="login" onNavigate={navigate} />
      </Suspense>
    );
  }

  if (normalizedRoute === '/register') {
    return wrap(
      <Suspense fallback={<PortalFallback />}>
        <AdwafaAuthPages mode="register" onNavigate={navigate} />
      </Suspense>
    );
  }

  if (error && !publicData) {
    return wrap(
      <div className="min-h-screen flex flex-col">
        <Navbar currentPath={normalizedRoute} onNavigate={navigate} isAuthenticated={isAuthenticated} isAdmin={isAdmin} />
        <div className="flex-1 flex items-center justify-center p-6 bg-[#FAFAFA] text-center">
          <div className="max-w-md bg-white border border-neutral-200 rounded-xl p-6 space-y-3">
            <h1 className="font-display text-xl font-bold">ADWAFA</h1>
            <p className="text-sm text-neutral-600">{error}</p>
            <button
              type="button"
              onClick={handleManualRetry}
              className="px-4 py-2 rounded-lg bg-[#FF5A1F] text-white text-sm font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderPublicPage = () => {
    if (isNotFound) {
      return <NotFoundPage onNavigate={navigate} />;
    }
    if (!publicData) {
      return <PublicLoadingShell retrying={retrying} />;
    }
    switch (normalizedRoute) {
      case '/about':
        return <AboutPage data={publicData} onNavigate={navigate} />;
      case '/advertise':
        return <AdvertisePage data={publicData} onNavigate={navigate} />;
      case '/banner-ads':
        return <BannerAdsPage data={publicData} onNavigate={navigate} />;
      case '/small-banner-ads':
        return <SmallBannerAdsPage data={publicData} onNavigate={navigate} />;
      case '/sponsored-ads':
        return <SponsoredAdsPage data={publicData} onNavigate={navigate} />;
      case '/video-ads':
        return <VideoAdsPage data={publicData} onNavigate={navigate} />;
      case '/ai-video-creation':
        return <AiVideoPage data={publicData} onNavigate={navigate} />;
      case '/social-ads':
        return <SocialAdsPage data={publicData} onNavigate={navigate} />;
      case '/pricing':
        return <PricingPage data={publicData} onNavigate={navigate} />;
      case '/pay':
        return <PayPage data={publicData} onNavigate={navigate} />;
      case '/contact':
        return <ContactPage data={publicData} onNavigate={navigate} />;
      default:
        return <AdwafaHome data={publicData} onNavigate={navigate} />;
    }
  };

  return wrap(
    <div className="min-h-screen flex flex-col">
      <Navbar
        currentPath={normalizedRoute}
        onNavigate={navigate}
        isAuthenticated={isAuthenticated}
        isAdmin={isAdmin}
      />
      <div className="flex-1">{renderPublicPage()}</div>
      {publicData && <Footer content={publicData.content} onNavigate={navigate} />}
      {publicData && !isNotFound && <SponsoredReminderWidget ads={publicData.sponsoredReminderAds} />}
      {publicData && !isNotFound && <StickyAdBar ads={publicData.stickyAds} />}
      {publicData && (
        <WhatsAppApplyButton
          whatsappNumber={publicData.content.whatsappNumber}
          brandName={publicData.content.brandName}
          hasStickyBar={Boolean(!isNotFound && publicData.stickyAds && publicData.stickyAds.length > 0)}
        />
      )}
      {publicData && !isNotFound && <InterstitialAdModal ads={publicData.interstitialAds} routeKey={normalizedRoute} />}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
