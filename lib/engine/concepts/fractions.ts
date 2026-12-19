// Fraction addition as a concept, wrapping the existing v1 engine (bug library, working verification) unchanged.
import { format, lcm } from "../fractions";
import { correctAnswer, diagnose } from "../misconceptions";
import { generateQuestion, makeQuestion } from "../questions";
import type { Lang, Question, Working } from "../types";
import { assessUnderstanding } from "../verification";
import { num } from "./common";
import type { Canonical, ConceptDef, Presentation, ThemeId } from "./types";

/** Curated stories. `whole: true` means the story is about parts of ONE whole, so the sum must not exceed 1. */
const STORIES: Partial<Record<ThemeId, { whole: boolean; en: (f1: string, f2: string) => string; bn?: (f1: string, f2: string) => string; title: string }>> = {
  real_world: {
    whole: true, title: "Water tank",
    en: (f1, f2) => `A water tank is filled to ${f1} of its capacity in the morning, and another ${f2} of its capacity in the evening. What fraction of the tank is full now?`,
    bn: (f1, f2) => `একটা জলের ট্যাঙ্ক সকালে ${f1} ভাগ ভরা হল, সন্ধ্যায় আরও ${f2} ভাগ। এখন ট্যাঙ্কের কত ভাগ ভরা?`,
  },
  anime: {
    whole: true, title: "Energy reserve",
    en: (f1, f2) => `A trainee warrior uses ${f1} of a full energy reserve during training and another ${f2} of the original reserve during a challenge. What fraction of the original energy reserve was used?`,
    bn: (f1, f2) => `এক শিক্ষানবিশ যোদ্ধা প্রশিক্ষণে পুরো শক্তি-ভাণ্ডারের ${f1} ভাগ খরচ করল, আর একটা চ্যালেঞ্জে মূল ভাণ্ডারের আরও ${f2} ভাগ। মূল ভাণ্ডারের মোট কত ভাগ খরচ হল?`,
  },
  cricket: {
    whole: true, title: "Practice session",
    en: (f1, f2) => `A cricket team completes ${f1} of its scheduled practice in the morning and another ${f2} of the total scheduled practice in the evening. What fraction of the practice has been completed?`,
    bn: (f1, f2) => `একটা ক্রিকেট দল সকালে নির্ধারিত অনুশীলনের ${f1} ভাগ শেষ করল, সন্ধ্যায় মোট অনুশীলনের আরও ${f2} ভাগ। অনুশীলনের কত ভাগ শেষ হল?`,
  },
  gaming: {
    whole: true, title: "Map explored",
    en: (f1, f2) => `A player explores ${f1} of a map during the first mission and another, non-overlapping ${f2} of the entire map during the second mission. How much of the map has been explored?`,
    bn: (f1, f2) => `একজন খেলোয়াড় প্রথম মিশনে ম্যাপের ${f1} ভাগ ঘুরল, দ্বিতীয় মিশনে পুরো ম্যাপের আরও ${f2} ভাগ (আগেরটার সঙ্গে না মিলিয়ে)। ম্যাপের কত ভাগ ঘোরা হল?`,
  },
  football: {
    whole: false, title: "Distance run",
    en: (f1, f2) => `A midfielder runs ${f1} of a kilometre in a warm-up drill and ${f2} of a kilometre in a sprint drill. How many kilometres did they run in total?`,
    bn: (f1, f2) => `একজন মিডফিল্ডার ওয়ার্ম-আপে ${f1} কিলোমিটার আর স্প্রিন্টে ${f2} কিলোমিটার দৌড়ল। মোট কত কিলোমিটার দৌড়ল?`,
  },
  space: { whole: false, title: "Fuel burned", en: (f1, f2) => `A rocket burns ${f1} of a tonne of fuel at lift-off and ${f2} of a tonne while reaching orbit. How many tonnes of fuel did it burn in total?` },
  music: { whole: false, title: "Song length", en: (f1, f2) => `A song's intro lasts ${f1} of a minute and its first verse lasts ${f2} of a minute. How many minutes do the two last together?` },
  technology: { whole: true, title: "Download", en: (f1, f2) => `A download finishes ${f1} of a file in the first minute and another ${f2} of the whole file in the second minute. What fraction of the file is downloaded?` },
  nature: { whole: false, title: "Plant growth", en: (f1, f2) => `A seedling grows ${f1} of a centimetre on Monday and ${f2} of a centimetre on Tuesday. How many centimetres did it grow in total?` },
};

export const toQuestion = (q: Canonical): Question => {
  const [a, b, c, d, simplest] = q.params;
  return { ...makeQuestion({ a, b, c, d }, { target: q.target, requireSimplest: simplest === 1, idSuffix: q.id.split("_").pop() }), id: q.id };
};

