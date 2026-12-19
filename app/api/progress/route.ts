import "server-only";
import { route } from "@/lib/http";
import { loadLearner, summarise, attemptSummary } from "@/lib/services/learner";

export const GET = route({ name: "progress.view", auth: "student" }, async ({ user }) => {
  const { state } = await loadLearner({ kind: "student", id: user!.id });
  return { summary: summarise(state, Date.now()), attempts: state.attempts.map(attemptSummary), history: Object.values(state.misconceptions).map((s) => ({ id: s!.id, history: s!.history })) };
});
