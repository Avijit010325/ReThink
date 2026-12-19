// Questions drawn from a student's own material, on any subject. Pure and deterministic.
//   printed: questions already in the material (marked only when the material also gives the answer)
//   text:    a sentence from the material with one key term blanked out; the answer is the material's own word
//   ai:      proposed by Gemini, kept only if groundedItem() finds the answer word for word in a quoted passage
// These are revision questions. They never count towards mastery, which needs a concept's exact verifier.
import { findProblems } from "./material";

export type QuizItem = {
  id: string;
  origin: "printed" | "text" | "ai";
  prompt: string;
  /** empty for a written-answer question */
  options: string[];
  /** index into options; null when the material doesn't give an answer ReThink can mark */
  answer: number | null;
  /** the material's own words, shown after answering; "" when nothing relevant was found */
  passage: string;
};

const MAX_PRINTED = 20;
const MAX_TEXT_ITEMS = 10;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const idFor = (origin: string, prompt: string) => `${origin[0]}${hash(`${origin}|${prompt}`).toString(36)}`;
/** A stable order that depends only on the content, so the right answer has no fixed position. */
const shuffled = (xs: string[], seed: string) => [...xs].sort((a, b) => hash(seed + a) - hash(seed + b));

export const squash = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[“”"‘’'`]/g, "").replace(/\s+/g, " ").trim();

const STOP = new Set(("about above after again against along also although always among another because been before being below between both cannot could does doing down during each either enough even every example examples following from further generally have having here however into itself just like made make makes many more most much must need never often only other others over perhaps same several shall should since some such than that their them then there therefore these they thing things this those three through thus together under until upon used uses using usually very were what when where whether which while whose will with within without would your called known means chapter section figure table page exercise " +
  "process method system example role work works worked study studied happens happen first second different important various certain given large small based form forms part parts type types number takes place come comes gives done left right result results called become becomes কিন্তু এবং অথবা তাহলে যখন তখন থেকে জন্য হয়েছে করা করে একটি একটা হলো দিয়ে সাহায্যে সাহায্য মাধ্যমে মধ্যে দ্বারা হয়ে যায় তাদের আমরা একে এটি বলা").normalize("NFC").split(" "));
const words = (s: string) => s.normalize("NFC").match(/[\p{L}\p{M}][\p{L}\p{M}\p{N}-]*/gu) ?? [];
const content = (s: string) => words(s).map((w) => w.toLowerCase()).filter((w) => w.length >= 4 && !STOP.has(w));
/** Crude stem so "plant" and "plants" count as one term. */
const stem = (w: string) => w.toLowerCase().replace(/(?:ies|es|s)$/, "").slice(0, 7);

const ASKS = /^(?:what|who|whom|whose|when|where|why|how|which|define|explain|state|name|list|describe|discuss|write|give|find|calculate|compute|solve|prove|show|draw|compare|differentiate|distinguish|mention|identify|evaluate|derive|is|are|does|do|can|did|fill|choose|select)\b/i;
const START = /^\s*(?:(q(?:uestion|ues)?\.?\s*|প্রশ্ন\s*))?([\d০-৯]{1,3})\s*[.):-]\s*(\S.*)$/i;
const OPTION = /(?:^|\s)\(?([a-dA-D])[.)]\s+/g;
const ANSWER = /^\s*(?:ans(?:wer)?|correct answer|উত্তর)\s*[.:)-]+\s*(\S.*)$/i;
const KEY_HEADING = /^\s*(?:answers?(?:\s+key)?|solutions?|উত্তরমালা)\s*[:.]?\s*$/i;
const KEY_PAIR = /(\d{1,3})\s*[.):-]\s*\(?([a-dA-D])\)?(?=[\s,;]|$)/g;

/** Options written on one line or several: "(a) x (b) y". Must run a, b, c… to count. */
function splitOptions(line: string) {
  const marks = [...line.matchAll(OPTION)];
  return marks.map((m, i) => ({ letter: m[1].toLowerCase(), text: line.slice(m.index + m[0].length, marks[i + 1]?.index ?? line.length).trim() })).filter((o) => o.text);
}

type Printed = { number: number | null; prompt: string; options: { letter: string; text: string }[]; answer: string | null };