const toWorking = (w?: Record<string, string | number | undefined>): Working | undefined => {
  if (!w) return undefined;
  const out = { commonDenominator: num(w.commonDenominator), firstNumerator: num(w.firstNumerator), secondNumerator: num(w.secondNumerator), final: w.final ? String(w.final) : undefined };
  return Object.values(out).some((v) => v !== undefined) ? out : undefined;
};

export const fractions: ConceptDef = {
  id: "fractions_add",
  subject: "mathematics",
  name: { en: "Adding fractions", bn: "ভগ্নাংশ যোগ" },
  chapter: { en: "Fractions", bn: "ভগ্নাংশ" },
  misconceptions: ["M01", "M02", "M03", "M04", "M05", "M06"],
  answerKind: "fraction",
  workingFields: [
    { key: "commonDenominator", label: { en: "Common denominator", bn: "সমহর" } },
    { key: "firstNumerator", label: { en: "First numerator becomes", bn: "প্রথম লব হল" } },
    { key: "secondNumerator", label: { en: "Second numerator becomes", bn: "দ্বিতীয় লব হল" } },
    { key: "final", label: { en: "Final answer", bn: "শেষ উত্তর" } },
  ],
  themes: ["exam", "real_world", "anime", "cricket", "gaming", "football", "space", "music", "technology", "nature"],

  generate({ target, avoid, rand, idSuffix }) {
    const fav = avoid.filter((s) => s.startsWith("fractions_add:")).map((s) => s.slice("fractions_add:".length));
    const q = generateQuestion({ target, avoid: fav, rand, idSuffix });
    return { id: q.id, concept: "fractions_add", params: [q.a, q.b, q.c, q.d, q.requireSimplest ? 1 : 0], difficulty: q.difficulty, target: q.target };
  },

  present(q, theme, lang: Lang): Presentation {
    const [a, b, c, d] = q.params;
    const f1 = `${a}/${b}`, f2 = `${c}/${d}`;
    const story = theme === "exam" ? null : STORIES[theme];
    const prompt = story
      ? (lang === "bn" && story.bn ? story.bn(f1, f2) : story.en(f1, f2))
      : lang === "bn" ? `${f1} + ${f2} এর মান নির্ণয় করো।` : `Calculate ${f1} + ${f2}.`;
    return { theme, title: story?.title ?? "Fractions", prompt: prompt + (q.params[4] ? (lang === "bn" ? " উত্তর সরলতম আকারে লেখো।" : " Give the answer in simplest form.") : ""), exhibit: { kind: "fraction_sum", a, b, c, d }, renderedParams: [a, b, c, d] };
  },

  solve(q) {
    const [a, b, c, d] = q.params;
    const L = lcm(b, d), x = (a * L) / b, y = (c * L) / d;
    return {
      answer: format(correctAnswer({ a, b, c, d })),
      steps: [
        { en: `Common denominator of ${b} and ${d}: ${L}.`, bn: `${b} আর ${d}-এর সমহর: ${L}।` },
        { en: `${a}/${b} = ${x}/${L} and ${c}/${d} = ${y}/${L}.`, bn: `${a}/${b} = ${x}/${L} আর ${c}/${d} = ${y}/${L}।` },
        { en: `${x}/${L} + ${y}/${L} = ${x + y}/${L} = ${format(correctAnswer({ a, b, c, d }))}.`, bn: `${x}/${L} + ${y}/${L} = ${x + y}/${L} = ${format(correctAnswer({ a, b, c, d }))}।` },
      ],
    };
  },

  diagnose(q, answer, reasoning, working) {
    const d = diagnose(toQuestion(q), answer, reasoning, toWorking(working));
    return { result: d.result, answer: d.answer, correct: format(d.correctAnswer), candidates: d.candidates, confirmed: d.confirmed, evidence: d.evidence, explanation: d.explanation, clarificationRequired: d.clarificationRequired, clarification: d.clarification };
  },

  understand(q, d, reasoning, working) {
    const fq = toQuestion(q);
    const full = diagnose(fq, d.answer || "", reasoning, toWorking(working));
    const u = assessUnderstanding(fq, full, reasoning, toWorking(working));
    return { status: u.status, method: u.method, guessed: u.guessed, checks: u.checks };
  },

  describe: (p) => `${p[0]}/${p[1]} + ${p[2]}/${p[3]}`,
  trap(q) {
    const [a, b, c, d] = q.params;
    return `${a + c}/${b + d} (adding denominators) vs ${format(correctAnswer({ a, b, c, d }))}`;
  },
};

export const fractionStories = STORIES;
