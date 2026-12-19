import "server-only";
import { z } from "zod";
import { route } from "@/lib/http";
import { materialQuestion } from "@/lib/services/material";

export const POST = route(
  { name: "material.question", auth: "student", body: z.object({ id: z.string().min(1).max(40), index: z.number().int().min(0).max(29), lang: z.enum(["en", "bn"]).default("en") }), rate: { limit: 60, windowMs: 60_000 } },
  async ({ user, body }) => materialQuestion(user!, body.id, body.index, body.lang),
);
