import "server-only";
import { z } from "zod";
import { route } from "@/lib/http";
import { memoryHistory } from "@/lib/services/inspector";
import { MisconceptionIdSchema } from "@/lib/validation";

export const GET = route({ name: "memory.history", auth: "student", body: z.object({ misconception: MisconceptionIdSchema }) }, async ({ user, body }) =>
  memoryHistory(user!, body.misconception));
