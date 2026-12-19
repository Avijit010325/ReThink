import "server-only";
import { route } from "@/lib/http";
import { disputeAssessment } from "@/lib/services/inspector";
import { DisputeRequest } from "@/lib/validation";

export const POST = route({ name: "memory.dispute", auth: "student", body: DisputeRequest, rate: { limit: 10, windowMs: 60_000 } }, async ({ user, body }) =>
  disputeAssessment(user!, body.misconception, body.reason));
