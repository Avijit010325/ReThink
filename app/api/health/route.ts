import "server-only";
import { geminiConfigured } from "@/lib/env";
import { route } from "@/lib/http";
import { teacherDemoStatus } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { queueStats } from "@/lib/db/features";
import { log } from "@/lib/log";
import { memoryHealth } from "@/lib/memory";

async function dbHealth() {
  const t = Date.now();
  try {
    const d = await db();
    const v = await d.query<{ version: number }>("select max(version)::int as version from schema_migrations");
    return { ok: true, driver: d.kind, schemaVersion: v.rows[0]?.version ?? 0, ms: Date.now() - t, jobs: await queueStats() };
  } catch (e) {
    log("error", "health.db_failed", { error: e instanceof Error ? e.message : String(e) });
    return { ok: false, error: "Database unavailable." };
  }
}

/** Liveness and configuration, with no secrets. 503 when memory or the database is unavailable. */
export const GET = route({ name: "health", auth: "none", rate: { limit: 120, windowMs: 60_000 } }, async () => {
  const [memory, database] = await Promise.all([memoryHealth(), dbHealth()]);
  const ok = memory.ok && database.ok;
  const body = {
    status: ok ? "ok" : "degraded",
    memory,
    database,
    gemini: geminiConfigured() ? "configured" : "not configured (deterministic explanations)",
    teacherLogin: teacherDemoStatus(),
    time: new Date().toISOString(),
  };
  return Response.json(body, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
});
