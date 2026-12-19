import "server-only";
import { route } from "@/lib/http";
import { examSummary } from "@/lib/services/studio";
import { ExamSummaryRequest } from "@/lib/validation";

export const POST = route({ name: "exam.summary", auth: "student", body: ExamSummaryRequest, rate: { limit: 10, windowMs: 60_000 } }, async ({ user, body }) =>
  examSummary(user!, body));
