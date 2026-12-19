// Synthetic class history, produced by running scripted answers through the real engine and memory writes.
// Attempt ids are deterministic, so seeding twice changes nothing (duplicates are detected and skipped).
import "server-only";
import { lcm, format } from "../engine/fractions";
import { MISCONCEPTIONS, correctAnswer } from "../engine/misconceptions";
import { generateQuestion, seededRandom } from "../engine/questions";
import type { MisconceptionId, Question } from "../engine/types";
import { CONCEPTS } from "../engine/concepts/registry";
import type { Canonical, ThemeId } from "../engine/concepts/types";
import { _test as sqlT } from "../engine/concepts/sql";
import { _test as stackT } from "../engine/concepts/stack";
import { MISCONCEPTION_CONCEPT, type Presentation } from "../engine/types";
import { signCanonical } from "../question-token";
import { CLASS, COHORT } from "../roster";
import { saveProfile } from "./profile";
import { answerQuestion, examSummary } from "./studio";
import type { Preferences, Profile } from "../validation";
import { submitAttempt } from "./learner";

type Step = { kind: "wrong"; m: MisconceptionId; say: string } | { kind: "right"; m: MisconceptionId | null; how: "working" | "guess" };

const SCRIPTS: Record<string, Step[]> = {
  s02: [{ kind: "wrong", m: "M01", say: "I added the tops and the bottoms" }, { kind: "wrong", m: "M01", say: "added the denominators" }, { kind: "right", m: "M01", how: "working" }],
  s03: [{ kind: "wrong", m: "M01", say: "added the bottoms together" }, { kind: "wrong", m: "M06", say: "I multiplied the numerators and the denominators" }],
  s04: [{ kind: "wrong", m: "M01", say: "I added the denominators" }, { kind: "right", m: "M01", how: "working" }, { kind: "right", m: "M01", how: "working" }],
  s05: [{ kind: "wrong", m: "M02", say: "I multiplied the denominators" }, { kind: "wrong", m: "M01", say: "added the bottom numbers" }, { kind: "right", m: "M01", how: "guess" }],
  s06: [{ kind: "wrong", m: "M01", say: "হর যোগ করেছি" }, { kind: "wrong", m: "M01", say: "added top and bottom" }],
  s07: [{ kind: "wrong", m: "M03", say: "I kept the first denominator" }, { kind: "wrong", m: "M06", say: "multiplied across" }],
  s08: [{ kind: "wrong", m: "M01", say: "added the denominators" }, { kind: "right", m: "M01", how: "working" }, { kind: "right", m: "M01", how: "working" }, { kind: "wrong", m: "M01", say: "added the bottoms again" }],
};

function steps(q: Question): string {
  const L = lcm(q.b, q.d);
  const x = (q.a * L) / q.b, y = (q.c * L) / q.d;
  return `${q.a}/${q.b} = ${x}/${L} and ${q.c}/${q.d} = ${y}/${L}, so ${x}/${L} + ${y}/${L} = ${x + y}/${L}`;
}

export async function seedClass(now = Date.now()) {
  const report: { student: string; attempts: number; skipped: number }[] = [];
  for (const person of CLASS.slice(1)) {
    const script = SCRIPTS[person.id] ?? [];
    const rand = seededRandom(Number(person.id.slice(1)) * 97);
    let written = 0, skipped = 0;
    for (const [i, step] of script.entries()) {
      const at = now - (script.length - i) * 86_400_000 * 1.5 - 3_600_000;
      const target = step.m;
      const q = generateQuestion({ target, rand, idSuffix: `seed${i}` });
      const bug = step.kind === "wrong" ? MISCONCEPTIONS[step.m].rule!(q) : null;
      const answer = bug ? `${bug.n}/${bug.d}` : format(correctAnswer(q));
      const reasoning = step.kind === "wrong" ? step.say : step.how === "guess" ? "I guessed" : steps(q);
      const res = await submitAttempt(person, { token: "", attemptId: `seed-${person.id}-${i + 1}`, answer, reasoning, lang: "en" }, { question: { ...q, target: step.kind === "wrong" ? null : target }, now: at, skipAi: true });
      if (res.duplicate) skipped++;
      else written++;
    }
    report.push({ student: person.name, attempts: written, skipped });
  }
  return report;
}

