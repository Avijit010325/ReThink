import "server-only";
import { z } from "zod";
import { route } from "@/lib/http";
import { originalAttempt } from "@/lib/services/inspector";

export const GET = route({ name: "memory.attempt", auth: "student", body: z.object({ id: z.string().min(1).max(80) }) }, async ({ user, body }) =>
  originalAttempt(user!, body.id));
