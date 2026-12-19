// Background worker (a second Railway service from the same image: start command `npm run worker`).
// Polls the Postgres job queue; several workers can run at once because claims use FOR UPDATE SKIP LOCKED.
import { runBatch } from "../lib/services/jobs";
import { resetDb } from "../lib/db/client";

let stopping = false;
for (const sig of ["SIGTERM", "SIGINT"] as const) process.on(sig, () => { stopping = true; });

const IDLE_MS = Number(process.env.WORKER_IDLE_MS ?? 5000);

async function main() {
console.log(JSON.stringify({ level: "info", msg: "worker.start", idleMs: IDLE_MS }));
while (!stopping) {
  try {
    const done = await runBatch(50, 20_000);
    for (const r of done) console.log(JSON.stringify({ level: r.ok ? "info" : "warn", msg: "job", ...r }));
    if (!done.length) await new Promise((r) => setTimeout(r, IDLE_MS));
  } catch (e) {
    console.error(JSON.stringify({ level: "error", msg: "worker.loop", error: (e as Error).message }));
    await new Promise((r) => setTimeout(r, IDLE_MS * 2));
  }
}
console.log(JSON.stringify({ level: "info", msg: "worker.stop" }));
setTimeout(() => process.exit(0), 5000).unref(); // never let a slow pool close block a redeploy
await resetDb();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
