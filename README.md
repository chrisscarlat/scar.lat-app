# app.scar.lat

Private stats for scar.lat: likes, dislikes, places, notes.
Sign in with an email magic link (no password, no Google or LinkedIn).
Only the two reader addresses listed in `supabase-access.sql` get data back (Supabase row level security).
Open `index.html?demo` to preview the layout with sample data.

The likes live in the **Front Style** Supabase project (`dcfuliyfkbeyqmumfagp`), table `scarlat_votes`.
Dashboard: https://supabase.com/dashboard/project/dcfuliyfkbeyqmumfagp

## Setup (once)

1. **Database rule.** SQL editor: paste and run `supabase-access.sql`.
   The last result should show `rls_on = true`, one policy `SELECT to authenticated`, and no row for `anon`.
   Likes keep arriving as before: the `scarlat-vote` edge function writes them with the service role.
2. **Public key.** Project settings > API: copy the anon (publishable) key into `config.js`.
3. **The two readers.** Authentication > Users > Add user > Send invitation, once for each reader address.
   The app never creates accounts (`shouldCreateUser: false`), so a link is only sent to these two.
4. **Email sign-in.** Authentication > Sign In / Providers > Email: enabled (it is the default).
5. **Allowed addresses.** Authentication > URL configuration > Redirect URLs: add `https://app.scar.lat` (the exact value the app sends)
   (and `http://localhost:8792` to test locally).
6. **Hosting.** GitHub Pages from this repo (`CNAME` = app.scar.lat).
   DNS for scar.lat is at DreamHost: add `CNAME app -> chrisscarlat.github.io`.

## What it does not count yet
Page visits. The site only records likes and dislikes today; visits would need a small, cookie-free counter on scar.lat.
