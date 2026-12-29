# CareerMonke Speaking Coach

Practise spoken English by talking to an AI voice agent. Phase 1 of the plan in the owner's
implementation plan (version 2, Dec 29 2026). Read `DEVIATIONS.md` for the places this repo differs from
that file.

This is **T0**: the app, the shared contract, the scenes, the metrics module, the tests and CI. The call
page, the token endpoint, sign-in and the report are Agent A and Agent B work.

## Stack

Next.js (App Router) + TypeScript + React, Tailwind CSS, zod, Vitest. OpenAI Realtime for the call,
Anthropic Claude for the report, Supabase for auth and storage - none of them wired yet.

## Scripts

```
npm run dev        # local server
npm run build      # production build
npm run lint       # eslint
npm run typecheck  # tsc --noEmit
npm run test       # vitest
```

## Environment

Copy `.env.example` to `.env.local` and fill what you have. Nothing here is required to boot: the app
builds and renders with every value empty, and a missing value is reported at the point of use, with the
variable's name, by `src/lib/env.ts`. Keys are server-only and never reach the browser.

## Layout

```
src/shared/     the contract both agents import (types.ts, schemas.ts) - developer only
src/app/        routes (T0: the placeholder page)
src/lib/        env.ts, scenes/ (loader), metrics/
src/scenes/     the 8 scene JSON files
supabase/       migrations
tests/          vitest suites
```

## CI

`.github/workflows/ci.yml` runs lint, typecheck, test and build. The required check is the aggregate
`Lint, Typecheck, Test & Build` job: it passes when every job passed or was skipped because the change
detector found no code change, and it fails when the change detector itself failed.
