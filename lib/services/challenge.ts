// Visual Challenge formats that need their own checking: Spot the Mistake and Order the Fractions.
// (Probability wheel, stack prediction and Quick Challenge reuse the concept engine with a visual presentation.)
import "server-only";
import { randomInt } from "node:crypto";
import { format, gcd, lcm, sameValue, type Rational } from "../engine/fractions";
import { correctAnswer } from "../engine/misconceptions";
import { generateQuestion } from "../engine/questions";
import { replay } from "../engine/mastery";
import { anyMatch, isGuess } from "../engine/concepts/common";
import type { AttemptRecord, Bilingual, Lang } from "../engine/types";
import { remember, type Subject } from "../memory";
import { readCanonical, signCanonical } from "../question-token";
import type { Person } from "../roster";
import { loadLearner, type MemoryLog } from "./learner";

const student = (id: string): Subject => ({ kind: "student", id });
const rand = () => randomInt(0, 1_000_000) / 1_000_000;

// ---------- Spot the mistake ----------
export const SPOT_OPTIONS = ["numerator_addition", "denominator_addition", "incorrect_simplification", "no_mistake"] as const;
type SpotOption = (typeof SPOT_OPTIONS)[number];
const VARIANTS = ["added_denominators", "bad_simplification", "correct"] as const;

function spotSteps(a: number, b: number, c: number, d: number, variant: number): { steps: Bilingual[]; answer: string; mistake: SpotOption } {
  if (VARIANTS[variant] === "added_denominators") {
    return {
      steps: [
        { en: `Add the numerators: ${a} + ${c} = ${a + c}`, bn: `লব যোগ: ${a} + ${c} = ${a + c}` },
        { en: `Add the denominators: ${b} + ${d} = ${b + d}`, bn: `হর যোগ: ${b} + ${d} = ${b + d}` },
        { en: `Answer: ${a + c}/${b + d}`, bn: `উত্তর: ${a + c}/${b + d}` },
      ],
      answer: `${a + c}/${b + d}`, mistake: "denominator_addition",
    };
  }
  const L = lcm(b, d), x = (a * L) / b, y = (c * L) / d, n = x + y, g = gcd(n, L);
  if (VARIANTS[variant] === "bad_simplification") {
    const wrong = { n: n - 1, d: L - 1 }; // "subtract 1 from top and bottom": a classic wrong simplification
    return {
      steps: [
        { en: `Common denominator: ${L}`, bn: `সমহর: ${L}` },
        { en: `${a}/${b} + ${c}/${d} = ${x}/${L} + ${y}/${L} = ${n}/${L}`, bn: `${a}/${b} + ${c}/${d} = ${x}/${L} + ${y}/${L} = ${n}/${L}` },
        { en: `Simplify: ${n}/${L} = ${wrong.n}/${wrong.d}`, bn: `সরল করি: ${n}/${L} = ${wrong.n}/${wrong.d}` },
      ],
      answer: `${wrong.n}/${wrong.d}`, mistake: "incorrect_simplification",
    };
  }
  return {
    steps: [
      { en: `Common denominator: ${L}`, bn: `সমহর: ${L}` },
      { en: `${a}/${b} + ${c}/${d} = ${x}/${L} + ${y}/${L} = ${n}/${L}`, bn: `${a}/${b} + ${c}/${d} = ${x}/${L} + ${y}/${L} = ${n}/${L}` },
      { en: g > 1 ? `Simplify: ${n}/${L} = ${n / g}/${L / g}` : `${n}/${L} is already in simplest form`, bn: g > 1 ? `সরল করি: ${n}/${L} = ${n / g}/${L / g}` : `${n}/${L} আগে থেকেই সরলতম` },
    ],
    answer: format(correctAnswer({ a, b, c, d })), mistake: "no_mistake",
  };
}

