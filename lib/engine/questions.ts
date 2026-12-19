// Deterministic question generator. Every question is checked so its targeted mistake can't produce the right answer.
import { gcd, lcm, sameValue, type Rational } from "./fractions";
import { bugValues, correctAnswer, RULE_IDS } from "./misconceptions";
import type { Bilingual, MisconceptionId, Operands, Question, QuestionType, VerificationRules } from "./types";

export type Rand = () => number;

/** Small seeded PRNG so tests, seeds and the impact comparison are reproducible. */
export function seededRandom(seed: number): Rand {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Order-insensitive identity of a question: 1/2 + 1/3 and 1/3 + 1/2 are the same question. */
export function signature(q: Operands): string {
  const p1 = `${q.a}-${q.b}`, p2 = `${q.c}-${q.d}`;
  return p1 <= p2 ? `${p1}-${p2}` : `${p2}-${p1}`;
}

export const TARGET_TYPE: Partial<Record<MisconceptionId, QuestionType>> = {
  M01: "common_denominator",
  M02: "different_denominators",
  M03: "different_denominators",
  M04: "different_denominators",
  M05: "simplification",
  M06: "different_denominators",
};

export const CONCEPT: Record<QuestionType, Bilingual> = {
  same_denominator: { en: "Adding fractions with the same denominator", bn: "একই হরের ভগ্নাংশ যোগ" },
  different_denominators: { en: "Adding fractions with different denominators", bn: "আলাদা হরের ভগ্নাংশ যোগ" },
  equivalent: { en: "Equivalent fractions", bn: "সমতুল ভগ্নাংশ" },
  common_denominator: { en: "Finding a common denominator", bn: "সমহর নির্ণয়" },
  simplification: { en: "Adding and simplifying", bn: "যোগ করে সরল করা" },
  mixed: { en: "Mixed check of common mistakes", bn: "চেনা ভুলগুলোর মিশ্র যাচাই" },
};

function properUnit(rand: Rand, den: number): number {
  for (let i = 0; i < 20; i++) {
    const n = 1 + Math.floor(rand() * (den - 1));
    if (gcd(n, den) === 1) return n;
  }
  return 1;
}

function draft(type: QuestionType, rand: Rand, harder = false): Operands {
  const pick = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  let b: number, d: number;
  if (harder) {
    // larger denominators sharing a factor, so the LCM is smaller than the product
    do { b = pick(4, 12); d = pick(6, 15); } while (b === d || gcd(b, d) === 1 || b % d === 0 || d % b === 0);
    return { a: properUnit(rand, b), b, c: properUnit(rand, d), d };
  }
  switch (type) {
    case "same_denominator": b = d = pick(3, 9); break;
    case "equivalent": b = pick(2, 5); d = b * pick(2, 3); if (rand() < 0.5) [b, d] = [d, b]; break;
    case "common_denominator": do { b = pick(2, 7); d = pick(2, 9); } while (b === d || gcd(b, d) !== 1); break;
    case "simplification": b = pick(2, 6); d = pick(3, 12); break;
    default: do { b = pick(2, 10); d = pick(2, 12); } while (b === d); break;
  }
  return { a: properUnit(rand, b), b, c: properUnit(rand, d), d };
}

function sumUnreducedOverLcm(q: Operands): Rational {
  const L = lcm(q.b, q.d);
  return { n: q.a * (L / q.b) + q.c * (L / q.d), d: L };
}

/** True when every rule-based mistake gives its own wrong answer. */
export function discriminatesAll(q: Operands): boolean {
  const right = correctAnswer(q);
  const vals = RULE_IDS.map((k) => bugValues(q)[k]!);
  if (vals.some((v) => sameValue(v, right))) return false;
  for (let i = 0; i < vals.length; i++) for (let j = i + 1; j < vals.length; j++) if (sameValue(vals[i], vals[j])) return false;
  return true;
}

/** The targeted mistake must not accidentally produce the correct answer, and should stand apart from the others. */
export function validForTarget(q: Operands & { requireSimplest: boolean }, target: MisconceptionId | null, strict: boolean): boolean {
  if (q.a >= q.b || q.c >= q.d) return false;
  const right = correctAnswer(q);
  if (target === "M05") {
    const raw = sumUnreducedOverLcm(q);
    return q.requireSimplest && gcd(raw.n, raw.d) > 1 && right.d > 1;
  }
  if (!target) return strict ? discriminatesAll(q) : !sameValue(bugValues(q).M01!, right);
  const bugs = bugValues(q);
  const mine = bugs[target]!;
  if (sameValue(mine, right)) return false;
  if (!strict) return true;
  return RULE_IDS.filter((k) => k !== target).every((k) => !sameValue(bugs[k]!, mine));
}

function difficultyOf(q: Operands, requireSimplest: boolean): 1 | 2 | 3 {
  const m = Math.max(q.b, q.d);
  const base = m <= 6 ? 1 : m <= 10 ? 2 : 3;
  return Math.min(3, base + (requireSimplest ? 1 : 0)) as 1 | 2 | 3;
}

export function generateQuestion(opts: {
  target: MisconceptionId | null;
  type?: QuestionType;
  avoid?: string[];
  rand?: Rand;
  idSuffix?: string;
  harder?: boolean;
}): Question {
  const rand = opts.rand ?? Math.random;
  const type = opts.type ?? (opts.target ? TARGET_TYPE[opts.target] ?? "mixed" : "mixed");
  const avoid = new Set(opts.avoid ?? []);
  const requireSimplest = type === "simplification";
  for (const strict of [true, false]) {
    for (let i = 0; i < 400; i++) {
      const ops = { ...draft(type, rand, opts.harder), requireSimplest };
      if (avoid.has(signature(ops))) continue;
      if (!validForTarget(ops, opts.target, strict)) continue;
      const suffix = opts.idSuffix ?? Math.floor(rand() * 1e9).toString(36);
      return { ...ops, id: `q_${signature(ops)}_${suffix}`, type, target: opts.target, difficulty: difficultyOf(ops, requireSimplest) };
    }
  }
  // Fallback that always satisfies every target except M05: 1/4 + 1/6 (lcm 12, b·d 24, b+d 10).
  const fb = { a: 1, b: 4, c: 1, d: 6, requireSimplest: opts.target === "M05" };
  return { ...fb, id: `q_${signature(fb)}_fb`, type, target: opts.target, difficulty: 2 };
}

export function verificationRules(q: Question): VerificationRules {
  return { correct: correctAnswer(q), acceptEquivalent: !q.requireSimplest, bugValues: bugValues(q) };
}

export function expectedSteps(q: Question): { en: string[]; bn: string[] } {
  if (q.b === q.d) {
    return {
      en: [`The denominators are already equal (${q.b}).`, "Add the numerators and keep the denominator.", ...(q.requireSimplest ? ["Simplify the answer."] : [])],
      bn: [`হর দুটো আগে থেকেই সমান (${q.b})।`, "লব যোগ করো, হর একই রাখো।", ...(q.requireSimplest ? ["উত্তরটা সরল করো।"] : [])],
    };
  }
  return {
    en: [
      `Find a common denominator of ${q.b} and ${q.d}.`,
      `Rewrite ${q.a}/${q.b} with that denominator.`,
      `Rewrite ${q.c}/${q.d} with that denominator.`,
      "Add the numerators and keep the denominator.",
      ...(q.requireSimplest ? ["Write the answer in simplest form."] : []),
    ],
    bn: [
      `${q.b} আর ${q.d}-এর সমহর খোঁজো।`,
      `${q.a}/${q.b}-কে সেই হরে লেখো।`,
      `${q.c}/${q.d}-কে সেই হরে লেখো।`,
      "লব যোগ করো, হর একই রাখো।",
      ...(q.requireSimplest ? ["উত্তরটা সরলতম আকারে লেখো।"] : []),
    ],
  };
}

/** What the browser may see: no correct answer, no bug values. */
export function publicQuestion(q: Question) {
  return {
    id: q.id, a: q.a, b: q.b, c: q.c, d: q.d, type: q.type, difficulty: q.difficulty, target: q.target,
    requireSimplest: q.requireSimplest, concept: CONCEPT[q.type], expectedSteps: expectedSteps(q),
  };
}
export type PublicQuestion = ReturnType<typeof publicQuestion>;

/** Builds a question from given operands (e.g. typed by a judge), classified by type and validated. */
export function makeQuestion(ops: Operands, opts: { target?: MisconceptionId | null; requireSimplest?: boolean; idSuffix?: string } = {}): Question {
  if (ops.a >= ops.b || ops.c >= ops.d) throw new RangeError("Use proper fractions (numerator smaller than denominator).");
  const type: QuestionType =
    ops.b === ops.d ? "same_denominator" :
    ops.b % ops.d === 0 || ops.d % ops.b === 0 ? "equivalent" :
    gcd(ops.b, ops.d) === 1 ? "common_denominator" : "different_denominators";
  const requireSimplest = opts.requireSimplest ?? false;
  const q = { ...ops, requireSimplest };
  return { ...q, id: `q_${signature(q)}_${opts.idSuffix ?? "custom"}`, type: requireSimplest ? "simplification" : type, target: opts.target ?? null, difficulty: difficultyOf(q, requireSimplest) };
}
