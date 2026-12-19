// SQL joins and GROUP BY. Tables are generated deterministically from a seed, and results are computed in code,
// so every answer is exact. Themes only rename tables and columns; the numbers never change.
import type { Lang, MisconceptionId } from "../types";
import { MISCONCEPTIONS } from "../misconceptions";
import { anyMatch, isGuess, num, parseCount, pickInt, seeded } from "./common";
import type { Canonical, ConceptDef, ConceptDiagnosis, DataTable, Presentation, ThemeId } from "./types";

// ---------- vocabulary per theme (invented names only) ----------
type JoinVocab = { left: string; leftId: string; leftName: string; right: string; rightCol: string; names: string[]; things: string[] };
const JOIN: Partial<Record<ThemeId, JoinVocab>> = {
  exam: { left: "customers", leftId: "customer_id", leftName: "name", right: "orders", rightCol: "item", names: ["C1", "C2", "C3", "C4", "C5", "C6"], things: ["pen", "book", "lamp", "bag", "mug", "cap", "kite", "fan"] },
  real_world: { left: "employees", leftId: "emp_id", leftName: "name", right: "projects", rightCol: "project", names: ["Asha", "Bilal", "Chitra", "Dev", "Esha", "Farid"], things: ["Payroll", "Audit", "Website", "Survey", "Billing", "Training", "Inventory", "Support"] },
  cricket: { left: "players", leftId: "player_id", leftName: "name", right: "centuries", rightCol: "venue", names: ["Arjun", "Bunty", "Chiku", "Deep", "Eshan", "Faiz"], things: ["Eden Gardens", "Wankhede", "Chepauk", "Kotla", "Barabati", "Green Park", "Mohali", "Ekana"] },
  football: { left: "players", leftId: "player_id", leftName: "name", right: "goals", rightCol: "match", names: ["Rohit", "Sunil", "Tanmay", "Uday", "Vikram", "Wasim"], things: ["Derby", "Final", "Friendly", "Semi", "Opener", "Cup tie", "Replay", "League"] },
  anime: { left: "trainees", leftId: "trainee_id", leftName: "name", right: "missions", rightCol: "mission", names: ["Kaito", "Rin", "Sora", "Hana", "Ren", "Yuki"], things: ["River Gate", "Sky Tower", "Iron Valley", "Moon Shrine", "Ember Pass", "Frost Cave", "Cloud Bridge", "Stone Hall"] },
  gaming: { left: "players", leftId: "player_id", leftName: "gamer_tag", right: "quests", rightCol: "quest", names: ["NovaFox", "PixelRaj", "ByteMira", "ZenoX", "LumaK", "Orbit7"], things: ["Dragon Keep", "Lost Mine", "Sky Race", "Crystal Run", "Dark Forest", "Ice Fort", "Lava Pit", "Star Gate"] },
  technology: { left: "users", leftId: "user_id", leftName: "name", right: "devices", rightCol: "device", names: ["u1", "u2", "u3", "u4", "u5", "u6"], things: ["laptop", "phone", "tablet", "watch", "router", "camera", "speaker", "drone"] },
};

type GroupVocab = { table: string; entity: string; group: string; value: string; groups: string[]; entities: string[] };
const GROUP: Partial<Record<ThemeId, GroupVocab>> = {
  exam: { table: "records", entity: "id", group: "category", value: "amount", groups: ["A", "B", "C"], entities: ["r1", "r2", "r3", "r4", "r5", "r6", "r7", "r8"] },
  real_world: { table: "sales", entity: "employee", group: "department", value: "amount", groups: ["Retail", "Online", "Wholesale"], entities: ["Asha", "Bilal", "Chitra", "Dev", "Esha", "Farid", "Gita", "Hari"] },
  cricket: { table: "innings", entity: "player", group: "team", value: "runs", groups: ["Kolkata", "Mumbai", "Chennai"], entities: ["Arjun", "Bunty", "Chiku", "Deep", "Eshan", "Faiz", "Gaurav", "Hiten"] },
  football: { table: "season_goals", entity: "player", group: "club", value: "goals", groups: ["East FC", "West FC", "North FC"], entities: ["Rohit", "Sunil", "Tanmay", "Uday", "Vikram", "Wasim", "Yash", "Zubin"] },
  anime: { table: "missions", entity: "trainee", group: "squad", value: "xp", groups: ["Flame", "Tide", "Gale"], entities: ["Kaito", "Rin", "Sora", "Hana", "Ren", "Yuki", "Aoi", "Taro"] },
  gaming: { table: "scores", entity: "player", group: "guild", value: "points", groups: ["Phoenix", "Kraken", "Golem"], entities: ["NovaFox", "PixelRaj", "ByteMira", "ZenoX", "LumaK", "Orbit7", "Rift", "Echo"] },
  technology: { table: "tickets", entity: "engineer", group: "team", value: "hours", groups: ["Backend", "Mobile", "Data"], entities: ["e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8"] },
};

