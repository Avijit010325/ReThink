// Judge-facing demonstrations. Every value shown comes from real submissions and real memory reads.
import "server-only";
import { randomUUID } from "node:crypto";
import { selectNext } from "../engine/adaptive";
import { format } from "../engine/fractions";
import { mastered as masteredOf, unresolved } from "../engine/mastery";
import { correctAnswer, MISCONCEPTIONS } from "../engine/misconceptions";
import { makeQuestion, publicQuestion, seededRandom, generateQuestion } from "../engine/questions";
import type { Lang, Operands } from "../engine/types";
import { forget, recall } from "../memory";
import { signQuestion } from "../question-token";
import { COMPARE, type Person } from "../roster";
import { loadLearner, submitAttempt, summarise, type AttemptInput, type MemoryLog } from "./learner";

// ---------- Same Answer, Different Thinking ----------

async function slotView(slot: "A" | "B") {
  const p = COMPARE[slot];
  const subject = { kind: "student", id: p.id } as const;
  const log: MemoryLog = [];
  const [briefing, { state }] = await Promise.all([recall(subject, { op: "briefing", cue: "fractions" }), loadLearner(subject, log)]);
  return { slot, student: { id: p.id, name: p.name }, briefing: briefing || "Nothing is known about this student yet.", briefingEmpty: !briefing, summary: summarise(state, Date.now()) };
}

export async function compareStart(opts: { operands?: Operands }) {
  const q = opts.operands ? makeQuestion(opts.operands, { idSuffix: randomUUID().slice(0, 8) }) : makeQuestion({ a: 1, b: 2, c: 1, d: 3 }, { idSuffix: randomUUID().slice(0, 8) });
  const [A, B] = await Promise.all([slotView("A"), slotView("B")]);
  return { question: publicQuestion(q), token: signQuestion(q), slots: { A, B } };
}

export async function compareAttempt(slot: "A" | "B", input: AttemptInput) {
  const result = await submitAttempt(COMPARE[slot], input);
  return { slot, student: { id: COMPARE[slot].id, name: COMPARE[slot].name }, result };
}

export async function compareReset() {
  await Promise.all([forget({ kind: "student", id: COMPARE.A.id }), forget({ kind: "student", id: COMPARE.B.id })]);
  return { reset: true };
}

// ---------- Memory impact (engineering comparison) ----------

export async function impactComparison(person: Person, lang: Lang) {
  void lang;
  const now = Date.now();
  const seed = 2026; // same engine, same random seed: only the retrieved memory differs
  const probe = { kind: "probe", id: randomUUID().replace(/-/g, "").slice(0, 16) } as const;

  const run = async (subject: { kind: "probe" | "student"; id: string }, label: string) => {
    const { state, sources } = await loadLearner(subject);
    const sel = selectNext(state, now, seededRandom(seed));
    return {
      label,
      retrievedEvents: sources.length,
      misconceptionsRetrieved: Object.keys(state.misconceptions).length,
      unresolved: unresolved(state).map((s) => ({ id: s.id, name: MISCONCEPTIONS[s.id].name, status: s.status, occurrences: s.occurrences })),
      mastered: masteredOf(state).map((s) => ({ id: s.id, name: MISCONCEPTIONS[s.id].name })),
      selection: { mode: sel.mode, target: sel.target, question: publicQuestion(sel.question), why: sel.why, ranking: sel.ranking },
      evidence: sel.evidence.map((a) => ({ question: `${a.a}/${a.b} + ${a.c}/${a.d}`, answer: a.answer, at: a.at })),
      targetTrap: sel.target && MISCONCEPTIONS[sel.target].rule ? { wrong: format(MISCONCEPTIONS[sel.target].rule!(sel.question)), right: format(correctAnswer(sel.question)) } : null,
    };
  };

  if (person.role !== "student") throw Object.assign(new Error("Unknown student."), { status: 400 });
  const [a, b] = await Promise.all([run(probe, "New learner (empty memory space)"), run({ kind: "student", id: person.id }, `Returning learner: ${person.name}`)]);
  await forget(probe).catch(() => undefined); // the probe space was never written to; clean up regardless
  return { kind: "engineering-comparison", note: "Same question engine and random seed for both paths. The only input that differs is what was retrieved from memory. This is not a measured learning outcome.", paths: [a, b] };
}

export { generateQuestion };
