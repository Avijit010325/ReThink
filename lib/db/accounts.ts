// Accounts, sessions, classes, rate limits and the audit log. All SQL is parameterised.
import "server-only";
import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { ALL_STUDENTS, CLASS, COHORT, TEACHER, type Person } from "../roster";
import { db, type Queryable } from "./client";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer>;

export class AccountError extends Error {
  constructor(message: string, public readonly status: 400 | 401 | 403 | 404 | 409) {
    super(message);
  }
}

// ---------- passwords (scrypt, per-password salt, parameters stored with the hash) ----------

const SCRYPT = { N: 1 << 15, r: 8, p: 1, len: 64 };
const MAXMEM = 128 * SCRYPT.N * SCRYPT.r * 2;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize("NFKC"), salt, SCRYPT.len, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: MAXMEM });
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, n, r, p, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const N = Number(n), R = Number(r), P = Number(p);
  const key = await scrypt(password.normalize("NFKC"), Buffer.from(salt, "base64url"), expected.length, { N, r: R, p: P, maxmem: 128 * N * R * 2 });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

// A fixed hash to compare against when the email is unknown, so response time does not reveal which emails exist.
let dummyHash: Promise<string> | null = null;
const dummy = () => (dummyHash ??= hashPassword("not-a-real-password"));

// ---------- users ----------

type UserRow = { id: string; email: string | null; name: string; initials: string; role: "student" | "teacher"; password_hash: string | null; is_demo: boolean };
const toPerson = (u: UserRow): Person => ({ id: u.id, name: u.name, role: u.role, initials: u.initials, isDemo: u.is_demo, email: u.email });

export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : parts[0]?.[1] ?? "")).toUpperCase() || "?";
}

export const normaliseEmail = (e: string) => e.trim().toLowerCase();

/** Geniffy space names allow letters, digits and underscores; ids are "u" + 20 hex characters. */
export const newUserId = () => `u${randomBytes(10).toString("hex")}`;

export async function createUser(input: { name: string; email: string; password: string; role: "student" | "teacher" }): Promise<Person> {
  const d = await db();
  const id = newUserId();
  const name = input.name.trim().replace(/\s+/g, " ");
  const hash = await hashPassword(input.password);
  try {
    const r = await d.query<UserRow>(
      "insert into users (id, email, name, initials, role, password_hash) values ($1, $2, $3, $4, $5, $6) returning *",
      [id, normaliseEmail(input.email), name, initialsOf(name), input.role, hash],
    );
    return toPerson(r.rows[0]);
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new AccountError("An account with this email already exists. Sign in instead.", 409);
    throw e;
  }
}

export async function login(email: string, password: string): Promise<Person> {
  const d = await db();
  const u = (await d.query<UserRow>("select * from users where lower(email) = $1", [normaliseEmail(email)])).rows[0];
  const ok = u?.password_hash ? await verifyPassword(password, u.password_hash) : (await verifyPassword(password, await dummy()), false);
  if (!u || !ok) throw new AccountError("Email or password is incorrect.", 401);
  return toPerson(u);
}

export async function getUser(id: string): Promise<Person | null> {
  const r = await (await db()).query<UserRow>("select * from users where id = $1", [id]);
  return r.rows[0] ? toPerson(r.rows[0]) : null;
}

export async function changePassword(userId: string, current: string, next: string) {
  const d = await db();
  const u = (await d.query<UserRow>("select * from users where id = $1", [userId])).rows[0];
  if (!u?.password_hash || !(await verifyPassword(current, u.password_hash))) throw new AccountError("Current password is incorrect.", 401);
  await d.query("update users set password_hash = $2 where id = $1", [userId, await hashPassword(next)]);
}

export async function deleteUser(userId: string) {
  await (await db()).query("delete from users where id = $1 and is_demo = false", [userId]);
}

// ---------- sessions (random 256-bit tokens; only their SHA-256 is stored) ----------

export const SESSION_TTL_S = 60 * 60 * 24 * 7;
const sha256 = (s: string) => createHash("sha256").update(s).digest("base64url");

