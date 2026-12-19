import "server-only";
import { route } from "@/lib/http";
import { startPractice } from "@/lib/services/learner";
import { PracticeStartRequest } from "@/lib/validation";

export const POST = route({ name: "practice.start", auth: "student", body: PracticeStartRequest, rate: { limit: 40, windowMs: 60_000 } }, async ({ user, body }) =>
  startPractice(user!, body.lang));
