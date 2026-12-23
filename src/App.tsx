import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './lib/authContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { BrandLogoProvider } from './components/BrandLogo';
import { SponsoredReminderWidget } from './components/SponsoredReminderWidget';
import { StickyAdBar } from './components/StickyAdBar';
import { InterstitialAdModal } from './components/InterstitialAdModal';
import { SupabaseDiagnosticBanner } from './components/SupabaseDiagnosticBanner';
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
import { AdwafaAuthPages } from './pages/AdwafaAuthPages';
import { AdvertiserDashboard } from './pages/AdvertiserDashboard';
import { AdwafaAdminPortal } from './pages/AdwafaAdminPortal';
import { PayPage } from './pages/PayPage';
import type { PublicSiteData } from './types/adwafa';

function AppRouter() {
  const { user, token } = useAuth();
  const [route, setRoute] = useState<string>(() => window.location.pathname || '/');
  const [publicData, setPublicData] = useState<PublicSiteData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchSiteData = useCallback(async () => {
    try {
      const resp = await fetch('/api/public/site-data');
      if (!resp.ok) throw new Error('Backend unreachable');
      setPublicData((await resp.json()) as PublicSiteData);
      setError(null);
    } catch {
      setError('Unable to reach ADWAFA backend service. Please retry.');
    }
  }, []);

  useEffect(() => {
    fetchSiteData();
  }, [fetchSiteData]);

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
      setRoute(path);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const normalizedRoute = route.toLowerCase();
  const isAuthenticated = Boolean(token && user);
  const isAdmin = Boolean(token && user && user.role === 'admin');

  const wrap = (node: React.ReactNode) => (
    <BrandLogoProvider content={publicData?.content}>{node}</BrandLogoProvider>
  );

  if (normalizedRoute === '/admin' || normalizedRoute === '/adwafa.html') {
    if (!isAdmin) return wrap(<AdwafaAuthPages mode="admin-login" onNavigate={navigate} />);
    return wrap(<AdwafaAdminPortal onNavigate={navigate} onPublicRefresh={fetchSiteData} />);
  }

  if (route === '/dashboard') {
    if (!isAuthenticated) return wrap(<AdwafaAuthPages mode="login" onNavigate={navigate} />);
    if (isAdmin) return wrap(<AdwafaAdminPortal onNavigate={navigate} onPublicRefresh={fetchSiteData} />);
    return wrap(<AdvertiserDashboard onNavigate={navigate} onPublicRefresh={fetchSiteData} />);
  }

  if (route === '/login') {
    return wrap(<AdwafaAuthPages mode="login" onNavigate={navigate} />);
  }

  if (route === '/register' || route === '/get-started') {
    return wrap(<AdwafaAuthPages mode="register" onNavigate={navigate} />);
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAFA] text-center">
        <div className="max-w-md bg-white border border-neutral-200 rounded-xl p-6 space-y-3">
          <h1 className="font-display text-xl font-bold">ADWAFA</h1>
          <p className="text-sm text-neutral-600">{error}</p>
          <button type="button" onClick={fetchSiteData} className="px-4 py-2 rounded-lg bg-[#FF5A1F] text-white text-sm font-semibold cursor-pointer">
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!publicData) {
    return (
      <div className="min-h-screen bg-[#0D0E12] flex items-center justify-center text-white">
        <div className="font-display text-2xl font-bold tracking-tight">
          ADWAFA<span className="text-[#FF5A1F]">.</span>
        </div>
      </div>
    );
  }

  const renderPublicPage = () => {
    switch (route) {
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
        currentPath={route}
        onNavigate={navigate}
        isAuthenticated={isAuthenticated}
        isAdmin={isAdmin}
      />
      <SupabaseDiagnosticBanner />
      <div className="flex-1">{renderPublicPage()}</div>
      <Footer content={publicData.content} onNavigate={navigate} />
      <SponsoredReminderWidget ads={publicData.sponsoredReminderAds} />
      <StickyAdBar ads={publicData.stickyAds} />
      <WhatsAppApplyButton
        whatsappNumber={publicData.content.whatsappNumber}
        brandName={publicData.content.brandName}
        hasStickyBar={Boolean(publicData.stickyAds && publicData.stickyAds.length > 0)}
      />
      <InterstitialAdModal ads={publicData.interstitialAds} routeKey={route} />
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