export async function createSession(userId: string, userAgent: string | null): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const d = await db();
  await d.query("insert into sessions (token_hash, user_id, expires_at, user_agent) values ($1, $2, now() + make_interval(secs => $3), $4)", [sha256(token), userId, SESSION_TTL_S, userAgent?.slice(0, 200) ?? null]);
  // Opportunistic cleanup keeps the table small without a cron job.
  if (randomInt(50) === 0) await d.query("delete from sessions where expires_at < now()");
  return token;
}

export async function sessionUser(token: string): Promise<Person | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const d = await db();
  const r = await d.query<UserRow & { expires_at: Date; last_seen_at: Date }>(
    "select u.*, s.expires_at, s.last_seen_at from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()",
    [sha256(token)],
  );
  const row = r.rows[0];
  if (!row) return null;
  // Sliding expiry, written at most every 10 minutes per session.
  if (Date.now() - new Date(row.last_seen_at).getTime() > 10 * 60_000) {
    void d.query("update sessions set last_seen_at = now(), expires_at = now() + make_interval(secs => $2) where token_hash = $1", [sha256(token), SESSION_TTL_S]).catch(() => undefined);
  }
  return toPerson(row);
}

export async function endSession(token: string) {
  await (await db()).query("delete from sessions where token_hash = $1", [sha256(token)]);
}

export async function endAllSessions(userId: string) {
  await (await db()).query("delete from sessions where user_id = $1", [userId]);
}

// ---------- classes ----------

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I/L
/** Uniform 6-character join code (crypto.randomInt avoids modulo bias). 32^6 ≈ 1.07 billion codes. */
export const joinCode = () => Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
export const normaliseCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");

export type ClassRow = { id: string; teacher_id: string; name: string; kind: "school" | "placement"; join_code: string; created_at: Date; members?: number };

export async function createClass(teacher: Person, name: string, kind: "school" | "placement"): Promise<ClassRow> {
  if (teacher.role !== "teacher") throw new AccountError("Only teachers can create classes.", 403);
  const d = await db();
  for (let i = 0; i < 5; i++) {
    try {
      const r = await d.query<ClassRow>("insert into classes (id, teacher_id, name, kind, join_code) values ($1, $2, $3, $4, $5) returning *", [`c${randomBytes(8).toString("hex")}`, teacher.id, name.trim(), kind, joinCode()]);
      return r.rows[0];
    } catch (e) {
      if ((e as { code?: string }).code !== "23505") throw e; // join code collision: draw again
    }
  }
  throw new Error("Could not allocate a join code.");
}

export async function teacherClasses(teacherId: string): Promise<ClassRow[]> {
  const r = await (await db()).query<ClassRow>(
    "select c.*, (select count(*)::int from class_members m where m.class_id = c.id) as members from classes c where c.teacher_id = $1 order by c.created_at",
    [teacherId],
  );
  return r.rows;
}

/** Members of a class, only if `teacherId` owns it. */
export async function classMembers(teacherId: string, classId: string): Promise<{ cls: ClassRow; members: Person[] }> {
  const d = await db();
  const cls = (await d.query<ClassRow>("select * from classes where id = $1 and teacher_id = $2", [classId, teacherId])).rows[0];
  if (!cls) throw new AccountError("Class not found.", 404);
  const m = await d.query<UserRow>("select u.* from class_members cm join users u on u.id = cm.user_id where cm.class_id = $1 order by u.name", [classId]);
  return { cls, members: m.rows.map(toPerson) };
}

export async function joinClass(student: Person, code: string): Promise<ClassRow> {
  if (student.role !== "student") throw new AccountError("Only students can join a class.", 403);
  const d = await db();
  const cls = (await d.query<ClassRow>("select * from classes where join_code = $1", [normaliseCode(code)])).rows[0];
  if (!cls) throw new AccountError("No class has that code. Check it with your teacher.", 404);
  await d.query("insert into class_members (class_id, user_id) values ($1, $2) on conflict do nothing", [cls.id, student.id]);
  return cls;
}

export async function studentClasses(studentId: string) {
  const r = await (await db()).query<ClassRow & { teacher_name: string }>(
    "select c.*, u.name as teacher_name from class_members m join classes c on c.id = m.class_id join users u on u.id = c.teacher_id where m.user_id = $1 order by m.joined_at",
    [studentId],
  );
  return r.rows.map((c) => ({ id: c.id, name: c.name, kind: c.kind, teacher: c.teacher_name }));
}

