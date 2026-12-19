import "server-only";
import { z } from "zod";
import { route } from "@/lib/http";
import { answerQuiz } from "@/lib/services/material";

export const POST = route(
  { name: "material.quiz.answer", auth: "student", body: z.object({ id: z.string().min(1).max(40), question: z.string().min(1).max(40), choice: z.number().int().min(0).max(3).nullable() }) },
  async ({ user, body }) => answerQuiz(user!, body.id, body.question, body.choice),
);
