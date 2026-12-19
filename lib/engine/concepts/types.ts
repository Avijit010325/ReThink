// The common shape every concept implements. Pure and deterministic: the browser may import types only.
import type { Bilingual, ConceptId, Lang, MisconceptionId } from "../types";

export type SubjectId = "mathematics" | "statistics" | "sql" | "dsa" | "aptitude";
export type AnswerKind = "fraction" | "number" | "sequence";
export type ThemeId = "exam" | "real_world" | "anime" | "cricket" | "football" | "gaming" | "space" | "music" | "technology" | "nature";

/** The academic problem, generated first; everything else is derived from it. */
export type Canonical = {
  id: string;
  concept: ConceptId;
  params: number[];
  difficulty: 1 | 2 | 3;
  target: MisconceptionId | null;
};

export type WorkingField = { key: string; label: Bilingual; hint?: string };
export type WorkingValues = Record<string, string | number | undefined>;

/** Structured data a presentation shows (tables, stack operations, jars). Same numbers in every theme. */
export type DataTable = { name: string; columns: string[]; rows: (string | number)[][] };
export type Exhibit =
  | { kind: "fraction_sum"; a: number; b: number; c: number; d: number }
  | { kind: "jar"; counts: { label: string; n: number; colour: string }[] }
  | { kind: "tables"; tables: DataTable[]; query: string }
  | { kind: "stack_ops"; ops: { op: "push" | "pop"; item?: string }[]; items: string[] };

export type Presentation = {
  theme: ThemeId;
  title: string;
  prompt: string; // the question text
  exhibit: Exhibit;
  /** the numbers the presentation rendered, re-derived for validation */
  renderedParams: number[];
};

export type ConceptDiagnosis = {
  result: "correct" | "correct_unsimplified" | "incorrect" | "invalid";
  answer: string; // normalised
  correct: string;
  candidates: MisconceptionId[];
  confirmed: MisconceptionId | null;
  evidence: string[];
  explanation: Bilingual;
  clarificationRequired: boolean;
  clarification: Bilingual | null;
};

export type ConceptUnderstanding = { status: "verified" | "unverified" | "not_applicable"; method: "working" | "reasoning" | null; guessed: boolean; checks: string[] };

export type ConceptDef = {
  id: ConceptId;
  subject: SubjectId;
  name: Bilingual;
  chapter: Bilingual;
  misconceptions: MisconceptionId[];
  answerKind: AnswerKind;
  workingFields: WorkingField[];
  generate(opts: { target: MisconceptionId | null; avoid: string[]; rand: () => number; difficulty?: 1 | 2 | 3; idSuffix?: string }): Canonical;
  /** themes this concept has curated, validated templates for */
  themes: ThemeId[];
  present(q: Canonical, theme: ThemeId, lang: Lang): Presentation;
  /** what the correct answer is (server only) and the steps to reach it */
  solve(q: Canonical): { answer: string; steps: Bilingual[] };
  /** answer options when the UI should offer them (sequence items), never revealing which is right */
  items?(q: Canonical): string[];
  diagnose(q: Canonical, answer: string, reasoning: string, working?: WorkingValues): ConceptDiagnosis;
  understand(q: Canonical, d: ConceptDiagnosis, reasoning: string, working?: WorkingValues): ConceptUnderstanding;
  describe(params: number[]): string;
  /** used by "Why this question?": the wrong answer the targeted misconception would give */
  trap?(q: Canonical): string | null;
};