export async function leaveClass(studentId: string, classId: string) {
  await (await db()).query("delete from class_members where class_id = $1 and user_id = $2", [classId, studentId]);
}

export async function removeMember(teacherId: string, classId: string, studentId: string) {
  const r = await (await db()).query("delete from class_members m using classes c where m.class_id = c.id and c.id = $1 and c.teacher_id = $2 and m.user_id = $3", [classId, teacherId, studentId]);
  if (!r.rowCount) throw new AccountError("That student is not in your class.", 404);
}

export async function deleteClass(teacherId: string, classId: string) {
  const r = await (await db()).query("delete from classes where id = $1 and teacher_id = $2", [classId, teacherId]);
  if (!r.rowCount) throw new AccountError("Class not found.", 404);
}

/** True when the student is in at least one class owned by the teacher. */
export async function teacherCanSee(teacherId: string, studentId: string) {
  const r = await (await db()).query("select 1 from class_members m join classes c on c.id = m.class_id where c.teacher_id = $1 and m.user_id = $2 limit 1", [teacherId, studentId]);
  return r.rows.length > 0;
}

// ---------- rate limiting: sliding-window counter shared by every instance ----------

/**
 * Two fixed windows (current and previous) approximate a true sliding window:
 *   estimate = previous × (1 − elapsed / window) + current
 * One atomic upsert per request; old windows are pruned opportunistically.
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<{ ok: boolean; retryAfter: number }> {
  const d = await db();
  const now = Date.now();
  const win = Math.floor(now / windowMs) * windowMs;
  const r = await d.query<{ current: number; previous: number | null }>(
    `insert into rate_limits (key, window_start, count) values ($1, $2, 1)
       on conflict (key, window_start) do update set count = rate_limits.count + 1
     returning count as current, (select count from rate_limits where key = $1 and window_start = $3) as previous`,
    [key, win, win - windowMs],
  );
  if (randomInt(200) === 0) void d.query("delete from rate_limits where window_start < $1", [win - windowMs]).catch(() => undefined);
  const elapsed = (now - win) / windowMs;
  const estimate = Number(r.rows[0].previous ?? 0) * (1 - elapsed) + Number(r.rows[0].current);
  return estimate > limit ? { ok: false, retryAfter: Math.max(1, Math.ceil((win + windowMs - now) / 1000)) } : { ok: true, retryAfter: 0 };
}

// ---------- audit log ----------

export async function audit(userId: string | null, action: string, detail: Record<string, unknown> = {}, ip: string | null = null, q?: Queryable) {
  await (q ?? (await db())).query("insert into audit_log (user_id, action, detail, ip) values ($1, $2, $3, $4)", [userId, action, JSON.stringify(detail), ip]);
}

export async function recentAudit(userId: string, limit = 20) {
  const r = await (await db()).query<{ action: string; detail: unknown; at: Date }>("select action, detail, at from audit_log where user_id = $1 order by at desc limit $2", [userId, limit]);
  return r.rows;
}

// ---------- synthetic demo directory ----------

export const DEMO_CLASSES = [
  { id: "c_demo_7a", name: "Class 7A · Fractions", kind: "school" as const, code: "RT7AFR", members: CLASS.map((p) => p.id) },
  { id: "c_demo_btech", name: "B.Tech 2027 · Placement cohort", kind: "placement" as const, code: "RTBTCH", members: COHORT.map((p) => p.id) },
];

/** Inserts the synthetic demo people and their two classes. Idempotent; skipped when DEMO_ACCOUNTS=off. */
export async function ensureDemoDirectory(q: Queryable) {
  if (process.env.DEMO_ACCOUNTS === "off") return;
  for (const p of [...ALL_STUDENTS, TEACHER]) {
    await q.query("insert into users (id, name, initials, role, is_demo) values ($1, $2, $3, $4, true) on conflict (id) do nothing", [p.id, p.name, p.initials, p.role]);
  }
  for (const c of DEMO_CLASSES) {
    await q.query("insert into classes (id, teacher_id, name, kind, join_code) values ($1, $2, $3, $4, $5) on conflict (id) do nothing", [c.id, TEACHER.id, c.name, c.kind, c.code]);
    for (const m of c.members) await q.query("insert into class_members (class_id, user_id) values ($1, $2) on conflict do nothing", [c.id, m]);
  }
}
