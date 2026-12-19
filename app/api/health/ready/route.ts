import "server-only";
import { db } from "@/lib/db/client";
import { log } from "@/lib/log";

/**
 * Readiness for the platform health check (Railway): the process is up and Postgres answers with migrations applied.
 * Geniffy is reported by /api/health; a memory outage should show as an error to users, not restart the service.
 */
export async function GET() {
  try {
    const d = await db();
    const v = await d.query<{ version: number }>("select max(version)::int as version from schema_migrations");
    return Response.json({ ok: true, database: d.kind, schemaVersion: v.rows[0]?.version ?? 0 }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    log("error", "health.ready_failed", { error: e instanceof Error ? e.message : String(e) });
    return Response.json({ ok: false, error: "Database unavailable." }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
