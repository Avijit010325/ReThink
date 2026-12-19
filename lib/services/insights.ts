// Learning Insights: descriptive statistics from the student's own stored attempts. No causal claims, and
// nothing shown for groups too small to mean anything.
import "server-only";
import { CONCEPTS, THEMES } from "../engine/concepts/registry";
import { MISCONCEPTIONS } from "../engine/misconceptions";
import type { AttemptRecord, ConceptId } from "../engine/types";
import type { Person } from "../roster";
import { loadLearner } from "./learner";

export const MIN_SAMPLE = 5;

type Cell = { attempts: number; correct: number; verified: number; accuracy: number | null; verifiedRate: number | null; enough: boolean };
function cell(list: AttemptRecord[]): Cell {
  const answered = list.filter((a) => a.result !== "invalid");
  const correct = answered.filter((a) => a.result === "correct").length;
  const verified = answered.filter((a) => a.result === "correct" && a.verified).length;
  const enough = answered.length >= MIN_SAMPLE;
  return {
    attempts: answered.length, correct, verified,
    accuracy: enough ? Math.round((correct / answered.length) * 100) : null,
    verifiedRate: enough ? Math.round((verified / answered.length) * 100) : null,
    enough,
  };
}

const FORMAT = (a: AttemptRecord) =>
  a.presentation === "themed" ? "guided_theme" : a.presentation === "transfer" ? "transfer" : a.presentation === "visual" ? "visual" : a.presentation === "formal" ? "formal" : "standard";

export async function learningInsights(person: Person) {
  const { state } = await loadLearner({ kind: "student", id: person.id });
  const attempts = state.attempts.filter((a) => a.result !== "invalid");
  const concepts = [...new Set(attempts.map((a) => (a.concept ?? "fractions_add") as ConceptId))];

  const byConcept = concepts.map((c) => {
    const list = attempts.filter((a) => (a.concept ?? "fractions_add") === c);
    // Formats compared only within the same concept, so they share the same skill and similar difficulty.
    const formats = ["guided_theme", "transfer", "visual", "standard", "formal"].map((f) => ({ format: f, ...cell(list.filter((a) => FORMAT(a) === f)) })).filter((x) => x.attempts > 0);
    const themes = [...new Set(list.filter((a) => a.theme && a.theme !== "exam").map((a) => a.theme!))].map((t) => ({
      theme: t, name: THEMES[t as keyof typeof THEMES]?.name ?? { en: t, bn: t }, ...cell(list.filter((a) => a.theme === t)),
    }));
    const guided = cell(list.filter((a) => ["guided_theme", "visual", "transfer"].includes(FORMAT(a))));
    const independent = cell(list.filter((a) => ["standard", "formal"].includes(FORMAT(a))));
    return { concept: c, name: CONCEPTS[c].name, overall: cell(list), formats, themes, guided, independent };
  });

  // Attempts on a mistake's target questions before it was mastered (only for mastered ones).
  const toMastery = Object.values(state.misconceptions).filter((s) => s?.masteredAt).map((s) => ({
    id: s!.id, name: MISCONCEPTIONS[s!.id].name,
    attempts: state.attempts.filter((a) => a.target === s!.id && a.at <= s!.masteredAt!).length,
  }));
  const recurring = Object.values(state.misconceptions).filter((s) => s && s.occurrences > 1).map((s) => ({ id: s!.id, name: MISCONCEPTIONS[s!.id].name, occurrences: s!.occurrences, status: s!.status }))
    .sort((a, b) => b.occurrences - a.occurrences);

  return {
    totalAttempts: attempts.length,
    minSample: MIN_SAMPLE,
    enoughOverall: attempts.length >= MIN_SAMPLE,
    byConcept, toMastery, recurring,
    caveat: "These are counts from your own attempts. Differences between formats are observations, not proof that a format causes better learning, and groups with fewer than 5 attempts are not compared.",
  };
}
