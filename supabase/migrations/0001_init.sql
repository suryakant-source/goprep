-- Phase 1 schema. Section 5 of the plan, with one amendment recorded in
-- DEVIATIONS.md: reports.report_model is nullable and must be present whenever
-- the report is ready, so a report that failed before a model was chosen does
-- not have to claim a model that never ran.

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scene_id text not null,
  tutor_style text not null check (tutor_style in ('kind','strict')),
  realtime_model text not null,
  status text not null default 'started' check (status in ('started','completed','failed')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_sec int,
  user_speaking_ms int,
  ended_by text check (ended_by in ('user','timer','error')),
  transcript jsonb
);

create index calls_user_started_idx on public.calls (user_id, started_at desc);
create index calls_started_idx on public.calls (started_at desc);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  notice_accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.reports (
  call_id uuid primary key references public.calls(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('ready','failed')),
  report jsonb,
  metrics jsonb not null,
  stars int not null default 0 check (stars between 0 and 3),
  report_model text,
  error text,
  created_at timestamptz not null default now(),
  constraint reports_ready_has_model check (status <> 'ready' or report_model is not null)
);

alter table public.calls enable row level security;
alter table public.reports enable row level security;
alter table public.profiles enable row level security;

create policy "own calls" on public.calls for select using (auth.uid() = user_id);
create policy "own reports" on public.reports for select using (auth.uid() = user_id);
create policy "own profile" on public.profiles for select using (auth.uid() = user_id);
-- Inserts and updates happen only on the server with the service role key.
