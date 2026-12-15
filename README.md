# app.scar.lat

Private stats for scar.lat: likes, dislikes, places, notes. Sign in with Google or LinkedIn.
Only chris@cultural.design gets data back (Supabase row level security, see `supabase-access.sql`).
Open `index.html?demo` to preview the layout with sample data.

## Setup (once)

1. **Database rule.** Supabase > SQL editor: run `supabase-access.sql`.
2. **Public key.** Supabase > Project settings > API: copy the anon (publishable) key into `config.js`.
3. **Google sign-in.** Google Cloud console > APIs & Services > Credentials > OAuth client ID (Web).
   Authorised redirect URI: `https://dcfuliyfkbeyqmumfagp.supabase.co/auth/v1/callback`.
   Then Supabase > Authentication > Sign In / Providers > Google: paste client ID and secret.
4. **LinkedIn sign-in.** linkedin.com/developers > Create app > Auth: add the same redirect URL,
   and under Products add "Sign In with LinkedIn using OpenID Connect".
   Then Supabase > Authentication > Providers > LinkedIn (OIDC): paste client ID and secret.
5. **Allowed address.** Supabase > Authentication > URL configuration: add `https://app.scar.lat` to Redirect URLs.
6. **Hosting.** This folder is a GitHub Pages site (`CNAME` = app.scar.lat).
   At the DNS provider of scar.lat add: `CNAME app -> chrisscarlat.github.io`.

## What it does not count yet
Page visits. The site only records likes and dislikes today; visits would need a small, cookie-free counter on scar.lat.
