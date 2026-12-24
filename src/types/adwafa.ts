export type UserRole = 'admin' | 'advertiser';

export type AdFormat =
  | 'main_banner'
  | 'small_banner'
  | 'native_ad'
  | 'sticky_ad'
  | 'interstitial_ad'
  | 'sponsored_reminder'
  | 'video_ad';

export type PricingModel = 'monthly' | 'cpc' | 'cpv';

export type CampaignStatus =
  | 'pending_payment'
  | 'pending_review'
  | 'active'
  | 'paused'
  | 'rejected'
  | 'budget_exhausted'
  | 'completed';

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  companyName: string;
  phone: string;
  role: UserRole;
  createdAt: string;
}

export interface AdPricingConfig {
  currency: 'INR';
  main_banner: {
    label: string;
    monthlyPrice: number;
    cpcPrice: number;
    videoMonthlyPrice?: number;
    videoCpcPrice?: number;
    maxSlots: number;
    description: string;
  };
  small_banner: {
    label: string;
    monthlyPrice: number;
    cpcPrice: number;
    description: string;
  };
  native_ad: {
    label: string;
    monthlyPrice: number;
    cpcPrice: number;
    description: string;
  };
  sticky_ad: {
    label: string;
    monthlyPrice: number;
    cpcPrice: number;
    description: string;
  };
  interstitial_ad: {
    label: string;
    monthlyPrice: number;
    cpcPrice: number;
    description: string;
  };
  sponsored_reminder: {
    label: string;
    monthlyPrice: number;
    cpcPrice: number;
    defaultCooldownMinutes: number;
    description: string;
  };
  video_ad: {
    label: string;
    monthlyPrice: number;
    cpvPrice: number;
    description: string;
  };
  ai_video_creation: {
    label: string;
    startingPrice: number;
    description: string;
  };
  social_media_ads: {
    label: string;
    startingPrice: number;
    description: string;
  };
}

export interface Campaign {
  id: string;
  advertiserId: string;
  advertiserName: string;
  advertiserEmail: string;
  companyName: string;
  title: string;
  description: string;
  ctaLabel: string;
  targetWebsiteUrl: string;
  format: AdFormat;
  pricingModel: PricingModel;
  slotNumber: number | null; // 1..6 for main_banner
  mediaUrl: string;
  thumbnailUrl?: string;
  mediaType: 'image' | 'video';
  frequencyCapPerSession: number;
  cooldownSeconds: number;
  unitRate: number; // CPC or CPV rate (or 0 for monthly)
  monthlyPackagePrice: number;
  budget: number; // total funded budget in INR
  amountSpent: number;
  remainingBalance: number;
  impressions: number;
  clicks: number;
  videoViews: number;
  blockedClicks: number;
  blockedImpressions: number;
  startDate: string;
  endDate: string;
  status: CampaignStatus;
  paymentStatus: 'unpaid' | 'pending_verification' | 'paid';
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface MainBannerSlot {
  slotNumber: number; // 1..6
  campaignId: string | null;
  fallbackHeading: string;
  fallbackDescription: string;
  fallbackCtaLabel: string;
  fallbackCtaPath: string;
  fallbackImageUrl: string;
  fallbackMediaType?: 'image' | 'video';
  fallbackTag: string;
}

export interface TrackingEvent {
  id: string;
  campaignId: string;
  campaignTitle: string;
  format: AdFormat;
  eventType: 'impression' | 'click' | 'video_view';
  valid: boolean;
  blockReason: string | null;
  ipHash: string;
  userAgentSummary: string;
  amountCharged: number;
  createdAt: string;
}

export interface ServiceRequest {
  id: string;
  userId?: string;
  serviceType: 'ai_video_creation' | 'youtube_instagram_ads';
  fullName: string;
  email: string;
  phone: string;
  companyName: string;
  platformFocus?: string;
  budgetInr: number;
  packageSelected: string;
  brief: string;
  status: 'new' | 'in_progress' | 'quoted' | 'completed' | 'cancelled';
  adminNotes: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  campaignId: string | null;
  serviceRequestId?: string | null;
  advertiserId: string;
  advertiserEmail: string;
  companyName: string;
  payerName?: string;
  payerPhone?: string;
  description: string;
  amountInr: number;
  provider: 'razorpay' | 'manual_upi_bank';
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  upiIdUsed?: string;
  screenshotUrl?: string;
  referenceNumber: string;
  status: 'created' | 'pending_verification' | 'paid' | 'failed';
  createdAt: string;
  verifiedAt?: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  paymentId: string;
  advertiserId: string;
  advertiserEmail: string;
  companyName: string;
  lineDescription: string;
  subtotalInr: number;
  gstRate: number;
  gstAmountInr: number;
  totalInr: number;
  status: 'paid' | 'pending' | 'cancelled';
  issuedAt: string;
}

export interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  topic: string;
  budgetRange: string;
  message: string;
  status: 'new' | 'replied' | 'closed';
  adminNotes: string;
  createdAt: string;
}

export interface MediaAsset {
  id: string;
  ownerId: string;
  fileName: string;
  fileUrl: string;
  storagePath?: string;
  mediaType: 'image' | 'video';
  sizeBytes: number;
  storageProvider: 'local_disk' | 'cloud_storage';
  createdAt: string;
}

export interface OwnerVideoAd {
  id: string;
  title: string;
  description: string;
  ctaLabel: string;
  targetWebsiteUrl: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  enabled: boolean;
  createdAt: string;
}

export interface SiteContent {
  brandName: string;
  tagline: string;
  logoUrl: string;
  logoAlt: string;
  logoDarkBadge: boolean;
  logoHeightPx: number;
  heroTitle: string;
  heroSubtitle: string;
  aboutHeading: string;
  aboutBody: string;
  missionText: string;
  visionText: string;
  aiVideoHeading: string;
  aiVideoBody: string;
  socialAdsHeading: string;
  socialAdsBody: string;
  contactEmail: string;
  contactPhone: string;
  whatsappNumber: string;
  businessAddress: string;
  footerCopyright: string;
}

export interface IntegrationStatus {
  postgres: {
    configured: boolean;
    message: string;
    envVars: string[];
  };
  razorpay: {
    configured: boolean;
    keyIdPresent: boolean;
    message: string;
    envVars: string[];
  };
  cloudStorage: {
    configured: boolean;
    message: string;
    envVars: string[];
  };
  botProtection: {
    active: boolean;
    message: string;
  };
}

export interface ActivityLog {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface UpiPaymentConfig {
  enabled: boolean;
  upiId: string;
  mobileNumber: string;
  payeeName: string;
  customQrUrl: string;
  preferCustomQr: boolean;
  instructions: string;
}

export interface PublicSiteData {
  content: SiteContent;
  pricing: AdPricingConfig;
  upiConfig: UpiPaymentConfig;
  mainBannerSlots: Array<MainBannerSlot & { campaign: Campaign | null; pairedVideoCampaign?: Campaign | null }>;
  smallBannerAds: Campaign[];
  nativeAds: Campaign[];
  stickyAds: Campaign[];
  interstitialAds: Campaign[];
  sponsoredReminderAds: Campaign[];
  videoAds: Campaign[];
  ownerVideoAds: OwnerVideoAd[];
  integrations: IntegrationStatus;
}
