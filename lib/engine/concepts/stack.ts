// Stacks: last in, first out. Operation sequences are generated from a seed and simulated in code.
import type { Lang, MisconceptionId } from "../types";
import { MISCONCEPTIONS } from "../misconceptions";
import { anyMatch, isGuess, norm, pickInt, seeded } from "./common";
import type { ConceptDef, ConceptDiagnosis, Presentation, ThemeId } from "./types";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const ITEMS: Partial<Record<ThemeId, { items: string[]; push: string; pop: string; story: { en: string; bn?: string } }>> = {
  exam: { items: LETTERS, push: "push", pop: "pop", story: { en: "The operations below run on an empty stack.", bn: "নিচের অপারেশনগুলো একটা খালি স্ট্যাকে চলে।" } },
  real_world: { items: ["Blue plate", "Red plate", "Green plate", "White plate", "Black plate", "Gold plate"], push: "place on top", pop: "take from the pile", story: { en: "Plates are stacked in a narrow rack; you can only use the top one.", bn: "সরু তাকে প্লেট একটার উপর একটা রাখা; শুধু উপরেরটা নেওয়া যায়।" } },
  anime: { items: ["Wind scroll", "Fire scroll", "Water scroll", "Earth scroll", "Light scroll", "Shadow scroll"], push: "store", pop: "retrieve", story: { en: "A warrior keeps training scrolls in a magical container: the last scroll stored is always the first retrieved.", bn: "এক যোদ্ধা জাদুর পাত্রে প্রশিক্ষণের স্ক্রোল রাখে: শেষে রাখা স্ক্রোলটাই আগে বেরোয়।" } },
  gaming: { items: ["Jump", "Build wall", "Collect coin", "Open door", "Craft sword", "Plant tree"], push: "do", pop: "undo", story: { en: "A game keeps an undo history: each undo reverses the most recent action not yet undone.", bn: "একটা গেম 'আনডু' ইতিহাস রাখে: প্রতিবার আনডু সবচেয়ে সাম্প্রতিক কাজটা ফিরিয়ে দেয়।" } },
  cricket: { items: ["Bat", "Pads", "Gloves", "Helmet", "Thigh guard", "Ball"], push: "pack", pop: "unpack", story: { en: "A kit bag is so narrow that only the item packed last can come out first.", bn: "কিট ব্যাগটা এত সরু যে শেষে রাখা জিনিসটাই আগে বেরোয়।" } },
  technology: { items: ["Home", "Search", "Article", "Video", "Settings", "Profile"], push: "open", pop: "press Back", story: { en: "A browser's Back button returns to pages in last-visited-first order.", bn: "ব্রাউজারের Back বোতাম শেষে দেখা পাতায় আগে ফেরে।" } },
  space: { items: ["Fuel cell", "Water tank", "Oxygen pack", "Food crate", "Tool kit", "Antenna"], push: "load", pop: "unload", story: { en: "A cargo tube on a space station opens at one end only.", bn: "মহাকাশ স্টেশনের মালবাহী নলটা শুধু এক দিকে খোলে।" } },
};

type Op = { op: "push" | "pop"; item?: number };
function ops(seed: number): Op[] | null {
  const rand = seeded(seed);
  const n = pickInt(rand, 4, 5);
  const out: Op[] = [];
  let next = 0, size = 0;
  while (next < n || size > 0) {
    const canPop = size > 0, canPush = next < n;
    if (canPush && (!canPop || rand() < 0.6)) { out.push({ op: "push", item: next++ }); size++; }
    else { out.push({ op: "pop" }); size--; }
    if (out.filter((o) => o.op === "pop").length >= 4) break;
  }
  return out;
}
function simulate(o: Op[]) {
  const st: number[] = [], qu: number[] = [], stack: number[] = [], queue: number[] = [];
  let topAtFirstPop: number | null = null;
  for (const x of o) {
    if (x.op === "push") { st.push(x.item!); qu.push(x.item!); }
    else {
      if (topAtFirstPop === null) topAtFirstPop = st[st.length - 1];
      stack.push(st.pop()!);
      queue.push(qu.shift()!);
    }
  }
  const pushed = o.filter((x) => x.op === "push").map((x) => x.item!);
  const reversed = [...pushed].reverse().slice(0, stack.length);
  return { stack, queue, reversed, topAtFirstPop: topAtFirstPop ?? 0 };
}
const valid = (seed: number) => {
  const o = ops(seed);
  if (!o) return false;
  const s = simulate(o);
  const k = (a: number[]) => a.join(",");
  return s.stack.length >= 3 && new Set([k(s.stack), k(s.queue), k(s.reversed)]).size === 3;
};
const letters = (a: number[]) => a.map((i) => LETTERS[i]).join(",");