// ---------- college cohort (Placement Studio, coordinator view) ----------

const L6 = "ABCDEF";
function goodReasoning(q: Canonical): string {
  const p = q.params;
  switch (q.concept) {
    case "probability_basic": return `${p[0]} out of ${p[0] + p[1]} in total`;
    case "sql_join": return p[1] === 1 ? "LEFT JOIN keeps every left row; the unmatched ones get NULL" : "INNER JOIN keeps only matching pairs and drops rows with no match";
    case "sql_groupby": { const x = sqlT.groupNumbers(p); return `sum of the group: ${x.mine.map((r) => r.v).join(" + ")} = ${x.sum}`; }
    case "stack_lifo": return "last in, first out: always take the top";
    default: return "";
  }
}
function wrongAnswer(q: Canonical, m: MisconceptionId): string {
  const p = q.params;
  if (m === "P01") return `${p[0]}/${p[1]}`;
  if (m === "P02") return "1/2";
  if (m === "J01") return String(sqlT.joinNumbers(p).inner);
  if (m === "J02") return String(sqlT.joinNumbers(p).left);
  if (m === "G01") return String(sqlT.groupNumbers(p).count);
  if (m === "G02") return String(sqlT.groupNumbers(p).all);
  if (m === "S01") return stackT.simulate(stackT.ops(p[0])!).queue.map((i) => L6[i]).join(",");
  return "0";
}
const SAY: Partial<Record<MisconceptionId, string>> = {
  P01: "", P02: "it's either one or the other", J01: "I dropped the rows with no match", J02: "it keeps every row",
  G01: "I counted the rows", G02: "added all the rows in the table", S01: "first in first out",
};

type CStep = { m: MisconceptionId; kind: "wrong" | "right"; theme?: ThemeId; pres?: Presentation; daysAgo: number };
const COHORT_PLAN: Record<string, { profile: Profile; prefs: Preferences; steps: CStep[]; exam?: { concept: "stack_lifo" | "sql_groupby"; right: number; total: number } }> = {
  s11: {
    profile: { educationLevel: "college", goal: { discipline: "BSc Data Science", graduationYear: "2028", company: "JPMorgan Chase", role: "Data Analyst", timeline: "6 months", skillLevel: "Beginner" }, subjects: ["sql", "statistics", "quant"], language: "en", displayName: "Vinit" },
    prefs: { interests: ["cricket", "anime", "technology"], customInterests: "", formats: ["real_world", "step_by_step"], disabledThemes: [], personalisation: "interests" },
    // A ten-day story for the demo: probability mastered (green), GROUP BY right only inside a story so still awaiting
    // an exam-format check (amber), and LEFT vs INNER JOIN confused twice, most recently yesterday (red).
    steps: [
      { m: "P01", kind: "wrong", daysAgo: 9 }, { m: "P01", kind: "right", theme: "exam", pres: "standard", daysAgo: 7 },
      { m: "P01", kind: "right", theme: "exam", pres: "standard", daysAgo: 5 },
      { m: "G01", kind: "wrong", daysAgo: 4 }, { m: "G01", kind: "right", theme: "cricket", pres: "themed", daysAgo: 3 },
      { m: "J01", kind: "wrong", daysAgo: 2 }, { m: "J01", kind: "wrong", theme: "cricket", pres: "themed", daysAgo: 1 },
    ],
    exam: { concept: "sql_groupby", right: 2, total: 3 },
  },
  s12: {
    profile: { educationLevel: "placement", goal: { discipline: "B.Tech Computer Science", graduationYear: "2027", company: "Microsoft", role: "Software Development Engineer", timeline: "3 months", skillLevel: "Intermediate" }, subjects: ["dsa", "sql"], language: "en" },
    prefs: { interests: ["gaming"], customInterests: "", formats: ["quizzes"], disabledThemes: [], personalisation: "interests" },
    steps: [{ m: "S01", kind: "wrong", daysAgo: 5 }, { m: "S01", kind: "wrong", theme: "gaming", pres: "themed", daysAgo: 3 }, { m: "J02", kind: "wrong", daysAgo: 2 }],
    exam: { concept: "stack_lifo", right: 2, total: 3 },
  },
  s13: {
    profile: { educationLevel: "college", goal: { discipline: "M.Sc Statistics", graduationYear: "2027", company: "Other", role: "Data Scientist", timeline: "6 months", skillLevel: "Intermediate" }, subjects: ["statistics", "sql"], language: "en" },
    prefs: { interests: ["space"], customInterests: "", formats: ["visual"], disabledThemes: [], personalisation: "surprise" },
    steps: [{ m: "P01", kind: "wrong", daysAgo: 6 }, { m: "G01", kind: "wrong", daysAgo: 4 }, { m: "G01", kind: "right", theme: "technology", pres: "themed", daysAgo: 2 }],
  },
  s14: {
    profile: { educationLevel: "placement", goal: { discipline: "BBA Analytics", graduationYear: "2026", company: "Deloitte", role: "Business Analyst", timeline: "1 month", skillLevel: "Beginner" }, subjects: ["sql", "quant"], language: "en" },
    prefs: { interests: ["football", "music"], customInterests: "", formats: ["real_world"], disabledThemes: [], personalisation: "interests" },
    steps: [{ m: "G02", kind: "wrong", daysAgo: 5 }, { m: "J01", kind: "wrong", daysAgo: 3 }],
    exam: { concept: "sql_groupby", right: 1, total: 3 },
  },
};

