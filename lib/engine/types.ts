import type { Rational } from "./fractions";

export type Lang = "en" | "bn";
export type Bilingual = { en: string; bn: string };

export const MISCONCEPTION_IDS = [
  "M01", "M02", "M03", "M04", "M05", "M06", // fraction addition
  "P01", "P02", "P03", // basic probability
  "J01", "J02", "J03", // SQL joins
  "G01", "G02", "G03", // SQL GROUP BY aggregation
  "S01", "S02", // stacks
] as const;
export type MisconceptionId = (typeof MISCONCEPTION_IDS)[number];

export const CONCEPT_IDS = ["fractions_add", "probability_basic", "sql_join", "sql_groupby", "stack_lifo"] as const;
export type ConceptId = (typeof CONCEPT_IDS)[number];

export const MISCONCEPTION_CONCEPT: Record<MisconceptionId, ConceptId> = {
  M01: "fractions_add", M02: "fractions_add", M03: "fractions_add", M04: "fractions_add", M05: "fractions_add", M06: "fractions_add",
  P01: "probability_basic", P02: "probability_basic", P03: "probability_basic",
  J01: "sql_join", J02: "sql_join", J03: "sql_join",
  G01: "sql_groupby", G02: "sql_groupby", G03: "sql_groupby",
  S01: "stack_lifo", S02: "stack_lifo",
};

/** How a question was shown. Only "standard" and "formal" count as independent (unassisted) evidence. */
export const PRESENTATIONS = ["standard", "themed", "transfer", "formal", "visual"] as const;
export type Presentation = (typeof PRESENTATIONS)[number];
export const INDEPENDENT: Presentation[] = ["standard", "formal"];

export type QuestionType =
  | "same_denominator"
  | "different_denominators"
  | "equivalent"
  | "common_denominator"
  | "simplification"
  | "mixed";

/** a/b + c/d */
export type Operands = { a: number; b: number; c: number; d: number };

export type Question = Operands & {
  id: string;
  type: QuestionType;
  difficulty: 1 | 2 | 3;
  target: MisconceptionId | null;
  requireSimplest: boolean;
};

/** Server-only: never sent to the browser. */
export type VerificationRules = {
  correct: Rational;
  acceptEquivalent: boolean;
  bugValues: Partial<Record<MisconceptionId, Rational>>;
};

/** Optional structured working the student fills in. */
export type Working = {
  commonDenominator?: number;
  firstNumerator?: number;
  secondNumerator?: number;
  final?: string;
};

export type AnswerResult = "correct" | "correct_unsimplified" | "incorrect" | "invalid";

export type Diagnosis = {
  result: AnswerResult;
  parseError?: string;
  answer: string;
  correctAnswer: Rational;
  candidates: MisconceptionId[];
  confirmed: MisconceptionId | null;
  evidence: string[];
  explanation: Bilingual;
  intervention: Bilingual | null;
  clarificationRequired: boolean;
  clarification: Bilingual | null;
};

export type Understanding = {
  status: "verified" | "unverified" | "not_applicable";
  method: "working" | "reasoning" | null;
  guessed: boolean;
  buggyReasoning: MisconceptionId[];
  checks: string[];
};

export type MisconceptionStatus = "NEW" | "ACTIVE" | "PRACTICING" | "VERIFICATION_REQUIRED" | "MASTERED" | "REOPENED";

/** One attempt as stored in Geniffy labels and read back. For concepts other than fractions, a..d are 0 and the
 *  canonical parameters are in `params`. */
export type AttemptRecord = Operands & {
  concept?: ConceptId;
  params?: number[];
  presentation?: Presentation;
  theme?: string;
  ms?: number;
  attemptId: string;
  questionId: string;
  requireSimplest: boolean;
  target: MisconceptionId | null;
  answer: string;
  result: AnswerResult;
  candidates: MisconceptionId[];
  confirmed: MisconceptionId | null;
  verified: boolean;
  guessed: boolean;
  clarificationPending: boolean;
  at: number;
  sourceId?: string;
};

export type MasteryEvent = { misconception: MisconceptionId; cycle: number; at: number; corrected: number[]; replacements: number[] };
export type DisputeEvent = { misconception: MisconceptionId; at: number; sourceId?: string };
