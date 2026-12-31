# Deviations from the Phase 1 plan

Plan of record: **CareerMonke Speaking Coach: Phase 1 Implementation Plan, version 2** (Dec 29, 2026).
Version 1 was replaced before any code was written. Each entry below is a place where the code, the
schema or a build decision does not follow the plan text, with the reason. Anything not listed here
follows the plan as written.

## 1. Sign-in: no allowlist (2026-12-29)

- **v1** checked the email domain (`ALLOWED_EMAIL_DOMAIN`) in the middleware and in the token endpoint.
- **A same-day amendment** replaced that with `ALLOWED_EMAILS`, an exact address list, because the whole
  team is on Gmail: a domain check with `gmail.com` would admit every Gmail address in the world.
- **v2 removed the gate entirely** (section 1, section 2.1, section 8.1 step 1): any Google account may
  sign in. v2's reason is stronger than the allowlist's, and it is why no allowlist code exists in this
  repo: with only `openid`, `userinfo.email` and `userinfo.profile` scopes, users skip the test-user
  list, skip the unverified-app warning, and are not signed out after 7 days, even while the app is in
  Testing. Adding any other scope removes all three, so no other scope is requested.

Nothing in the code reads `ALLOWED_EMAILS` or `ALLOWED_EMAIL_DOMAIN`. If you find either name anywhere,
it is a leftover and should be deleted.

## 2. TypeScript pinned to 6.0.3, not the 7.1.2 that npm calls latest (2026-12-29)

`eslint-config-next@16.5.3` declares `typescript >=4.8.4 <6.1.0`. Installing 7.x puts lint outside the
range its own config was built for, and the failure would show up as a lint error somebody would blame
on the linter. Do not "upgrade" this without checking that peer range first.

## 3. Realtime transcription: `languages: ["en"]`, not `language: "en"` (plan 8.1)

The plan sends `transcription: { model: "gpt-transcribe", language: "en" }`. OpenAI's Realtime reference
says of `language`: "For `gpt-transcribe` and `gpt-live-transcribe`, use `languages` instead. Do not send
both fields." Use `languages: ["en"]`.
Source: https://developers.openai.com/api/reference/resources/realtime/subresources/client_secrets/methods/create

`gpt-transcribe` stays, for the reason the plan does not state: `gpt-live-transcribe` requires turn
detection to be null in a transcription session, and this app needs `semantic_vad`. Task D1 must confirm
that user transcripts actually arrive with `semantic_vad` on.

## 4. The `OpenAI-Safety-Identifier` header is not sent (plan 8.1)

The plan sends it as a request header. The client_secrets reference documents no such header and no
safety field on the session; the safety guidance documents a `safety_identifier` request *parameter* on
other endpoints. A guessed header on an auth-adjacent request is the kind of thing that works in testing
and breaks in production, so it is left out. If a documented parameter for this endpoint is confirmed
later, add it then.
Source: https://developers.openai.com/api/docs/guides/safety-best-practices

## 5. `expires_after.seconds` is 300, not 60 (plan 8.1)

The browser only receives the secret after the microphone permission is granted, and a user who
hesitates over that prompt will blow 60 seconds and get a 401 on the SDP POST. The API accepts 10 to 7200
seconds; 300 keeps the secret short-lived without racing the permission prompt.

## 6. `reports.report_model` is nullable, with a check (plan section 5)

The plan makes it `text not null`. A report that failed before a model was chosen has no model, and
writing a model name into that row would put a model on work it never did. The migration makes the
column nullable and adds
`check (status <> 'ready' or report_model is not null)`: a ready report always names its model, a failed
one does not have to.

The status vocabulary, since two tables use two words that both sound terminal: `calls.status` is
`started | completed | failed`, and `reports.status` is `ready | failed`. For reports, `ready` is the
terminal status that means a report exists, so the constraint sits on `ready` - that is the status the
plan's flow writes at 10.1 step 7. A `failed` report is a row that exists without a usable report, and it
may have no model.

## 7. `like` is not a filler (plan 9.3)

The plan counts `like` only when it follows a comma or starts a clause, and otherwise says to leave it
out. A rule with an "or leave it out" clause cannot be unit-tested and two agents will implement it
differently. The filler list is the whole set and `like` is not in it.

## 8. A third track, `service`, and the angry-customer scene moved into it (plan section 6)

The plan gives `interview_angry_customer` the `interview` track, so it would appear under Interview and
default to the Strict style, which is wrong for a customer-service role-play. `Track` is now
`"interview" | "office" | "service"`, the scene file is `service_angry_customer.json`, and the list order
is interview, office, service.

