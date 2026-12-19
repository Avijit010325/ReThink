import "server-only";
import { cookieHeader } from "@/lib/auth";
import { audit, createSession, createUser, joinClass } from "@/lib/db/accounts";
import { route } from "@/lib/http";
import { SignupRequest } from "@/lib/validation";

export const POST = route({ name: "auth.signup", auth: "none", body: SignupRequest, rate: { limit: 10, windowMs: 60_000 } }, async ({ req, body }) => {
  const person = await createUser(body);
  const joined = body.role === "student" && body.classCode ? await joinClass(person, body.classCode).catch(() => null) : null;
  const token = await createSession(person.id, req.headers.get("user-agent"));
  await audit(person.id, "account.create", { role: body.role, joinedClass: joined?.id ?? null }, req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null);
  return Response.json(
    { user: { id: person.id, name: person.name, role: person.role, initials: person.initials }, joined: joined ? { id: joined.id, name: joined.name } : null, joinCodeInvalid: !!body.classCode && !joined },
    { status: 201, headers: { "set-cookie": cookieHeader(token, req) } },
  );
});
