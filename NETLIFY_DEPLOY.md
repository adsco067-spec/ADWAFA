# ADWAFA — Netlify Deployment & Razorpay Activation Guide

## 1. How Netlify Serves the Frontend & Backend
- **Frontend:** Built with Vite (`npm run build`) and published from `dist/`.
- **Backend API:** Wrapped as a Netlify Function at `netlify/functions/api.ts` using `serverless-http` around `server/app.ts` (`createAdwafaApp()`). All 43 Express API routes and `/health` stay intact.
- **Redirects (`netlify.toml` & `public/_redirects`):**
  - `/api/*` → `/.netlify/functions/api/api/:splat` (`200`, `force = true`)
  - `/health` → `/.netlify/functions/api/health` (`200`, `force = true`)
  - `/*` → `/index.html` (`200`) for all React SPA routes (`/about`, `/pricing`, `/pay`, `/admin`, `/dashboard`, etc.)
- **Large Media Uploads (> 4 MB):** Files larger than 4 MB automatically request a server-signed Supabase Storage upload URL via `POST /api/upload/signed-url`, upload directly to Supabase Storage (bypassing Netlify's ~6 MB function body limit), and register metadata via `POST /api/upload/complete`.

---

## 2. Required Netlify Environment Variables
In **Netlify Dashboard → Site configuration → Environment variables**, set:

| Variable | Scope | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | Server-side only | Your existing Supabase project URL (`https://xxxx.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side only (**NEVER** put in `VITE_*`) | Enables full backend database & Storage access |
| `SESSION_SECRET` | Server-side only | Random secret, **minimum 16 characters** (keeps logins valid across cold starts) |
| `ADMIN_PASSCODE` | Server-side only | Private Owner recovery / login passcode for `/admin` |
| `APP_URL` | Optional | Your live Netlify URL (e.g. `https://your-site.netlify.app`) for CORS allowlist |
| `VITE_SUPABASE_URL` | Frontend (public) | Optional public Supabase URL |
| `VITE_SUPABASE_ANON_KEY` | Frontend (public) | Optional public Supabase anon/publishable key only |

---

## 3. Activating Razorpay Later (When You Create an Account)
Online Razorpay checkout is safely **disabled by default** when credentials are missing. The website loads normally, Direct UPI / Bank UTR payments continue working, and no fake payments are ever simulated.

When you are ready to activate Razorpay:
1. Create a Razorpay account and complete KYC.
2. In **Razorpay Dashboard → Settings → API Keys**, generate your **Key ID** and **Key Secret** (test mode first, then live mode).
3. In **Netlify Dashboard → Site configuration → Environment variables**, add (server-side only — **never** prefix with `VITE_`):
   - `RAZORPAY_KEY_ID`
   - `RAZORPAY_KEY_SECRET`
   - `RAZORPAY_WEBHOOK_SECRET`
4. In **Razorpay Dashboard → Settings → Webhooks**, add webhook URL:
   - `https://<your-netlify-domain>/api/webhooks/razorpay`
   - Enable events: `payment.captured` and `payment.failed`
   - Copy the webhook secret into `RAZORPAY_WEBHOOK_SECRET` on Netlify.
5. Trigger a **redeploy** on Netlify so the new environment variables take effect.
6. Test end-to-end with Razorpay Test Mode first:
   - Verify `GET /health` reports `"razorpayConfigured": true`.
   - Create a test order from `/dashboard` and verify payment status updates in Supabase `payments` and `invoices`.
   - Only switch to live keys after a real test transaction passes.

---

## 4. Direct UPI QR Configuration (Works Right Now Without Razorpay)
Sign in to `/admin` → **Payments & UPI QR**, enter your live UPI ID / mobile number / QR image, and click **Save**. Public `/pay` and Advertiser Dashboard manual UPI submissions will immediately store pending payment records in Supabase for admin approval.
