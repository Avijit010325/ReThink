// Study material: find problems ReThink can verify exactly, and the chapters a text is about.
// Pure and deterministic. AI may transcribe a page, but only these rules decide what counts as a problem.
import { CONCEPTS } from "./concepts/registry";
import { normaliseDigits } from "./fractions";
import type { ConceptId } from "./types";

export type OwnProblem = { concept: "fractions_add" | "probability_basic"; params: number[]; label: string; source: string };

const VULGAR: Record<string, string> = { "½": "1/2", "⅓": "1/3", "⅔": "2/3", "¼": "1/4", "¾": "3/4", "⅕": "1/5", "⅖": "2/5", "⅗": "3/5", "⅘": "4/5", "⅙": "1/6", "⅚": "5/6", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8" };

export function normaliseMaterial(text: string) {
  return normaliseDigits(text)
    .replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, (c) => ` ${VULGAR[c]} `)
    .replace(/[＋➕]/g, "+").replace(/[⁄∕÷]/g, "/").replace(/\r/g, "")
    .replace(/[ \t]+/g, " ");
}

const snippet = (text: string, at: number, len: number) => text.slice(Math.max(0, at - 30), Math.min(text.length, at + len + 60)).replace(/\s+/g, " ").trim().slice(0, 160);

const COLOURS = ["red", "blue", "green", "white", "black", "yellow", "orange", "pink", "purple", "brown"];

/** Problems in the text that one of ReThink's exact verifiers can check. Anything else is ignored, never guessed. */
export function findProblems(raw: string, max = 30): OwnProblem[] {
  const text = normaliseMaterial(raw);
  const out: OwnProblem[] = [];
  const seen = new Set<string>();
  const push = (p: OwnProblem) => {
    const k = `${p.concept}:${p.params.join("-")}`;
    if (!seen.has(k) && out.length < max) { seen.add(k); out.push(p); }
  };

  // a/b + c/d (fraction addition). Denominators 2–99, numerators 1–99.
  for (const m of text.matchAll(/(?<![\d/])(\d{1,2})\s*\/\s*(\d{1,2})\s*\+\s*(\d{1,2})\s*\/\s*(\d{1,2})(?![\d/])/g)) {
    const [a, b, c, d] = m.slice(1, 5).map(Number);
    if (a < 1 || c < 1 || b < 2 || d < 2) continue;
    const lineStart = text.lastIndexOf("\n", m.index!) + 1;
    const lineEnd = text.indexOf("\n", m.index!);
    const around = text.slice(lineStart, lineEnd === -1 ? undefined : lineEnd).toLowerCase(); // same line only
    const simplest = /simplest|lowest terms|সরলতম/.test(around) ? 1 : 0;
    push({ concept: "fractions_add", params: [a, b, c, d, simplest], label: `${a}/${b} + ${c}/${d}`, source: snippet(text, m.index!, m[0].length) });
  }

  // "3 red and 5 blue (balls)… probability … red": two counts of named colours, then a probability asked about one.
  const colour = COLOURS.join("|");
  const counts = new RegExp(`(\\d{1,2})\\s+(${colour})\\b[^.\\n]{0,40}?\\band\\s+(\\d{1,2})\\s+(${colour})\\b`, "gi");
  for (const m of text.matchAll(counts)) {
    const [n1, c1, n2, c2] = [Number(m[1]), m[2].toLowerCase(), Number(m[3]), m[4].toLowerCase()];
    if (c1 === c2 || n1 < 1 || n2 < 1 || n1 > 50 || n2 > 50) continue;
    const after = text.slice(m.index! + m[0].length, m.index! + m[0].length + 220).toLowerCase();
    const ask = after.match(new RegExp(`probabilit[a-z]*[^.?\\n]{0,60}?\\b(${colour})\\b`));
    if (!ask) continue;
    const want = ask[1];
    if (want !== c1 && want !== c2) continue;
    const fav = want === c1 ? n1 : n2, other = want === c1 ? n2 : n1;
    push({ concept: "probability_basic", params: [fav, other], label: `P(${want}) with ${n1} ${c1}, ${n2} ${c2}`, source: snippet(text, m.index!, m[0].length + 40) });
  }
  return out;
}

const KEYWORDS: Record<ConceptId, [RegExp, string][]> = {
  fractions_add: [[/fraction/, "fraction"], [/denominator/, "denominator"], [/numerator/, "numerator"], [/\blcm\b|lowest common multiple/, "LCM"], [/ভগ্নাংশ/, "ভগ্নাংশ"], [/হর/, "হর"], [/\d+\s*\/\s*\d+\s*\+/, "a/b + c/d"]],
  probability_basic: [[/probabilit/, "probability"], [/at random/, "at random"], [/\bdice?\b|\bdie\b/, "dice"], [/\bcoin\b/, "coin"], [/outcome/, "outcome"], [/সম্ভাবনা/, "সম্ভাবনা"], [/\bbag\b.*\bballs?\b/, "bag of balls"]],
  sql_join: [[/\bjoin\b/, "JOIN"], [/left join/, "LEFT JOIN"], [/inner join/, "INNER JOIN"], [/\bon\s+\w+\.\w+\s*=/, "ON a.x = b.y"], [/foreign key/, "foreign key"]],
  sql_groupby: [[/group by/, "GROUP BY"], [/\bsum\s*\(/, "SUM()"], [/\bcount\s*\(/, "COUNT()"], [/aggregate/, "aggregate"], [/\bhaving\b/, "HAVING"]],
  stack_lifo: [[/\bstack\b/, "stack"], [/\bpush\b/, "push"], [/\bpop\b/, "pop"], [/\blifo\b|last in,? first out/, "LIFO"], [/স্ট্যাক/, "স্ট্যাক"]],
};

/** Chapters the text is about, by keyword evidence (shown to the student). Needs two different hits. */
export function matchChapters(raw: string) {
  const t = normaliseMaterial(raw).toLowerCase();
  return (Object.keys(KEYWORDS) as ConceptId[])
    .map((c) => ({ concept: c, name: CONCEPTS[c].name, matched: KEYWORDS[c].filter(([r]) => r.test(t)).map(([, label]) => label) }))
    .filter((x) => x.matched.length >= 2)
    .sort((a, b) => b.matched.length - a.matched.length);
}
