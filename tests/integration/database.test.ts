// Accounts, sessions, classes, rate limiting and migrations against real Postgres semantics (PGlite in process).
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.stubEnv("MEMORY_MODE", "local-test");
vi.stubEnv("LOCAL_TEST_LEARN_DELAY_MS", "0");
vi.stubEnv("DATABASE_URL", "");

type A = typeof import("@/lib/db/accounts");
let A: A, C: typeof import("@/lib/db/client"), Mig: typeof import("@/lib/db/migrations");
beforeAll(async () => {
  C = await import("@/lib/db/client");
  A = await import("@/lib/db/accounts");
  Mig = await import("@/lib/db/migrations");
});
afterAll(async () => C.resetDb());

const email = (n: string) => `${n}.${Math.random().toString(36).slice(2, 8)}@example.test`;

describe("migrations", () => {
  it("apply once and are idempotent on re-run", async () => {
    const d = await C.db();
    await Mig.migrate(d);
    await Mig.migrate(d);
    const v = await d.query<{ n: number }>("select count(*)::int as n from schema_migrations");
    expect(v.rows[0].n).toBe(Mig.MIGRATIONS.length);
  });
  it("seed the synthetic demo directory with two classes", async () => {
    const classes = await A.teacherClasses("t01");
    expect(classes.map((c) => c.join_code).sort()).toEqual(["RT7AFR", "RTBTCH"]);
    expect((await A.classMembers("t01", "c_demo_7a")).members).toHaveLength(8);
  });
});

describe("passwords", () => {
  it("hash with a per-password salt and verify in constant time", async () => {
    const h1 = await A.hashPassword("correct horse 9"), h2 = await A.hashPassword("correct horse 9");
    expect(h1).not.toBe(h2);
    expect(h1.startsWith("scrypt$32768$8$1$")).toBe(true);
    expect(await A.verifyPassword("correct horse 9", h1)).toBe(true);
    expect(await A.verifyPassword("correct horse 8", h1)).toBe(false);
    expect(await A.verifyPassword("x", "garbage")).toBe(false);
  });
});

describe("accounts and sessions", () => {
  it("signs up, rejects duplicate emails case-insensitively, and logs in", async () => {
    const e = email("asha");
    const u = await A.createUser({ name: "Asha  Real", email: e, password: "secret123", role: "student" });
    expect(u.id).toMatch(/^u[0-9a-f]{20}$/);
    expect(u.name).toBe("Asha Real");
    expect(u.initials).toBe("AR");
    await expect(A.createUser({ name: "Dup", email: e.toUpperCase(), password: "secret123", role: "student" })).rejects.toMatchObject({ status: 409 });
    expect((await A.login(` ${e.toUpperCase()} `, "secret123")).id).toBe(u.id);
    await expect(A.login(e, "wrong-pass1")).rejects.toMatchObject({ status: 401 });
    await expect(A.login(email("nobody"), "secret123")).rejects.toMatchObject({ status: 401 });
  });

  it("stores only token hashes; sessions resolve, end, and expire", async () => {
    const u = await A.createUser({ name: "Sess Ion", email: email("sess"), password: "secret123", role: "student" });
    const token = await A.createSession(u.id, "vitest");
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const d = await C.db();
    const stored = await d.query<{ token_hash: string }>("select token_hash from sessions where user_id = $1", [u.id]);
    expect(stored.rows[0].token_hash).not.toBe(token);
    expect((await A.sessionUser(token))?.id).toBe(u.id);
    expect(await A.sessionUser("not-a-token")).toBeNull();
    await d.query("update sessions set expires_at = now() - interval '1 second' where user_id = $1", [u.id]);
    expect(await A.sessionUser(token)).toBeNull();
    const t2 = await A.createSession(u.id, null);
    await A.endSession(t2);
    expect(await A.sessionUser(t2)).toBeNull();
  });

  it("changing the password invalidates the old one; deleting cascades sessions and memberships", async () => {
    const e = email("pw");
    const u = await A.createUser({ name: "Pass Word", email: e, password: "first1234", role: "student" });
    await expect(A.changePassword(u.id, "wrong", "second123")).rejects.toMatchObject({ status: 401 });
    await A.changePassword(u.id, "first1234", "second123");
    await expect(A.login(e, "first1234")).rejects.toMatchObject({ status: 401 });
    await A.login(e, "second123");
    const token = await A.createSession(u.id, null);
    await A.joinClass(u, "RT7AFR");
    await A.deleteUser(u.id);
    expect(await A.sessionUser(token)).toBeNull();
    expect(await A.teacherCanSee("t01", u.id)).toBe(false);
  });
});