export async function seedCohort(now = Date.now()) {
  const report: { student: string; attempts: number; skipped: number }[] = [];
  for (const person of COHORT) {
    const plan = COHORT_PLAN[person.id];
    if (!plan) continue;
    await saveProfile(person.id, { profile: plan.profile, preferences: plan.prefs });
    const rand = seededRandom(Number(person.id.slice(1)) * 131);
    let written = 0, skipped = 0;
    for (const [i, s] of plan.steps.entries()) {
      const concept = MISCONCEPTION_CONCEPT[s.m];
      let q = CONCEPTS[concept].generate({ target: s.kind === "right" ? s.m : null, avoid: [], rand, idSuffix: `seed${i}` });
      if ((s.m === "J01" && q.params[1] !== 1) || (s.m === "J02" && q.params[1] !== 0)) q = { ...q, params: [q.params[0], s.m === "J01" ? 1 : 0] };
      const theme = s.theme ?? "exam";
      const token = signCanonical({ q, theme, presentation: s.pres ?? "standard", mode: "practice", stage: 0 });
      const answer = s.kind === "wrong" ? wrongAnswer(q, s.m) : CONCEPTS[concept].solve(q).answer;
      const reasoning = s.kind === "wrong" ? SAY[s.m] || `${q.params[0]} to ${q.params[1]}` : goodReasoning(q);
      const r = await answerQuestion(person, { token, attemptId: `seed-${person.id}-${i + 1}`, answer, reasoning, lang: "en", deferFeedback: true }, { now: now - s.daysAgo * 86_400_000 - 3_600_000 });
      if (r.duplicate) skipped++;
      else written++;
    }
    if (plan.exam) {
      const ids: string[] = [];
      for (let k = 0; k < plan.exam.total; k++) {
        const q = CONCEPTS[plan.exam.concept].generate({ target: null, avoid: [], rand, idSuffix: `exam${k}` });
        const token = signCanonical({ q, theme: "exam", presentation: "formal", mode: "exam", stage: 0 });
        const right = k < plan.exam.right;
        const answer = right ? CONCEPTS[plan.exam.concept].solve(q).answer : wrongAnswer(q, plan.exam.concept === "stack_lifo" ? "S01" : "G01");
        const id = `00000000-0000-4000-8000-${person.id.padStart(4, "0")}${String(k).padStart(8, "0")}`;
        ids.push(id);
        const r = await answerQuestion(person, { token, attemptId: id, answer, reasoning: right ? goodReasoning(q) : "", lang: "en", deferFeedback: true, ms: 40_000 }, { now: now - 86_400_000 });
        if (r.duplicate) skipped++;
        else written++;
      }
      await examSummary(person, { sessionId: `00000000-0000-4000-9000-${person.id.padStart(12, "0")}`, concept: plan.exam.concept, attemptIds: ids, ms: 120_000, lang: "en" });
    }
    report.push({ student: person.name, attempts: written, skipped });
  }
  return report;
}