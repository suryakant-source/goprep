-- Phase 2 schema. Additive only: nothing in 0001 or 0002 is dropped or renamed.
-- Writes happen only through the service role. Every table has RLS on.
-- "day" is always the date in Asia/Kolkata, from public.ist_today().

create or replace function public.ist_today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

alter table public.profiles
  add column consent_version text,
  add column age_confirmed_at timestamptz,
  add column display_name text check (char_length(display_name) <= 40),
  add column track text check (track in ('interview','office','service')),
  add column target_role text check (char_length(target_role) <= 60),
  add column experience text check (experience in ('student','fresher','1_3','4_plus')),
  add column comfort smallint check (comfort between 1 and 4),
  add column daily_target text not null default 'full' check (daily_target in ('light','full')),
  add column difficulty smallint not null default 2 check (difficulty between 1 and 5),
  add column reminder_hour smallint check (reminder_hour between 7 and 21),
  add column reminder_channel text not null default 'none' check (reminder_channel in ('none','push','email')),
  add column onboarded_at timestamptz;

-- One row per user who has, or had, paid access. No row means free.
create table public.entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  source text not null check (source in ('careermonke','manual')),
  plan text not null check (plan in ('weekly','monthly','quarterly','pilot')),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  seconds_per_30d int not null check (seconds_per_30d >= 0),
  updated_at timestamptz not null default now()
);

create table public.account_links (
  cm_user_id text primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  linked_at timestamptz not null default now()
);

create table public.handoff_tokens (
  jti text primary key,
  used_at timestamptz not null default now()
);

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  number int not null check (number >= 1),
  track text not null check (track in ('interview','office','service')),
  title text not null,
  goal_text text not null,
  outline jsonb not null,          -- 4 chapters: [{ title, theme }]
  status text not null default 'active' check (status in ('active','done')),
  created_at timestamptz not null default now(),
  done_at timestamptz,
  unique (user_id, number)
);
create unique index seasons_one_active on public.seasons (user_id) where status = 'active';

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  season_id uuid not null references public.seasons(id) on delete cascade,
  chapter smallint not null check (chapter between 1 and 4),
  position smallint not null check (position between 1 and 4),   -- 4 is the finale
  scene jsonb not null,            -- a full Scene; validated by SceneSchema before insert
  difficulty smallint not null check (difficulty between 1 and 5),
  source text not null check (source in ('catalogue','generated','remix')),
  status text not null default 'locked' check (status in ('locked','open','done')),
  best_stars smallint not null default 0 check (best_stars between 0 and 3),
  best_score smallint check (best_score between 0 and 100),
  done_at timestamptz,
  unique (season_id, chapter, position)
);
create index lessons_user_idx on public.lessons (user_id, status);

alter table public.calls
  add column kind text not null default 'scene' check (kind in ('scene','placement','lesson','extra')),
  add column lesson_id uuid references public.lessons(id) on delete set null,
  add column scene jsonb,                    -- the exact scene used, so old reports keep reading right
  add column provider_interaction_id text,
  add column usage jsonb,                    -- summed usage_update from the voice service
  add column events_seen int;

-- What was spent. No FK to calls or users: deleting history must never give minutes back.
create table public.usage_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  call_id uuid not null unique,
  reserved_sec int not null check (reserved_sec > 0),
  billed_sec int check (billed_sec >= 0),    -- null while the call is running
  started_at timestamptz not null default now()
);
create index usage_user_idx on public.usage_ledger (user_id, started_at desc);
create index usage_started_idx on public.usage_ledger (started_at desc);

create table public.call_scores (
  call_id uuid primary key references public.calls(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  score smallint not null check (score between 0 and 100),
  parts jsonb not null,                       -- { task, language, delivery | null }
  skills jsonb not null,                      -- { fluency, clarity, grammar, confidence } 0-100
  stars smallint not null check (stars between 0 and 3),
  difficulty smallint not null,
  score_version smallint not null,
  created_at timestamptz not null default now()
);
create index call_scores_user_idx on public.call_scores (user_id, created_at desc);

create table public.skill_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  skill text not null check (skill in ('fluency','clarity','grammar','confidence')),
  rating numeric(5,2) not null check (rating between 0 and 100),
  samples int not null default 0,
  primary key (user_id, skill)
);

create table public.review_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('fix','phrase')),
  prompt text not null,                       -- fix: what they said. phrase: when to use it
  answer text not null,
  why text not null default '',
  source_call_id uuid references public.calls(id) on delete set null,
  box smallint not null default 0 check (box between 0 and 6),   -- 6 means learned, never due
  due_on date,
  lapses int not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, kind, answer)
);
create index review_due_idx on public.review_cards (user_id, due_on) where box < 6;

