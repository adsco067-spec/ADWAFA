-- ADSCO Digital Marketing Platform - Complete PostgreSQL / Supabase Migration
-- Covers all 25 core tables, indexes, foreign keys, and Row Level Security (RLS) policies.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  company TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. User Roles
CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'admin', 'client')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, role)
);

-- Helper function for RLS role enforcement
CREATE OR REPLACE FUNCTION public.is_admin(uid UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = uid AND role IN ('super_admin', 'admin')
  );
$$;

-- 3. Clients
CREATE TABLE IF NOT EXISTS public.clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  industry TEXT,
  website TEXT,
  monthly_budget NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'inactive')),
  assigned_services TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Services
CREATE TABLE IF NOT EXISTS public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  short_description TEXT NOT NULL,
  full_description TEXT NOT NULL,
  features JSONB NOT NULL DEFAULT '[]',
  benefits JSONB NOT NULL DEFAULT '[]',
  process_steps JSONB NOT NULL DEFAULT '[]',
  starting_price NUMERIC(12,2),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Enquiries
CREATE TABLE IF NOT EXISTS public.enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  company TEXT,
  required_service TEXT NOT NULL,
  project_budget TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'qualified', 'archived')),
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Ad Accounts
CREATE TABLE IF NOT EXISTS public.ad_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('google_ads', 'meta_ads')),
  account_name TEXT NOT NULL,
  external_account_id TEXT NOT NULL,
  connection_status TEXT NOT NULL DEFAULT 'pending_config' CHECK (connection_status IN ('connected', 'pending_config', 'disconnected', 'error')),
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Campaigns
CREATE TABLE IF NOT EXISTS public.campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  ad_account_id UUID REFERENCES public.ad_accounts(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('Google Ads', 'Meta Ads', 'Multi-Channel')),
  objective TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('active', 'paused', 'completed', 'pending_approval', 'rejected')),
  data_source TEXT NOT NULL DEFAULT 'manual' CHECK (data_source IN ('google_ads_api', 'meta_api', 'manual', 'demo')),
  daily_budget NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_budget NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount_spent NUMERIC(12,2) NOT NULL DEFAULT 0,
  start_date DATE NOT NULL,
  end_date DATE,
  target_locations TEXT,
  target_audience TEXT,
  age_range TEXT,
  gender_targeting TEXT,
  keywords TEXT[] NOT NULL DEFAULT '{}',
  ad_copy TEXT,
  creative_urls TEXT[] NOT NULL DEFAULT '{}',
  landing_page_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Campaign Metrics
CREATE TABLE IF NOT EXISTS public.campaign_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  metric_date DATE NOT NULL,
  impressions BIGINT NOT NULL DEFAULT 0,
  reach BIGINT NOT NULL DEFAULT 0,
  clicks BIGINT NOT NULL DEFAULT 0,
  spend NUMERIC(12,2) NOT NULL DEFAULT 0,
  conversions INTEGER NOT NULL DEFAULT 0,
  leads INTEGER NOT NULL DEFAULT 0,
  revenue NUMERIC(12,2) NOT NULL DEFAULT 0,
  data_source TEXT NOT NULL DEFAULT 'manual' CHECK (data_source IN ('google_ads_api', 'meta_api', 'manual', 'demo')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(campaign_id, metric_date)
);

-- 9. SEO Projects
CREATE TABLE IF NOT EXISTS public.seo_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  project_name TEXT NOT NULL,
  target_domain TEXT NOT NULL,
  assigned_team TEXT,
  organic_traffic INTEGER NOT NULL DEFAULT 0,
  backlinks_count INTEGER NOT NULL DEFAULT 0,
  domain_authority INTEGER,
  da_provider TEXT,
  progress_percentage INTEGER NOT NULL DEFAULT 0 CHECK (progress_percentage BETWEEN 0 AND 100),
  audit_summary TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. SEO Keywords
CREATE TABLE IF NOT EXISTS public.seo_keywords (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seo_project_id UUID NOT NULL REFERENCES public.seo_projects(id) ON DELETE CASCADE,
  keyword TEXT NOT NULL,
  search_volume INTEGER NOT NULL DEFAULT 0,
  current_rank INTEGER,
  previous_rank INTEGER,
  target_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. SEO Tasks
CREATE TABLE IF NOT EXISTS public.seo_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seo_project_id UUID NOT NULL REFERENCES public.seo_projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('On-Page SEO', 'Off-Page SEO', 'Technical SEO')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('completed', 'pending', 'in_progress')),
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. SEO Reports
CREATE TABLE IF NOT EXISTS public.seo_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seo_project_id UUID NOT NULL REFERENCES public.seo_projects(id) ON DELETE CASCADE,
  report_month TEXT NOT NULL,
  summary TEXT NOT NULL,
  highlights JSONB NOT NULL DEFAULT '[]',
  report_url TEXT,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Invoices
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL UNIQUE,
  invoice_date DATE NOT NULL,
  due_date DATE NOT NULL,
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('paid', 'pending', 'overdue', 'failed')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Invoice Items
CREATE TABLE IF NOT EXISTS public.invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC(12,2) NOT NULL,
  line_total NUMERIC(12,2) NOT NULL
);

-- 15. Payments
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  amount NUMERIC(12,2) NOT NULL,
  payment_method TEXT NOT NULL,
  reference_number TEXT,
  status TEXT NOT NULL CHECK (status IN ('verified', 'pending', 'failed')),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Messages
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('client', 'admin')),
  sender_name TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Message Attachments
CREATE TABLE IF NOT EXISTS public.message_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_size INTEGER,
  file_url TEXT NOT NULL
);

