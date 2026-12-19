import "server-only";
import { AuthError, checkTeacherPassword, teacherDemoStatus, cookieHeader, demoAccountsEnabled, sessionToken } from "@/lib/auth";
import { audit, createSession, endSession, getUser, login, rateLimit } from "@/lib/db/accounts";
import { memoryMode } from "@/lib/env";
import { route } from "@/lib/http";
import { TEACHER } from "@/lib/roster";
import { getProfile } from "@/lib/services/profile";
import { SessionCreate } from "@/lib/validation";

const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;

export const GET = route({ name: "session.get", auth: "none" }, async ({ user }) => {
  // Education level only (to adapt navigation); null when not set or memory is unreachable.
  const level = user?.role === "student" ? await getProfile(user.id).then((p) => p.profile?.educationLevel ?? null, () => null) : null;
  return {
    user: user ? { id: user.id, name: user.name, role: user.role, initials: user.initials, isDemo: !!user.isDemo, email: user.email ?? null } : null,
    level,
    demoAccounts: demoAccountsEnabled(),
    teacherDemo: teacherDemoStatus(),
    mode: (() => { try { return memoryMode(); } catch { return "live"; } })(),
  };
});

export const POST = route({ name: "session.create", auth: "none", body: SessionCreate, rate: { limit: 40, windowMs: 60_000 } }, async ({ req, body }) => {
  let person;
  if (body.kind === "login") {
    // Per-account limit on top of the per-IP limit: slows password guessing against one email from many addresses.
    const rl = await rateLimit(`login:${body.email}`, 5, 60_000);
    if (!rl.ok) return Response.json({ error: "Too many sign-in attempts for this account. Wait a minute and try again." }, { status: 429, headers: { "retry-after": String(rl.retryAfter) } });
    person = await login(body.email, body.password);
  } else {
    if (!demoAccountsEnabled()) throw new AuthError("Demo accounts are switched off on this server.", 403);
    if (body.kind === "teacher") {
      if (!checkTeacherPassword(body.password)) throw new AuthError("Wrong teacher password.", 401);
      person = await getUser(TEACHER.id);
    } else {
      person = await getUser(body.id);
      if (!person?.isDemo || person.role !== "student") throw new AuthError("Unknown demo student.", 401);
    }
  }
  if (!person) throw new AuthError("Account not found.", 401);
  const token = await createSession(person.id, req.headers.get("user-agent"));
  await audit(person.id, "session.create", { method: body.kind }, ipOf(req));
  return Response.json({ user: { id: person.id, name: person.name, role: person.role, initials: person.initials } }, { headers: { "set-cookie": cookieHeader(token, req) } });
});

export const DELETE = route({ name: "session.delete", auth: "none" }, async ({ req }) => {
  const token = sessionToken(req);
  if (token) await endSession(token);
  return Response.json({ ok: true }, { headers: { "set-cookie": cookieHeader("", req, true) } });
});