## 9. T0's done-when is narrower than the plan says (plan section 12)

The plan's T0 says "a Google account that is not yours and not on any test list can sign in", which needs
a Supabase project and a Google OAuth client - console steps only the owner can do. T0 as built is:
the app deploys and renders with an empty env file, and CI runs lint, typecheck, test and build. Sign-in
moves to B1, whose done-when should read "including an account that is not the developer's".

## 10. Decisions carried by tasks that are not built yet

These are plan amendments agreed with the owner on 2026-12-29. They need no code in T0, and are recorded
here so the agents that do build them do not each decide differently:

- **Interruption (plan 8.2, task A3):** the plan says the client does not need to handle interruption.
  The conversations guide says the transcript and audio `done` events can arrive on an interrupted
  response and that neither means local playback finished. A3 stops local playback on interruption and
  proves it with checklist item 3.
- **Metrics in the report prompt (plan 10.2, task B5):** `buildReportInput` takes metrics but the prompt
  template never includes them. Pace and filler counts go into the template; a coach that judges fluency
  without the numbers we already computed is guessing.
- **Endpoint tests (plan 13.1, tasks A1 and B5):** mock the Supabase and OpenAI clients. No test reaches
  the network.
- **`.int()` on the report scores (plan 10.2, task B5):** kept. If structured outputs rejects the JSON
  schema `integer`, dropping `.int()` and clamping in code is the fix; the clamping is required anyway.

## 11. A `Bus error` from `npm test`, and the hollow lock entries behind CI's first red run (2026-12-29)

An `npm install` killed mid-write left a half-written `node_modules` and an empty `version` entry in the
lock metadata. The symptom was `vitest` dying with `Bus error` before running a single test, which reads
exactly like an incompatible vite or vitest. It is not. A clean reinstall fixed that and no version was
changed.

One layer deeper, the same killed install left twenty entries in `package-lock.json` -
`node_modules/unrs-resolver/node_modules/@unrs/resolver-binding-*` - whose whole content is
`{"dev": true, "optional": true}`, with no `version` and no `resolved`. `npm ci` reads every entry's
version, gets an empty string, and aborts with `npm error Invalid Version:`; `npm install` never reads
them and reports success. That is how the first CI run died at `Install Dependencies` on all four jobs
while every local run passed on a tree that no longer matched the committed lock.

Regenerating does not fix it: `rm -rf node_modules package-lock.json && npm install` produced exactly the
same twenty entries. They are redundant - `unrs-resolver` declares the same bindings as
optionalDependencies, and the linux-x64 binding this project needs is already at the top level with a
real version - so the lock is kept with those twenty nested entries removed, and the tree is verified the
way CI verifies it: a fresh clone, `npm ci`, then lint, typecheck, test and build. If the lock is ever
regenerated, check it before pushing:

```
jq -r '.packages | to_entries[] | select((.value.version // "") == "") | .key' package-lock.json
```

If you see `Bus error` again, delete `node_modules` and reinstall before you touch `package.json`.

The same lesson applies to the working tree itself, not just the lock. This sandbox has restarted
mid-run and left `node_modules` half-written, after which `vitest` fails with `ENOENT` or `permission
denied` on its own binary. A green run in the working tree therefore proves nothing about what CI will
do. Every push is verified in a separate clean copy installed with `npm ci`. Do not drop that step on a
fast day: it is the only check that tests the tree that was actually pushed.

## 12. Lane B builds B3 before B1 (2026-12-29)

The plan numbers B1 first (migration, Supabase clients, middleware, `/login`), but two things beat the
numbering. A1 imports `buildInstructions`, so B3 has to exist before A1 can start; and B1 needs a
Supabase project and a Google OAuth client, which are console steps only the owner can do and had not
landed. So the lane goes in dependency order: B3, then B2, then B4, and B1 when those console steps
arrive. A reader following the plan's numbering will think the lane skipped B1. It has not.

## 13. B1: the sign-in gate fails closed, and the callback cannot be an open redirect (2026-12-29)

- **The middleware fails closed.** With `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` unset it returns a 503 naming both variables instead of letting the request through. A gate that opens when it is misconfigured is not a gate. The consequence worth knowing: a deploy with an empty environment now shows that 503 rather than the blank page T0 rendered. That is the right trade once sign-in is required, and it stops a half-configured deploy from looking healthy.
- **The auth callback refuses to be an open redirect.** `safeRedirectPath` accepts only a single-slash path on this site and falls back to `/scenes` for `//host`, absolute URLs and backslashes. A callback that trusts its own query string is how a login page becomes a phishing hop.

