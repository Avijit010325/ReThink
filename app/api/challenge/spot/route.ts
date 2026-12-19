import "server-only";
import { z } from "zod";
import { route } from "@/lib/http";
import { SPOT_OPTIONS, spotCheck, spotNew } from "@/lib/services/challenge";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("new"), lang: z.enum(["en", "bn"]).default("en") }),
  z.object({ action: z.literal("check"), token: z.string().max(4000), attemptId: z.string().uuid(), choice: z.enum(SPOT_OPTIONS), reasoning: z.string().max(600) }),
]);

export const POST = route({ name: "challenge.spot", auth: "student", body: Body, rate: { limit: 40, windowMs: 60_000 } }, async ({ user, body }) =>
  body.action === "new" ? spotNew(body.lang) : spotCheck(user!, body));
