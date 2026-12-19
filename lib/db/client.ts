// The only module that opens database connections.
//  - DATABASE_URL set (Railway Postgres)      → node-postgres pool
//  - MEMORY_MODE=local-test without a URL     → PGlite (real Postgres compiled to WASM, in process)
//  - otherwise                                → a clear configuration error (no silent fallback)
// The first query on a process runs pending migrations under a transaction-scoped advisory lock, so several
// replicas starting together apply each migration exactly once.
import "server-only";
import type { PGlite } from "@electric-sql/pglite";
import type { Pool, PoolClient } from "pg";
import { ConfigError } from "../env";
import { migrate } from "./migrations";

export type Row = Record<string, unknown>;
export interface Queryable {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<{ rows: T[]; rowCount: number }>;
}
export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  kind: "postgres" | "pglite";
  close(): Promise<void>;
}

export class DbError extends Error {
  readonly status = 503;
}

type G = { __rethinkDb?: Promise<Db> };
const g = globalThis as unknown as G;

function sslFor(url: string) {
  const mode = process.env.DATABASE_SSL?.toLowerCase();
  if (mode === "disable" || /\.railway\.internal[:/]/.test(url) || /@(localhost|127\.0\.0\.1)[:/]/.test(url)) return undefined;
  // Railway's public TCP proxy presents a certificate that is not signed by a public CA.
  if (mode === "no-verify" || /proxy\.rlwy\.net|railway\.app/.test(url)) return { rejectUnauthorized: false };
  if (mode === "require") return { rejectUnauthorized: true };
  return undefined;
}

/** A dropped connection (server restart, idle timeout, network blip) as opposed to an SQL error. */
function isConnectionError(e: unknown) {
  const err = e as { code?: string; message?: string };
  if (err.code && ["57P01", "57P02", "57P03", "08000", "08003", "08006", "ECONNRESET", "EPIPE"].includes(err.code)) return true;
  return !err.code && /terminated|ECONNRESET|Connection ended|not queryable|closed/i.test(err.message ?? "");
}

async function openPostgres(url: string): Promise<Db> {
  const { Pool } = await import("pg");
  const pool: Pool = new Pool({ connectionString: url, ssl: sslFor(url), max: Number(process.env.DATABASE_POOL_MAX ?? 10), idleTimeoutMillis: 30_000, connectionTimeoutMillis: 8_000 });
  pool.on("error", () => undefined); // idle-client errors are surfaced on the next query instead of crashing the process
  const run = async <T extends Row>(c: Pool | PoolClient, sql: string, params: unknown[]) => {
    const r = await c.query(sql, params);
    return { rows: r.rows as T[], rowCount: r.rowCount ?? 0 };
  };
  return {
    kind: "postgres",
    // Reads are retried once on a dropped connection; writes are not, so nothing is ever applied twice.
    query: async <T extends Row>(sql: string, params: unknown[] = []) => {
      try {
        return await run<T>(pool, sql, params);
      } catch (e) {
        if (isConnectionError(e) && /^\s*select\b/i.test(sql)) return run<T>(pool, sql, params);
        throw e;
      }
    },
    async tx(fn) {
      let client = await pool.connect();
      try {
        await client.query("BEGIN");
      } catch (e) {
        // Nothing has run yet, so a dead pooled connection can be replaced safely.
        client.release(true);
        if (!isConnectionError(e)) throw e;
        client = await pool.connect();
        await client.query("BEGIN");
      }
      try {
        const out = await fn({ query: (sql, params = []) => run(client, sql, params) });
        await client.query("COMMIT");
        client.release();
        return out;
      } catch (e) {
        const broken = isConnectionError(e);
        await client.query("ROLLBACK").catch(() => undefined);
        client.release(broken ? true : undefined);
        throw e;
      }
    },
    close: () => pool.end(),
  };
}

async function openPglite(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db: PGlite = new PGlite(process.env.PGLITE_DIR || undefined);
  await db.waitReady;
  const wrap = (c: Pick<PGlite, "query">): Queryable => ({
    query: async <T extends Row>(sql: string, params: unknown[] = []) => {
      const r = await c.query<T>(sql, params);
      return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
    },
  });
  return { kind: "pglite", ...wrap(db), tx: (fn) => db.transaction((t) => fn(wrap(t))), close: () => db.close() };
}

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL?.trim();
  const isProd = process.env.VERCEL_ENV === "production" || process.env.RAILWAY_ENVIRONMENT_NAME === "production";
  const allowLocalDb = (process.env.MEMORY_MODE === "local-test" || process.env.USE_LOCAL_DB === "on") && !isProd && process.env.NEXT_PHASE !== "phase-production-build";
  let db: Db;
  if (url) db = await openPostgres(url);
  else if (allowLocalDb) db = await openPglite();
  else throw new ConfigError("DATABASE_URL is not set. Add a Postgres database (on Railway: + New → Database → PostgreSQL) and reference DATABASE_URL.");
  await migrate(db);
  const { ensureDemoDirectory } = await import("./accounts");
  await db.tx((q) => ensureDemoDirectory(q));
  return db;
}

export function db(): Promise<Db> {
  if (!g.__rethinkDb) {
    g.__rethinkDb = open().catch((e) => {
      g.__rethinkDb = undefined; // retry on the next request instead of caching the failure
      if (e instanceof ConfigError) throw e;
      throw new DbError(`Database unavailable: ${(e as Error).message}`);
    });
  }
  return g.__rethinkDb;
}

/** Tests only. */
export async function resetDb() {
  const cur = g.__rethinkDb;
  g.__rethinkDb = undefined;
  if (cur) await (await cur.catch(() => null))?.close();
}
