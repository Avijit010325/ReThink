// Basic probability: P(first kind) = r / (r + b). Exact rationals; decimals and percentages accepted.
import { format, reduce, sameValue, type Rational } from "../fractions";
import { MISCONCEPTIONS } from "../misconceptions";
import type { Lang, MisconceptionId } from "../types";
import { anyMatch, isGuess, num, parseProbability, pickInt } from "./common";
import type { ConceptDef, ConceptDiagnosis, Presentation, ThemeId } from "./types";

const VOCAB: Partial<Record<ThemeId, { en: [string, string, string, string]; bn?: [string, string, string, string] }>> = {
  // [first kind, second kind, container sentence, picker]
  exam: { en: ["red balls", "blue balls", "A bag contains", "One ball is drawn at random"], bn: ["লাল বল", "নীল বল", "একটা ব্যাগে আছে", "এলোমেলোভাবে একটা বল তোলা হল"] },
  real_world: { en: ["mango sweets", "orange sweets", "A jar holds", "A child picks one sweet without looking"], bn: ["আমের লজেন্স", "কমলার লজেন্স", "একটা বয়ামে আছে", "না দেখে একটা লজেন্স তোলা হল"] },
  anime: { en: ["fire-energy crystals", "water-energy crystals", "A training academy keeps", "A trainee picks one crystal at random"], bn: ["আগুন-শক্তির ক্রিস্টাল", "জল-শক্তির ক্রিস্টাল", "একটা প্রশিক্ষণ অ্যাকাডেমিতে আছে", "এক শিক্ষার্থী এলোমেলোভাবে একটা ক্রিস্টাল তুলল"] },
  cricket: { en: ["red cricket balls", "white cricket balls", "A coach's kit bag has", "The bowler takes one ball out without looking"], bn: ["লাল ক্রিকেট বল", "সাদা ক্রিকেট বল", "কোচের কিট ব্যাগে আছে", "বোলার না দেখে একটা বল বের করল"] },
  football: { en: ["players in orange bibs", "players in green bibs", "A training squad has", "The coach picks one player at random to take a penalty"], bn: ["কমলা বিব পরা খেলোয়াড়", "সবুজ বিব পরা খেলোয়াড়", "একটা অনুশীলন দলে আছে", "কোচ এলোমেলোভাবে একজনকে পেনাল্টি নিতে বাছল"] },
  gaming: { en: ["gold gems", "silver gems", "A loot chest holds", "The game gives the player one gem at random"], bn: ["সোনার রত্ন", "রুপোর রত্ন", "একটা লুট-বাক্সে আছে", "গেম এলোমেলোভাবে একটা রত্ন দিল"] },
  space: { en: ["iron-rich rocks", "ice-rich rocks", "A rover's sample tray holds", "The rover's arm picks one rock at random"] },
  music: { en: ["rock songs", "lo-fi songs", "A playlist has", "Shuffle plays one song at random"] },
  technology: { en: ["healthy servers", "servers under maintenance", "A server pool has", "The load balancer routes a request to one server at random"] },
  nature: { en: ["sparrows", "mynas", "A bird feeder has", "One bird flies off at random"] },
};

/** Dot colours that match the words (red balls are drawn red). Themes without colour words use neutral accents. */
const COLOURS: Partial<Record<ThemeId, [string, string]>> = {
  exam: ["#e5484d", "#3a7bf5"], real_world: ["#f5a623", "#f76b15"], anime: ["#f2542d", "#2f9cf0"], cricket: ["#c9302c", "#d9d4c7"],
  football: ["#f7841f", "#2fa65a"], gaming: ["#e3b53b", "#a7b0bd"], space: ["#a0522d", "#8fd3f4"], technology: ["#2fa65a", "#f5a623"], nature: ["#a0703c", "#3b3b3b"],
};
const DEFAULT_COLOURS: [string, string] = ["#2f6bff", "#3aa8f5"];

