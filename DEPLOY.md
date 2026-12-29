# Deploying on Cloudflare Pages

The host is Cloudflare Pages with `@cloudflare/next-on-pages`, the same shape CareerMonke runs on.
Everything below is what the dashboard and the Pages project need, in the order that works.

## 1. Supabase (dashboard, project `qttwxyupqtvomzghzcb`)

**SQL**: paste `supabase/migrations/0001_init.sql` into the SQL Editor and run it. One file, no secrets.

**Authentication -> URL Configuration**
- Site URL: `http://localhost:3000` until there is a production origin, then the Pages origin.
- Redirect URLs, both:
  - `http://localhost:3000/auth/callback`
  - `https://<pages-origin>/auth/callback`

**Authentication -> Providers -> Google**
- Client ID: the Web application client's ID.
- Client secret: the matching secret (kept in the vault, never in chat).
- The Google client's own Authorized redirect URI must be exactly:
  `https://qttwxyupqtvomzghzcb.supabase.co/auth/v1/callback`
  Google calls Supabase, and Supabase calls the app's `/auth/callback`.

## 2. Cloudflare Pages

- Build command: `npx @cloudflare/next-on-pages`
- Build output directory: `.vercel/output/static`
- Node version: from `.node-version` (22)

**Environment variables** (all set by the owner, never committed):

```
OPENAI_API_KEY=                  # server only
ANTHROPIC_API_KEY=               # server only
NEXT_PUBLIC_SUPABASE_URL=https://qttwxyupqtvomzghzcb.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=   # the project's anon key
SUPABASE_SERVICE_ROLE_KEY=       # server only
MAX_CALLS_PER_USER_PER_DAY=20
MAX_CALLS_PER_DAY_ALL_USERS=200
REALTIME_MODEL=gpt-realtime-2.1-mini
REPORT_MODEL=claude-opus-5-6
```

## 3. Edge runtime

`next-on-pages` builds every non-static route for the Edge Runtime and fails the build for any route
that does not say so. `/auth/callback` exports `runtime = "edge"`. Any new route handler (the realtime
token endpoint, the complete and report endpoints) must do the same, or the Pages build stops - which
is the good outcome, because the alternative is a route that builds and 500s in production.

## 4. After the first deploy

- Set the Supabase Site URL to the Pages origin and add its `/auth/callback` to the redirect list.
- Sign in once with an account that is not the developer's. That is the T0 done-when.
- Remove `http://localhost:3000` from the Google client's authorized origins before the link is shared.
