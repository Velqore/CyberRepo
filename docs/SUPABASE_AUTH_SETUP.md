# Supabase Google sign-in — setup (Ayush, one time)

Bookmarks & collections sync across devices per user. Without this setup
the site still works — bookmarks stay in the browser (localStorage, this
device only). Keys go in Vercel/Supabase dashboards only, never in chat.

## 1. Supabase project
Use your existing CyberRepo Supabase project (or create a free one at
supabase.com). Note Project Settings → API: **Project URL** and **anon
public key**.

## 2. Enable Google provider
Supabase Dashboard → Authentication → Providers → **Google** → Enable.
You need a Google OAuth client (Google Cloud Console → APIs & Services →
Credentials → OAuth client ID, Web application):
- Authorized redirect URI: the callback URL Supabase shows on the Google
  provider page (`https://<project-ref>.supabase.co/auth/v1/callback`)
- Paste the Google Client ID + Client Secret into Supabase, Save.

## 3. Redirect URLs
Supabase → Authentication → URL Configuration:
- Site URL: `https://cyberrepo.dpdns.org`
- Redirect URLs (add both):
  - `https://cyberrepo.dpdns.org/**`
  - `http://localhost:5173/**` (local dev)

## 4. Create the sync table
Supabase → SQL Editor → paste and run
`supabase/migrations/20261231_user_library.sql`
(creates `user_library` with row-level security: each user sees only
their own bookmarks/collections).

## 5. Vercel env vars
Vercel project → Settings → Environment Variables (Production + Preview):
- `VITE_SUPABASE_URL` = Project URL
- `VITE_SUPABASE_ANON_KEY` = anon public key
Then redeploy. (Local dev: same names in `.env.local`, see `.env.example`.)

## How it behaves
- Signed out / not configured: bookmarks & collections in localStorage.
- First Google sign-in: local + cloud libraries merge (nothing lost),
  then every change syncs to Supabase and follows the user across devices.

## Showing "CyberRepo Hub" on the Google account chooser (not <ref>.supabase.co)

Code cannot rename Google's screen. The name/logo there come from Google
consent-screen branding; the supabase.co domain text comes from the OAuth
redirect host. Two routes:

### Route A (free): Google Auth Platform branding
1. Google Cloud Console → **Google Auth Platform → Branding** (older UI:
   APIs & Services → OAuth consent screen).
2. App name: **CyberRepo Hub**; add app logo (square PNG), support email.
3. App domain: homepage `https://cyberrepo.dpdns.org`, privacy policy
   `https://cyberrepo.dpdns.org/privacy.html`, terms
   `https://cyberrepo.dpdns.org/terms.html` (real static pages in
   `public/privacy.html` / `public/terms.html`, linked from the site
   footer); Authorized domain: `cyberrepo.dpdns.org`. If Google says the
   homepage domain is "not registered to you", verify ownership in Google
   Search Console (DNS TXT or HTML file for the domain you control) and
   wait ~24h before requesting re-verification.
4. Audience: External → **Publish app** (Testing mode limits to test users
   and shows warnings). Basic scopes (email/profile) usually need no full
   verification, but branding/logo display may require Google verification
   review — submit if prompted and wait for approval.
5. Result: chooser reads "Choose an account to continue to CyberRepo Hub"
   (domain line may still show until verification/custom domain).

### Route B (paid): Supabase custom auth domain
Supabase **Project Settings → Custom Domains** (paid add-on, Pro plan+):
add e.g. `auth.cyberrepo.dpdns.org`, create the CNAME/TXT DNS records
Supabase shows at your DNS provider, wait for SSL provisioning, activate.
Then update Google OAuth redirect URI to
`https://auth.cyberrepo.dpdns.org/auth/v1/callback` and VITE_SUPABASE_URL
to the custom domain, redeploy. Chooser then shows your domain.

### Account chooser frequency
Site sends `login_hint` (last signed-in email) and no `prompt`, so
returning users normally skip the chooser. Google still shows it when
multiple Google accounts are signed into the browser, on first consent,
or after sign-out — that part is Google-controlled.
