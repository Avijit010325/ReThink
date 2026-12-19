// Job queue, assignments, consent and data-access transparency on real Postgres semantics (PGlite in process).
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.stubEnv("MEMORY_MODE", "local-test");
vi.stubEnv("LOCAL_TEST_LEARN_DELAY_MS", "0");
vi.stubEnv("SESSION_SECRET", "integration-test-secret-123456");
vi.stubEnv("DATABASE_URL", "");

let F: typeof import("@/lib/db/features"), A: typeof import("@/lib/db/accounts"), C: typeof import("@/lib/db/client");
let J: typeof import("@/lib/services/jobs"), H: typeof import("@/lib/services/home");
beforeAll(async () => {
  C = await import("@/lib/db/client");
  A = await import("@/lib/db/accounts");
  F = await import("@/lib/db/features");
  J = await import("@/lib/services/jobs");
  H = await import("@/lib/services/home");
});
afterAll(async () => C.resetDb());

describe("job queue", () => {
  it("dedupes pending jobs by key and never hands the same job to two claimers", async () => {
    await F.enqueue("cleanup", {}, { dedupeKey: "t:dedupe" });
    await F.enqueue("cleanup", {}, { dedupeKey: "t:dedupe" });
    const d = await C.db();
    expect((await d.query<{ n: number }>("select count(*)::int as n from jobs where dedupe_key = 't:dedupe' and done_at is null")).rows[0].n).toBe(1);
    const claims = await Promise.all([F.claimJob(), F.claimJob(), F.claimJob()]);
    const ids = claims.filter(Boolean).map((j) => j!.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) await F.finishJob(id);
  });

  it("failed jobs retry later with capped exponential backoff and full jitter", async () => {
    expect(F.backoffS(0, () => 1)).toBe(5);
    expect(F.backoffS(3, () => 1)).toBe(40);
    expect(F.backoffS(20, () => 1)).toBe(3600);
    expect(F.backoffS(3, () => 0)).toBe(0);
    await F.enqueue("no_such_kind", {});
    const r = await J.runBatch(5, 5000);
    const bad = r.find((x) => x.kind === "no_such_kind")!;
    expect(bad.ok).toBe(false);
    const d = await C.db();
    const row = (await d.query<{ attempts: number; done: boolean; last_error: string }>("select attempts, done_at is not null as done, last_error from jobs where id = $1", [bad.id])).rows[0];
    expect(row).toMatchObject({ attempts: 1, done: false });
    expect(row.last_error).toMatch(/unknown job kind/);
  });

  it("cleanup removes expired sessions", async () => {
    const d = await C.db();
    await d.query("insert into sessions (token_hash, user_id, expires_at) values ('expired-x', 's01', now() - interval '1 day')");
    const r = await F.cleanup();
    expect(r.sessions).toBeGreaterThanOrEqual(1);
  });
});

describe("assignments", () => {
  it("only the class owner can assign; members see it on Home with completion judged from evidence", async () => {
    const other = await A.createUser({ name: "Other Teacher", email: `o.${Date.now()}@example.test`, password: "teach1234", role: "teacher" });
    await expect(F.createAssignment(other.id, { classId: "c_demo_7a", concept: "fractions_add", misconception: "M01", note: "", dueDays: 3 })).rejects.toMatchObject({ status: 404 });
    const id = await F.createAssignment("t01", { classId: "c_demo_7a", concept: "fractions_add", misconception: "M01", note: "Bars first", dueDays: 3 });
    const home = await H.homeView({ id: "s01", name: "Debu Mondal", initials: "DM", role: "student" });
    const a = home.assignments.find((x) => x.id === id)!;
    expect(a).toMatchObject({ teacher: "Ms. Sen", note: "Bars first", done: false, progress: "not_started" });
    expect((await F.studentAssignments("s11")).some((x) => x.id === id)).toBe(false); // not in that class
    await F.deleteAssignment("t01", id);
  });
});

describe("consent and transparency", () => {
  it("interests are shared only after an explicit yes", async () => {
    expect((await F.sharingInterests(["s02", "s03"])).size).toBe(0);
    await F.setConsent("s02", true);
    expect([...(await F.sharingInterests(["s02", "s03"]))]).toEqual(["s02"]);
    await F.setConsent("s02", false);
    expect((await F.sharingInterests(["s02"])).size).toBe(0);
  });
  it("a student can see which teacher read their data", async () => {
    await A.audit("t01", "teacher.view_class", { classId: "c_demo_7a", students: ["s03", "s04"] });
    const v = await F.viewersOf("s03");
    expect(v[0]).toMatchObject({ name: "Ms. Sen", action: "teacher.view_class" });
    expect(await F.viewersOf("s99")).toHaveLength(0);
  });
});
