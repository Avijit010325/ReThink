// Server-side sessions: a random 256-bit token in an httpOnly cookie; Postgres stores only its SHA-256.
// The user id always comes from here, never from a request body.
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { SESSION_TTL_S, sessionUser } from "./db/accounts";
import { env, memoryMode } from "./env";
import type { Person } from "./roster";

export const COOKIE = "rethink_session";

export class AuthError extends Error {
  constructor(message: string, public readonly status: 401 | 403 | 503) {
    super(message);
  }
}

export function cookieHeader(value: string, req: Request, clear = false): string {
  const secure = new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  return [
    `${COOKIE}=${clear ? "" : value}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${clear ? 0 : SESSION_TTL_S}`, ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export function sessionToken(req: Request): string | null {
  return (req.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || null;
}

export async function readSession(req: Request): Promise<Person | null> {
  const token = sessionToken(req);
  return token ? sessionUser(token) : null;
}

/** In local test mode only (refused in production), the demo teacher works out of the box with this password. */
export const LOCAL_TEST_TEACHER_PASSWORD = "teacher-demo";

/** Where the demo teacher password comes from: the server's TEACHER_DEMO_PASSWORD, the local-test default, or none. */
export function teacherDemoStatus(): "enabled" | "local-default" | "disabled" {
  if (env().TEACHER_DEMO_PASSWORD) return "enabled";
  try {
    if (memoryMode() === "local-test") return "local-default";
  } catch {
    /* production with local-test requested: treat as disabled */
  }
  return "disabled";
}

/** The synthetic demo teacher's password, compared in constant time. */
export function checkTeacherPassword(given: string): boolean {
  const status = teacherDemoStatus();
  if (status === "disabled") throw new AuthError("Demo teacher sign-in is off on this server: set TEACHER_DEMO_PASSWORD in the server's environment.", 503);
  const expected = status === "enabled" ? env().TEACHER_DEMO_PASSWORD! : LOCAL_TEST_TEACHER_PASSWORD;
  const h = (s: string) => createHmac("sha256", "rethink-demo-teacher").update(s).digest();
  return timingSafeEqual(h(given), h(expected));
}

export const demoAccountsEnabled = () => process.env.DEMO_ACCOUNTS !== "off";
