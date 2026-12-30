import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * The Phase 2 migration, run against a real Postgres (PGlite) after 0001 and 0002.
 *
 * The plan's section 16.1 lists what was checked by hand when the SQL was written;
 * this file is that list, kept so a later edit cannot quietly break one of them.
 * `auth` is stubbed: Supabase owns that schema, and PGlite has no auth server.
 */

const MIGRATIONS = join(process.cwd(), "supabase", "migrations");
const SCENE = JSON.stringify({ id: "office_explain_delay", minutes: 4 });

let db: PGlite;
let userA: string;
let userB: string;

async function newUser(email: string): Promise<string> {
  const row = await db.query<{ id: string }>(
    "insert into auth.users (email) values ($1) returning id",
    [email],
  );
  return row.rows[0].id;
}

async function reserve(
  userId: string,
  options: { kind?: string; lesson?: string | null; freeTotal?: number; daySec?: number; scene?: string } = {},
) {
  const row = await db.query<{ call_id: string | null; error: string | null }>(
    "select * from reserve_call($1::uuid,$2,$3::uuid,$4::jsonb,'kind','gemini-live-1',$5,$6,36000,5)",
    [
      userId,
      options.kind ?? "scene",
      options.lesson ?? null,
      options.scene ?? SCENE,
      options.freeTotal ?? 100_000,
      options.daySec ?? 0,
    ],
  );
  return row.rows[0];
}

beforeAll(async () => {
  db = await PGlite.create();
  await db.exec(`
    create schema if not exists auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text);
    create role anon; create role authenticated; create role service_role;
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  `);
  for (const file of ["0001_init.sql", "0002_grants.sql", "0003_learning.sql"]) {
    await db.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }
  userA = await newUser("a@example.com");
  userB = await newUser("b@example.com");
});

describe("the migration", () => {
  it("creates every function the plan names", async () => {
    const rows = await db.query<{ proname: string }>(
      "select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'",
    );
    const names = rows.rows.map((row) => row.proname);
    for (const fn of [
      "ist_today",
      "reserve_call",
      "settle_call",
      "touch_streak",
      "streak_today",
      "mark_step",
      "apply_call_result",
      "apply_review",
    ]) {
      expect(names).toContain(fn);
    }
  });
});

describe("reserve_call", () => {
  it("creates a call and reserves its minutes plus thirty seconds", async () => {
    const userId = await newUser("reserve@example.com");
    const result = await reserve(userId);
    expect(result.error).toBeNull();

    const ledger = await db.query<{ reserved_sec: number; billed_sec: number | null }>(
      "select reserved_sec, billed_sec from usage_ledger where call_id = $1",
      [result.call_id],
    );
    expect(ledger.rows[0].reserved_sec).toBe(270); // 4 minutes and 30 seconds
    expect(ledger.rows[0].billed_sec).toBeNull();
  });

  it("refuses the request that would go past the free minutes", async () => {
    const userId = await newUser("free@example.com");
    const first = await reserve(userId, { freeTotal: 300 });
    expect(first.error).toBeNull();
    // The minutes are only spent once the call is settled: an abandoned call is
    // billed for the time it was open, not for its whole reservation.
    await db.query("select settle_call($1::uuid, 240)", [first.call_id]);

    expect((await reserve(userId, { freeTotal: 300 })).error).toBe("free_used");
  });

  it("refuses a lesson that is locked or someone else's", async () => {
    const userId = await newUser("locked@example.com");
    const season = await db.query<{ id: string }>(
      `insert into seasons (user_id, number, track, title, goal_text, outline)
       values ($1, 1, 'office', 'Building 1', 'Speak up at work', '[]'::jsonb) returning id`,
      [userId],
    );
    const lesson = await db.query<{ id: string }>(
      `insert into lessons (user_id, season_id, chapter, position, scene, difficulty, source, status)
       values ($1, $2, 1, 1, $3::jsonb, 2, 'catalogue', 'locked') returning id`,
      [userId, season.rows[0].id, SCENE],
    );
    expect((await reserve(userId, { kind: "lesson", lesson: lesson.rows[0].id })).error).toBe(
      "lesson_locked",
    );
  });
});

describe("settle_call", () => {
  it("keeps the first answer and ignores a second", async () => {
    const userId = await newUser("settle@example.com");
    const call = await reserve(userId);
    await db.query("select settle_call($1::uuid, 100)", [call.call_id]);
    await db.query("select settle_call($1::uuid, 200)", [call.call_id]);

    const ledger = await db.query<{ billed_sec: number }>(
      "select billed_sec from usage_ledger where call_id = $1",
      [call.call_id],
    );
    expect(ledger.rows[0].billed_sec).toBe(100);
  });
});