function parseSeq(raw: string): string | null {
  const parts = norm(raw).toUpperCase().split(/[\s,>→\-|]+/).filter(Boolean);
  if (!parts.length || !parts.every((p) => /^[A-F]$/.test(p))) return null;
  return parts.join(",");
}

export const stack: ConceptDef = {
  id: "stack_lifo",
  subject: "dsa",
  name: { en: "Stacks (LIFO)", bn: "স্ট্যাক (LIFO)" },
  chapter: { en: "Stacks and queues", bn: "স্ট্যাক ও কিউ" },
  misconceptions: ["S01", "S02"],
  answerKind: "sequence",
  workingFields: [{ key: "topAtFirstPop", label: { en: "Item on top at the first removal (letter)", bn: "প্রথমবার বের করার সময় উপরের জিনিস (অক্ষর)" } }],
  themes: ["exam", "real_world", "anime", "gaming", "cricket", "technology", "space"],

  generate({ target, avoid, rand, difficulty = 1, idSuffix }) {
    for (let i = 0; i < 500; i++) {
      const seed = pickInt(rand, 1, 999_999);
      if (!valid(seed) || avoid.includes(`stack_lifo:${seed}`)) continue;
      return { id: `st_${seed}_${idSuffix ?? Math.floor(rand() * 1e6).toString(36)}`, concept: "stack_lifo", params: [seed], difficulty, target };
    }
    throw new Error("could not generate a stack question");
  },

  present(q, theme, lang: Lang): Presentation {
    const v = ITEMS[theme] ?? ITEMS.exam!;
    const o = ops(q.params[0])!;
    const items = LETTERS.slice(0, o.filter((x) => x.op === "push").length).map((L, i) => (theme === "exam" ? L : `${L}: ${v.items[i]}`));
    return {
      theme, title: theme === "exam" ? "Stack" : v.story.en.split(":")[0],
      prompt: lang === "bn" && v.story.bn
        ? `${v.story.bn} কোন ক্রমে জিনিসগুলো বেরোবে? অক্ষরে লেখো, যেমন C,B,A।`
        : `${v.story.en} In what order are items removed? Answer with the letters, e.g. C,B,A.`,
      exhibit: { kind: "stack_ops", ops: o.map((x) => (x.op === "push" ? { op: "push", item: items[x.item!] } : { op: "pop" })), items },
      renderedParams: [q.params[0]],
    };
  },

  items(q) {
    const o = ops(q.params[0])!;
    return LETTERS.slice(0, o.filter((x) => x.op === "push").length);
  },

  solve(q) {
    const s = simulate(ops(q.params[0])!);
    return {
      answer: letters(s.stack),
      steps: [
        { en: "Follow the operations in order; each removal takes the item currently on top.", bn: "অপারেশনগুলো ক্রমে করো; প্রতিবার উপরের জিনিসটা বেরোয়।" },
        { en: `Removal order: ${letters(s.stack)}.`, bn: `বেরোনোর ক্রম: ${letters(s.stack)}।` },
      ],
    };
  },

  diagnose(q, answer, reasoning, working): ConceptDiagnosis {
    const s = simulate(ops(q.params[0])!);
    const correct = letters(s.stack);
    const seq = parseSeq(answer);
    if (!seq) return { result: "invalid", answer: answer.trim(), correct, candidates: [], confirmed: null, evidence: ["Answer with letters in order, like C,B,A."], explanation: { en: "Answer with the letters in removal order, like C,B,A.", bn: "বেরোনোর ক্রমে অক্ষর লেখো, যেমন C,B,A।" }, clarificationRequired: false, clarification: null };
    if (seq === correct) return { result: "correct", answer: seq, correct, candidates: [], confirmed: null, evidence: ["That is the stack's removal order."], explanation: { en: "That's the right order.", bn: "ক্রমটা ঠিক।" }, clarificationRequired: false, clarification: null };
    const bugs: Partial<Record<MisconceptionId, string>> = { S01: letters(s.queue), S02: letters(s.reversed) };
    const candidates = (Object.keys(bugs) as MisconceptionId[]).filter((k) => bugs[k] === seq);
    const top = String(working?.topAtFirstPop ?? "").trim().toUpperCase();
    const ev: Partial<Record<MisconceptionId, boolean>> = {
      S01: anyMatch(reasoning, [/first in,? first out/, /first in/, /fifo/, /queue/, /same order/, /order (they|it) (came|went|were)/, /first (one|item) (in|pushed|added).{0,30}first/]) || top === LETTERS[s.queue[0]],
      S02: anyMatch(reasoning, [/revers/, /backwards?/, /opposite order/, /উল্টো/]),
    };
    const supported = candidates.filter((k) => ev[k]);
    const evidence = candidates.map((k) => `${seq} is what "${MISCONCEPTIONS[k].name.en}" gives.`);
    if (supported.length === 1) {
      evidence.push("The reasoning or working describes this.");
      return { result: "incorrect", answer: seq, correct, candidates, confirmed: supported[0], evidence, explanation: MISCONCEPTIONS[supported[0]].explanation, clarificationRequired: false, clarification: null };
    }
    return {
      result: "incorrect", answer: seq, correct, candidates, confirmed: null,
      evidence: candidates.length ? evidence : [`${seq} isn't the removal order or a known stack mistake.`],
      explanation: { en: "That isn't the removal order. Explain how you followed the operations.", bn: "বেরোনোর ক্রম ঠিক নয়। অপারেশনগুলো কীভাবে অনুসরণ করলে বলো।" },
      clarificationRequired: true,
      clarification: { en: "Which item was on top when the first removal happened?", bn: "প্রথমবার বের করার সময় কোনটা উপরে ছিল?" },
    };
  },

  understand(q, d, reasoning, working) {
    if (d.result !== "correct") return { status: "not_applicable", method: null, guessed: isGuess(reasoning), checks: [] };
    const s = simulate(ops(q.params[0])!);
    const guessed = isGuess(reasoning);
    const w = String(working?.topAtFirstPop ?? "").trim().toUpperCase() === LETTERS[s.topAtFirstPop];
    const t = anyMatch(reasoning, [
      /lifo/, /last in,? first out/, /\btop\b/, /most recent/, /latest/, /শেষে/, /উপরে/,
      /last (one|item|thing|element|plate|scroll|page|action)?\s*(in|pushed|added|stored|packed|placed|loaded|opened|done)\b.{0,40}\b(first|out first|comes? out|leaves?|removed|popped)/,
      /(newest|last added|last pushed).{0,30}(first|out)/, /pop(ped|s)? (the )?(last|newest)/,
    ]);
    const checks = [w ? "Working: the top item at the first removal is right." : "", t ? "Reasoning uses last-in, first-out." : "", guessed ? "The student says they guessed." : "", !w && !t && !guessed ? "No reasoning about the stack was given." : ""].filter(Boolean);
    const method = w ? "working" : t ? "reasoning" : null;
    return { status: method && !guessed ? "verified" : "unverified", method: method && !guessed ? method : null, guessed, checks };
  },

  describe: (p) => `stack removal order, sequence ${p[0] % 1000}`,
  trap(q) {
    const s = simulate(ops(q.params[0])!);
    return `${letters(s.queue)} (queue order) vs ${letters(s.stack)}`;
  },
};

export const _test = { ops, simulate, valid };