## 14. Voice provider: Gemini Live over WebRTC, and the consent that goes with it (2026-12-29)

- **Provider.** Gemini Live replaced OpenAI Realtime because Google's free tier is the only one with a real
  speech-to-speech allowance. `REALTIME_PROVIDER` keeps the swap to one line. `lib/realtime/gemini.ts`
  builds the interaction and the `:webrtc` URL; the browser connects with `@google/genai`.
- **Transport.** WebRTC, not the WebSocket track. The docs put browsers on the Live Interactions API:
  create the interaction server-side with `store: false`, mint an interaction-scoped token, then SDP to
  `/v1beta/interactions/{id}:webrtc`. The older `auth_tokens` + `liveConnectConstraints` shape is the
  socket track and was removed.
- **Consent.** `src/shared/consent.ts` carries the wording drafted for the free tier, the checkbox label
  and `AUDIO_CONSENT_VERSION`. It is a draft and must not ship before the owner has read it. The claim
  "we don't keep audio recordings" is checked against the code: nothing in `src/` uses `MediaRecorder`, a
  Blob, or Supabase Storage, and only transcript text is persisted. If audio is ever stored, that
  sentence changes first.
- **Wanted when the migration is next touched, not as its own migration:** a version column on
  `profiles` alongside `notice_accepted_at`, so a recorded acceptance names the words that were accepted.
  The constant exists today; the column does not.
- **Unverified until the first live call:** whether the interaction's `system_instruction` actually holds.
  The first call must try to talk the coach off its brief and confirm it refuses. If it does not, that is
  a blocker, not a follow-up.

## 15. The wrap-up is approximate, and the creation-time lock is the only lock (2026-12-29)

**Plan 8.5 sent the wrap-up mid-call** with `session.update` carrying new instructions. The Live Interactions
docs say `interaction.update` is rejected (`PERMISSION_DENIED`) on `auth_tokens/...` sessions, and this app's
sessions are exactly those - the browser holds an ephemeral token. So the client cannot inject a wrap-up.

What we do instead: the time check is in the instructions from the start, phrased against the scene's length
("aim to wind the conversation down after about N minutes"), and the client stops the call at the hard stop.

The limitation, stated plainly: **the model cannot see the clock, so the wrap-up is approximate; the hard stop
is exact and is the client's.** If the wrap-up turns out to matter for report quality, the fix is a second
short call to the report model summarising the stored transcript - not a change of transport. Routing audio
through our own server to buy a precise wrap-up would trade away the latency that is the whole product.

**Why the instruction-lock test is not optional.** The same restriction applies to `system_instruction`: it
cannot be corrected mid-call on an ephemeral session either. So the instructions locked into the interaction at
creation are the only instructions there are. D1 must include one deliberate attempt to talk the coach off its
brief and confirm it refuses; if it does not, the session works and is simply unconstrained, which is invisible
to everyone except the person being coached.

**And the transcript is the source of truth for the report**, not the model's closing remarks: an approximate
wrap-up means the last thing the coach says is a hint at best.

## 16. The report is Gemini too, for now (2026-12-29)

The plan's report used Anthropic's Claude. For the pilot it is Gemini, so there is one provider, one key and a
free tier; `REPORT_PROVIDER` keeps Claude possible behind the same interface rather than deleting the path and
rebuilding it later. `lib/report/provider.ts` is the switch, and the prompt (`buildReportInput`) and the
post-processing (`postProcess`) stay provider-neutral.

Default model `gemini-3.8-flash` - a fast text model the free tier covers. The stronger Gemini 4 models
(argon, neon, carbon) are one variable away if the reports read thin.

**Quality caveat, recorded because it is the point of the change:** a Gemini-written coaching report is a
different product from a Claude-written one. The first reports get read by the developer before anyone else
sees them, and if they read like a list of observations rather than like a coach, that is a finding to act on,
not a matter of taste.

## 17. RLS is not a grant, and the first call proved it (2026-12-29)

0001 enables row level security on all three tables and adds select-own policies, which is what
decides *which rows* a person may read. It says nothing about whether a role may touch the table at
all, and tables created through the Management API's query endpoint do not inherit the grants the
dashboard's SQL editor adds.