// ---------- SQL JOIN ----------
type JoinData = { n: number; counts: number[]; things: number[] };
function joinData(seed: number): JoinData | null {
  const rand = seeded(seed);
  const n = pickInt(rand, 4, 6);
  const counts = Array.from({ length: n }, () => [0, 1, 1, 2][pickInt(rand, 0, 3)]);
  const zeros = counts.filter((c) => c === 0).length;
  const extras = counts.reduce((s, c) => s + Math.max(0, c - 1), 0);
  if (zeros < 1 || extras < 1 || extras === zeros || zeros === n) return null;
  const total = counts.reduce((s, c) => s + c, 0);
  return { n, counts, things: Array.from({ length: total }, (_, i) => (i * 3 + pickInt(rand, 0, 7)) % 8) };
}
function joinNumbers(p: number[]) {
  const d = joinData(p[0])!;
  const inner = d.counts.reduce((s, c) => s + c, 0);
  const zeros = d.counts.filter((c) => c === 0).length;
  const left = inner + zeros;
  const matchedLeft = d.n - zeros;
  return { d, inner, left, zeros, matchedLeft, isLeft: p[1] === 1 };
}

export const sqlJoin: ConceptDef = {
  id: "sql_join",
  subject: "sql",
  name: { en: "SQL joins: INNER vs LEFT", bn: "SQL জয়েন: INNER বনাম LEFT" },
  chapter: { en: "Joins", bn: "জয়েন" },
  misconceptions: ["J01", "J02", "J03"],
  answerKind: "number",
  workingFields: [
    { key: "matched", label: { en: "Matching pairs", bn: "মেলা জোড়া" } },
    { key: "unmatched", label: { en: "Left rows with no match", bn: "মিল-না-থাকা বাঁ সারি" } },
    { key: "total", label: { en: "Rows returned", bn: "মোট সারি" } },
  ],
  themes: ["exam", "real_world", "cricket", "football", "anime", "gaming", "technology"],

  generate({ target, avoid, rand, difficulty = 1, idSuffix }) {
    const type = target === "J02" ? 0 : target === "J01" ? 1 : rand() < 0.5 ? 0 : 1;
    for (let i = 0; i < 500; i++) {
      const seed = pickInt(rand, 1, 999_999);
      if (!joinData(seed) || avoid.includes(`sql_join:${seed}-${type}`)) continue;
      return { id: `sj_${seed}_${type}_${idSuffix ?? Math.floor(rand() * 1e6).toString(36)}`, concept: "sql_join", params: [seed, type], difficulty, target };
    }
    throw new Error("could not generate a join question");
  },

  present(q, theme, lang: Lang): Presentation {
    const v = JOIN[theme] ?? JOIN.exam!;
    const { d, isLeft } = joinNumbers(q.params);
    const leftRows = d.counts.map((_, i) => [i + 1, v.names[i]]);
    const rightRows: (string | number)[][] = [];
    let t = 0;
    d.counts.forEach((c, i) => { for (let k = 0; k < c; k++) rightRows.push([i + 1, v.things[d.things[t++]]]); });
    rightRows.sort((x, y) => String(x[1]).localeCompare(String(y[1])));
    const tables: DataTable[] = [
      { name: v.left, columns: [v.leftId, v.leftName], rows: leftRows },
      { name: v.right, columns: [v.leftId, v.rightCol], rows: rightRows },
    ];
    const kind = isLeft ? "LEFT JOIN" : "INNER JOIN";
    const query = `SELECT l.${v.leftName}, r.${v.rightCol}\nFROM ${v.left} l\n${kind} ${v.right} r ON l.${v.leftId} = r.${v.leftId};`;
    return {
      theme, title: `${kind}: ${v.left} and ${v.right}`,
      prompt: lang === "bn" ? `নিচের দুটো টেবিলে এই কোয়েরি চালালে কতগুলো সারি আসবে?` : `How many rows does this query return on the two tables below?`,
      exhibit: { kind: "tables", tables, query },
      renderedParams: [q.params[0], q.params[1]],
    };
  },

  solve(q) {
    const x = joinNumbers(q.params);
    return {
      answer: String(x.isLeft ? x.left : x.inner),
      steps: [
        { en: `Matching pairs (one output row each): ${x.inner}.`, bn: `মেলা জোড়া (প্রতিটায় একটা সারি): ${x.inner}।` },
        x.isLeft
          ? { en: `LEFT JOIN also keeps the ${x.zeros} left row${x.zeros === 1 ? "" : "s"} with no match (NULLs on the right): ${x.inner} + ${x.zeros} = ${x.left}.`, bn: `LEFT JOIN মিল-না-থাকা ${x.zeros}টা বাঁ সারিও রাখে (ডানে NULL): ${x.inner} + ${x.zeros} = ${x.left}।` }
          : { en: `INNER JOIN drops the ${x.zeros} unmatched left row${x.zeros === 1 ? "" : "s"}: ${x.inner} rows.`, bn: `INNER JOIN মিল-না-থাকা ${x.zeros}টা বাঁ সারি বাদ দেয়: ${x.inner}টা সারি।` },
      ],
    };
  },

  diagnose(q, answer, reasoning, working): ConceptDiagnosis {
    const x = joinNumbers(q.params);
    const correct = x.isLeft ? x.left : x.inner;
    const val = parseCount(answer);
    if (val === null) return { result: "invalid", answer: answer.trim(), correct: String(correct), candidates: [], confirmed: null, evidence: ["Answer with a whole number of rows."], explanation: { en: "Answer with a whole number of rows.", bn: "সারির সংখ্যা পূর্ণসংখ্যায় লেখো।" }, clarificationRequired: false, clarification: null };
    if (val === correct) return { result: "correct", answer: String(val), correct: String(correct), candidates: [], confirmed: null, evidence: [`${val} rows is right.`], explanation: { en: "That's the right number of rows.", bn: "সারির সংখ্যা ঠিক।" }, clarificationRequired: false, clarification: null };
    const bugs: Partial<Record<MisconceptionId, number>> = x.isLeft ? { J01: x.inner, J03: x.d.n } : { J02: x.left, J03: x.matchedLeft };
    const candidates = (Object.keys(bugs) as MisconceptionId[]).filter((k) => bugs[k] === val);
    const total = num(working?.total), matched = num(working?.matched), unmatched = num(working?.unmatched);
    const ev: Partial<Record<MisconceptionId, boolean>> = {
      J01: anyMatch(reasoning, [/(drop|remove|ignore|exclude|skip)\w*.*(no match|unmatched|null|without)/, /only (the )?match/, /same as inner/]) || (total === x.inner && unmatched === 0),
      J02: anyMatch(reasoning, [/(keep|include|show)\w*.*(no match|unmatched|every|all)/, /every (row|one|player|customer|employee|trainee|user)/, /all (the )?(rows|players|customers|employees|trainees|users)/]) || (total === x.left),
      J03: anyMatch(reasoning, [/(one|1) (row )?(per|for each|for every)/, /each .* once/, /counted each .* once/]) || (matched !== undefined && matched === x.matchedLeft),
    };
    const supported = candidates.filter((k) => ev[k]);
    const evidence = candidates.map((k) => `${val} is what "${MISCONCEPTIONS[k].name.en}" gives.`);
    if (supported.length === 1) {
      evidence.push("The reasoning or working describes this.");
      return { result: "incorrect", answer: String(val), correct: String(correct), candidates, confirmed: supported[0], evidence, explanation: MISCONCEPTIONS[supported[0]].explanation, clarificationRequired: false, clarification: null };
    }
    return {
      result: "incorrect", answer: String(val), correct: String(correct), candidates, confirmed: null,
      evidence: candidates.length ? evidence : [`${val} doesn't match the result or a known join mistake.`],
      explanation: { en: "Not the right row count. Show how you counted.", bn: "সারির সংখ্যা ঠিক নয়। কীভাবে গুনলে দেখাও।" },
      clarificationRequired: true,
      clarification: { en: "Fill in the matching pairs, the left rows with no match, and the rows returned.", bn: "মেলা জোড়া, মিল-না-থাকা বাঁ সারি আর মোট সারি লেখো।" },
    };
  },

  understand(q, d, reasoning, working) {
    if (d.result !== "correct") return { status: "not_applicable", method: null, guessed: isGuess(reasoning), checks: [] };
    const x = joinNumbers(q.params);
    const guessed = isGuess(reasoning);
    const w = num(working?.matched) === x.inner && num(working?.total) === (x.isLeft ? x.left : x.inner) && (!x.isLeft || num(working?.unmatched) === x.zeros);
    const t = anyMatch(reasoning, x.isLeft ? [/null/, /no match/, /unmatched/, /keeps? (all|every)/] : [/only (the )?match/, /drops?/, /no match/, /unmatched/, /both tables/]);
    const checks = [w ? "Working counts the matching pairs and unmatched rows correctly." : "", t ? "Reasoning explains how unmatched rows are treated." : "", guessed ? "The student says they guessed." : "", !w && !t && !guessed ? "No explanation of matching was given." : ""].filter(Boolean);
    const method = w ? "working" : t ? "reasoning" : null;
    return { status: method && !guessed ? "verified" : "unverified", method: method && !guessed ? method : null, guessed, checks };
  },

  describe: (p) => `${p[1] === 1 ? "LEFT" : "INNER"} JOIN row count, table set ${p[0] % 1000}`,
  trap(q) {
    const x = joinNumbers(q.params);
    return x.isLeft ? `${x.inner} (as if INNER JOIN) vs ${x.left}` : `${x.left} (keeping unmatched rows) vs ${x.inner}`;
  },
};

