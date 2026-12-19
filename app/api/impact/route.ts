import "server-only";
import { z } from "zod";
import { route } from "@/lib/http";
import { AccountError, getUser, teacherCanSee } from "@/lib/db/accounts";
import { impactComparison } from "@/lib/services/demo";

export const GET = route({ name: "impact", auth: "teacher", body: z.object({ student: z.string().max(40).default("s01"), lang: z.enum(["en", "bn"]).default("en") }) }, async ({ user, body }) => {
  if (!(await teacherCanSee(user!.id, body.student))) throw new AccountError("That student is not in one of your classes.", 404);
  const person = await getUser(body.student);
  return impactComparison(person!, body.lang);
});
