import "server-only";
import { demoOnly } from "@/lib/demo-guard";
import { route } from "@/lib/http";
import { compareAttempt, compareReset, compareStart } from "@/lib/services/demo";
import { CompareRequest } from "@/lib/validation";

export const POST = route({ name: "compare", auth: "teacher", body: CompareRequest, rate: { limit: 40, windowMs: 60_000 } }, async ({ user, body }) => {
  demoOnly(user!);
  if (body.action === "start") return compareStart({ operands: body.operands });
  if (body.action === "reset") return compareReset();
  const { slot, action: _a, ...input } = body;
  void _a;
  return compareAttempt(slot, input);
});