function values(p: number[]) {
  const [r, b] = p;
  return {
    right: reduce({ n: r, d: r + b }),
    bugs: { P01: { n: r, d: b }, P02: { n: 1, d: 2 }, P03: { n: b, d: r + b } } as Record<"P01" | "P02" | "P03", Rational>,
  };
}

function distinct(p: number[]) {
  const v = values(p);
  const all = [v.right, ...Object.values(v.bugs)];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (sameValue(all[i], all[j])) return false;
  return true;
}

export const probability: ConceptDef = {
  id: "probability_basic",
  subject: "statistics",
  name: { en: "Basic probability", bn: "প্রাথমিক সম্ভাবনা" },
  chapter: { en: "Probability", bn: "সম্ভাবনা" },
  misconceptions: ["P01", "P02", "P03"],
  answerKind: "fraction",
  workingFields: [
    { key: "favourable", label: { en: "Favourable outcomes", bn: "অনুকূল ফল" } },
    { key: "total", label: { en: "Total outcomes", bn: "মোট ফল" } },
  ],
  themes: ["exam", "real_world", "anime", "cricket", "football", "gaming", "space", "music", "technology", "nature"],

  generate({ target, avoid, rand, difficulty = 1, idSuffix }) {
    const hi = difficulty === 1 ? 7 : difficulty === 2 ? 12 : 20;
    for (let i = 0; i < 300; i++) {
      const p = [pickInt(rand, 2, hi), pickInt(rand, 2, hi)];
      if (p[0] === p[1] || !distinct(p) || avoid.includes(`probability_basic:${p.join("-")}`)) continue;
      return { id: `pb_${p.join("_")}_${idSuffix ?? Math.floor(rand() * 1e6).toString(36)}`, concept: "probability_basic", params: p, difficulty, target };
    }
    return { id: `pb_5_3_${idSuffix ?? "fb"}`, concept: "probability_basic", params: [5, 3], difficulty, target };
  },

  present(q, theme, lang: Lang): Presentation {
    const [r, b] = q.params;
    const v = VOCAB[theme] ?? VOCAB.exam!;
    const words = (lang === "bn" && v.bn) || v.en;
    const prompt = lang === "bn" && v.bn
      ? `${words[2]} ${r}টা ${words[0]} আর ${b}টা ${words[1]}। ${words[3]}। ${words[0]} হওয়ার সম্ভাবনা কত?`
      : `${words[2]} ${r} ${words[0]} and ${b} ${words[1]}. ${words[3]}. What is the probability that it is one of the ${words[0]}?`;
    return {
      theme, title: theme === "exam" ? "Probability" : words[0], prompt,
      exhibit: { kind: "jar", counts: [{ label: words[0], n: r, colour: (COLOURS[theme] ?? DEFAULT_COLOURS)[0] }, { label: words[1], n: b, colour: (COLOURS[theme] ?? DEFAULT_COLOURS)[1] }] },
      renderedParams: [r, b],
    };
  },

  solve(q) {
    const [r, b] = q.params;
    const right = values(q.params).right;
    return {
      answer: format(right),
      steps: [
        { en: `Favourable outcomes: ${r}.`, bn: `অনুকূল ফল: ${r}।` },
        { en: `Total outcomes: ${r} + ${b} = ${r + b}.`, bn: `মোট ফল: ${r} + ${b} = ${r + b}।` },
        { en: `Probability = ${r}/${r + b}${right.d !== r + b ? ` = ${format(right)}` : ""}.`, bn: `সম্ভাবনা = ${r}/${r + b}${right.d !== r + b ? ` = ${format(right)}` : ""}।` },
      ],
    };
  },

  diagnose(q, answer, reasoning, working): ConceptDiagnosis {
    const [r, b] = q.params;
    const v = values(q.params);
    const val = parseProbability(answer);
    const correct = format(v.right);
    if (!val) return { result: "invalid", answer: answer.trim(), correct, candidates: [], confirmed: null, evidence: ["Write the probability as a fraction like 5/8, a decimal or a percentage."], explanation: { en: "Write the probability as a fraction like 5/8.", bn: "সম্ভাবনাটা ৫/৮-এর মতো ভগ্নাংশে লেখো।" }, clarificationRequired: false, clarification: null };
    const ans = `${val.n}/${val.d}`;
    if (sameValue(val, v.right)) return { result: "correct", answer: ans, correct, candidates: [], confirmed: null, evidence: [`${ans} equals ${r}/${r + b}.`], explanation: { en: "That's the right probability.", bn: "সম্ভাবনাটা ঠিক।" }, clarificationRequired: false, clarification: null };
    const candidates = (Object.keys(v.bugs) as ("P01" | "P02" | "P03")[]).filter((k) => sameValue(val, v.bugs[k]));
    const fav = num(working?.favourable), tot = num(working?.total);
    const ev: Record<string, boolean> = {
      P01: anyMatch(reasoning, [/odds/, /\bratio\b/, new RegExp(`\\b${r}\\s*(:|to|against|vs)\\s*${b}\\b`), /compared? (them|it) with/]) || (fav === r && tot === b),
      P02: anyMatch(reasoning, [/either/, /two (colou?rs|kinds|types)/, /50 ?%/, /equal(ly)? likely/, /one of (the )?two/, /দুটো রং/]) || (fav === 1 && tot === 2),
      P03: anyMatch(reasoning, [/\bother\b/, /\bnot\b/, /second kind/]) || (fav === b && tot === r + b),
    };
    const supported = candidates.filter((k) => ev[k]);
    const evidence = candidates.map((k) => `${ans} is what "${MISCONCEPTIONS[k].name.en}" gives.`);
    if (supported.length === 1) {
      const k = supported[0] as MisconceptionId;
      evidence.push("The student's reasoning or working describes this method.");
      return { result: "incorrect", answer: ans, correct, candidates, confirmed: k, evidence, explanation: MISCONCEPTIONS[k].explanation, clarificationRequired: false, clarification: null };
    }
    return {
      result: "incorrect", answer: ans, correct, candidates, confirmed: null,
      evidence: candidates.length ? evidence : [`${ans} doesn't match the probability or a known mistake.`],
      explanation: { en: "That isn't the probability. Show how you counted the outcomes.", bn: "সম্ভাবনাটা ঠিক নয়। ফলগুলো কীভাবে গুনলে দেখাও।" },
      clarificationRequired: true,
      clarification: { en: "Fill in how many outcomes are favourable and how many there are in total.", bn: "অনুকূল ফল কতগুলো আর মোট ফল কতগুলো লেখো।" },
    };
  },

  understand(q, d, reasoning, working) {
    if (d.result !== "correct") return { status: "not_applicable", method: null, guessed: isGuess(reasoning), checks: [] };
    const [r, b] = q.params;
    const guessed = isGuess(reasoning);
    const w = num(working?.favourable) === r && num(working?.total) === r + b;
    const t = anyMatch(reasoning, [new RegExp(`\\b${r}\\s*(/|out of|of)\\s*${r + b}\\b`), new RegExp(`\\b${r + b}\\b.*\\b(total|in all|altogether)\\b|\\b(total|in all|altogether)\\b.*\\b${r + b}\\b`)]);
    const checks = [w ? "Working: favourable and total outcomes are right." : "", t ? `Reasoning counts ${r} favourable out of ${r + b}.` : "", guessed ? "The student says they guessed." : "", !w && !t && !guessed ? "No counting of outcomes was shown." : ""].filter(Boolean);
    const method = w ? "working" : t ? "reasoning" : null;
    return { status: method && !guessed ? "verified" : "unverified", method: method && !guessed ? method : null, guessed, checks };
  },

  describe: (p) => `probability with ${p[0]} and ${p[1]} items`,
  trap(q) {
    return `${format(values(q.params).bugs.P01)} (odds) vs ${format(values(q.params).right)}`;
  },
};
