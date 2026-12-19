// Runs against a real PostgreSQL server when TEST_DATABASE_URL is set (CI starts postgres:17 for this).
// Skipped locally otherwise; the same code is covered on PGlite and over the wire in the other database tests.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;
let C: typeof import("@/lib/db/client"), A: typeof import("@/lib/db/accounts");

describe.skipIf(!url)("real PostgreSQL", () => {
  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url!);
    vi.stubEnv("MEMORY_MODE", "live");
    vi.resetModules();
    C = await import("@/lib/db/client");
    A = await import("@/lib/db/accounts");
  });
  afterAll(async () => C?.resetDb());

  it("migrates concurrently from several pools without applying a version twice", async () => {
    const mig = await import("@/lib/db/migrations");
    const d = await C.db();
    await Promise.all([mig.migrate(d), mig.migrate(d), mig.migrate(d)]);
    const v = await d.query<{ n: number }>("select count(*)::int as n from schema_migrations");
    expect(v.rows[0].n).toBe(mig.MIGRATIONS.length);
  });

  it("rate limiter stays exact under truly concurrent requests", async () => {
    const key = `pg:${Math.random()}`;
    const rs = await Promise.all(Array.from({ length: 40 }, () => A.rateLimit(key, 25, 60_000)));
    expect(rs.filter((r) => r.ok).length).toBe(25);
  });

  it("accounts, sessions and class authorisation", async () => {
    const t = await A.createUser({ name: "PG Teacher", email: `pgt.${Date.now()}@example.test`, password: "teach1234", role: "teacher" });
    const s = await A.createUser({ name: "PG Student", email: `pgs.${Date.now()}@example.test`, password: "learn1234", role: "student" });
    const c = await A.createClass(t, "PG class", "school");
    await A.joinClass(s, c.join_code);
    expect(await A.teacherCanSee(t.id, s.id)).toBe(true);
    const token = await A.createSession(s.id, "pg");
    expect((await A.sessionUser(token))?.id).toBe(s.id);
    await expect(A.createUser({ name: "Dup", email: s.email!.toUpperCase(), password: "learn1234", role: "student" })).rejects.toMatchObject({ status: 409 });
  });
});
