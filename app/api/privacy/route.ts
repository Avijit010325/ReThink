import "server-only";
import { z } from "zod";
import { audit, recentAudit } from "@/lib/db/accounts";
import { getConsent, setConsent, viewersOf } from "@/lib/db/features";
import { route } from "@/lib/http";

/** The student's sharing choice, who has read their learning data, and their own recent account activity. */
export const GET = route({ name: "privacy.get", auth: "student" }, async ({ user }) => {
  const [consent, viewers, activity] = await Promise.all([getConsent(user!.id), viewersOf(user!.id, 20), recentAudit(user!.id, 15)]);
  return {
    consent,
    viewers: viewers.map((v) => ({ name: v.name ?? "Unknown", action: v.action, at: new Date(v.at).getTime() })),
    activity: activity.map((a) => ({ action: a.action, at: new Date(a.at).getTime() })),
  };
});

export const PUT = route({ name: "privacy.set", auth: "student", body: z.object({ shareInterests: z.boolean() }), rate: { limit: 20, windowMs: 60_000 } }, async ({ user, body }) => {
  await setConsent(user!.id, body.shareInterests);
  await audit(user!.id, "consent.share_interests", { value: body.shareInterests });
  return getConsent(user!.id);
});
