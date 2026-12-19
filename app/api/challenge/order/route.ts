import "server-only";
import { z } from "zod";
import { route } from "@/lib/http";
import { orderCheck, orderNew } from "@/lib/services/challenge";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("new") }),
  z.object({ action: z.literal("check"), token: z.string().max(4000), attemptId: z.string().uuid(), order: z.array(z.number().int().min(0).max(9)).min(2).max(8), reasoning: z.string().max(600).default("") }),
]);

export const POST = route({ name: "challenge.order", auth: "student", body: Body, rate: { limit: 40, windowMs: 60_000 } }, async ({ user, body }) =>
  body.action === "new" ? orderNew() : orderCheck(user!, body));
