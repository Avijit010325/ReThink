// Shared, deterministic helpers for concept modules.
import { normaliseDigits, parseAnswer, reduce, type Rational } from "../fractions";
import { isGuess } from "../verification";
import type { Bilingual } from "../types";

export { isGuess };

export function seeded(seed: number): () => number {
  let s = Math.abs(Math.floor(seed)) % 2147483647 || 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export const pickInt = (rand: () => number, lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

export const norm = (s: string) => normaliseDigits(s || "").toLowerCase().replace(/\s+/g, " ").trim();

/** True when any pattern matches the normalised text. Hyphens and dashes count as spaces ("last-in first-out"). */
export const anyMatch = (text: string, res: RegExp[]) => {
  const t = norm(text).replace(/[-‐–—]+/g, " ").replace(/\s+/g, " ");
  return t.length > 0 && res.some((r) => r.test(t));
};

/** Whole number answers ("7", "৭", " 7 rows"). */
export function parseCount(raw: string): number | null {
  const m = norm(raw).match(/^(\d{1,6})(\s*(rows?|runs?|points?|xp|goals?|units?))?$/);
  return m ? Number(m[1]) : null;
}

/** Probability-style answers: fractions, decimals or percentages, as exact rationals. */
export function parseProbability(raw: string): Rational | null {
  const p = parseAnswer(raw);
  if (p.ok) return p.value;
  const s = normaliseDigits(raw).trim().replace(/\s+/g, "");
  let m = s.match(/^(\d*)\.(\d{1,6})$/);
  if (m) {
    const d = 10 ** m[2].length;
    return reduce({ n: Number(m[1] || 0) * d + Number(m[2]), d });
  }
  m = s.match(/^(\d{1,3})(?:\.(\d{1,4}))?%$/);
  if (m) {
    const frac = m[2] ?? "";
    const d = 100 * 10 ** frac.length;
    return reduce({ n: Number(m[1]) * 10 ** frac.length + Number(frac || 0), d });
  }
  return null;
}

export const num = (v: unknown): number | undefined => {
  if (v === undefined || v === null || v === "") return undefined;
  const n = Number(normaliseDigits(String(v)).trim());
  return Number.isFinite(n) ? n : undefined;
};

export const unreadable = (correct: string, hint: Bilingual) => ({
  result: "invalid" as const, answer: "", correct, candidates: [], confirmed: null, evidence: ["The answer could not be read."],
  explanation: hint, clarificationRequired: false, clarification: null,
});

export function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
