import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * docs/metrics.sql, run against a real Postgres (plan 15.2).
 *
 * The point is not the numbers in this test: it is that every query in the file parses
 * and runs against the schema that exists. A renamed column should break this test,
 * not the morning's dashboard.
 */

const MIGRATIONS = join(process.cwd(), "supabase", "migrations");
const METRICS = join(process.cwd(), "docs", "metrics.sql");

interface Query {
  name: string;
  sql: string;
}

function readQueries(): Query[] {
  const text = readFileSync(METRICS, "utf8");
  const queries: Query[] = [];
  const lines = text.split("\n");
  let current: Query | null = null;
  for (const line of lines) {
    const marker = line.match(/^-- @query (\w+)/);
    if (marker) {
      if (current) queries.push(current);
      current = { name: marker[1], sql: "" };
      continue;
    }
    if (current) current.sql += `${line}\n`;
  }
  if (current) queries.push(current);
  return queries.map((query) => ({ ...query, sql: query.sql.trim() }));
}

let db: PGlite;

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

  const users = await db.query<{ id: string }>(
    "insert into auth.users (email) values ('a@example.com'), ('b@example.com') returning id",
  );
  const [first, second] = users.rows.map((row) => row.id);

  await db.query("insert into public.events (user_id, name, at) values ($1,'signed_in','2027-01-01T10:00:00Z'), ($2,'signed_in','2027-01-01T11:00:00Z')", [first, second]);
  await db.query("insert into public.daily_progress (user_id, day, target, warmup_done, call_done, target_met) values ($1,'2027-01-02','full',true,true,true), ($1,'2027-01-03','full',true,false,false)", [first]);

  const calls = await db.query<{ id: string }>(
    "insert into public.calls (user_id, scene_id, tutor_style, realtime_model, status) values ($1,'office_explain_delay','kind','gemini-live-1','completed'), ($2,'office_explain_delay','kind','gemini-live-1','failed') returning id",
    [first, second],
  );
  const completedCall = calls.rows[0].id;
  await db.query(
    "insert into public.call_scores (call_id, user_id, day, score, parts, skills, stars, difficulty, score_version) values ($1,$2,'2027-01-02',70,'{}'::jsonb,'{}'::jsonb,2,2,1)",
    [completedCall, first],
  );
  await db.query(
    "insert into public.usage_ledger (user_id, call_id, reserved_sec, billed_sec) values ($1,$2,270,240)",
    [first, completedCall],
  );
});

describe("docs/metrics.sql", () => {
  const queries = readQueries();

  it("has one query per number the plan names", () => {
    expect(queries.map((query) => query.name).sort()).toEqual([
      "activation",
      "call_success",
      "cost_per_call",
      "days_practised_per_week",
      "return_day1_day7",
      "score_movement",
    ]);
  });

  it("runs every query and gets a row back", async () => {
    for (const query of queries) {
      const result = await db.query(query.sql);
      expect(result.rows, query.name).toHaveLength(1);
    }
  });

  it("counts the two people who signed in, and the one who practised the next day", async () => {
    const byName = new Map(queries.map((query) => [query.name, query.sql]));
    const activation = await db.query<{ activated: number; signed_in: number }>(byName.get("activation")!);
    expect(Number(activation.rows[0].signed_in)).toBe(2);
    expect(Number(activation.rows[0].activated)).toBe(1);

    const returns = await db.query<{ day1_return: string }>(byName.get("return_day1_day7")!);
    expect(Number(returns.rows[0].day1_return)).toBe(0.5);
  });

  it("counts a completed call with a report as a success, and a failed call as neither", async () => {
    const byName = new Map(queries.map((query) => [query.name, query.sql]));
    const success = await db.query<{ with_report: number; connected_calls: number }>(byName.get("call_success")!);
    expect(Number(success.rows[0].with_report)).toBe(1);
    expect(Number(success.rows[0].connected_calls)).toBe(1);
  });

  it("reads minutes from the ledger, not from the reservation", async () => {
    const byName = new Map(queries.map((query) => [query.name, query.sql]));
    const cost = await db.query<{ calls: number; avg_call_minutes: string }>(byName.get("cost_per_call")!);
    expect(Number(cost.rows[0].calls)).toBe(1);
    expect(Number(cost.rows[0].avg_call_minutes)).toBe(4);
  });
});
