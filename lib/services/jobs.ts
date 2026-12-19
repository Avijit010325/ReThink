// Background jobs. Run by the worker service (scripts/worker.ts) or one batch at a time via POST /api/jobs/run.
import "server-only";
import { claimJob, cleanup, enqueue, failJob, finishJob, type Job } from "../db/features";
import { log } from "../log";
import { loadLearner, reconcileCorrections, type MemoryLog } from "./learner";

/** Called after a mastery whose Geniffy correction is still pending (Geniffy learns asynchronously). */
export async function scheduleReconcile(studentId: string, delayS = 30) {
  try {
    await enqueue("reconcile", { studentId }, { delayS, dedupeKey: `reconcile:${studentId}` });
  } catch (e) {
    // The correction is also retried whenever the student next opens a session, so this never blocks an answer.
    log("warn", "jobs.enqueue_failed", { kind: "reconcile", error: (e as Error).message });
  }
}

async function run(job: Job): Promise<string> {
  switch (job.kind) {
    case "reconcile": {
      const subject = { kind: "student" as const, id: String(job.payload.studentId) };
      const memLog: MemoryLog = [];
      const { state } = await loadLearner(subject, memLog);
      const pending = await reconcileCorrections(subject, state, memLog);
      // Not learned yet: throw so the queue retries with backoff instead of marking it done.
      if (pending.length) throw new Error(`still pending: ${pending.join(",")}`);
      return `reconciled ${subject.id}`;
    }
    case "cleanup": {
      const r = await cleanup();
      await enqueue("cleanup", {}, { delayS: 3600, dedupeKey: "cleanup" }); // reschedule hourly
      return `cleanup ${JSON.stringify(r)}`;
    }
    default:
      throw new Error(`unknown job kind ${job.kind}`);
  }
}

/** Runs ready jobs until none are left, `max` have run, or the deadline passes. */
export async function runBatch(max = 20, deadlineMs = 25_000) {
  const until = Date.now() + deadlineMs;
  const results: { id: number; kind: string; ok: boolean; detail: string }[] = [];
  await enqueue("cleanup", {}, { dedupeKey: "cleanup", delayS: 60 });
  while (results.length < max && Date.now() < until) {
    const job = await claimJob();
    if (!job) break;
    try {
      const detail = await run(job);
      await finishJob(job.id);
      results.push({ id: job.id, kind: job.kind, ok: true, detail });
    } catch (e) {
      const msg = (e as Error).message;
      await failJob(job, msg);
      results.push({ id: job.id, kind: job.kind, ok: false, detail: msg });
      log(job.attempts >= job.max_attempts ? "error" : "warn", "jobs.failed", { id: job.id, kind: job.kind, attempt: job.attempts, error: msg });
    }
  }
  return results;
}