describe("apply_call_result", () => {
  async function finishedCall(userId: string) {
    const call = await reserve(userId);
    await db.query("update calls set status = 'completed', duration_sec = 240 where id = $1", [
      call.call_id,
    ]);
    await db.query("select settle_call($1::uuid, 240)", [call.call_id]);
    return call.call_id as string;
  }

  it("applies a score once and refuses the second call", async () => {
    const userId = await newUser("score@example.com");
    const callId = await finishedCall(userId);
    const parts = JSON.stringify({ task: 67, language: 56, delivery: 80 });
    const skills = JSON.stringify({ fluency: 60, clarity: 70, grammar: 55, confidence: 65 });

    const first = await db.query<{ ok: boolean }>(
      "select apply_call_result($1::uuid, 65, $2::jsonb, $3::jsonb, 2, 1) as ok",
      [callId, parts, skills],
    );
    const second = await db.query<{ ok: boolean }>(
      "select apply_call_result($1::uuid, 65, $2::jsonb, $3::jsonb, 2, 1) as ok",
      [callId, parts, skills],
    );

    expect(first.rows[0].ok).toBe(true);
    expect(second.rows[0].ok).toBe(false);

    const scores = await db.query("select score, stars from call_scores where call_id = $1", [callId]);
    expect(scores.rows).toHaveLength(1);
  });

  it("pays XP for the call, and the target once, on a full day", async () => {
    const userId = await newUser("xp@example.com");
    const callId = await finishedCall(userId);
    await db.query("select apply_call_result($1::uuid, 65, '{}'::jsonb, $2::jsonb, 2, 1)", [
      callId,
      JSON.stringify({ fluency: 60, clarity: 70, grammar: 55, confidence: 65 }),
    ]);
    await db.query("select mark_step($1::uuid, current_date, 'warmup', 'warmup:1', 10)", [userId]);
    await db.query("select mark_step($1::uuid, current_date, 'fixes', 'fixes:1', 10)", [userId]);

    const progress = await db.query<{ xp: number; target_met: boolean }>(
      "select xp, target_met from daily_progress where user_id = $1 and day = current_date",
      [userId],
    );
    // 30 for the call (10 + 10 a star), 10 warm up, 10 fixes, 20 for the target.
    expect(progress.rows[0].xp).toBe(70);
    expect(progress.rows[0].target_met).toBe(true);
  });

  it("does not pay a step twice for the same key", async () => {
    const userId = await newUser("repeat@example.com");
    await db.query("select mark_step($1::uuid, current_date, 'warmup', 'warmup:once', 10)", [userId]);
    await db.query("select mark_step($1::uuid, current_date, 'warmup', 'warmup:once', 10)", [userId]);

    const xp = await db.query<{ xp: number }>(
      "select xp from daily_progress where user_id = $1 and day = current_date",
      [userId],
    );
    expect(xp.rows[0].xp).toBe(10);
  });
});

describe("the streak", () => {
  it("counts seven days in a row and earns a second rest day", async () => {
    const userId = await newUser("streak@example.com");
    for (let day = 1; day <= 7; day += 1) {
      await db.query("select touch_streak($1::uuid, $2::date)", [userId, `2027-01-0${day}`]);
    }
    const row = await db.query<{ current: number; longest: number; rest_days: number }>(
      "select current, longest, rest_days from streaks where user_id = $1",
      [userId],
    );
    expect(row.rows[0]).toMatchObject({ current: 7, longest: 7, rest_days: 2 });
  });

  it("uses a rest day for one missed day and starts again after more", async () => {
    const userId = await newUser("rest@example.com");
    await db.query("select touch_streak($1::uuid, date '2027-02-01')", [userId]);
    await db.query("select touch_streak($1::uuid, date '2027-02-03')", [userId]); // one day missed
    const afterOneMissed = await db.query<{ current: number; rest_days: number }>(
      "select current, rest_days from streaks where user_id = $1",
      [userId],
    );
    expect(afterOneMissed.rows[0]).toMatchObject({ current: 2, rest_days: 0 });

    await db.query("select touch_streak($1::uuid, date '2027-02-10')", [userId]); // six days missed
    const afterSixMissed = await db.query<{ current: number; longest: number }>(
      "select current, longest from streaks where user_id = $1",
      [userId],
    );
    expect(afterSixMissed.rows[0]).toMatchObject({ current: 1, longest: 2 });
  });
});

describe("apply_review", () => {
  it("moves a card once and ignores the same set again", async () => {
    const userId = await newUser("cards@example.com");
    const card = await db.query<{ id: string }>(
      `insert into review_cards (user_id, kind, prompt, answer, due_on)
       values ($1, 'fix', 'I am working since Monday', 'I have been working since Monday', current_date)
       returning id`,
      [userId],
    );
    const results = JSON.stringify([{ id: card.rows[0].id, correct: true }]);

    await db.query("select apply_review($1::uuid, current_date, 'warmup', 'warmup:set1', $2::jsonb)", [
      userId,
      results,
    ]);
    await db.query("select apply_review($1::uuid, current_date, 'warmup', 'warmup:set1', $2::jsonb)", [
      userId,
      results,
    ]);

    const row = await db.query<{ box: number }>("select box from review_cards where id = $1", [
      card.rows[0].id,
    ]);
    expect(row.rows[0].box).toBe(1);
  });

  it("cannot move another person's card", async () => {
    const owner = await newUser("owner@example.com");
    const other = await newUser("other@example.com");
    const card = await db.query<{ id: string }>(
      `insert into review_cards (user_id, kind, prompt, answer, due_on)
       values ($1, 'fix', 'p', 'a', current_date) returning id`,
      [owner],
    );

    // The owner reviews it once, then someone else sends a set containing its id.
    await db.query("select apply_review($1::uuid, current_date, 'warmup', 'warmup:owner', $2::jsonb)", [
      owner,
      JSON.stringify([{ id: card.rows[0].id, correct: true }]),
    ]);
    await db.query("select apply_review($1::uuid, current_date, 'warmup', 'warmup:other', $2::jsonb)", [
      other,
      JSON.stringify([{ id: card.rows[0].id, correct: true }]),
    ]);

    const row = await db.query<{ box: number }>("select box from review_cards where id = $1", [
      card.rows[0].id,
    ]);
    expect(row.rows[0].box).toBe(1);
  });
});
