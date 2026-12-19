import "server-only";
import { z } from "zod";
import { route } from "@/lib/http";
import { analyse, MAX_TEXT } from "@/lib/services/material";

/** Problems and chapters in text the student is editing (deterministic rules only). */
export const POST = route({ name: "material.analyse", auth: "student", body: z.object({ text: z.string().max(MAX_TEXT) }), rate: { limit: 120, windowMs: 60_000 } }, async ({ body }) => analyse(body.text));
