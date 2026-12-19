import "server-only";
import { cookieHeader } from "@/lib/auth";
import { AccountError, audit, changePassword, deleteUser, endAllSessions, recentAudit } from "@/lib/db/accounts";
import { route } from "@/lib/http";
import { forget } from "@/lib/memory";
import { AccountAction } from "@/lib/validation";

export const GET = route({ name: "account.get", auth: "any" }, async ({ user }) => ({
  user: { id: user!.id, name: user!.name, email: user!.email ?? null, role: user!.role, isDemo: !!user!.isDemo },
  activity: (await recentAudit(user!.id)).map((a) => ({ action: a.action, at: a.at })),
}));

export const POST = route({ name: "account.action", auth: "any", body: AccountAction, rate: { limit: 5, windowMs: 60_000 } }, async ({ req, user, body }) => {
  const u = user!;
  if (body.action === "change-password") {
    if (u.isDemo) throw new AccountError("Demo accounts have no password to change.", 400);
    await changePassword(u.id, body.current, body.next);
    await endAllSessions(u.id);
    await audit(u.id, "account.password_changed");
    return Response.json({ ok: true, signedOut: true }, { headers: { "set-cookie": cookieHeader("", req, true) } });
  }
  if (body.action === "sign-out-everywhere") {
    await endAllSessions(u.id);
    return Response.json({ ok: true }, { headers: { "set-cookie": cookieHeader("", req, true) } });
  }
  // delete-account: learning memory first (so a failure leaves the account to retry), then the database row.
  if (u.isDemo) throw new AccountError("Demo accounts can't be deleted. Use Forget me on Learning Memory instead.", 400);
  if (u.role === "student") await forget({ kind: "student", id: u.id });
  await audit(u.id, "account.deleted");
  await deleteUser(u.id);
  return Response.json({ ok: true }, { headers: { "set-cookie": cookieHeader("", req, true) } });
});
