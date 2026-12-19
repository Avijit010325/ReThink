import "server-only";
import { cookieHeader } from "@/lib/auth";
import { route } from "@/lib/http";
import { forgetStudent } from "@/lib/services/inspector";
import { ForgetRequest } from "@/lib/validation";

export const POST = route({ name: "memory.forget", auth: "student", body: ForgetRequest, rate: { limit: 5, windowMs: 60_000 } }, async ({ req, user }) => {
  const result = await forgetStudent(user!);
  return Response.json(result, { headers: { "set-cookie": cookieHeader("", req, true) } });
});
