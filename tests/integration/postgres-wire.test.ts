// The production driver path (node-postgres Pool → Postgres wire protocol), exercised against a PGlite server on a
// local socket. This is the same code that runs on Railway with DATABASE_URL.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const PORT = 54000 + Math.floor(Math.random() * 1000);
let server: PGLiteSocketServer, pg: PGlite;
let C: typeof import("@/lib/db/client"), A: typeof import("@/lib/db/accounts");

beforeAll(async () => {
  pg = await PGlite.create();
  server = new PGLiteSocketServer({ db: pg, port: PORT, host: "127.0.0.1" });
  await server.start();
  vi.stubEnv("DATABASE_URL", `postgres://postgres:postgres@127.0.0.1:${PORT}/postgres`);
  vi.stubEnv("DATABASE_POOL_MAX", "1");
  vi.stubEnv("MEMORY_MODE", "live");
  vi.resetModules();
  C = await import("@/lib/db/client");
  A = await import("@/lib/db/accounts");
});
afterAll(async () => {
  await C.resetDb();
  await server.stop();
  await pg.close();
});

describe("node-postgres driver", () => {
  it("connects, migrates and seeds the demo directory", async () => {
    const d = await C.db();
    expect(d.kind).toBe("postgres");
    const v = await d.query<{ n: number }>("select count(*)::int as n from users where is_demo");
    expect(v.rows[0].n).toBe(15);
  });
  it("maps unique violations (SQLSTATE 23505) to a 409", async () => {
    const e = `wire.${Date.now()}@example.test`;
    await A.createUser({ name: "Wire One", email: e, password: "wire12345", role: "teacher" });
    await expect(A.createUser({ name: "Wire Two", email: e, password: "wire12345", role: "teacher" })).rejects.toMatchObject({ status: 409 });
    // pglite-socket (the test server) closes a connection after any SQL error, which real Postgres does not.
    // Give the pool a moment to notice; the driver's reconnect logic covers the rest.
    await new Promise((r) => setTimeout(r, 100));
    expect((await (await C.db()).query<{ x: number }>("select 1 as x")).rows[0].x).toBe(1);
  });
  it("rolls back a failed transaction", async () => {
    const d = await C.db();
    await expect(d.tx(async (q) => {
      await q.query("insert into audit_log (action) values ('tx-test')");
      throw new Error("boom");
    })).rejects.toThrow("boom");
    const r = await d.query<{ n: number }>("select count(*)::int as n from audit_log where action = 'tx-test'");
    expect(r.rows[0].n).toBe(0);
  });
  it("runs sessions and the rate limiter over the wire", async () => {
    const u = await A.createUser({ name: "Wire Three", email: `w3.${Date.now()}@example.test`, password: "wire12345", role: "student" });
    const t = await A.createSession(u.id, "wire");
    expect((await A.sessionUser(t))?.id).toBe(u.id);
    const key = `wire:${Math.random()}`;
    const rs = [];
    for (let i = 0; i < 4; i++) rs.push((await A.rateLimit(key, 3, 60_000)).ok);
    expect(rs).toEqual([true, true, true, false]);
  });
});
