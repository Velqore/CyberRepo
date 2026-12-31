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
