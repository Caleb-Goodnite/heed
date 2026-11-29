import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

// Runs the real migration in an in-process Postgres with a stub of Supabase's auth schema.
let db: PGlite;
const U1 = "00000000-0000-0000-0000-000000000001";
const U2 = "00000000-0000-0000-0000-000000000002";

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
  `);
  await db.exec(readFileSync("supabase/migrations/0001_init.sql", "utf8"));
  await db.exec(`insert into auth.users values ('${U1}'), ('${U2}')`);
});

type Row = { ok: boolean; usage_id: number | null; reason: string | null; remaining: number; resets_at: Date | null };
const consume = async (u: string, free = 1, paid = 3) =>
  (await db.query<Row>("select * from public.consume_summary($1, $2, $3)", [u, free, paid])).rows[0];

describe("consume_summary", () => {
  it("creates a profile for new users", async () => {
    const r = await db.query("select count(*)::int as n from public.profiles");
    expect(r.rows[0]).toEqual({ n: 2 });
  });

  it("allows the free limit, then reports quota with a reset time", async () => {
    const a = await consume(U1);
    expect(a.ok).toBe(true);
    expect(a.remaining).toBe(0);
    const b = await consume(U1);
    expect(b).toMatchObject({ ok: false, reason: "quota", usage_id: null });
    expect(b.resets_at!.getTime()).toBeGreaterThan(Date.now() + 6.9 * 864e5);
  });

  it("refund gives the unit back, only for the owner", async () => {
    const used = await db.query<{ id: number }>(`select id from public.overview_usage where user_id = $1`, [U1]);
    await db.query("select public.refund_summary($1, $2)", [used.rows[0].id, U2]); // wrong user: no-op
    expect((await consume(U1)).ok).toBe(false);
    await db.query("select public.refund_summary($1, $2)", [used.rows[0].id, U1]);
    expect((await consume(U1)).ok).toBe(true);
  });

  it("uses a rolling 7-day window", async () => {
    await db.query(`update public.overview_usage set created_at = now() - interval '8 days' where user_id = $1`, [U1]);
    expect((await consume(U1)).ok).toBe(true);
  });

  it("paid users get the monthly soft cap", async () => {
    await db.query(
      `insert into public.subscriptions (id, user_id, status, plan, current_period_end) values ('sub_1', $1, 'active', 'monthly', now() + interval '20 days')`,
      [U2],
    );
    for (let i = 0; i < 3; i++) expect((await consume(U2)).ok).toBe(true);
    expect(await consume(U2)).toMatchObject({ ok: false, reason: "soft_cap" });
  });

  it("lapsed subscriptions fall back to the free limit", async () => {
    await db.query(`update public.subscriptions set status = 'canceled' where id = 'sub_1'`);
    expect(await consume(U2)).toMatchObject({ ok: false, reason: "quota" });
  });

  it("clients cannot call the quota functions", async () => {
    await db.exec("set role authenticated");
    await expect(db.query("select * from public.consume_summary($1, 1, 1)", [U1])).rejects.toThrow(/permission denied/);
    await db.exec("reset role");
  });
});
