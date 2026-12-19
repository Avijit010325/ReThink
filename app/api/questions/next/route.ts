import "server-only";
import { route } from "@/lib/http";
import { nextQuestion } from "@/lib/services/studio";
import { NextQuestionRequest } from "@/lib/validation";

export const POST = route({ name: "questions.next", auth: "student", body: NextQuestionRequest, rate: { limit: 60, windowMs: 60_000 } }, async ({ user, body }) =>
  nextQuestion(user!, { concept: body.concept, mode: body.mode, stage: body.stage, visual: body.presentation === "visual", theme: body.theme, lang: body.lang }));