create table public.daily_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  target text not null check (target in ('light','full')),
  warmup_done boolean not null default false,
  call_done boolean not null default false,
  fixes_done boolean not null default false,
  target_met boolean not null default false,
  best_score smallint,
  xp int not null default 0,
  primary key (user_id, day)
);

create table public.xp_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,                           -- e.g. 'call:<id>', 'warmup:2027-01-08'
  day date not null,
  xp int not null check (xp >= 0),
  primary key (user_id, key)
);

create table public.streaks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current int not null default 0,
  longest int not null default 0,
  last_day date,
  rest_days smallint not null default 1 check (rest_days between 0 and 2)
);

create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  keys jsonb not null,
  created_at timestamptz not null default now()
);

create table public.reminder_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('daily','comeback_3','comeback_7','plan_ending')),
  primary key (user_id, day)                   -- at most one reminder a day, whatever its kind
);

create table public.events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  props jsonb not null default '{}',
  at timestamptz not null default now()
);
create index events_name_idx on public.events (name, at desc);

-- Row level security and grants (both are needed: see DEVIATIONS.md section 17).
do $$
declare t text;
begin
  foreach t in array array['entitlements','account_links','handoff_tokens','seasons','lessons',
    'usage_ledger','call_scores','skill_state','review_cards','daily_progress','xp_events',
    'streaks','push_subscriptions','reminder_log','events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
  foreach t in array array['entitlements','seasons','lessons','call_scores','skill_state',
    'review_cards','daily_progress','streaks'] loop
    execute format('create policy "own rows" on public.%I for select using (auth.uid() = user_id)', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;

-- Starts a call. Closes the caller's own abandoned call, checks every limit and reserves
-- the minutes in one transaction, so two tabs cannot both pass. A limit of 0 turns it off.
create or replace function public.reserve_call(
  p_user uuid, p_kind text, p_lesson uuid, p_scene jsonb, p_style text, p_model text,
  p_free_total_sec int, p_day_sec int, p_all_day_sec int, p_max_active int
) returns table (call_id uuid, error text)
language plpgsql security definer set search_path = public as $$
declare
  v_need int := (((p_scene->>'minutes')::numeric) * 60)::int + 30;
  v_day0 timestamptz := (public.ist_today()::timestamp) at time zone 'Asia/Kolkata';
  v_ent entitlements%rowtype;
  v_used int;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('goprep_reserve_call'));

  update usage_ledger u set billed_sec = least(u.reserved_sec,
         greatest(0, extract(epoch from now() - u.started_at)::int))
    from calls c where c.id = u.call_id and u.billed_sec is null
      and c.status = 'started' and (c.user_id = p_user or c.started_at < now() - interval '15 minutes');
  update calls set status = 'failed', ended_by = 'error', ended_at = now()
    where status = 'started' and (user_id = p_user or started_at < now() - interval '15 minutes');

  if p_kind = 'lesson' and not exists (
      select 1 from lessons l where l.id = p_lesson and l.user_id = p_user and l.status <> 'locked') then
    return query select null::uuid, 'lesson_locked'::text; return;
  end if;

  select * into v_ent from entitlements e
    where e.user_id = p_user and e.starts_at <= now() and e.ends_at > now();
  if found then
    select coalesce(sum(coalesce(billed_sec, reserved_sec)), 0) into v_used from usage_ledger
      where user_id = p_user and started_at >= greatest(v_ent.starts_at, now() - interval '30 days');
    if v_used + v_need > v_ent.seconds_per_30d then
      return query select null::uuid, 'plan_minutes'::text; return;
    end if;
  else
    select coalesce(sum(coalesce(billed_sec, reserved_sec)), 0) into v_used from usage_ledger
      where user_id = p_user;
    if v_used + v_need > p_free_total_sec then
      return query select null::uuid, 'free_used'::text; return;
    end if;
  end if;

  if p_day_sec > 0 then
    select coalesce(sum(coalesce(billed_sec, reserved_sec)), 0) into v_used from usage_ledger
      where user_id = p_user and started_at >= v_day0;
    if v_used + v_need > p_day_sec then
      return query select null::uuid, 'day_minutes'::text; return;
    end if;
  end if;
  if p_all_day_sec > 0 then
    select coalesce(sum(coalesce(billed_sec, reserved_sec)), 0) into v_used from usage_ledger
      where started_at >= v_day0;
    if v_used + v_need > p_all_day_sec then
      return query select null::uuid, 'service_paused'::text; return;
    end if;
  end if;
  if p_max_active > 0 and
     (select count(*) from calls where status = 'started') >= p_max_active then
    return query select null::uuid, 'lines_busy'::text; return;
  end if;

  insert into calls (user_id, scene_id, tutor_style, realtime_model, kind, lesson_id, scene)
    values (p_user, p_scene->>'id', p_style, p_model, p_kind, p_lesson, p_scene)
    returning id into v_id;
  insert into usage_ledger (user_id, call_id, reserved_sec) values (p_user, v_id, v_need);
  return query select v_id, null::text;
end $$;

-- Final seconds for a call. Safe to repeat: the first write wins.
create or replace function public.settle_call(p_call uuid, p_seconds int) returns void
language sql security definer set search_path = public as $$
  update usage_ledger set billed_sec = least(reserved_sec, greatest(0, p_seconds))
    where call_id = p_call and billed_sec is null;
$$;

-- Counts one practice day. Missed days are covered by rest days when there are enough.
create or replace function public.touch_streak(p_user uuid, p_day date) returns void
language plpgsql security definer set search_path = public as $$
declare s streaks%rowtype; v_missed int;
begin
  insert into streaks (user_id) values (p_user) on conflict do nothing;
  select * into s from streaks where user_id = p_user for update;
  if s.last_day is not null and s.last_day >= p_day then return; end if;
  v_missed := case when s.last_day is null then 0 else p_day - s.last_day - 1 end;
  if s.last_day is not null and v_missed <= s.rest_days then
    s.rest_days := s.rest_days - v_missed;
    s.current := s.current + 1;
  else
    s.current := 1;
  end if;
  if s.current % 7 = 0 then s.rest_days := least(2, s.rest_days + 1); end if;
  update streaks set current = s.current, longest = greatest(s.longest, s.current),
    last_day = p_day, rest_days = s.rest_days where user_id = p_user;
end $$;

-- What to show today without writing anything.
create or replace function public.streak_today(p_user uuid, p_day date)
returns table (current int, longest int, rest_days int, counted_today boolean)
language sql stable security definer set search_path = public as $$
  select case when s.last_day is null then 0
              when p_day - s.last_day - 1 <= s.rest_days then s.current else 0 end,
         s.longest,
         case when s.last_day is null then s.rest_days::int
              when p_day - s.last_day - 1 between 1 and s.rest_days
              then s.rest_days - (p_day - s.last_day - 1) else s.rest_days::int end,
         coalesce(s.last_day = p_day, false)
  from streaks s where s.user_id = p_user;
$$;

-- Marks one step of today done. Adds XP once per key, updates the target and the streak.
create or replace function public.mark_step(
  p_user uuid, p_day date, p_step text, p_key text, p_xp int, p_score int default null
) returns void
language plpgsql security definer set search_path = public as $$
declare d daily_progress%rowtype; v_new int; v_met boolean;
begin
  insert into daily_progress (user_id, day, target)
    values (p_user, p_day, coalesce((select daily_target from profiles where user_id = p_user), 'full'))
    on conflict do nothing;
  select * into d from daily_progress where user_id = p_user and day = p_day for update;
  insert into xp_events (user_id, key, day, xp) values (p_user, p_key, p_day, p_xp)
    on conflict do nothing;
  get diagnostics v_new = row_count;
  if v_new = 0 then return; end if;

  d.warmup_done := d.warmup_done or p_step = 'warmup';
  d.call_done := d.call_done or p_step = 'call';
  d.fixes_done := d.fixes_done or p_step = 'fixes';
  v_met := d.call_done and (d.target = 'light' or (d.warmup_done and d.fixes_done));
  if v_met and not d.target_met then
    insert into xp_events (user_id, key, day, xp) values (p_user, 'target:' || p_day, p_day, 20)
      on conflict do nothing;
  end if;
  update daily_progress set warmup_done = d.warmup_done, call_done = d.call_done,
    fixes_done = d.fixes_done, target_met = d.target_met or v_met,
    best_score = greatest(best_score, p_score),
    xp = least(120, (select coalesce(sum(xp), 0) from xp_events where user_id = p_user and day = p_day))
    where user_id = p_user and day = p_day;
  if p_step in ('call', 'warmup') then perform touch_streak(p_user, p_day); end if;
end $$;

-- Applies a scored call exactly once. Returns false when it was already applied.
create or replace function public.apply_call_result(
  p_call uuid, p_score int, p_parts jsonb, p_skills jsonb, p_stars int, p_version int
) returns boolean
language plpgsql security definer set search_path = public as $$
declare c calls%rowtype; l lessons%rowtype; v_day date; v_diff int; v_n int; k text;
  v_obs numeric; v_avg numeric; v_cnt int;
begin
  select * into c from calls where id = p_call for update;
  if not found or c.status <> 'completed' then return false; end if;
  v_day := (c.started_at at time zone 'Asia/Kolkata')::date;
  select * into l from lessons where id = c.lesson_id for update;
  v_diff := coalesce(l.difficulty, (select difficulty from profiles where user_id = c.user_id), 2);

  insert into call_scores (call_id, user_id, day, score, parts, skills, stars, difficulty, score_version)
    values (p_call, c.user_id, v_day, p_score, p_parts, p_skills, p_stars, v_diff, p_version)
    on conflict do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return false; end if;

  foreach k in array array['fluency','clarity','grammar','confidence'] loop
    v_obs := least(100, greatest(0, (p_skills->>k)::numeric + (v_diff - 3) * 8));
    insert into skill_state (user_id, skill, rating, samples) values (c.user_id, k, v_obs, 1)
      on conflict (user_id, skill) do update
      set rating = round(skill_state.rating + 0.25 * (excluded.rating - skill_state.rating), 2),
          samples = skill_state.samples + 1;
  end loop;

  if c.kind = 'placement' then
    update profiles set difficulty = case when p_score < 40 then 1 when p_score < 60 then 2
      when p_score < 80 then 3 else 4 end where user_id = c.user_id;
  else
    -- After every third lesson score at the current difficulty, move one step at most.
    select avg(score), count(*) into v_avg, v_cnt from (
      select s.score from call_scores s join calls x on x.id = s.call_id
       where s.user_id = c.user_id and x.kind = 'lesson' and s.difficulty = v_diff
       order by s.created_at desc limit 3) q;
    if v_cnt = 3 and c.kind = 'lesson' then
      update profiles set difficulty = case when v_avg >= 80 then least(5, v_diff + 1)
       when v_avg < 50 then greatest(1, v_diff - 1) else v_diff end where user_id = c.user_id;
    end if;
  end if;

  if l.id is not null then
    update lessons set best_stars = greatest(best_stars, p_stars),
      best_score = greatest(best_score, p_score) where id = l.id;
    -- A scene opens the next one with 1 star. A finale needs 2.
    if l.status = 'open' and p_stars >= (case when l.position = 4 then 2 else 1 end) then
      update lessons set status = 'done', done_at = now() where id = l.id;
      update lessons set status = 'open' where season_id = l.season_id and status = 'locked'
       and (chapter, position) = (select chapter, position from lessons
          where season_id = l.season_id and (chapter, position) > (l.chapter, l.position)
          order by chapter, position limit 1);
      if l.chapter = 4 and l.position = 4 then
        update seasons set status = 'done', done_at = now() where id = l.season_id;
      end if;
    end if;
  end if;

  perform mark_step(c.user_id, v_day, 'call', 'call:' || p_call,
    case when l.status = 'done' then 5 + 5 * p_stars else 10 + 10 * p_stars end, p_score);
  return true;
end $$;

-- Saves a finished card set. results: [{ "id": uuid, "correct": bool }].
create or replace function public.apply_review(
  p_user uuid, p_day date, p_step text, p_key text, p_results jsonb
) returns void
language plpgsql security definer set search_path = public as $$
declare r record; v_days int[] := array[1,3,7,16,35,90];
begin
  if p_step not in ('warmup','fixes') then raise exception 'bad step'; end if;
  -- One review at a time per user, so a repeated request cannot move cards twice.
  perform pg_advisory_xact_lock(hashtext('goprep_review'), hashtext(p_user::text));
  if exists (select 1 from xp_events where user_id = p_user and key = p_key) then return; end if;
  for r in select (e->>'id')::uuid as id, (e->>'correct')::boolean as correct
              from jsonb_array_elements(p_results) e loop
    if r.correct and p_step = 'fixes' then
      null;                                    -- a brand new card is still seen again tomorrow
    elsif r.correct then
      update review_cards set box = box + 1,
        due_on = case when box + 1 >= 6 then null else p_day + v_days[box + 1 + 1] end
        where id = r.id and user_id = p_user and box < 6;
    else
      update review_cards set box = 0, due_on = p_day + 1, lapses = lapses + 1
        where id = r.id and user_id = p_user and box < 6;
    end if;
  end loop;
  perform mark_step(p_user, p_day, p_step, p_key, 10);
end $$;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('reserve_call','settle_call','touch_streak',
          'streak_today','mark_step','apply_call_result','apply_review') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
