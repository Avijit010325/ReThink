// Database-backed features that sit beside Geniffy memory: teacher assignments, consent, data-access transparency
// and a durable job queue. Learning facts stay in Geniffy; these tables hold who-may-see-what and what-to-do-next.
import "server-only";
import { randomBytes } from "node:crypto";
import { AccountError } from "./accounts";
import { db, type Queryable } from "./client";

// ---------- assignments ----------

export type AssignmentRow = { id: string; class_id: string; class_name: string; teacher_name: string; concept: string; misconception: string | null; note: string; due_at: Date; created_at: Date };

export async function createAssignment(teacherId: string, input: { classId: string; concept: string; misconception: string | null; note: string; dueDays: number }) {
  const d = await db();
  const own = await d.query("select 1 from classes where id = $1 and teacher_id = $2", [input.classId, teacherId]);
  if (!own.rows.length) throw new AccountError("Class not found.", 404);
  const id = `a${randomBytes(8).toString("hex")}`;
  await d.query(
    "insert into assignments (id, class_id, teacher_id, concept, misconception, note, due_at) values ($1, $2, $3, $4, $5, $6, now() + make_interval(days => $7))",
    [id, input.classId, teacherId, input.concept, input.misconception, input.note, input.dueDays],
  );
  return id;
}

export async function deleteAssignment(teacherId: string, id: string) {
  const r = await (await db()).query("delete from assignments where id = $1 and teacher_id = $2", [id, teacherId]);
  if (!r.rowCount) throw new AccountError("Assignment not found.", 404);
}

const ASSIGNMENT_COLS = `a.id, a.class_id, c.name as class_name, u.name as teacher_name, a.concept, a.misconception, a.note, a.due_at, a.created_at`;

export async function studentAssignments(studentId: string): Promise<AssignmentRow[]> {
  const r = await (await db()).query<AssignmentRow>(
    `select ${ASSIGNMENT_COLS} from assignments a join classes c on c.id = a.class_id join users u on u.id = a.teacher_id
      join class_members m on m.class_id = a.class_id and m.user_id = $1
     where a.created_at > now() - interval '60 days' order by a.due_at asc limit 20`,
    [studentId],
  );
  return r.rows;
}

export async function classAssignments(teacherId: string, classId: string): Promise<AssignmentRow[]> {
  const r = await (await db()).query<AssignmentRow>(
    `select ${ASSIGNMENT_COLS} from assignments a join classes c on c.id = a.class_id join users u on u.id = a.teacher_id
     where a.class_id = $1 and a.teacher_id = $2 order by a.created_at desc limit 50`,
    [classId, teacherId],
  );
  return r.rows;
}

// ---------- consent ----------

export async function getConsent(userId: string) {
  const r = await (await db()).query<{ share_interests: boolean; updated_at: Date }>("select share_interests, updated_at from consents where user_id = $1", [userId]);
  return { shareInterests: r.rows[0]?.share_interests ?? false, updatedAt: r.rows[0]?.updated_at ?? null };
}

export async function setConsent(userId: string, shareInterests: boolean) {
  await (await db()).query(
    "insert into consents (user_id, share_interests) values ($1, $2) on conflict (user_id) do update set share_interests = excluded.share_interests, updated_at = now()",
    [userId, shareInterests],
  );
}

/** Ids (from `ids`) that explicitly chose to share their interests with their teachers. Default is no. */
export async function sharingInterests(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const r = await (await db()).query<{ user_id: string }>("select user_id from consents where share_interests and user_id = any($1::text[])", [ids]);
  return new Set(r.rows.map((x) => x.user_id));
}

// ---------- data-access transparency ----------

/** Who read this student's learning data, from the audit log entries teacher reads write. */
export async function viewersOf(studentId: string, limit = 20) {
  const r = await (await db()).query<{ name: string | null; action: string; at: Date }>(
    `select u.name, l.action, l.at from audit_log l left join users u on u.id = l.user_id
      where l.detail @> jsonb_build_object('students', jsonb_build_array($1::text)) order by l.at desc limit $2`,
    [studentId, limit],
  );
  return r.rows;
}

// ---------- job queue ----------
//
// At-least-once delivery. A worker claims one ready job with FOR UPDATE SKIP LOCKED (so several workers never take the
// same row), leases it for `leaseS` seconds, runs it, then marks it done. A crashed worker's lease simply expires.
// Failures retry with exponential backoff and full jitter: delay = random(0, min(cap, base · 2^attempt)).
// A dedupe key keeps at most one pending job per key (e.g. one reconcile per student).

export type Job = { id: number; kind: string; payload: Record<string, unknown>; attempts: number; max_attempts: number };

export async function enqueue(kind: string, payload: Record<string, unknown>, opts: { delayS?: number; dedupeKey?: string } = {}, q?: Queryable) {
  await (q ?? (await db())).query(
    `insert into jobs (kind, payload, run_at, dedupe_key) values ($1, $2, now() + make_interval(secs => $3), $4)
     on conflict (dedupe_key) where done_at is null and dedupe_key is not null do nothing`,
    [kind, JSON.stringify(payload), opts.delayS ?? 0, opts.dedupeKey ?? null],
  );
}

export async function claimJob(leaseS = 60): Promise<Job | null> {
  const r = await (await db()).query<Job>(
    `update jobs set locked_until = now() + make_interval(secs => $1), attempts = attempts + 1
      where id = (select id from jobs where done_at is null and run_at <= now() and attempts < max_attempts
                    and (locked_until is null or locked_until < now())
                  order by run_at for update skip locked limit 1)
     returning id, kind, payload, attempts, max_attempts`,
    [leaseS],
  );
  return r.rows[0] ? { ...r.rows[0], id: Number(r.rows[0].id) } : null;
}

export const backoffS = (attempt: number, rand = Math.random, base = 5, cap = 3600) => Math.round(rand() * Math.min(cap, base * 2 ** attempt));

export async function finishJob(id: number) {
  await (await db()).query("update jobs set done_at = now(), locked_until = null, last_error = null where id = $1", [id]);
}

export async function failJob(job: Job, error: string) {
  const delay = backoffS(job.attempts);
  await (await db()).query("update jobs set locked_until = null, last_error = $2, run_at = now() + make_interval(secs => $3) where id = $1", [job.id, error.slice(0, 500), delay]);
}

export async function queueStats() {
  const r = await (await db()).query<{ ready: string; scheduled: string; failed: string }>(
    `select count(*) filter (where done_at is null and run_at <= now() and attempts < max_attempts) as ready,
            count(*) filter (where done_at is null and run_at > now()) as scheduled,
            count(*) filter (where done_at is null and attempts >= max_attempts) as failed from jobs`,
  );
  const x = r.rows[0];
  return { ready: Number(x.ready), scheduled: Number(x.scheduled), failed: Number(x.failed) };
}

/** Housekeeping: expired sessions, old rate-limit windows, finished jobs older than a week. */
export async function cleanup() {
  const d = await db();
  const s = await d.query("delete from sessions where expires_at < now()");
  const r = await d.query("delete from rate_limits where window_start < $1", [Date.now() - 3_600_000]);
  const j = await d.query("delete from jobs where done_at < now() - interval '7 days'");
  return { sessions: s.rowCount, rateWindows: r.rowCount, jobs: j.rowCount };
}