// ---------- SQL GROUP BY ----------
type GroupData = { rows: { g: number; v: number }[]; ask: number };
function groupData(seed: number): GroupData | null {
  const rand = seeded(seed);
  const n = pickInt(rand, 6, 8);
  const rows = Array.from({ length: n }, () => ({ g: pickInt(rand, 0, 2), v: pickInt(rand, 2, 12) * 5 }));
  const ask = pickInt(rand, 0, 2);
  const mine = rows.filter((r) => r.g === ask);
  if (mine.length < 2 || new Set(rows.map((r) => r.g)).size < 3) return null;
  const sum = mine.reduce((s, r) => s + r.v, 0), all = rows.reduce((s, r) => s + r.v, 0);
  const vals = [sum, mine.length, all, mine[0].v];
  if (new Set(vals).size !== vals.length) return null;
  return { rows, ask };
}
function groupNumbers(p: number[]) {
  const d = groupData(p[0])!;
  const mine = d.rows.filter((r) => r.g === d.ask);
  return { d, sum: mine.reduce((s, r) => s + r.v, 0), count: mine.length, all: d.rows.reduce((s, r) => s + r.v, 0), first: mine[0].v, mine };
}

export const sqlGroupBy: ConceptDef = {
  id: "sql_groupby",
  subject: "sql",
  name: { en: "SQL GROUP BY with SUM", bn: "SQL GROUP BY আর SUM" },
  chapter: { en: "Aggregation", bn: "অ্যাগ্রিগেশন" },
  misconceptions: ["G01", "G02", "G03"],
  answerKind: "number",
  workingFields: [
    { key: "rows", label: { en: "Rows in that group", bn: "ওই দলের সারি" } },
    { key: "sum", label: { en: "Sum of their values", bn: "মানগুলোর যোগফল" } },
  ],
  themes: ["exam", "real_world", "cricket", "football", "anime", "gaming", "technology"],

  generate({ target, avoid, rand, difficulty = 1, idSuffix }) {
    for (let i = 0; i < 500; i++) {
      const seed = pickInt(rand, 1, 999_999);
      if (!groupData(seed) || avoid.includes(`sql_groupby:${seed}`)) continue;
      return { id: `sg_${seed}_${idSuffix ?? Math.floor(rand() * 1e6).toString(36)}`, concept: "sql_groupby", params: [seed], difficulty, target };
    }
    throw new Error("could not generate a GROUP BY question");
  },

  present(q, theme, lang: Lang): Presentation {
    const v = GROUP[theme] ?? GROUP.exam!;
    const { d } = groupNumbers(q.params);
    const rows = d.rows.map((r, i) => [v.entities[i], v.groups[r.g], r.v]);
    const query = `SELECT ${v.group}, SUM(${v.value}) AS total_${v.value}\nFROM ${v.table}\nGROUP BY ${v.group};`;
    return {
      theme, title: `GROUP BY ${v.group}`,
      prompt: lang === "bn" ? `এই কোয়েরিতে "${v.groups[d.ask]}"-এর পাশে কোন মান দেখাবে?` : `What value does this query show for ${v.group} "${v.groups[d.ask]}"?`,
      exhibit: { kind: "tables", tables: [{ name: v.table, columns: [v.entity, v.group, v.value], rows }], query },
      renderedParams: [q.params[0]],
    };
  },

  solve(q) {
    const x = groupNumbers(q.params);
    return {
      answer: String(x.sum),
      steps: [
        { en: `GROUP BY keeps the ${x.count} rows of that group together.`, bn: `GROUP BY ওই দলের ${x.count}টা সারি একসঙ্গে রাখে।` },
        { en: `SUM adds their values: ${x.mine.map((r) => r.v).join(" + ")} = ${x.sum}.`, bn: `SUM মানগুলো যোগ করে: ${x.mine.map((r) => r.v).join(" + ")} = ${x.sum}।` },
      ],
    };
  },

  diagnose(q, answer, reasoning, working): ConceptDiagnosis {
    const x = groupNumbers(q.params);
    const val = parseCount(answer);
    if (val === null) return { result: "invalid", answer: answer.trim(), correct: String(x.sum), candidates: [], confirmed: null, evidence: ["Answer with a whole number."], explanation: { en: "Answer with a whole number.", bn: "পূর্ণসংখ্যায় উত্তর দাও।" }, clarificationRequired: false, clarification: null };
    if (val === x.sum) return { result: "correct", answer: String(val), correct: String(x.sum), candidates: [], confirmed: null, evidence: [`${val} is the group's sum.`], explanation: { en: "That's the group total.", bn: "দলের যোগফল ঠিক।" }, clarificationRequired: false, clarification: null };
    const bugs: Partial<Record<MisconceptionId, number>> = { G01: x.count, G02: x.all, G03: x.first };
    const candidates = (Object.keys(bugs) as MisconceptionId[]).filter((k) => bugs[k] === val);
    const ev: Partial<Record<MisconceptionId, boolean>> = {
      G01: anyMatch(reasoning, [/count/, /number of rows/, /how many rows/, /গুন/]) || num(working?.sum) === x.count,
      G02: anyMatch(reasoning, [/all (the )?rows/, /whole table/, /every row/, /everything/, /all of them/]) || num(working?.sum) === x.all,
      G03: anyMatch(reasoning, [/first/, /only one/, /top row/, /just (the|one)/]) || num(working?.sum) === x.first,
    };
    const supported = candidates.filter((k) => ev[k]);
    const evidence = candidates.map((k) => `${val} is what "${MISCONCEPTIONS[k].name.en}" gives.`);
    if (supported.length === 1) {
      evidence.push("The reasoning or working describes this.");
      return { result: "incorrect", answer: String(val), correct: String(x.sum), candidates, confirmed: supported[0], evidence, explanation: MISCONCEPTIONS[supported[0]].explanation, clarificationRequired: false, clarification: null };
    }
    return {
      result: "incorrect", answer: String(val), correct: String(x.sum), candidates, confirmed: null,
      evidence: candidates.length ? evidence : [`${val} doesn't match the group total or a known mistake.`],
      explanation: { en: "That isn't the group total. Show how you got it.", bn: "দলের যোগফল ঠিক নয়। কীভাবে পেলে দেখাও।" },
      clarificationRequired: true,
      clarification: { en: "How many rows are in that group, and what do their values add up to?", bn: "ওই দলে কতগুলো সারি, আর তাদের মানের যোগফল কত?" },
    };
  },

  understand(q, d, reasoning, working) {
    if (d.result !== "correct") return { status: "not_applicable", method: null, guessed: isGuess(reasoning), checks: [] };
    const x = groupNumbers(q.params);
    const guessed = isGuess(reasoning);
    const w = num(working?.rows) === x.count && num(working?.sum) === x.sum;
    const vals = x.mine.map((r) => r.v);
    const t = anyMatch(reasoning, [new RegExp(vals.join("\\s*\\+\\s*")), new RegExp(`(sum|add|total).*\\b${x.sum}\\b`)]);
    const checks = [w ? "Working: rows and sum of the group are right." : "", t ? "Reasoning adds the group's values." : "", guessed ? "The student says they guessed." : "", !w && !t && !guessed ? "No calculation was shown." : ""].filter(Boolean);
    const method = w ? "working" : t ? "reasoning" : null;
    return { status: method && !guessed ? "verified" : "unverified", method: method && !guessed ? method : null, guessed, checks };
  },

  describe: (p) => `GROUP BY with SUM, table set ${p[0] % 1000}`,
  trap(q) {
    const x = groupNumbers(q.params);
    return `${x.count} (COUNT) or ${x.all} (whole table) vs ${x.sum}`;
  },
};

export const _test = { joinData, groupData, joinNumbers, groupNumbers };
export type { Canonical };
