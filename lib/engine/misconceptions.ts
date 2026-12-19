// Diagnoses a fraction answer against the bug library: candidates by exact value, confirmed only by evidence.
import { format, isReduced, normaliseDigits, parseAnswer, sameForm, sameValue, lcm, type Rational } from "./fractions";
import type { Bilingual, Diagnosis, MisconceptionId, Operands, Question, Working } from "./types";
import { MISCONCEPTIONS } from "./misconception-library";

export { MISCONCEPTIONS };

export const RULE_IDS = (Object.keys(MISCONCEPTIONS) as MisconceptionId[]).filter((k) => MISCONCEPTIONS[k].rule && MISCONCEPTIONS[k].concept === "fractions_add");

export function correctAnswer(q: Operands): Rational {
  const L = lcm(q.b, q.d);
  const n = q.a * (L / q.b) + q.c * (L / q.d);
  const g = gcdLocal(n, L);
  return { n: n / g, d: L / g };
}
function gcdLocal(x: number, y: number) {
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

/** The exact wrong value each rule-based misconception produces for this question. */
export function bugValues(q: Operands): Partial<Record<MisconceptionId, Rational>> {
  const out: Partial<Record<MisconceptionId, Rational>> = {};
  for (const k of RULE_IDS) out[k] = MISCONCEPTIONS[k].rule!(q);
  return out;
}

export function normaliseText(s: string): string {
  return normaliseDigits(s || "").toLowerCase().replace(/\s+/g, " ").trim();
}

export function reasoningMatches(k: MisconceptionId, q: Operands, reasoning: string): boolean {
  const text = normaliseText(reasoning);
  return text.length > 0 && MISCONCEPTIONS[k].textEvidence(q).some((re) => re.test(text));
}

const CLARIFY_MANY: Bilingual = {
  en: "Your answer could come from more than one method. Show your working: which denominator did you use, and what did each numerator become?",
  bn: "তোমার উত্তর একাধিক পদ্ধতিতে আসতে পারে। কাজটা দেখাও: কোন হর নিয়েছ, আর প্রতিটা লব কী হল?",
};

/**
 * Diagnoses one answer. Rules find candidates by exact value; a candidate is only CONFIRMED when the student's
 * reasoning or working shows that method too. Otherwise we ask, and never claim certainty we don't have.
 */
export function diagnose(q: Question, rawAnswer: string, reasoning: string, working?: Working): Diagnosis {
  const right = correctAnswer(q);
  const parsed = parseAnswer(rawAnswer);
  const base = { correctAnswer: right, intervention: null, clarification: null } as const;

  if (!parsed.ok) {
    return {
      ...base, result: "invalid", parseError: parsed.error, answer: rawAnswer.trim(), candidates: [], confirmed: null,
      evidence: [`Could not read the answer (${parsed.error}).`],
      explanation: {
        en: parsed.error === "zero_denominator" ? "A denominator can't be 0. Write your answer like 5/6." : "Write your answer as a fraction like 5/6 or a whole number.",
        bn: parsed.error === "zero_denominator" ? "হর কখনও ০ হতে পারে না। উত্তরটা ৫/৬-এর মতো লেখো।" : "উত্তরটা ৫/৬-এর মতো ভগ্নাংশ বা পূর্ণসংখ্যায় লেখো।",
      },
      clarificationRequired: false,
    };
  }
  const value = parsed.value;
  const answer = parsed.normalised;

  if (sameValue(value, right)) {
    if (q.requireSimplest && !isReduced(value)) {
      return {
        ...base, result: "correct_unsimplified", answer, candidates: ["M05"], confirmed: "M05",
        evidence: [`${answer} equals ${format(right)}, but the question asks for the simplest form.`],
        explanation: MISCONCEPTIONS.M05.explanation, intervention: MISCONCEPTIONS.M05.intervention, clarificationRequired: false,
      };
    }
    return {
      ...base, result: "correct", answer, candidates: [], confirmed: null,
      evidence: [sameForm(value, right)
        ? `${answer} equals ${format(right)}.`
        : `${answer} is an equivalent form of ${format(right)}, which is mathematically correct.`],
      explanation: { en: "That's the right value.", bn: "মানটা ঠিক।" }, clarificationRequired: false,
    };
  }

  const bugs = bugValues(q);
  const candidates = RULE_IDS.filter((k) => sameValue(value, bugs[k]!));
  if (!candidates.length) {
    return {
      ...base, result: "incorrect", answer, candidates: [], confirmed: null,
      evidence: [`${answer} doesn't match the correct value ${format(right)} or any known misconception rule.`],
      explanation: { en: "That isn't the right value, and it doesn't match a pattern I know. Tell me how you worked it out.", bn: "মানটা ঠিক নয়, আর চেনা কোনো ভুলের সঙ্গেও মিলছে না। কীভাবে করলে লেখো।" },
      clarificationRequired: true,
      clarification: { en: "Explain your working step by step, or fill in the working boxes.", bn: "ধাপে ধাপে কাজটা লেখো, বা কাজের ঘরগুলো পূরণ করো।" },
    };
  }

  const evidence: string[] = candidates.map((k) => `${answer} is exactly what "${MISCONCEPTIONS[k].name.en}" gives: ${format(bugs[k]!)}.`);
  const supported = candidates.filter(
    (k) => reasoningMatches(k, q, reasoning) || (working ? MISCONCEPTIONS[k].workingEvidence(q, working) : false),
  );
  for (const k of supported) {
    evidence.push(
      working && MISCONCEPTIONS[k].workingEvidence(q, working)
        ? `The working shows this method (denominator ${working.commonDenominator}, numerators unchanged).`
        : `The student's reasoning describes this method.`,
    );
  }

  if (supported.length === 1) {
    const k = supported[0];
    return {
      ...base, result: "incorrect", answer, candidates, confirmed: k, evidence,
      explanation: MISCONCEPTIONS[k].explanation, intervention: MISCONCEPTIONS[k].intervention, clarificationRequired: false,
    };
  }

  const only = candidates.length === 1 ? candidates[0] : null;
  return {
    ...base, result: "incorrect", answer, candidates, confirmed: null, evidence,
    explanation: only
      ? { en: `Your answer matches a common mistake (${MISCONCEPTIONS[only].name.en.toLowerCase()}), but I want to see your method before deciding.`, bn: `তোমার উত্তর একটা চেনা ভুলের (${MISCONCEPTIONS[only].name.bn}) সঙ্গে মেলে, কিন্তু সিদ্ধান্তের আগে তোমার পদ্ধতিটা দেখতে চাই।` }
      : { en: "Your answer matches more than one common mistake, so I need your working to tell which.", bn: "তোমার উত্তর একাধিক চেনা ভুলের সঙ্গে মেলে, তাই কোনটা তা বুঝতে তোমার কাজটা দরকার।" },
    clarificationRequired: true,
    clarification: only
      ? { en: `How did you get the denominator ${bugs[only]!.d}? Fill in the working boxes.`, bn: `হর ${bugs[only]!.d} কীভাবে পেলে? কাজের ঘরগুলো পূরণ করো।` }
      : CLARIFY_MANY,
  };
}
