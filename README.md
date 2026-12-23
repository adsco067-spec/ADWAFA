# ADSCO – Complete Digital Marketing Website & Management Platform

**ADSCO** (*Advertising, Digital, Strategy, Creative & Optimization*)  
*Your Vision. Our Strategy. Better Results.*

## Features
- **Public Marketing Website**: Dynamic promotional banner carousel, About Us & Team, On-Page / Off-Page / Technical SEO service detail pages, Portfolio case studies, Client Reviews, and Lead Contact Enquiries.
- **Client Dashboard (`/dashboard`)**: Interactive KPI overview with date filters and Recharts visualizations, Running Ads (Google Ads & Meta Ads) with change-request workflows, SEO Rankings & PDF Reports, Messages, Invoices & Payments, Real-time Notifications, and Support.
- **Super Admin Portal (`/admin`)**: Full agency command center for managing clients, approving client campaign requests, creating/editing/syncing Google Ads & Meta Ads campaigns (clearly separating Verified Platform Data, Manually Entered Data, and Demo Data), SEO projects, promotional banners, CMS content, invoices/payments, team members, analytics exports (CSV/PDF), and activity logs.

## Local Installation

```bash
npm install
cp .env.example .env
npm run dev
```

The application runs on `http://localhost:3000`.

## Supabase & API Integrations

1. Create a Supabase project and run `supabase/migrations/001_adsco_schema.sql` in the SQL Editor.
2. Add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` to your environment secrets.
3. Optional: Configure server-side `GOOGLE_ADS_*`, `META_ACCESS_TOKEN`, `META_AD_ACCOUNT_ID`, `PAYMENT_PROVIDER_SECRET`, and `ADMIN_PASSCODE` in server environment variables. Never expose private tokens with a `VITE_` prefix.

## Deploying to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket and import it in Vercel.
2. Add all server-side environment variables (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSCODE`, `GOOGLE_ADS_*`, `META_*`) and public `VITE_SUPABASE_*` variables in Vercel Project Settings -> Environment Variables.
3. Build command: `npm run build`.
4. Deploy.