export function spotNew(lang: Lang) {
  void lang;
  for (let i = 0; i < 50; i++) {
    const variant = randomInt(0, 3);
    const q = generateQuestion({ target: "M01", rand });
    const L = lcm(q.b, q.d), n = q.a * (L / q.b) + q.c * (L / q.d);
    if (VARIANTS[variant] === "bad_simplification" && (gcd(n, L) === 1 || sameValue({ n: n - 1, d: L - 1 }, { n, d: L }))) continue;
    const s = spotSteps(q.a, q.b, q.c, q.d, variant);
    const token = signCanonical({ q: { id: `vc_spot_${q.id}`, concept: "fractions_add", params: [q.a, q.b, q.c, q.d, 0, variant], difficulty: q.difficulty, target: variant === 0 ? "M01" : null }, theme: "exam", presentation: "visual", mode: "practice", stage: 0 });
    return { token, a: q.a, b: q.b, c: q.c, d: q.d, steps: s.steps, shownAnswer: s.answer, options: SPOT_OPTIONS };
  }
  throw new Error("could not build a spot-the-mistake item");
}

const SPOT_REASON: Record<SpotOption, RegExp[]> = {
  denominator_addition: [/denominator/, /bottom/, /common/, /same size/, /হর/, /lcm/, /লসাগু/],
  incorrect_simplification: [/simplif/, /hcf/, /divide/, /subtract/, /গসাগু/, /ভাগ/],
  no_mistake: [/correct/, /right/, /ঠিক/, /common denominator/, /lcm/],
  numerator_addition: [/numerator/, /top/, /লব/],
};

export async function spotCheck(person: Person, input: { token: string; attemptId: string; choice: SpotOption; reasoning: string }) {
  const t = readCanonical(input.token);
  if (!t.q.id.startsWith("vc_spot_")) throw Object.assign(new Error("Not a spot-the-mistake item."), { status: 400 });
  if (input.reasoning.trim().length < 3) return { needReasoning: true as const };
  const [a, b, c, d, , variant] = t.q.params;
  const s = spotSteps(a, b, c, d, variant);
  const right = input.choice === s.mistake;
  const guessed = isGuess(input.reasoning);
  const explains = anyMatch(input.reasoning, SPOT_REASON[s.mistake]);
  const record: AttemptRecord = {
    attemptId: input.attemptId, questionId: t.q.id, a, b, c, d, concept: "fractions_add", params: t.q.params, presentation: "visual", theme: "exam",
    requireSimplest: false, target: t.q.target, answer: input.choice.replace(/_/g, "-"), result: right ? "correct" : "incorrect",
    candidates: [], confirmed: null, verified: right && explains && !guessed, guessed, clarificationPending: false, at: Date.now(),
  };
  const subject = student(person.id);
  const { state } = await loadLearner(subject);
  if (state.attempts.some((x) => x.attemptId === record.attemptId)) return { needReasoning: false as const, duplicate: true, correct: right, mistake: s.mistake };
  await remember(subject, {
    op: "attempt", record,
    text: `Spot-the-mistake challenge on ${new Date(record.at).toISOString().slice(0, 10)}: worked solution of ${a}/${b} + ${c}/${d} ending in ${s.answer}. The student chose "${input.choice}" and explained: "${input.reasoning.trim()}". Checked: ${right ? "correct" : `incorrect (the actual step was ${s.mistake})`}${right ? (record.verified ? ", reasoning explains it" : ", reasoning does not explain it yet") : ""}.`,
  });
  const after = replay([...state.attempts, record]);
  return {
    needReasoning: false as const, duplicate: false, correct: right, mistake: s.mistake, verified: record.verified,
    correctAnswer: format(correctAnswer({ a, b, c, d })),
    explanation: right
      ? { en: record.verified ? "Right, and your reason names the problem." : "Right step. Say why it's wrong to count it as understood.", bn: record.verified ? "ঠিক, আর তোমার কারণটাও ঠিক।" : "ধাপটা ঠিক ধরেছ। কেন ভুল সেটা বললে তবেই বোঝা প্রমাণিত হবে।" }
      : { en: `Not that one. The real problem: ${s.mistake.replace(/_/g, " ")}.`, bn: `ওটা নয়। আসল সমস্যা: ${s.mistake.replace(/_/g, " ")}।` },
    memoryLog: [{ call: "memories.add", detail: "challenge outcome saved (visual; does not count as independent evidence)" }] as MemoryLog,
    m01Status: after.misconceptions.M01?.status ?? null,
  };
}

