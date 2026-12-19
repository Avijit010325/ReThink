import "server-only";
import { route } from "@/lib/http";
import { submitAttempt } from "@/lib/services/learner";
import { AttemptRequest } from "@/lib/validation";

export const POST = route({ name: "attempts.create", auth: "student", body: AttemptRequest, rate: { limit: 30, windowMs: 60_000 } }, async ({ user, body }) =>
  submitAttempt(user!, body));
