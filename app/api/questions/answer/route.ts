import "server-only";
import { route } from "@/lib/http";
import { answerQuestion } from "@/lib/services/studio";
import { ConceptAnswerRequest } from "@/lib/validation";

export const POST = route({ name: "questions.answer", auth: "student", body: ConceptAnswerRequest, rate: { limit: 40, windowMs: 60_000 } }, async ({ user, body }) =>
  answerQuestion(user!, body));
