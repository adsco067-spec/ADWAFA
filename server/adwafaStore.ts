import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  ActivityLog,
  AdPricingConfig,
  Campaign,
  ContactInquiry,
  InvoiceRecord,
  MainBannerSlot,
  MediaAsset,
  OwnerVideoAd,
  PaymentRecord,
  ServiceRequest,
  SiteContent,
  TrackingEvent,
  UpiPaymentConfig,
  UserRole,
} from '../src/types/adwafa.ts';

export interface StoredAdwafaUser {
  id: string;
  email: string;
  fullName: string;
  companyName: string;
  phone: string;
  role: UserRole;
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
}

export interface AdwafaDatabase {
  users: StoredAdwafaUser[];
  pricing: AdPricingConfig;
  siteContent: SiteContent;
  upiConfig: UpiPaymentConfig;
  mainBannerSlots: MainBannerSlot[];
  campaigns: Campaign[];
  trackingEvents: TrackingEvent[];
  serviceRequests: ServiceRequest[];
  payments: PaymentRecord[];
  invoices: InvoiceRecord[];
  inquiries: ContactInquiry[];
  mediaAssets: MediaAsset[];
  ownerVideoAds: OwnerVideoAd[];
  activityLogs: ActivityLog[];
  invoiceCounter: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DATA_FILE = path.join(DATA_DIR, 'adwafa-db.json');

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export const INITIAL_PRICING: AdPricingConfig = {
  currency: 'INR',
  main_banner: {
    label: 'Main Banner Ads',
    monthlyPrice: 2999,
    cpcPrice: 3,
    videoMonthlyPrice: 1800,
    videoCpcPrice: 5,
    maxSlots: 6,
    description: 'Six independent hero slider slots directly on the ADWAFA homepage. Video banners start at ₹60/day (₹1,800/month).',
  },
  small_banner: {
    label: 'Display / Small Banner Ads',
    monthlyPrice: 999,
    cpcPrice: 1.5,
    description: 'Header, sidebar, and in-content rectangular banner ads with low CPC entry.',
  },
  native_ad: {
    label: 'Native Ads',
    monthlyPrice: 1499,
    cpcPrice: 2,
    description: 'Content-style sponsored placements that blend naturally between page sections for better UX.',
  },
  sticky_ad: {
    label: 'Sticky Bottom Ads',
    monthlyPrice: 1799,
    cpcPrice: 2,
    description: 'Fixed bottom banner visible while mobile and desktop visitors scroll the website.',
  },
  interstitial_ad: {
    label: 'Interstitial Ads',
    monthlyPrice: 2499,
    cpcPrice: 3,
    description: 'High-impact full-screen page-transition ads with strict frequency capping to protect UX.',
  },
  sponsored_reminder: {
    label: 'Sponsored Reminder Ads',
    monthlyPrice: 1999,
    cpcPrice: 2,
    defaultCooldownMinutes: 2,
    description: 'Floating sponsored recommendations that reappear every 2 minutes while visitors browse.',
  },
  video_ad: {
    label: 'Video / Rewarded Ads',
    monthlyPrice: 900,
    cpvPrice: 0.25,
    description: 'Promotional video and voluntary rewarded ads from ₹30/day (₹900/month) or ₹0.25 per verified view.',
  },
  ai_video_creation: {
    label: 'AI Video Creation',
    startingPrice: 3000,
    description: 'Commercial script-to-screen promotional videos engineered for ad platforms and landing pages.',
  },
  social_media_ads: {
    label: 'YouTube & Instagram Advertising',
    startingPrice: 4999,
    description: 'Managed YouTube in-stream, Shorts, and Instagram Reels advertising campaigns with conversion tracking.',
  },
};

export const INITIAL_SITE_CONTENT: SiteContent = {
  brandName: 'ADWAFA',
  tagline: 'Your Business. Our Advertising Platform.',
  logoUrl: '/assets/aistudio/adwafa-logo-transparent.png',
  logoAlt: 'ADWAFA',
  logoDarkBadge: false,
  logoHeightPx: 44,
  heroTitle: 'Advertise Smarter Across Sliding Banners, Video & Sponsored Slots.',
  heroSubtitle:
    'Launch verified campaigns across six independent homepage slider slots, compact CPC banners, frequency-controlled sponsored reminders, and CPV video placements — all managed from one transparent platform.',
  aboutHeading: 'One transparent advertising platform built for growing businesses.',
  aboutBody:
    'ADWAFA brings self-serve digital advertising, commercial AI video production, and managed YouTube & Instagram campaigns into a single owner-operated workspace. Every impression, click, and video view is checked by our server-side invalid click and bot filter before any budget is deducted.',
  missionText:
    'Give Indian and global businesses predictable, fraud-checked advertising placements with transparent INR pricing and instant campaign control.',
  visionText:
    'Become a trusted multi-format advertising destination uniting high-impact display, promotional video, and performance creative.',
  aiVideoHeading: 'Commercial AI Video Creation Starting at ₹3,000.',
  aiVideoBody:
    'From 15-second Instagram Reels and YouTube bumper ads to product launch explainers, our creative team pairs modern AI production workflows with human direction, voiceover, and editing.',
  socialAdsHeading: 'YouTube & Instagram Advertising Managed For Real Reach.',
  socialAdsBody:
    'Extend beyond ADWAFA placements with targeted YouTube video campaigns, Shorts, Instagram Reels, and retargeting funnels built around measurable clicks and inquiries.',
  contactEmail: 'adsco067@gmail.com',
  contactPhone: '+91 9355287552',
  whatsappNumber: '+919355287552',
  businessAddress: 'Delhi',
  footerCopyright: 'ADWAFA. Your Business. Our Advertising Platform.',
};

export const INITIAL_UPI_CONFIG: UpiPaymentConfig = {
  enabled: true,
  upiId: '',
  mobileNumber: '9355287552',
  payeeName: 'ADWAFA',
  customQrUrl: '/assets/aistudio/WhatsApp_Image_2026-12-06_at_12.41.06_PM_262f45d6.jpeg',
  preferCustomQr: true,
  instructions:
    'Scan the QR code above using PhonePe, Google Pay, Paytm, BHIM, or any UPI app and pay the exact amount. After completing payment, enter your 12-digit UTR / Transaction ID below for Owner verification.',
};

export function createInitialSlots(): MainBannerSlot[] {
  return [
    {
      slotNumber: 1,
      campaignId: null,
      fallbackTag: 'Slot 01 · Main Banner Available',
      fallbackHeading: 'Put Your Brand in Slide Slot #01',
      fallbackDescription:
        'Book this independent homepage slider slot starting at ₹2,999/month or ₹3.00 per verified click. Ideal for flagship product launches.',
      fallbackCtaLabel: 'Book Slot #01',
      fallbackCtaPath: '/banner-ads',
      fallbackImageUrl: '/src/assets/images/adwafa_slide_banner_bg_1797869896858.jpg',
    },
    {
      slotNumber: 2,
      campaignId: null,
      fallbackTag: 'Slot 02 · Video Ads & CPV',
      fallbackHeading: 'Promotional Video Ads From ₹30/Day',
      fallbackDescription:
        'Run engaging MP4/WebM video ads at ₹30/day (₹900/month) or ₹0.25 CPV with genuine view counting and bot filtering.',
      fallbackCtaLabel: 'Explore Video Ads',
      fallbackCtaPath: '/video-ads',
      fallbackImageUrl: '/src/assets/images/adwafa_ai_video_studio_1797869897374.jpg',
    },
    {
      slotNumber: 3,
      campaignId: null,
      fallbackTag: 'Slot 03 · YouTube & Instagram Ads',
      fallbackHeading: 'Scale Reach on YouTube & Instagram',
      fallbackDescription:
        'Launch structured Reels, Shorts, and In-Stream ad campaigns tailored for qualified traffic, leads, and brand recall.',
      fallbackCtaLabel: 'View Social Ads',
      fallbackCtaPath: '/social-ads',
      fallbackImageUrl: '/src/assets/images/adwafa_social_video_ads_1797869897391.jpg',
    },
    {
      slotNumber: 4,
      campaignId: null,
      fallbackTag: 'Slot 04 · AI Video Studio',
      fallbackHeading: 'AI Video Creation Starting ₹3,000',
      fallbackDescription:
        'Turn your script, product photos, or offer brief into scroll-stopping commercial ad creatives ready for every platform.',
      fallbackCtaLabel: 'Order AI Video',
      fallbackCtaPath: '/ai-video-creation',
      fallbackImageUrl: '/src/assets/images/hero_adsco_campaign_1796916788314.jpg',
    },
    {
      slotNumber: 5,
      campaignId: null,
      fallbackTag: 'Slot 05 · Small Banner CPC',
      fallbackHeading: 'Small Banner Ads From ₹1.50 Per Click',
      fallbackDescription:
        'Cost-effective rectangular banner placements designed for steady website clicks at ₹999/month or ₹1.50 CPC.',
      fallbackCtaLabel: 'Book Small Banner',
      fallbackCtaPath: '/small-banner-ads',
      fallbackImageUrl: '/src/assets/images/banner_performance_ads_1796916788281.jpg',
    },
    {
      slotNumber: 6,
      campaignId: null,
      fallbackTag: 'Slot 06 · Sponsored Reminders',
      fallbackHeading: 'Frequency-Controlled Sponsored Reminders',
      fallbackDescription:
        'Non-intrusive floating recommendations capped per session so your message stays memorable starting ₹1,999/month or ₹2.00 CPC.',
      fallbackCtaLabel: 'Explore Reminders',
      fallbackCtaPath: '/sponsored-ads',
      fallbackImageUrl: '/src/assets/images/portfolio_saas_enterprise_1796916789285.jpg',
    },
  ];
}

function createInitialDb(): AdwafaDatabase {
  return {
    users: [],
    pricing: structuredClone(INITIAL_PRICING),
    siteContent: structuredClone(INITIAL_SITE_CONTENT),
    upiConfig: structuredClone(INITIAL_UPI_CONFIG),
    mainBannerSlots: createInitialSlots(),
    campaigns: [],
    trackingEvents: [],
    serviceRequests: [],
    payments: [],
    invoices: [],
    inquiries: [],
    mediaAssets: [],
    ownerVideoAds: [],
    activityLogs: [],
    invoiceCounter: 1001,
  };
}

let cachedDb: AdwafaDatabase | null = null;

export function getDb(): AdwafaDatabase {
  if (cachedDb) return cachedDb;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AdwafaDatabase>;
      cachedDb = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        pricing: parsed.pricing
          ? {
              ...structuredClone(INITIAL_PRICING),
              ...parsed.pricing,
              main_banner: {
                ...structuredClone(INITIAL_PRICING.main_banner),
                ...(parsed.pricing.main_banner ?? {}),
              },
              native_ad: parsed.pricing.native_ad ?? structuredClone(INITIAL_PRICING.native_ad),
              sticky_ad: parsed.pricing.sticky_ad ?? structuredClone(INITIAL_PRICING.sticky_ad),
              interstitial_ad: parsed.pricing.interstitial_ad ?? structuredClone(INITIAL_PRICING.interstitial_ad),
            }
          : structuredClone(INITIAL_PRICING),
        siteContent: parsed.siteContent
          ? { ...structuredClone(INITIAL_SITE_CONTENT), ...parsed.siteContent }
          : structuredClone(INITIAL_SITE_CONTENT),
        upiConfig: parsed.upiConfig
          ? { ...structuredClone(INITIAL_UPI_CONFIG), ...parsed.upiConfig }
          : structuredClone(INITIAL_UPI_CONFIG),
        mainBannerSlots:
          Array.isArray(parsed.mainBannerSlots) && parsed.mainBannerSlots.length === 6
            ? parsed.mainBannerSlots
            : createInitialSlots(),
        campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : [],
        trackingEvents: Array.isArray(parsed.trackingEvents) ? parsed.trackingEvents : [],
        serviceRequests: Array.isArray(parsed.serviceRequests) ? parsed.serviceRequests : [],
        payments: Array.isArray(parsed.payments) ? parsed.payments : [],
        invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
        inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : [],
        mediaAssets: Array.isArray(parsed.mediaAssets) ? parsed.mediaAssets : [],
        ownerVideoAds: Array.isArray(parsed.ownerVideoAds) ? parsed.ownerVideoAds : [],
        activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : [],
        invoiceCounter: typeof parsed.invoiceCounter === 'number' ? parsed.invoiceCounter : 1001,
      };
      return cachedDb;
    }
  } catch (err) {
    console.error('Error loading ADWAFA database, initializing clean state:', err);
  }
  cachedDb = createInitialDb();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: AdwafaDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
  cachedDb = db;
}
