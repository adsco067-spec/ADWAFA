interface RouteSeoMeta {
  title: string;
  description: string;
  robots?: string;
}

const SITE_ORIGIN = 'https://adwafa.github.io';

const ROUTE_SEO: Record<string, RouteSeoMeta> = {
  '/': {
    title: 'ADWAFA – Your Business. Our Advertising Platform.',
    description:
      'Advertise on ADWAFA with 6 sliding main banner slots, small CPC banners, sponsored reminder ads, video ads, AI video creation, and YouTube & Instagram advertising.',
  },
  '/about': {
    title: 'About ADWAFA – Transparent Digital Advertising Platform',
    description:
      'Learn how ADWAFA empowers growing businesses with verified impressions, bot-filtered CPC/CPV ad placements, and managed creative services.',
  },
  '/advertise': {
    title: 'Advertise With ADWAFA – All Ad Formats & Campaign Launch',
    description:
      'Explore all ADWAFA advertising placements including main banners, small banners, native ads, sticky bars, interstitials, sponsored reminders, and video ads.',
  },
  '/banner-ads': {
    title: 'Main Banner Ads – 6 Homepage Slider Slots | ADWAFA',
    description:
      'Book an independent sliding homepage banner slot on ADWAFA with monthly or CPC pricing, optional video banner add-on, and real-time click analytics.',
  },
  '/small-banner-ads': {
    title: 'Small Display Banner Ads (CPC) | ADWAFA',
    description:
      'Cost-effective rectangular banner ads designed for steady website clicks with transparent INR pricing and server-side bot filtering.',
  },
  '/sponsored-ads': {
    title: 'Sponsored Reminder Ads – 2-Minute Frequency Control | ADWAFA',
    description:
      'Floating sponsored recommendation ads with configurable cooldowns and frequency caps to keep your brand top-of-mind without hurting UX.',
  },
  '/video-ads': {
    title: 'Video Ads (CPV & Monthly) | ADWAFA',
    description:
      'Run screen-responsive MP4 and WebM promotional video ads on ADWAFA with genuine view counting and bot protection.',
  },
  '/ai-video-creation': {
    title: 'Commercial AI Video Creation Starting ₹3,000 | ADWAFA',
    description:
      'Turn your product brief or script into engaging ad videos for Instagram Reels, YouTube Shorts, and landing pages.',
  },
  '/social-ads': {
    title: 'YouTube & Instagram Advertising Management | ADWAFA',
    description:
      'Scale reach with managed YouTube In-Stream, Shorts, and Instagram Reels advertising campaigns engineered for measurable inquiries and clicks.',
  },
  '/pricing': {
    title: 'Advertising Pricing (INR) | ADWAFA',
    description:
      'Transparent INR rates for ADWAFA main banner slots, small CPC banners, sponsored reminders, video CPV ads, AI video creation, and social media ads.',
  },
  '/pay': {
    title: 'Pay ADWAFA – Direct UPI & Payment Verification',
    description:
      'Submit your direct UPI payment reference for ADWAFA advertising campaigns, AI video creation, or managed social ad services.',
  },
  '/contact': {
    title: 'Contact ADWAFA – Advertising Sales & Support Desk',
    description:
      'Reach the ADWAFA advertising desk for custom banner bookings, AI video production quotes, and YouTube or Instagram ad campaigns.',
  },
  '/login': {
    title: 'Advertiser Sign In | ADWAFA',
    description: 'Sign in to your ADWAFA advertiser dashboard to manage campaigns, track clicks, and view invoices.',
    robots: 'noindex, nofollow',
  },
  '/register': {
    title: 'Create Advertiser Account | ADWAFA',
    description: 'Register for an ADWAFA advertiser account to launch digital ad campaigns.',
    robots: 'noindex, nofollow',
  },
  '/dashboard': {
    title: 'Advertiser Dashboard | ADWAFA',
    description: 'Manage your ADWAFA advertising campaigns, analytics, and invoices.',
    robots: 'noindex, nofollow',
  },
  '/admin': {
    title: 'Owner Admin Portal | ADWAFA',
    description: 'Protected Owner Admin Portal for ADWAFA platform management.',
    robots: 'noindex, nofollow',
  },
};

export function normalizeAppPath(rawPath: string): string {
  const cleaned = (rawPath || '/').split('?')[0].split('#')[0].trim();
  if (!cleaned || cleaned === '/') return '/';
  const lower = cleaned.toLowerCase().replace(/\/+$/, '');
  if (!lower) return '/';
  if (lower === '/adwafa.html') return '/admin';
  if (lower === '/get-started') return '/register';
  return lower;
}

export function applyRouteSeo(normalizedPath: string, isNotFound = false): void {
  const meta: RouteSeoMeta = isNotFound
    ? {
        title: 'Page Not Found (404) | ADWAFA',
        description: 'The requested ADWAFA page could not be found.',
        robots: 'noindex, nofollow',
      }
    : ROUTE_SEO[normalizedPath] || ROUTE_SEO['/'];

  document.title = meta.title;

  const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
    let el = document.querySelector<HTMLMetaElement>(selector);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  setMeta('meta[name="description"]', 'name', 'description', meta.description);
  setMeta('meta[name="robots"]', 'name', 'robots', meta.robots || 'index, follow');
  setMeta('meta[property="og:title"]', 'property', 'og:title', meta.title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', meta.description);
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', meta.title);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', meta.description);

  const canonicalUrl = `${SITE_ORIGIN}${normalizedPath === '/' ? '/' : normalizedPath}`;
  setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
  let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', canonicalUrl);
}