/** Splits the material into its printed questions and everything else. */
function readPrinted(text: string) {
  const lines = text.replace(/\r/g, "").split("\n");
  const found: Printed[] = [];
  const prose: string[] = [];
  const key = new Map<number, string>();
  let cur: Printed | null = null;
  let inKey = false;
  for (const line of lines) {
    if (KEY_HEADING.test(line)) { inKey = true; cur = null; continue; }
    if (inKey) {
      const pairs = [...line.matchAll(KEY_PAIR)];
      if (pairs.length) { for (const p of pairs) key.set(Number(p[1]), p[2].toLowerCase()); continue; }
      if (line.trim()) inKey = false;
    }
    const start = line.match(START);
    const ans = line.match(ANSWER);
    if (cur && ans) { cur.answer = ans[1].trim(); cur = null; continue; }
    if (start && (start[1] || ASKS.test(start[3]) || /\?\s*$/.test(start[3]) || /_{3,}/.test(start[3]))) {
      const at = start[3].search(/(?:^|\s)\(?[aA][.)]\s+\S.*\s\(?[bB][.)]\s+/);
      cur = { number: Number(start[2]) || null, prompt: (at > 0 ? start[3].slice(0, at) : start[3]).trim(), options: at > 0 ? splitOptions(start[3].slice(at)) : [], answer: null };
      found.push(cur);
      continue;
    }
    if (cur && /^\s*\(?[a-dA-D][.)]\s+\S/.test(line)) { cur.options.push(...splitOptions(line)); continue; }
    // A wrapped question carries on until it has its question mark or its options.
    if (cur && line.trim() && !cur.options.length && !/[?.।]\s*$/.test(cur.prompt) && cur.prompt.length < 300 && !start) { cur.prompt += ` ${line.trim()}`; continue; }
    if (!start && /\?\s*$/.test(line) && ASKS.test(line.trim()) && words(line).length >= 3) {
      cur = { number: null, prompt: line.trim(), options: [], answer: null };
      found.push(cur);
      continue;
    }
    if (line.trim()) cur = null;
    prose.push(line);
  }
  for (const q of found) if (!q.answer && q.number !== null && q.options.length) q.answer = key.get(q.number) ?? null;
  return { found, prose };
}

