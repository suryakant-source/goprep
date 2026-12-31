-- The pilot's numbers (plan 15.2), one query each.
--
-- Every query is read-only and runs against the Phase 2 schema (0003). They are
-- checked by tests/sql/metrics.test.ts, which runs each one against a real Postgres
-- with a handful of rows, so a renamed column breaks a test rather than the morning's
-- number.
--
-- A query is separated from the next by a line starting with `-- @query <name>`.
-- Nothing here writes, and nothing here needs the service role.

-- @query activation
-- Finished a scored call on the day they first signed in, as a share of everyone who
-- signed in. The plan's first goal is 60%.
with first_seen as (
  select user_id, min(at)::date as day
  from public.events
  where name = 'signed_in' and user_id is not null
  group by 1
), activated as (
  select distinct f.user_id
  from first_seen f
  join public.call_scores c on c.user_id = f.user_id and c.day = f.day
)
select
  (select count(*) from activated) as activated,
  (select count(*) from first_seen) as signed_in,
  round((select count(*) from activated)::numeric
        / nullif((select count(*) from first_seen), 0), 3) as activation;

-- @query return_day1_day7
-- Any practice on the day after signing in, and on the seventh day after. The plan's
-- goals are 40% and 20%.
with first_seen as (
  select user_id, min(at)::date as day
  from public.events
  where name = 'signed_in' and user_id is not null
  group by 1
), practised as (
  select user_id, day
  from public.daily_progress
  where warmup_done or call_done
)
select
  round(count(distinct p1.user_id)::numeric / nullif(count(distinct f.user_id), 0), 3) as day1_return,
  round(count(distinct p7.user_id)::numeric / nullif(count(distinct f.user_id), 0), 3) as day7_return
from first_seen f
left join practised p1 on p1.user_id = f.user_id and p1.day = f.day + 1
left join practised p7 on p7.user_id = f.user_id and p7.day = f.day + 7;

-- @query days_practised_per_week
-- The average number of days a week that an active person practises. The plan's
-- target is 3.
with weekly as (
  select user_id, date_trunc('week', day)::date as week, count(*) as days
  from public.daily_progress
  where warmup_done or call_done
  group by 1, 2
)
select round(avg(days), 2) as days_practised_per_week, count(*) as user_weeks
from weekly;

-- @query call_success
-- Connected calls that ended with a ready report. The plan's target is 97%.
select
  count(cs.call_id) as with_report,
  count(c.id) as connected_calls,
  round(count(cs.call_id)::numeric / nullif(count(c.id), 0), 3) as call_success
from public.calls c
left join public.call_scores cs on cs.call_id = c.id
where c.status = 'completed';

-- @query score_movement
-- The average of calls 8 to 10 minus calls 1 to 3, per person who has that many.
-- The plan says watch it, never advertise it.
with ranked as (
  select user_id, score, row_number() over (partition by user_id order by created_at) as n
  from public.call_scores
), per_user as (
  select user_id,
         avg(score) filter (where n between 1 and 3) as first_three,
         avg(score) filter (where n between 8 and 10) as later_three
  from ranked
  group by 1
)
select
  round(avg(later_three - first_three), 1) as score_movement,
  count(*) as people_with_ten_calls
from per_user
where first_three is not null and later_three is not null;

-- @query cost_per_call
-- Minutes per call from the ledger. Multiply by the per-minute price for cost; the
-- price is configuration, not history, so it is not stored here. The plan's ceiling
-- is under 10 rupees a call.
select
  count(*) as calls,
  round(avg(coalesce(billed_sec, reserved_sec))::numeric / 60, 2) as avg_call_minutes,
  round(sum(coalesce(billed_sec, reserved_sec))::numeric / 60, 1) as total_minutes
from public.usage_ledger;