The symptom was a 500 from `/api/realtime/token` with an empty body: `insertCall` throws on any
error, and the underlying error was PostgREST's `42501 permission denied for table calls` - for the
**service role**, which bypasses RLS but still needs the privilege. 0002 grants exactly what the app
uses: read for `authenticated` (RLS narrows it to their own rows), and full access for `service_role`
because every write happens on the server.

Worth keeping in mind: a migration that passes because a *test* inserts with the service key through
the same broken path will not catch this. The check that catches it is a real request through the
deployed Worker.

## 18. Notes for the next reader: the delete filter, and the test identities (2026-12-29)

**The delete filter is the only protection.** `DELETE /api/calls` removes reports and
calls with the service role key, which bypasses RLS entirely. The `.eq("user_id",
user.id)` in that query is therefore not belt-and-braces, it is the whole of the
guarantee that one person cannot delete another's history. It is correct today and it
becomes wrong the moment someone reuses that query shape without the filter - which is
why it is written down rather than assumed.

**Test identities in the project.** The pilot's Supabase project has accounts created
while proving the sign-in and delete paths, all of which hold no data:

- `pilot-check@example.com` - used to mint sessions for authenticated requests.
- `pilot-delete@example.com` - created while testing `DELETE /api/calls`.

They exist in `auth.users` and are deliberately left alone: removing auth users is not
a tidy-up, and an account with no rows does no harm. If a user count, a report or a
limit ever makes them visible, that is the moment to remove them, with a reason.

## 19. Transcriptions: the Interactions API is not the WebSocket API (2026-12-29)

The first real calls stored zero turns, so every report said the call was too short.
The obvious fix - send `input_audio_transcription` / `output_audio_transcription`, as
the Live **WebSocket** API documents - is wrong for this transport: the Interactions
API rejects the names with `Unknown parameter 'input_audio_transcription'`, the
interaction is never created, and every call becomes a 502. That regression was live
for about four minutes and was caught by exercising the token endpoint rather than by
reading the diff.

What is true instead: the interaction record carries a transcript of the audio, and
the browser receives `serverContent` frames which the assembler now parses. Whether
those frames include transcriptions without being asked for is the open question, and
one real call answers it. The diagnostic in section 20 records the answer either way:
a call with zero events says the frames never arrived, a call with events and no text
says they arrived empty.

## 21. Report: the model switch, the difficulty, and what waits for real calls (2026-12-30)

Plan 9.2 says to make `gemini-3.5-flash-lite` the default and `gemini-3.8-flash` the fallback **if it passes
6.4**, and to add the difficulty to the report input.

- The switch is made, and 6.4 cannot be run yet: it needs 20 real transcripts scored by hand, and there are no
  real transcripts until gate G0. The condition is recorded in `src/lib/report/provider.ts` and in
  `tests/golden/README.md`; the result of 6.4 is what confirms or reverses the switch. Reporting this to the
  owner rather than quietly calling 6.4 passed is the point of the plan's own "or the result is written down".
- `buildReportInput` takes the difficulty as an optional fourth argument and writes a `DIFFICULTY:` line only
  when it is given. Nothing passes it yet: difficulty lives in `profiles.difficulty`, which arrives with the
  0003 migration (task B1). Until then a report judges the call without a level, which is what Phase 1 did.

## 22. The transcript path after P0-1 (2026-12-30)

`src/lib/realtime/transcript.ts` keeps only the OpenAI-shaped assembler. Its Gemini `serverContent` branch and
the three tests that covered it are removed: the Live Interactions API sends `output.transcript.start`, `.delta`
and `.stop`, which `src/lib/realtime/liveTranscript.ts` reads, and two assemblers reading two shapes of the same
event stream is how the zero-turn bug survived a review. `transcript.ts` is now the `openai` provider's path
only, and it is dead code while `REALTIME_PROVIDER` is `gemini` - kept, not deleted, because the provider switch
is meant to be configuration.

## 23. The screen design and the plan: four decisions, settled by the owner (2026-12-30)

The owner sent a 106-screen design (`careermonke-speak-screens.pdf`, "Speak, every screen", 30 December 2026)
after the Phase 2 plan. It is the appearance and copy reference; the plan wins on behaviour. Where the two
disagreed on words, the owner decided:

- **The coach is Kullu**, not Asha. "Hi, I'm Kullu", "Call Kullu", "Kullu is listening" everywhere the design
  uses it. The plan's placement-scene copy says Asha and is superseded; no screen or scene may say Asha.
