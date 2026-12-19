import "server-only";
import { z } from "zod";
import { route } from "@/lib/http";
import { transferReport } from "@/lib/services/studio";
import { ConceptIdSchema } from "@/lib/validation";

export const GET = route({ name: "transfer.report", auth: "student", body: z.object({ concept: ConceptIdSchema }) }, async ({ user, body }) =>
  transferReport(user!, body.concept));