/** Joins wrapped lines back into sentences; headings and blank lines end a paragraph. */
function sentencesOf(prose: string[]) {
  const paras: string[] = [];
  let buf = "";
  const flush = () => { if (buf) paras.push(buf); buf = ""; };
  prose.forEach((raw, i) => {
    const bullet = /^\s*[•●▪*–-]\s+/.test(raw);
    if (bullet) flush();
    const line = raw.trim().replace(/^[•●▪*–-]\s+/, "");
    if (!line) return flush();
    if (/[.!?।]$/.test(buf) && /^\p{Lu}/u.test(line) && words(line).length <= 8 && !/[.!?।,;]$/.test(line)) flush(); // a heading may follow a finished sentence
    const next = prose[i + 1]?.trim() ?? "";
    const heading = !buf && words(line).length <= 8 && !/[.!?।,;]$/.test(line) && (!next || !/^\p{Ll}/u.test(next));
    if (heading || /^(?:chapter|unit|lesson|অধ্যায়)\b/i.test(line)) return flush();
    buf = !buf ? line : /\p{L}-$/u.test(buf) && /^\p{Ll}/u.test(line) ? buf.slice(0, -1) + line : `${buf} ${line}`;
  });
  flush();
  return paras.flatMap((p) => p.split(/(?<=[.!?।])\s+(?=[\p{Lu}\p{Lo}"“(])/u)).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** The sentences that share most words with the question, so the student can check a written answer themselves. */
function bestPassage(prompt: string, sentences: string[]) {
  const want = new Set(content(prompt).filter((w) => !ASKS.test(w)).map(stem));
  const sets = sentences.map((s) => new Set(content(s).map(stem)));
  const df = new Map([...want].map((w) => [w, sets.filter((x) => x.has(w)).length]));
  return sentences
    .map((s, i) => {
      const hit = [...want].filter((w) => sets[i].has(w));
      // Two shared words, or one that is rare in this material, is enough evidence that the sentence is relevant.
      return { s, i, ok: hit.length >= 2 || (hit.length > 0 && hit.length === want.size) || hit.some((w) => df.get(w)! <= 2), hits: hit.reduce((n, w) => n + 1 / df.get(w)!, 0) };
    })
    .filter((x) => x.ok)
    .sort((a, b) => b.hits - a.hits || a.i - b.i).slice(0, 2).sort((a, b) => a.i - b.i)
    .map((x) => x.s).join(" ").slice(0, 600);
}

function printedItems(found: Printed[], sentences: string[]): QuizItem[] {
  const out: QuizItem[] = [];
  for (const q of found) {
    // Fraction sums and coloured-ball questions go to the exact verifier instead ("Practise my problems").
    if (words(q.prompt).length < 2 || findProblems(q.prompt).length) continue;
    const ordered = q.options.length >= 2 && q.options.every((o, i) => o.letter === "abcd"[i]);
    const options = ordered ? q.options.map((o) => o.text.slice(0, 200)) : [];
    const given = q.answer?.replace(/\s+/g, " ").trim() ?? "";
    let answer: number | null = null;
    if (options.length && given) {
      const letter = given.match(/^\(?([a-dA-D])(?:[.)]|\s|$)/)?.[1].toLowerCase();
      const i = letter ? "abcd".indexOf(letter) : options.findIndex((o) => squash(o) === squash(given).replace(/\.$/, ""));
      if (i >= 0 && i < options.length) answer = i;
    }
    const prompt = q.prompt.replace(/\s+/g, " ").slice(0, 400);
    out.push({ id: idFor("printed", prompt), origin: "printed", prompt, options, answer, passage: !options.length && given ? given.slice(0, 600) : bestPassage(prompt, sentences) });
  }
  return out;
}

const DEFINES = /^(?:the |an? )?((?:[\p{L}\p{M}-]+ ){0,2}[\p{L}\p{M}-]+) (?:is|are|was|were|means|refers to|is called|can be defined as) (?:an?|the|called|defined|known|when|that|those|any|one)\b/iu;

/** Capitalised words that are not names worth asking about. */
const NOT_NAMES = /^(?:the|an?|in|on|at|by|of|to|for|from|if|as|it|its|he|she|we|you|his|her|our|but|and|or|so|no|not|all|both|one|two|january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i;

type Term = { text: string; kind: "word" | "name" | "number"; score: number };

/** Terms worth asking about in one sentence, best first. */
function termsIn(sentence: string, freq: Map<string, number>): Term[] {
  const out: Term[] = [];
  const def = sentence.match(DEFINES)?.[1];
  if (def && content(def).length && !/^(?:it|this|that|there|these|those|they|he|she|we|you|which|what|one)\b/i.test(def)) out.push({ text: def, kind: "word", score: 10 });
  // Names keep together: "Robert Hooke", not "Robert _____". A capital at the start of a sentence proves nothing alone.
  const named = new Set<string>();
  for (const m of sentence.matchAll(/(?<![\p{L}\p{M}])\p{Lu}[\p{L}\p{M}-]+(?: \p{Lu}[\p{L}\p{M}-]+)*/gu)) {
    const parts = m[0].split(" ");
    while (parts.length && (STOP.has(parts[0].toLowerCase()) || NOT_NAMES.test(parts[0]))) parts.shift();
    if (!parts.length || (m.index === 0 && parts.length === 1) || parts.join("").length < 3) continue;
    parts.forEach((w) => named.add(w));
    out.push({ text: parts.join(" "), kind: "name", score: 7 });
  }
  for (const w of words(sentence)) {
    if (named.has(w) || w.length < 5 || STOP.has(w.toLowerCase()) || /(?:ly|ed|ing)$/.test(w)) continue;
    out.push({ text: w, kind: "word", score: Math.min(freq.get(stem(w)) ?? 0, 5) + Math.min(w.length, 12) / 6 });
  }
  for (const m of sentence.matchAll(/(?<![\p{L}\p{N}.,/])\d{2,4}(?![\p{L}\p{N}/]|[.,]\d)/gu)) out.push({ text: m[0], kind: "number", score: m[0].length === 4 ? 6 : 4 });
  return out.sort((a, b) => b.score - a.score);
}

function gapItems(sentences: string[]): QuizItem[] {
  const usable = sentences.filter((s) => { const n = words(s).length; return n >= 6 && n <= 45 && s.length <= 320 && !/\?\s*$|_{3,}|https?:|@/.test(s); });
  const freq = new Map<string, number>();
  for (const s of usable) for (const w of content(s)) freq.set(stem(w), (freq.get(stem(w)) ?? 0) + 1);
  const perSentence = usable.map((s) => termsIn(s, freq));
  // The best 150 distinct terms are plenty to draw wrong options from, and keep long chapters fast.
  const distinct = new Set<string>();
  const bank = perSentence.flat().sort((a, b) => b.score - a.score).filter((t) => !distinct.has(stem(t.text)) && !!distinct.add(stem(t.text))).slice(0, 150)
    .map((t) => ({ ...t, h: hash(t.text) }));
  const used = new Set<string>();
  const made: { at: number; score: number; item: QuizItem }[] = [];

  usable.forEach((s, at) => {
    const low = squash(s), seed = hash(s);
    for (const t of perSentence[at]) {
      // Wrong options look like the answer (full names with full names), and vary from question to question.
      const size = (x: string) => Math.min(x.split(" ").length, 2);
      const near = [...bank].sort((a, b) => Number(size(a.text) !== size(t.text)) - Number(size(b.text) !== size(t.text)) || Math.sign(Math.floor(b.score / 3) - Math.floor(a.score / 3)) || ((a.h ^ seed) >>> 0) - ((b.h ^ seed) >>> 0));
      if (used.has(stem(t.text))) continue;
      const wrong: string[] = [];
      const taken = new Set([stem(t.text)]);
      for (const pass of [true, false]) { // same kind first; names and words may mix, numbers never do
        for (const b of near) {
          if (wrong.length === 3) break;
          if (pass ? b.kind !== t.kind : (b.kind === "number") !== (t.kind === "number")) continue;
          if (t.kind === "number" && b.text.length !== t.text.length) continue;
          if (taken.has(stem(b.text)) || low.includes(squash(b.text))) continue;
          if (squash(b.text).includes(squash(t.text)) || squash(t.text).includes(squash(b.text))) continue;
          taken.add(stem(b.text));
          wrong.push(b.text);
        }
      }
      if (wrong.length < 3) continue;
      const esc = t.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const prompt = s.normalize("NFC").replace(new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${esc}(?![\\p{L}\\p{M}\\p{N}])`, "giu"), "_____");
      if (!prompt.includes("_____")) continue;
      const show = (x: string) => (bank.some((b) => b.kind === "name" && b.text === x) ? x : x.toLowerCase());
      const options = shuffled([t.text, ...wrong].map(show), prompt);
      used.add(stem(t.text));
      made.push({ at, score: t.score, item: { id: idFor("text", prompt), origin: "text", prompt, options, answer: options.indexOf(show(t.text)), passage: s } });
      break;
    }
  });
  return made.sort((a, b) => b.score - a.score || a.at - b.at).slice(0, MAX_TEXT_ITEMS).sort((a, b) => a.at - b.at).map((m) => m.item);
}

/** Every question the rules alone can draw from the material: its printed questions first, then gap questions. */
export function buildQuiz(raw: string): QuizItem[] {
  const { found, prose } = readPrinted(raw);
  const sentences = sentencesOf(prose);
  const seen = new Set<string>();
  return [...printedItems(found, sentences).slice(0, MAX_PRINTED), ...gapItems(sentences)].filter((q) => !seen.has(q.id) && !!seen.add(q.id));
}

/**
 * Accepts an AI-proposed multiple-choice question only if its evidence is a real quote from the material, the right
 * option appears word for word in that quote, and no wrong option does. Otherwise null.
 */
export function groundedItem(raw: string, p: { question: string; options: string[]; answerIndex: number; evidence: string }): QuizItem | null {
  const quote = squash(p.evidence);
  const opts = p.options.map(squash);
  const right = opts[p.answerIndex];
  const has = (o: string) => ` ${quote.replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")} `.includes(` ${o.replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `);
  if (!right || opts.some((o) => !/[\p{L}\p{N}]/u.test(o)) || new Set(opts).size !== 4 || opts.length !== 4) return null;
  if (quote.length < 15 || !squash(raw).includes(quote)) return null;
  if (!has(right) || opts.some((o, i) => i !== p.answerIndex && has(o))) return null;
  const prompt = p.question.trim();
  const options = shuffled(p.options.map((o) => o.trim()), prompt);
  return { id: idFor("ai", prompt), origin: "ai", prompt, options, answer: options.indexOf(p.options[p.answerIndex].trim()), passage: p.evidence.trim() };
}
