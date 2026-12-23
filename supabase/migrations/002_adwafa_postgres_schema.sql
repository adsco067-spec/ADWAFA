-- ADWAFA Advertising SaaS Platform — Complete Supabase / PostgreSQL Schema
-- Copy and run this query in Supabase Dashboard -> SQL Editor -> New Query -> Run.

-- 1. Users (Owner Admin + Advertisers)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  company_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('admin', 'advertiser')),
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Editable INR Pricing Configuration (singleton row id = 1)
CREATE TABLE IF NOT EXISTS pricing_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  config_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Website CMS & Brand Logo Settings (singleton row id = 1)
-- Stores brandName, tagline, logoUrl, logoAlt, logoDarkBadge, logoHeightPx, headings & contact info
CREATE TABLE IF NOT EXISTS site_content (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  content_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Direct UPI App & QR Code Payment Settings (singleton row id = 1)
CREATE TABLE IF NOT EXISTS upi_payment_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  upi_id TEXT NOT NULL DEFAULT '',
  mobile_number TEXT NOT NULL DEFAULT '',
  payee_name TEXT NOT NULL DEFAULT 'ADWAFA',
  custom_qr_url TEXT NOT NULL DEFAULT '',
  prefer_custom_qr BOOLEAN NOT NULL DEFAULT FALSE,
  instructions TEXT NOT NULL DEFAULT 'Scan the QR code with any UPI app (Google Pay, PhonePe, Paytm, BHIM) or tap Pay Using UPI App. After completing payment, enter your 12-digit UTR / Transaction ID below for Owner verification.',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Advertising Campaigns (All 7 Website Ad Formats + Payment-First Guard)
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  advertiser_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  advertiser_name TEXT NOT NULL DEFAULT '',
  advertiser_email TEXT NOT NULL DEFAULT '',
  company_name TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cta_label TEXT NOT NULL DEFAULT 'Visit Website',
  target_website_url TEXT NOT NULL,
  format TEXT NOT NULL CHECK (format IN (
    'main_banner',
    'small_banner',
    'native_ad',
    'sticky_ad',
    'interstitial_ad',
    'sponsored_reminder',
    'video_ad'
  )),
  pricing_model TEXT NOT NULL CHECK (pricing_model IN ('monthly', 'cpc', 'cpv')),
  slot_number INTEGER CHECK (slot_number BETWEEN 1 AND 6),
  media_url TEXT NOT NULL,
  thumbnail_url TEXT,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  frequency_cap_per_session INTEGER NOT NULL DEFAULT 10,
  cooldown_seconds INTEGER NOT NULL DEFAULT 120,
  unit_rate NUMERIC(10,2) NOT NULL DEFAULT 0,
  monthly_package_price NUMERIC(10,2) NOT NULL DEFAULT 0,
  budget NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount_spent NUMERIC(12,2) NOT NULL DEFAULT 0,
  remaining_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  video_views INTEGER NOT NULL DEFAULT 0,
  blocked_clicks INTEGER NOT NULL DEFAULT 0,
  blocked_impressions INTEGER NOT NULL DEFAULT 0,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN (
    'pending_payment',
    'pending_review',
    'active',
    'paused',
    'rejected',
    'budget_exhausted',
    'completed'
  )),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('unpaid', 'pending_verification', 'paid')),
  admin_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Strict payment-first rule: no unpaid ad can ever be active
  CONSTRAINT chk_active_requires_paid CHECK (status <> 'active' OR payment_status = 'paid')
);

-- 6. Six Independent Homepage Main Banner Slots
CREATE TABLE IF NOT EXISTS main_banner_slots (
  slot_number INTEGER PRIMARY KEY CHECK (slot_number BETWEEN 1 AND 6),
  campaign_id TEXT REFERENCES campaigns(id) ON DELETE SET NULL,
  fallback_heading TEXT NOT NULL,
  fallback_description TEXT NOT NULL,
  fallback_cta_label TEXT NOT NULL,
  fallback_cta_path TEXT NOT NULL,
  fallback_image_url TEXT NOT NULL,
  fallback_tag TEXT NOT NULL
);

