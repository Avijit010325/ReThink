// False-mastery guard: a correct number is not the same as demonstrated understanding.
// Only checks done here, in code, can count toward mastery. A language model never can.
import { fractionsInText, isReduced, parseAnswer, sameValue } from "./fractions";
import { correctAnswer, normaliseText, reasoningMatches, RULE_IDS } from "./misconceptions";
import type { Diagnosis, MisconceptionId, Question, Understanding, Working } from "./types";

const GUESS = [
  /\bguess(ed|ing)?\b/, /\brandom(ly)?\b/, /\b(just )?luck(y)?\b/, /\bdon'?t know\b/, /\bno idea\b/, /\bidk\b/, /\bnot sure\b/,
  /\bcopied\b/, /\bpicked\b/, /অনুমান/, /আন্দাজ/, /জানি ?না/, /এমনি(ই)? (লিখেছি|দিলাম)/,
];

export function isGuess(reasoning: string): boolean {
  const t = normaliseText(reasoning);
  return t.length === 0 ? false : GUESS.some((re) => re.test(t));
}

export type WorkingCheck = {
  provided: boolean;
  valid: boolean;
  checks: { commonDenominator: boolean; firstNumerator: boolean; secondNumerator: boolean; final: boolean };
  problems: string[];
};

/** Verifies structured working step by step, in exact integer arithmetic. Any common multiple is accepted. */
export function verifyWorking(q: Question, w?: Working): WorkingCheck {
  const empty = { commonDenominator: false, firstNumerator: false, secondNumerator: false, final: false };
  if (!w || (w.commonDenominator == null && w.firstNumerator == null && w.secondNumerator == null && !w.final)) {
    return { provided: false, valid: false, checks: empty, problems: [] };
  }
  const problems: string[] = [];
  const L = w.commonDenominator ?? 0;
  const cd = Number.isInteger(L) && L > 0 && L % q.b === 0 && L % q.d === 0;
  if (!cd) problems.push(`${L || "?"} is not a common multiple of ${q.b} and ${q.d}.`);
  const first = cd && w.firstNumerator === (q.a * L) / q.b;
  if (cd && !first) problems.push(`${q.a}/${q.b} over ${L} has numerator ${(q.a * L) / q.b}, not ${w.firstNumerator ?? "?"}.`);
  const second = cd && w.secondNumerator === (q.c * L) / q.d;
  if (cd && !second) problems.push(`${q.c}/${q.d} over ${L} has numerator ${(q.c * L) / q.d}, not ${w.secondNumerator ?? "?"}.`);
  const parsedFinal = w.final ? parseAnswer(w.final) : null;
  const right = correctAnswer(q);
  const final = !!parsedFinal?.ok && sameValue(parsedFinal.value, right) && (!q.requireSimplest || isReduced(parsedFinal.value));
  if (!final) problems.push("The final answer in the working is missing or not equal to the sum.");
  return { provided: true, valid: cd && first && second && final, checks: { commonDenominator: cd, firstNumerator: first, secondNumerator: second, final }, problems };
}

/**
 * Checks free-text reasoning for real calculation steps: both fractions rewritten over the same common multiple,
 * e.g. "3/6 + 2/6" for 1/2 + 1/3 (Bengali digits work too). Naming a method without the numbers is not enough.
 */
export function verifyReasoningText(q: Question, reasoning: string): { valid: boolean; steps: string[] } {
  const fr = fractionsInText(reasoning);
  for (const x of fr) {
    if (x.d % q.b || x.d % q.d) continue;
    if (x.n !== (q.a * x.d) / q.b) continue;
    const y = fr.find((f) => f.d === x.d && f.n === (q.c * x.d) / q.d && f !== x);
    if (y) return { valid: true, steps: [`${q.a}/${q.b} = ${x.n}/${x.d}`, `${q.c}/${q.d} = ${y.n}/${y.d}`] };
  }
  return { valid: false, steps: [] };
}

/** The understanding verdict for one attempt. Only "verified" can advance mastery. */
export function assessUnderstanding(q: Question, d: Diagnosis, reasoning: string, working?: Working): Understanding {
  if (d.result !== "correct") return { status: "not_applicable", method: null, guessed: isGuess(reasoning), buggyReasoning: [], checks: [] };
  const guessed = isGuess(reasoning);
  const buggyReasoning = RULE_IDS.filter((k: MisconceptionId) => reasoningMatches(k, q, reasoning));
  const w = verifyWorking(q, working);
  const text = verifyReasoningText(q, reasoning);
  const checks: string[] = [];
  if (w.provided) checks.push(w.valid ? "Working verified step by step." : `Working has problems: ${w.problems.join(" ")}`);
  if (text.valid) checks.push(`Reasoning shows the steps: ${text.steps.join(", ")}.`);
  if (guessed) checks.push("The student says they guessed.");
  if (buggyReasoning.length) checks.push(`The reasoning describes a known mistake (${buggyReasoning.join(", ")}), even though the number is right.`);
  if (!w.provided && !text.valid && !guessed) checks.push("No calculation steps were shown.");

  const method = w.valid ? "working" : text.valid ? "reasoning" : null;
  const verified = method !== null && !guessed && buggyReasoning.length === 0;
  return { status: verified ? "verified" : "unverified", method: verified ? method : null, guessed, buggyReasoning, checks };
}