describe("classes", () => {
  it("join codes are uniform over an unambiguous alphabet", () => {
    const codes = Array.from({ length: 2000 }, () => A.joinCode());
    for (const c of codes) expect(c).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(new Set(codes).size).toBeGreaterThan(1990);
    expect(A.normaliseCode(" rt-7afr ")).toBe("RT7AFR");
  });

  it("teachers see only their own classes' students", async () => {
    const t1 = await A.createUser({ name: "Teacher One", email: email("t1"), password: "teach1234", role: "teacher" });
    const t2 = await A.createUser({ name: "Teacher Two", email: email("t2"), password: "teach1234", role: "teacher" });
    const s = await A.createUser({ name: "Stu Dent", email: email("s"), password: "learn1234", role: "student" });
    const c = await A.createClass(t1, "Class 8B", "school");
    await expect(A.createClass(s, "Nope", "school")).rejects.toMatchObject({ status: 403 });
    await expect(A.joinClass(s, "ZZZZZZ")).rejects.toMatchObject({ status: 404 });
    await expect(A.joinClass(t2, c.join_code)).rejects.toMatchObject({ status: 403 });
    await A.joinClass(s, c.join_code.toLowerCase());
    await A.joinClass(s, c.join_code); // idempotent
    expect((await A.classMembers(t1.id, c.id)).members.map((m) => m.id)).toEqual([s.id]);
    await expect(A.classMembers(t2.id, c.id)).rejects.toMatchObject({ status: 404 });
    expect(await A.teacherCanSee(t1.id, s.id)).toBe(true);
    expect(await A.teacherCanSee(t2.id, s.id)).toBe(false);
    await expect(A.removeMember(t2.id, c.id, s.id)).rejects.toMatchObject({ status: 404 });
    await A.removeMember(t1.id, c.id, s.id);
    expect(await A.teacherCanSee(t1.id, s.id)).toBe(false);
    expect((await A.studentClasses(s.id))).toEqual([]);
  });
});

describe("rate limiting (sliding window)", () => {
  it("allows exactly the limit within a window, then blocks with a retry time", async () => {
    const key = `test:${Math.random()}`;
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await A.rateLimit(key, 5, 60_000));
    expect(results.slice(0, 5).every((r) => r.ok)).toBe(true);
    expect(results[5].ok).toBe(false);
    expect(results[5].retryAfter).toBeGreaterThan(0);
  });
  it("weights the previous window by how much of it still overlaps", async () => {
    const key = `test:${Math.random()}`, w = 60_000;
    const win = Math.floor(Date.now() / w) * w;
    const d = await C.db();
    await d.query("insert into rate_limits (key, window_start, count) values ($1, $2, 10)", [key, win - w]);
    const elapsed = (Date.now() - win) / w;
    const r = await A.rateLimit(key, 10, w);
    // estimate = 10 × (1 − elapsed) + 1, blocked unless most of the window has passed
    expect(r.ok).toBe(10 * (1 - elapsed) + 1 <= 10);
  });
  it("counts concurrent requests atomically", async () => {
    const key = `test:${Math.random()}`;
    const rs = await Promise.all(Array.from({ length: 20 }, () => A.rateLimit(key, 12, 60_000)));
    expect(rs.filter((r) => r.ok).length).toBe(12);
  });
});