-- 7. Ad Impression / Click / Video View Tracking + Bot Filtering Log
CREATE TABLE IF NOT EXISTS tracking_events (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  campaign_title TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL CHECK (event_type IN ('impression', 'click', 'video_view')),
  valid BOOLEAN NOT NULL,
  block_reason TEXT,
  ip_hash TEXT NOT NULL,
  user_agent_summary TEXT NOT NULL,
  amount_charged NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. AI Video Creation & YouTube / Instagram Service Briefs
CREATE TABLE IF NOT EXISTS service_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  service_type TEXT NOT NULL CHECK (service_type IN ('ai_video_creation', 'youtube_instagram_ads')),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  company_name TEXT NOT NULL DEFAULT '',
  platform_focus TEXT,
  budget_inr NUMERIC(12,2) NOT NULL DEFAULT 0,
  package_selected TEXT NOT NULL DEFAULT '',
  brief TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('new', 'in_progress', 'quoted', 'completed', 'cancelled')),
  admin_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Payments (Supports Direct UPI QR + Public /pay + Razorpay)
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  campaign_id TEXT REFERENCES campaigns(id) ON DELETE SET NULL,
  service_request_id TEXT REFERENCES service_requests(id) ON DELETE SET NULL,
  advertiser_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  advertiser_email TEXT NOT NULL DEFAULT '',
  company_name TEXT NOT NULL DEFAULT '',
  payer_name TEXT,
  payer_phone TEXT,
  description TEXT NOT NULL DEFAULT '',
  amount_inr NUMERIC(12,2) NOT NULL CHECK (amount_inr >= 1),
  provider TEXT NOT NULL CHECK (provider IN ('razorpay', 'manual_upi_bank')),
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  upi_id_used TEXT,
  screenshot_url TEXT,
  reference_number TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('created', 'pending_verification', 'paid', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ
);

-- 10. GST Invoices
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  invoice_number TEXT UNIQUE NOT NULL,
  payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  advertiser_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  advertiser_email TEXT NOT NULL DEFAULT '',
  company_name TEXT NOT NULL DEFAULT '',
  line_description TEXT NOT NULL,
  subtotal_inr NUMERIC(12,2) NOT NULL,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 18.00,
  gst_amount_inr NUMERIC(12,2) NOT NULL,
  total_inr NUMERIC(12,2) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('paid', 'pending', 'cancelled')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Contact Inquiries
CREATE TABLE IF NOT EXISTS inquiries (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  company TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  budget_range TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('new', 'replied', 'closed')),
  admin_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Uploaded Media Assets (Logos, Ad Banners, Videos, Payment Screenshots, QR)
CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  size_bytes BIGINT NOT NULL,
  storage_provider TEXT NOT NULL CHECK (storage_provider IN ('local_disk', 'cloud_storage')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Admin & Platform Activity Audit Logs
CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes & Duplicate UTR Protection
CREATE INDEX IF NOT EXISTS idx_campaigns_format_status ON campaigns(format, status);
CREATE INDEX IF NOT EXISTS idx_tracking_campaign_time ON tracking_events(campaign_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_advertiser ON payments(advertiser_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_time ON activity_logs(created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_active_utr
  ON payments(LOWER(reference_number))
  WHERE status <> 'failed';

-- Seed Default Singleton Rows (No fake users, revenue, or analytics)
INSERT INTO upi_payment_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

INSERT INTO main_banner_slots (slot_number, fallback_tag, fallback_heading, fallback_description, fallback_cta_label, fallback_cta_path, fallback_image_url)
VALUES
  (1, 'Slot 01 · Main Banner Available', 'Put Your Brand in Slide Slot #01', 'Book this independent homepage slider slot starting at ₹2,999/month or ₹3.00 per verified click.', 'Book Slot #01', '/banner-ads', '/src/assets/images/adwafa_slide_banner_bg_1797869896858.jpg'),
  (2, 'Slot 02 · Video Ads & CPV', 'Promotional Video Ads From ₹0.50 CPV', 'Run engaging MP4/WebM video ads with genuine play/view counting and bot filtering.', 'Explore Video Ads', '/video-ads', '/src/assets/images/adwafa_ai_video_studio_1797869897374.jpg'),
  (3, 'Slot 03 · YouTube & Instagram Ads', 'Scale Reach on YouTube & Instagram', 'Launch structured Reels, Shorts, and In-Stream ad campaigns tailored for qualified traffic.', 'View Social Ads', '/social-ads', '/src/assets/images/adwafa_social_video_ads_1797869897391.jpg'),
  (4, 'Slot 04 · AI Video Studio', 'AI Video Creation Starting ₹3,000', 'Turn your script, product photos, or offer brief into commercial ad creatives.', 'Order AI Video', '/ai-video-creation', '/src/assets/images/hero_adsco_campaign_1796916788314.jpg'),
  (5, 'Slot 05 · Display Banner CPC', 'Small Banner Ads From ₹1.50 Per Click', 'Cost-effective rectangular banner placements designed for steady website clicks.', 'Book Small Banner', '/small-banner-ads', '/src/assets/images/banner_performance_ads_1796916788281.jpg'),
  (6, 'Slot 06 · Sponsored Reminders', '2-Minute Repeating Sponsored Reminders', 'Floating recommendations that reappear every 2 minutes starting ₹1,999/month or ₹2.00 CPC.', 'Explore Reminders', '/sponsored-ads', '/src/assets/images/portfolio_saas_enterprise_1796916789285.jpg')
ON CONFLICT (slot_number) DO NOTHING;

-- Enable Row Level Security (RLS) so public anon key cannot read/write private tables directly
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE upi_payment_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE main_banner_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE tracking_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
