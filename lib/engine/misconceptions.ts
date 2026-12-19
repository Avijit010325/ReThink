// The bug library: each known misconception as an exact rule, plus the evidence that confirms it.
import { format, isReduced, normaliseDigits, parseAnswer, sameForm, sameValue, lcm, type Rational } from "./fractions";
import type { Bilingual, ConceptId, Diagnosis, MisconceptionId, Operands, Question, Working } from "./types";

type Def = {
  id: MisconceptionId;
  concept: ConceptId;
  slug: string;
  name: Bilingual;
  /** what the student did, second person ("you …") */
  did: Bilingual;
  rule: ((q: Operands) => Rational) | null;
  explanation: Bilingual;
  intervention: Bilingual;
  /** phrases in a student's reasoning that show this exact method */
  textEvidence: (q: Operands) => RegExp[];
  /** structured working that shows this exact method */
  workingEvidence: (q: Operands, w: Working) => boolean;
};

const unscaled = (q: Operands, w: Working) => w.firstNumerator === q.a && w.secondNumerator === q.c;

const FRACTION_DEFS: Record<"M01" | "M02" | "M03" | "M04" | "M05" | "M06", Def> = {
  M01: {
    id: "M01",
    concept: "fractions_add",
    slug: "add_denominators",
    name: { en: "Adding denominators", bn: "হর যোগ করে ফেলা" },
    did: { en: "added the numerators together and the denominators together", bn: "লবের সঙ্গে লব আর হরের সঙ্গে হর যোগ করেছ" },
    rule: (q) => ({ n: q.a + q.c, d: q.b + q.d }),
    explanation: {
      en: "The denominator tells you the size of each piece. Halves and thirds are different sizes, so their denominators can't be added. First rewrite both fractions with the same denominator.",
      bn: "হর বলে প্রতিটা টুকরো কত বড়। অর্ধেক আর তিন ভাগের এক ভাগ আলাদা মাপের, তাই হর যোগ করা যায় না। আগে দুটো ভগ্নাংশকে একই হরে লেখো।",
    },
    intervention: {
      en: "Five-minute visual exercise on equivalent fractions with fraction bars, then two common-denominator questions.",
      bn: "ভগ্নাংশ-দণ্ড দিয়ে সমতুল ভগ্নাংশের পাঁচ মিনিটের অনুশীলন, তারপর সমহরের দুটো প্রশ্ন।",
    },
    textEvidence: (q) => [
      /add(ed|ing)?\s+(the\s+)?(denominators|bottoms?|bottom numbers)/,
      /add(ed|ing)?\s+(the\s+)?(tops?|numerators)\s+and\s+(the\s+)?(bottoms?|denominators)/,
      /add(ed|ing)?\s+(everything|straight across|across)/,
      new RegExp(`\\b${q.b}\\s*\\+\\s*${q.d}\\s*=\\s*${q.b + q.d}\\b`),
      /হর\s*(দুটো|গুলো)?\s*(ও\s*)?যোগ/,
      /নিচের\s*(সংখ্যা|সংখ্যাগুলো)?\s*যোগ/,
      /লব\s*(আর|ও|এবং)\s*হর\s*(আলাদা\s*)?যোগ/,
    ],
    workingEvidence: (q, w) => w.commonDenominator === q.b + q.d && unscaled(q, w),
  },
  M02: {
    id: "M02",
    concept: "fractions_add",
    slug: "multiply_denominators_unscaled",
    name: { en: "Multiplying denominators without scaling numerators", bn: "হর গুণ করে লব না বদলানো" },
    did: { en: "multiplied the denominators but kept the numerators the same", bn: "হর গুণ করেছ, কিন্তু লবগুলো বদলাওনি" },
    rule: (q) => ({ n: q.a + q.c, d: q.b * q.d }),
    explanation: {
      en: "Making a common denominator is the right idea, but each numerator must be multiplied by the same number as its denominator, or the fraction changes its value.",
      bn: "সমহর করা ঠিক ভাবনা, কিন্তু হরকে যে সংখ্যা দিয়ে গুণ করবে, লবকেও সেই সংখ্যা দিয়ে গুণ করতে হবে, নইলে ভগ্নাংশের মান বদলে যায়।",
    },
    intervention: {
      en: "Practise rewriting one fraction at a time (1/2 = ?/6) before adding.",
      bn: "যোগ করার আগে একটা একটা করে ভগ্নাংশ নতুন হরে লেখার অনুশীলন (১/২ = ?/৬)।",
    },
    textEvidence: (q) => [
      /multipl(y|ied|ying)\s+(the\s+)?(denominators|bottoms?)/,
      new RegExp(`\\b${q.b}\\s*[x×*]\\s*${q.d}\\b`),
      /হর\s*(দুটো|গুলো)?\s*গুণ/,
    ],
    workingEvidence: (q, w) => w.commonDenominator === q.b * q.d && unscaled(q, w) && q.b * q.d !== q.b + q.d,
  },
  M03: {
    id: "M03",
    concept: "fractions_add",
    slug: "keep_first_denominator",
    name: { en: "Keeping the first denominator", bn: "প্রথম হরটা রেখে দেওয়া" },
    did: { en: "added the numerators and kept the first denominator", bn: "লব যোগ করে প্রথম হরটা রেখে দিয়েছ" },
    rule: (q) => ({ n: q.a + q.c, d: q.b }),
    explanation: {
      en: "Both denominators matter. Find a denominator that both of them divide into, and rewrite each fraction over it.",
      bn: "দুটো হরই গুরুত্বপূর্ণ। এমন একটা হর খোঁজো যাকে দুটো হর দিয়েই ভাগ করা যায়, আর দুটো ভগ্নাংশ সেই হরে লেখো।",
    },
    intervention: {
      en: "Compare the two fractions on fraction bars to see that the pieces are different sizes.",
      bn: "ভগ্নাংশ-দণ্ডে দুটো ভগ্নাংশ পাশাপাশি রেখে দেখো টুকরোগুলো আলাদা মাপের।",
    },
    textEvidence: (q) => [
      /(kept|keep|used|use)\s+(the\s+)?first\s+(denominator|bottom)/,
      new RegExp(`(kept|keep|used|use)\\s+(the\\s+)?(denominator|bottom)\\s+${q.b}\\b`),
      /প্রথম\s*(হর|ভগ্নাংশের হর)/,
    ],
    workingEvidence: (q, w) => w.commonDenominator === q.b && unscaled(q, w) && q.b !== q.d,
  },
  M04: {
    id: "M04",
    concept: "fractions_add",
    slug: "keep_second_denominator",
    name: { en: "Keeping the second denominator", bn: "দ্বিতীয় হরটা রেখে দেওয়া" },
    did: { en: "added the numerators and kept the second denominator", bn: "লব যোগ করে দ্বিতীয় হরটা রেখে দিয়েছ" },
    rule: (q) => ({ n: q.a + q.c, d: q.d }),
    explanation: {
      en: "Both denominators matter. Find a denominator that both of them divide into, and rewrite each fraction over it.",
      bn: "দুটো হরই গুরুত্বপূর্ণ। এমন একটা হর খোঁজো যাকে দুটো হর দিয়েই ভাগ করা যায়, আর দুটো ভগ্নাংশ সেই হরে লেখো।",
    },
    intervention: {
      en: "Compare the two fractions on fraction bars to see that the pieces are different sizes.",
      bn: "ভগ্নাংশ-দণ্ডে দুটো ভগ্নাংশ পাশাপাশি রেখে দেখো টুকরোগুলো আলাদা মাপের।",
    },
    textEvidence: (q) => [
      /(kept|keep|used|use)\s+(the\s+)?(second|last|other)\s+(denominator|bottom)/,
      new RegExp(`(kept|keep|used|use)\\s+(the\\s+)?(denominator|bottom)\\s+${q.d}\\b`),
      /দ্বিতীয়\s*(হর|ভগ্নাংশের হর)/,
    ],
    workingEvidence: (q, w) => w.commonDenominator === q.d && unscaled(q, w) && q.b !== q.d,
  },
  M05: {
    id: "M05",
    concept: "fractions_add",
    slug: "unsimplified",
    name: { en: "Answer not in simplest form", bn: "উত্তর সরলতম আকারে নয়" },
    did: { en: "found the right value but didn't simplify it", bn: "ঠিক মান পেয়েছ কিন্তু সরল করোনি" },
    rule: null,
    explanation: {
      en: "Your value is correct. This question asks for the simplest form: divide the numerator and denominator by their highest common factor.",
      bn: "তোমার মান ঠিক। এই প্রশ্নে সরলতম আকার চাওয়া হয়েছে: লব আর হরকে তাদের গসাগু দিয়ে ভাগ করো।",
    },
    intervention: {
      en: "Practise finding the HCF and dividing both parts by it.",
      bn: "গসাগু বের করে লব ও হর দুটোকেই ভাগ করার অনুশীলন।",
    },
    textEvidence: () => [],
    workingEvidence: () => false,
  },
  M06: {
    id: "M06",
    concept: "fractions_add",
    slug: "multiply_across",
    name: { en: "Multiplying across instead of adding", bn: "যোগের বদলে গুণ করা" },
    did: { en: "multiplied the numerators and the denominators, as if it were multiplication", bn: "যোগের জায়গায় লব-লব আর হর-হর গুণ করেছ" },
    rule: (q) => ({ n: q.a * q.c, d: q.b * q.d }),
    explanation: {
      en: "Multiplying straight across is the rule for multiplying fractions. To add, you need equal denominators first.",
      bn: "সোজাসুজি গুণ করা ভগ্নাংশ গুণের নিয়ম। যোগ করতে হলে আগে হর সমান করতে হয়।",
    },
    intervention: {
      en: "Sort a mixed set of + and × fraction questions by which rule applies before solving them.",
      bn: "সমাধানের আগে + আর × এর প্রশ্নগুলো কোন নিয়মে হবে সেই অনুযায়ী ভাগ করো।",
    },
    textEvidence: (q) => [
      /multipl(y|ied|ying)\s+(the\s+)?(tops?|numerators)/,
      /multipl(y|ied|ying)\s+(straight\s+)?across/,
      new RegExp(`\\b${q.a}\\s*[x×*]\\s*${q.c}\\b`),
      /লব\s*(দুটো|গুলো)?\s*গুণ/,
    ],
    workingEvidence: () => false,
  },
};


