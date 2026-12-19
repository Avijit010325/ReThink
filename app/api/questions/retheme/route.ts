import "server-only";
import { route } from "@/lib/http";
import { retheme } from "@/lib/services/studio";
import { RethemeRequest } from "@/lib/validation";

/** Change the theme: no memory write, no attempt. Same numbers and answer by construction. */
export const POST = route({ name: "questions.retheme", auth: "student", body: RethemeRequest, rate: { limit: 120, windowMs: 60_000 } }, async ({ body }) =>
  retheme(body.token, body.theme, body.lang));