- **The level words are the plan's**: Building, Floor 1 to 4, Room, Corner office. Not the design's Journey,
  Unit and "Big call". So: "Building 1", "Floor 2", "Your next floor is being built", "Start Building 2",
  "Floor 2 finished!", and the top of a floor is the Corner office.
- **Onboarding is the design's eight screens** (goal, name, job, experience, comfort, daily target, reminder,
  voice notice) rather than the plan's five steps, which bundled the same content. Layout is the design's.
- **No named starting level.** The design's placement result says "You're starting at Steady"; it stays out.
  Difficulty is 1 to 5 and is set from the score, and nothing may read like a CEFR or IELTS claim.

Everything else follows the design's layout and copy where it does not conflict with the plan.

## 24. The theme tie-break hash is not md5 (2026-12-30)

Plan 7.3 breaks a theme tie with "the lowest md5(user_id || theme)". The code that would call it runs where the
available Web Crypto has no md5, so `chooseTheme` takes the hash as a parameter and defaults to a small stable
FNV-1a. The property the plan is asking for holds either way: the same person always gets the same order, and
different people do not all get the same one. A caller that has `node:crypto` can pass md5 and get the plan's
exact ordering; nothing else changes.

What this costs: two people with the same pair of tied themes may get a different order than a true md5 would
have given them. No stored data depends on the choice, and the theme is recorded on the season when it is made.

## 25. The sign-in page hides its "or" along with the button it separates (2026-12-31)

The design's first screen puts an "or" rule between the email form and the other ways in. Google sits behind
`GOOGLE_SIGNIN` and CareerMonke's one-tap sign-in is not built yet (B8), so with the flag off the rule was the
last thing on the page and pointed at nothing. The rule now renders only when there is a button under it.

## 26. The money path: the free minutes, the wall, the offer, and a closed checkout (2026-12-31)

Built on the owner's instruction ("make it like goprep, gamified") and his posture on it: the research is a
short pass, the build is ordered the way a business needs it, and the first rupee is the thing to get right.

- **The free tier is the try.** Twelve minutes of calls, once per account, from `FREE_TOTAL_SECONDS` in
  `src/lib/plan/limits.ts` - the same constant the call route enforces, so the screen and the refusal cannot
  disagree. The plan screen used to hard-code 600 seconds against the route's 720; that was a screen promising
  two minutes that the route would not give. One constant now.
- **The wall is an account state, not a pop-up.** `wallView` in `src/lib/plan/offer.ts` answers for every screen
  that needs to say it, so Today, Plan and the offer screen cannot tell three stories. It sits at the moment the
  minutes are gone, never during a call, and it names what stays free next to what a plan adds.
- **Prices are absent, not invented.** `OFFER_TERMS` carries `price: null` until the owner gives the numbers.
  While it is null the offer's one button is "Tell me when checkout opens", which writes one `events` row
  (`upgrade_interest`) and charges nothing. When the prices arrive, filling the two numbers turns the same button
  into the plan link with no other change.
- **Checkout is not connected.** No provider, no card form, no entitlement written by this code. A plan still
  arrives the way it did before: an `entitlements` row from CareerMonke or by hand.
- **The landing page is public.** `/` and `/play` are the only paths outside the auth gate besides `/login` and
  the callback. A signed-in visitor to `/` is sent to `/today`; the old redirect went to `/scenes`.
- **The free game is honest about what it is.** The 60-second room uses a clock and a topic, no microphone, and
  says so. It is the top of the funnel and the demo, and it does not pretend to listen.

## 27. The comeback card on Today (2026-12-31)

The week strip has shown missed days since Phase 2, but nothing on the screen said anything about them, and a gap
with no words reads as a reproach. `src/lib/today/comeback.ts` counts the days that did not count since the last
one that did, and Today says the number plainly, then what still counts today (a warm up counts on its own,
without a call). No streak-loss warning, no "your run is over": that is the mechanic that makes people quit
instead of returning. The card is absent for someone who has never practised and for anyone who practised
yesterday.

## 28. The wall is the first card on Today (2026-12-31)

Built below the week strip, the wall sat under the fold on a 380-wide phone: the one person it is for would land
on Today and see nothing about their minutes until they scrolled. It now sits at the top of the card, above the
week strip and above Today's target. The greeting line above it also stops promising a call when there are no
minutes left - it says the calls are paused and that warm ups still count - because the old line ("a warm up,
then Kullu wants a word") was the one sentence on the screen that contradicted the wall. Nothing else moved.
