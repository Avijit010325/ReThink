import "server-only";
import { timingSafeEqual } from "node:crypto";
import { route } from "@/lib/http";
import { runBatch } from "@/lib/services/jobs";

/**
 * Runs one batch of background jobs. For a Railway cron service (or any scheduler) when you'd rather not run the
 * worker service: `curl -X POST -H "authorization: Bearer $CRON_SECRET" https://<app>/api/jobs/run`.
 */
export const POST = route({ name: "jobs.run", auth: "none", rate: { limit: 30, windowMs: 60_000 } }, async ({ req }) => {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const ok = !!secret && secret.length >= 16 && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  if (!ok) return Response.json({ error: secret ? "Not allowed." : "CRON_SECRET is not set on the server." }, { status: secret ? 401 : 503 });
  return { ran: await runBatch(20, 25_000) };
});