// Other concepts: metadata only. Their rules and evidence live in lib/engine/concepts/*.
const meta = (id: MisconceptionId, concept: ConceptId, slug: string, name: Bilingual, did: Bilingual, explanation: Bilingual, intervention: Bilingual): Def => ({
  id, concept, slug, name, did, explanation, intervention, rule: null, textEvidence: () => [], workingEvidence: () => false,
});

export const MISCONCEPTIONS: Record<MisconceptionId, Def> = {
  ...FRACTION_DEFS,
  P01: meta("P01", "probability_basic", "odds_not_probability",
    { en: "Using odds instead of probability", bn: "সম্ভাবনার বদলে অনুপাত (odds) নেওয়া" },
    { en: "compared the favourable outcomes with the unfavourable ones instead of with all outcomes", bn: "অনুকূল ফলকে সব ফলের বদলে প্রতিকূল ফলের সঙ্গে তুলনা করেছ" },
    { en: "Probability compares favourable outcomes with ALL possible outcomes, not with the other outcomes.", bn: "সম্ভাবনায় অনুকূল ফলকে সব সম্ভাব্য ফলের সঙ্গে তুলনা করতে হয়, শুধু বাকিগুলোর সঙ্গে নয়।" },
    { en: "Count the total first, then write favourable/total.", bn: "আগে মোট গোনো, তারপর অনুকূল/মোট লেখো।" }),
  P02: meta("P02", "probability_basic", "equally_likely_colours",
    { en: "Treating colours as equally likely", bn: "রংগুলোকে সমান সম্ভাব্য ধরা" },
    { en: "treated the two colours as equally likely (1/2) instead of counting the objects", bn: "বস্তুগুলো না গুনে দুটো রংকে সমান সম্ভাব্য (১/২) ধরেছ" },
    { en: "Each object is equally likely, not each colour. More red objects means a higher chance of red.", bn: "প্রতিটা বস্তু সমান সম্ভাব্য, প্রতিটা রং নয়। লাল বেশি থাকলে লাল ওঠার সম্ভাবনাও বেশি।" },
    { en: "List every object as an outcome before grouping by colour.", bn: "রং অনুযায়ী ভাগ করার আগে প্রতিটা বস্তুকে আলাদা ফল হিসেবে লেখো।" }),
  P03: meta("P03", "probability_basic", "complement_confusion",
    { en: "Giving the probability of the other outcome", bn: "উল্টো ফলের সম্ভাবনা দেওয়া" },
    { en: "gave the probability of the other colour", bn: "অন্য রঙের সম্ভাবনা দিয়েছ" },
    { en: "Read which outcome is asked for; the two probabilities add up to 1.", bn: "কোন ফল চাওয়া হয়েছে দেখে নাও; দুটো সম্ভাবনা যোগ করলে ১ হয়।" },
    { en: "Underline the event in the question before counting.", bn: "গোনার আগে প্রশ্নের ঘটনাটা দাগ দাও।" }),
  J01: meta("J01", "sql_join", "left_as_inner",
    { en: "Treating LEFT JOIN like INNER JOIN", bn: "LEFT JOIN-কে INNER JOIN ভাবা" },
    { en: "dropped the left-table rows that have no match, as INNER JOIN would", bn: "INNER JOIN-এর মতো মিল-না-থাকা বাঁ দিকের সারিগুলো বাদ দিয়েছ" },
    { en: "LEFT JOIN keeps every row of the left table; rows with no match get NULLs on the right.", bn: "LEFT JOIN বাঁ টেবিলের সব সারি রাখে; মিল না থাকলে ডান দিকে NULL বসে।" },
    { en: "Trace one unmatched left row through LEFT JOIN and INNER JOIN side by side.", bn: "মিল-না-থাকা একটা বাঁ সারি LEFT আর INNER JOIN-এ পাশাপাশি অনুসরণ করো।" }),
  J02: meta("J02", "sql_join", "inner_keeps_unmatched",
    { en: "Thinking INNER JOIN keeps unmatched rows", bn: "INNER JOIN মিল-না-থাকা সারি রাখে ভাবা" },
    { en: "kept left-table rows that have no match, but INNER JOIN drops them", bn: "মিল-না-থাকা বাঁ সারি রেখেছ, কিন্তু INNER JOIN সেগুলো বাদ দেয়" },
    { en: "INNER JOIN returns only pairs of rows that match on the join condition.", bn: "INNER JOIN শুধু শর্তে মেলা সারির জোড়াই ফেরত দেয়।" },
    { en: "Mark matching pairs first, then count only those for INNER JOIN.", bn: "আগে মেলা জোড়াগুলো চিহ্নিত করো, INNER JOIN-এ শুধু সেগুলোই গোনো।" }),
  J03: meta("J03", "sql_join", "one_row_per_left",
    { en: "Expecting one output row per left row", bn: "প্রতি বাঁ সারিতে একটাই ফল-সারি ভাবা" },
    { en: "counted each left row once, missing that a row with several matches appears several times", bn: "প্রতিটা বাঁ সারি একবার গুনেছ; একাধিক মিল থাকলে সারিটা একাধিকবার আসে সেটা বাদ গেছে" },
    { en: "A join produces one output row for every matching pair, so a row with 2 matches appears twice.", bn: "জয়েন প্রতিটা মেলা জোড়ার জন্য একটা সারি দেয়, তাই ২টো মিল থাকলে সারিটা দুবার আসে।" },
    { en: "Count matches per left row, then add them up.", bn: "প্রতিটা বাঁ সারির মিল গুনে তারপর যোগ করো।" }),
  G01: meta("G01", "sql_groupby", "count_not_sum",
    { en: "Counting rows instead of summing", bn: "যোগফলের বদলে সারি গোনা" },
    { en: "counted the rows in the group instead of adding their values", bn: "দলের মানগুলো যোগ না করে সারি গুনেছ" },
    { en: "SUM(column) adds the values; COUNT(*) counts the rows.", bn: "SUM(কলাম) মান যোগ করে; COUNT(*) সারি গোনে।" },
    { en: "Compute COUNT and SUM for one group by hand and compare.", bn: "একটা দলের COUNT আর SUM হাতে বের করে তুলনা করো।" }),
  G02: meta("G02", "sql_groupby", "ignores_group_by",
    { en: "Ignoring GROUP BY", bn: "GROUP BY উপেক্ষা করা" },
    { en: "added every row in the table instead of only the rows in that group", bn: "শুধু ওই দলের নয়, টেবিলের সব সারি যোগ করেছ" },
    { en: "GROUP BY splits the rows into groups; SUM is calculated separately inside each group.", bn: "GROUP BY সারিগুলোকে দলে ভাগ করে; প্রতিটা দলের ভেতরে আলাদা করে SUM হয়।" },
    { en: "Colour the rows of each group before summing.", bn: "যোগ করার আগে প্রতিটা দলের সারি আলাদা রঙে চিহ্নিত করো।" }),
  G03: meta("G03", "sql_groupby", "single_row_value",
    { en: "Taking one row's value as the group result", bn: "একটা সারির মানকেই দলের ফল ধরা" },
    { en: "took a single row's value instead of aggregating the whole group", bn: "পুরো দলের বদলে একটা সারির মান নিয়েছ" },
    { en: "An aggregate combines all rows of the group into one value.", bn: "অ্যাগ্রিগেট দলের সব সারি মিলিয়ে একটা মান দেয়।" },
    { en: "List every row of the group before writing the result.", bn: "ফল লেখার আগে দলের প্রতিটা সারি লেখো।" }),
  S01: meta("S01", "stack_lifo", "fifo_for_stack",
    { en: "Using queue (FIFO) order for a stack", bn: "স্ট্যাকে কিউ-এর (FIFO) ক্রম নেওয়া" },
    { en: "removed items in the order they were added (first in, first out)", bn: "যে ক্রমে ঢুকিয়েছ সেই ক্রমে বের করেছ (প্রথমে ঢোকা প্রথমে বেরোয়)" },
    { en: "A stack is last in, first out: pop always removes the most recently pushed item still inside.", bn: "স্ট্যাক শেষে-ঢোকা-প্রথমে-বেরোয়: pop সবসময় ভেতরে থাকা সবচেয়ে শেষে ঢোকানো জিনিসটা বের করে।" },
    { en: "Draw the stack after every push and pop.", bn: "প্রতিটা push আর pop-এর পর স্ট্যাকটা আঁকো।" }),
  S02: meta("S02", "stack_lifo", "reverse_all_pushes",
    { en: "Reversing all pushes, ignoring when pops happen", bn: "pop কখন হল না দেখে সব push উল্টে দেওয়া" },
    { en: "reversed the full push order without following when each pop happened", bn: "কখন কোন pop হল না দেখে পুরো push-ক্রম উল্টে দিয়েছ" },
    { en: "A pop takes the top item at that moment, so pops between pushes change the order.", bn: "pop সেই মুহূর্তের উপরের জিনিসটা নেয়, তাই push-এর মাঝে pop হলে ক্রম বদলায়।" },
    { en: "Simulate the operations one at a time.", bn: "একটা একটা করে অপারেশনগুলো করে দেখো।" }),
};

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
