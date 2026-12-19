import "server-only";
import { z } from "zod";
import { audit } from "@/lib/db/accounts";
import { createAssignment, deleteAssignment } from "@/lib/db/features";
import { CONCEPT_IDS, MISCONCEPTION_CONCEPT, MISCONCEPTION_IDS } from "@/lib/engine/types";
import { route } from "@/lib/http";

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"), classId: z.string().min(1).max(40), concept: z.enum(CONCEPT_IDS),
    misconception: z.enum(MISCONCEPTION_IDS).nullable().default(null), note: z.string().max(300).default(""), dueDays: z.number().int().min(1).max(30).default(3),
  }).refine((b) => !b.misconception || MISCONCEPTION_CONCEPT[b.misconception] === b.concept, { message: "That mistake belongs to a different concept.", path: ["misconception"] }),
  z.object({ action: z.literal("delete"), id: z.string().min(1).max(40) }),
]);

/** Teachers set targeted practice for a class. Students see it on Home; completion is judged from memory evidence. */
export const POST = route({ name: "assignments", auth: "teacher", body: Body, rate: { limit: 30, windowMs: 60_000 } }, async ({ user, body }) => {
  if (body.action === "create") {
    const id = await createAssignment(user!.id, { classId: body.classId, concept: body.concept, misconception: body.misconception, note: body.note, dueDays: body.dueDays });
    await audit(user!.id, "assignment.create", { id, classId: body.classId, concept: body.concept, misconception: body.misconception });
    return { id };
  }
  await deleteAssignment(user!.id, body.id);
  await audit(user!.id, "assignment.delete", { id: body.id });
  return { ok: true };
});