// ---------- Order the fractions ----------
function randomFractions(): Rational[] {
  for (;;) {
    const fr: Rational[] = [];
    while (fr.length < 4) {
      const d = randomInt(2, 13), n = randomInt(1, d);
      const f = { n, d };
      if (gcd(n, d) === 1 && !fr.some((x) => sameValue(x, f))) fr.push(f);
    }
    // must not be sorted by denominator already, so "bigger denominator = bigger fraction" is detectable
    const byValue = fr.map((_, i) => i).sort((i, j) => fr[i].n * fr[j].d - fr[j].n * fr[i].d).join(",");
    const byDenDesc = fr.map((_, i) => i).sort((i, j) => fr[i].d - fr[j].d).join(",");
    if (byValue !== byDenDesc && new Set(fr.map((f) => f.d)).size === 4) return fr;
  }
}

export function orderNew() {
  const fr = randomFractions();
  const id = `vc_order_${fr.map((f) => `${f.n}-${f.d}`).join("_")}`;
  const token = signCanonical({ q: { id, concept: "fractions_add", params: fr.flatMap((f) => [f.n, f.d]), difficulty: 1, target: null }, theme: "exam", presentation: "visual", mode: "practice", stage: 0 });
  return { token, fractions: fr.map((f, i) => ({ index: i, n: f.n, d: f.d })) };
}

export async function orderCheck(person: Person, input: { token: string; attemptId: string; order: number[]; reasoning: string }) {
  const t = readCanonical(input.token);
  if (!t.q.id.startsWith("vc_order_")) throw Object.assign(new Error("Not an ordering item."), { status: 400 });
  const p = t.q.params;
  const fr = Array.from({ length: p.length / 2 }, (_, i) => ({ n: p[2 * i], d: p[2 * i + 1] }));
  const right = fr.map((_, i) => i).sort((i, j) => fr[i].n * fr[j].d - fr[j].n * fr[i].d);
  const byDen = fr.map((_, i) => i).sort((i, j) => fr[j].d - fr[i].d); // "bigger denominator, bigger fraction" (wrong)
  const ok = input.order.length === fr.length && input.order.every((v, i) => v === right[i]);
  const denominatorRule = !ok && input.order.every((v, i) => v === byDen[i]);
  const guessed = isGuess(input.reasoning);
  const explains = anyMatch(input.reasoning, [/common denominator/, /lcm/, /cross/, /convert/, /decimal/, /same denominator/, /সমহর/, /লসাগু/]);
  const record: AttemptRecord = {
    attemptId: input.attemptId, questionId: t.q.id, a: fr[0].n, b: fr[0].d, c: fr[1].n, d: fr[1].d, concept: "fractions_add", params: p, presentation: "visual", theme: "exam",
    requireSimplest: false, target: null, answer: input.order.join("-"), result: ok ? "correct" : "incorrect", candidates: [], confirmed: null,
    verified: ok && explains && !guessed, guessed, clarificationPending: false, at: Date.now(),
  };
  const subject = student(person.id);
  const { state } = await loadLearner(subject);
  if (!state.attempts.some((x) => x.attemptId === record.attemptId)) {
    await remember(subject, { op: "attempt", record, text: `Order-the-fractions challenge: ${fr.map((f) => `${f.n}/${f.d}`).join(", ")}. The student ordered them as ${input.order.map((i) => `${fr[i].n}/${fr[i].d}`).join(" < ")} and explained: "${input.reasoning.trim() || "(none)"}". Checked: ${ok ? "correct" : "incorrect"}${denominatorRule ? "; the order matches comparing denominators only" : ""}.` });
  }
  return {
    correct: ok, correctOrder: right, denominatorRule,
    explanation: ok
      ? { en: "Correct order.", bn: "ক্রম ঠিক।" }
      : denominatorRule
        ? { en: "You ordered them by denominator only. A bigger denominator means smaller pieces; compare the values, e.g. with a common denominator.", bn: "তুমি শুধু হর দেখে সাজিয়েছ। হর বড় মানে টুকরো ছোট; মান তুলনা করো, যেমন সমহর করে।" }
        : { en: "Not quite. Compare them using a common denominator.", bn: "হল না। সমহর করে তুলনা করো।" },
  };
}
