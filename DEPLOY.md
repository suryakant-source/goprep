# Deploying on Cloudflare Workers

The host is Cloudflare Workers through `@opennextjs/cloudflare`. It is the maintained adapter and it
supports the Next version this app is on; `@cloudflare/next-on-pages` (Pages) is deprecated and declares
`next <=15.5.2`, so it is kept only as a fallback and needs the one change noted at the bottom.

## Build and deploy

```
npm run build      # next build, the plain Next build
npm run preview    # opennextjs-cloudflare build + local preview in workerd
npm run deploy     # opennextjs-cloudflare build + wrangler deploy
```

`wrangler.jsonc` follows the adapter's own documented shape, and three of its keys are load-bearing
rather than cosmetic:

- `compatibility_flags: ["nodejs_compat", "global_fetch_strictly_public"]` - the first gives the Worker
  the Node APIs Next needs, the second is required for the app's own fetches.
- `services: [{ binding: "WORKER_SELF_REFERENCE", service: "speaking-coach" }]` - without it the Worker
  cannot reach itself for assets and caching, and the first deploy answered every page with Cloudflare
  error 1042 instead of rendering.
- `assets.directory: ".open-next/assets"` with the `ASSETS` binding.

The app uses the Node.js runtime under OpenNext, not the Edge runtime: the adapter's docs say the app
should use Node.js, which is the opposite of the Pages constraint. `src/app/auth/callback/route.ts`
therefore has no `runtime` export; the Pages fallback needs it back.

## Environment variables

Set on the Worker (`wrangler secret put NAME`, or the dashboard). Nothing is committed.

| Name | What it is for |
| --- | --- |
| `OPENAI_API_KEY` | Server only. The realtime token endpoint uses it to mint a short-lived client secret. |
| `ANTHROPIC_API_KEY` | Server only. Writes the post-call report. |
| `NEXT_PUBLIC_SUPABASE_URL` | The project URL, e.g. `https://<ref>.supabase.co`. Public. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The project's anon key. Public, and RLS decides what it can read. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only. The only key that writes call and report rows. |
| `MAX_CALLS_PER_USER_PER_DAY` | Cost guard per person. `0` turns it off. |
| `MAX_CALLS_PER_DAY_ALL_USERS` | Cost guard for everyone together. `0` turns it off. |
| `REALTIME_MODEL` | `gpt-realtime-2.1-mini`. |
| `REPORT_MODEL` | `claude-opus-5-6`, or `claude-opus-5-5` if the Anthropic org cannot meet the 30-day retention the newer model requires. |

With these unset the app still builds and deploys: every read fails at the point of use with the
variable's name, and the middleware answers 503 naming the two Supabase variables rather than letting
requests through unauthenticated.

## Supabase (dashboard, once the project ref is confirmed)

**SQL**: paste `supabase/migrations/0001_init.sql` into the SQL Editor and run it.

**Authentication -> URL Configuration**
- Site URL: the Worker origin, once it exists.
- Redirect URLs: `https://<worker-origin>/auth/callback` and `http://localhost:3000/auth/callback`.

**Authentication -> Providers -> Google**
- Client ID and client secret of the Web application client.
- That client's own Authorized redirect URI must be exactly
  `https://<ref>.supabase.co/auth/v1/callback`: Google calls Supabase, and Supabase calls the app.

## Fallback: Cloudflare Pages

`npx @cloudflare/next-on-pages` also builds this app today, but it is deprecated, declares
`next <=15.5.2` while this app is on 16.5.3, and it requires every non-static route to export
`runtime = "edge"`. If the fallback is ever used, that export has to go back into
`src/app/auth/callback/route.ts` and into every route handler added later.
