// Reports written after a session: the exam summary and the interest transfer verdict.
import "server-only";
import { CONCEPTS } from "../engine/concepts/registry";
import type { Canonical } from "../engine/concepts/types";
import { unresolved } from "../engine/mastery";
import { MISCONCEPTIONS } from "../engine/misconceptions";
import { planNext } from "../engine/plan";
import { externalIds } from "../engine/records";
import type { ConceptId, Lang, Presentation } from "../engine/types";
import { remember, type Subject } from "../memory";
import { type Person } from "../roster";
import { attemptSummary, loadLearner } from "./learner";

const student = (id: string): Subject => ({ kind: "student", id });

// ---------- exam summary ----------

export async function examSummary(person: Person, input: { sessionId: string; concept: ConceptId; attemptIds: string[]; ms: number; lang: Lang }) {
  const now = Date.now();
  const subject = student(person.id);
  const { state } = await loadLearner(subject);
  const def = CONCEPTS[input.concept];
  const mine = state.attempts.filter((a) => input.attemptIds.includes(a.attemptId));
  const items = mine.map((a) => {
    const q: Canonical = { id: a.questionId, concept: input.concept, params: a.params ?? [], difficulty: 1, target: a.target };
    return {
      ...attemptSummary(a),
      correctAnswer: def.solve(q).answer,
      steps: def.solve(q).steps,
      prompt: def.present(q, "exam", input.lang).prompt,
      reasoningMistake: a.confirmed ? MISCONCEPTIONS[a.confirmed].name : null,
      ms: a.ms ?? null,
    };
  });
  const correct = mine.filter((a) => a.result === "correct").length;
  const confirmedHere = [...new Set(mine.map((a) => a.confirmed).filter((x): x is NonNullable<typeof x> => !!x))];
  const recurring = confirmedHere.filter((k) => (state.misconceptions[k]?.occurrences ?? 0) > 1).map((k) => ({ id: k, name: MISCONCEPTIONS[k].name, occurrences: state.misconceptions[k]!.occurrences }));
  const revision = unresolved(state, input.concept).map((s) => ({ id: s.id, name: MISCONCEPTIONS[s.id].name, status: s.status }));
  const plan = planNext(input.concept, state, now, Math.random);
  await remember(subject, { op: "session", event: { id: input.sessionId, concept: input.concept, mode: "exam", correct, total: mine.length, ms: input.ms, at: now } });
  return {
    concept: { id: input.concept, name: def.name },
    correct, incorrect: mine.length - correct, total: mine.length, ms: input.ms,
    items, recurring, revision,
    recommended: { mode: plan.mode, target: plan.target, why: plan.why },
    savedSession: externalIds.session(input.sessionId),
  };
}

// ---------- transfer test report ----------

export async function transferReport(person: Person, concept: ConceptId) {
  const { state } = await loadLearner(student(person.id));
  const of = (p: Presentation) => state.attempts.filter((a) => a.concept === concept && a.presentation === p && a.result !== "invalid").at(-1) ?? null;
  const stage = (p: Presentation) => {
    const a = of(p);
    return a ? { attemptId: a.attemptId, correct: a.result === "correct", verified: a.result === "correct" && a.verified, theme: a.theme ?? null, at: a.at, answer: a.answer } : null;
  };
  const s1 = stage("themed"), s2 = stage("transfer"), s3 = stage("formal");
  const verdict =
    !s1 || !s2 || !s3 ? "incomplete"
    : s1.verified && s2.verified && s3.verified ? "transfer_confirmed"
    : s1.verified && !s3.verified ? "needs_independent_verification"
    : !s1.verified && s3.verified ? "independent_but_not_contextual"
    : "needs_practice";
  return { concept, stages: { guided: s1, transfer: s2, formal: s3 }, verdict };
}
