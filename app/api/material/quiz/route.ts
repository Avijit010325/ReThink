import "server-only";
import { z } from "zod";
import { route } from "@/lib/http";
import { materialQuiz } from "@/lib/services/material";

/** Questions drawn from one saved material. Answers are never included. */
export const POST = route(
  { name: "material.quiz", auth: "student", body: z.object({ id: z.string().min(1).max(40) }), rate: { limit: 60, windowMs: 3_600_000 }, timeoutMs: 60_000 },
  async ({ user, body }) => materialQuiz(user!, body.id),
);