-- 18. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  target_role TEXT NOT NULL CHECK (target_role IN ('client', 'admin')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. Reviews
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name TEXT NOT NULL,
  company TEXT NOT NULL,
  role TEXT,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text TEXT NOT NULL,
  photo_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('approved', 'pending', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. Portfolio Projects
CREATE TABLE IF NOT EXISTS public.portfolio_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  client_name TEXT NOT NULL,
  service_category TEXT NOT NULL,
  description TEXT NOT NULL,
  results_summary TEXT NOT NULL,
  metrics JSONB NOT NULL DEFAULT '[]',
  image_url TEXT NOT NULL,
  is_featured BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. Promotional Banners
CREATE TABLE IF NOT EXISTS public.promotional_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  heading TEXT NOT NULL,
  description TEXT NOT NULL,
  cta_label TEXT NOT NULL,
  cta_url TEXT NOT NULL,
  image_url TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 22. Team Members
CREATE TABLE IF NOT EXISTS public.team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  specialty TEXT NOT NULL,
  bio TEXT NOT NULL,
  email TEXT,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0
);

-- 23. Support Tickets
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 24. Activity Logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 25. Website Settings
CREATE TABLE IF NOT EXISTS public.website_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  brand_name TEXT NOT NULL DEFAULT 'ADSCO',
  tagline TEXT NOT NULL DEFAULT 'Your Vision. Our Strategy. Better Results.',
  hero_heading TEXT NOT NULL,
  hero_subheading TEXT NOT NULL,
  about_intro TEXT NOT NULL,
  mission_statement TEXT NOT NULL,
  vision_statement TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  whatsapp_number TEXT NOT NULL,
  business_address TEXT NOT NULL,
  social_links JSONB NOT NULL DEFAULT '{}',
  footer_copy TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_clients_user_id ON public.clients(user_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_client_id ON public.campaigns(client_id);
CREATE INDEX IF NOT EXISTS idx_campaign_metrics_campaign_date ON public.campaign_metrics(campaign_id, metric_date);
CREATE INDEX IF NOT EXISTS idx_seo_projects_client_id ON public.seo_projects(client_id);
CREATE INDEX IF NOT EXISTS idx_invoices_client_id ON public.invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_messages_client_id ON public.messages(client_id);
CREATE INDEX IF NOT EXISTS idx_notifications_client_id ON public.notifications(client_id);

-- Enable RLS across all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_keywords ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotional_banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_settings ENABLE ROW LEVEL SECURITY;

-- Public read policies for marketing CMS tables
CREATE POLICY "Public read active services" ON public.services FOR SELECT USING (is_active = TRUE OR public.is_admin(auth.uid()));
CREATE POLICY "Public read approved reviews" ON public.reviews FOR SELECT USING (status = 'approved' OR public.is_admin(auth.uid()));
CREATE POLICY "Public submit reviews" ON public.reviews FOR INSERT WITH CHECK (status = 'pending');
CREATE POLICY "Public read portfolio" ON public.portfolio_projects FOR SELECT USING (TRUE);
CREATE POLICY "Public read active banners" ON public.promotional_banners FOR SELECT USING (is_active = TRUE OR public.is_admin(auth.uid()));
CREATE POLICY "Public read team" ON public.team_members FOR SELECT USING (is_active = TRUE OR public.is_admin(auth.uid()));
CREATE POLICY "Public read website settings" ON public.website_settings FOR SELECT USING (TRUE);
CREATE POLICY "Public submit enquiry" ON public.enquiries FOR INSERT WITH CHECK (TRUE);

-- Client isolated read/write policies
CREATE POLICY "Client own profile" ON public.profiles FOR SELECT USING (id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "Client update own profile" ON public.profiles FOR UPDATE USING (id = auth.uid());
CREATE POLICY "Client own record" ON public.clients FOR SELECT USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "Client own campaigns" ON public.campaigns FOR SELECT USING (
  client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid()) OR public.is_admin(auth.uid())
);
CREATE POLICY "Client own campaign metrics" ON public.campaign_metrics FOR SELECT USING (
  campaign_id IN (SELECT c.id FROM public.campaigns c JOIN public.clients cl ON c.client_id = cl.id WHERE cl.user_id = auth.uid())
  OR public.is_admin(auth.uid())
);
CREATE POLICY "Client own seo projects" ON public.seo_projects FOR SELECT USING (
  client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid()) OR public.is_admin(auth.uid())
);
CREATE POLICY "Client own invoices" ON public.invoices FOR SELECT USING (
  client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid()) OR public.is_admin(auth.uid())
);
CREATE POLICY "Client own messages" ON public.messages FOR ALL USING (
  client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid()) OR public.is_admin(auth.uid())
);
CREATE POLICY "Client own notifications" ON public.notifications FOR SELECT USING (
  client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid()) OR public.is_admin(auth.uid())
);
CREATE POLICY "Client own support tickets" ON public.support_tickets FOR ALL USING (
  client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid()) OR public.is_admin(auth.uid())
);

-- Admin full control policies
CREATE POLICY "Admin full access clients" ON public.clients FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access services" ON public.services FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access enquiries" ON public.enquiries FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access campaigns" ON public.campaigns FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access metrics" ON public.campaign_metrics FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access ad accounts" ON public.ad_accounts FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access seo projects" ON public.seo_projects FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access seo keywords" ON public.seo_keywords FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access seo tasks" ON public.seo_tasks FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access seo reports" ON public.seo_reports FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access invoices" ON public.invoices FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access invoice items" ON public.invoice_items FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access payments" ON public.payments FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access notifications" ON public.notifications FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access reviews" ON public.reviews FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access portfolio" ON public.portfolio_projects FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access banners" ON public.promotional_banners FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access team" ON public.team_members FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access logs" ON public.activity_logs FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Admin full access settings" ON public.website_settings FOR ALL USING (public.is_admin(auth.uid()));
