// Personalised learning engine through the real services and lib/memory.ts (local test adapter).
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

vi.stubEnv("MEMORY_MODE", "local-test");
vi.stubEnv("LOCAL_TEST_LEARN_DELAY_MS", "0");
vi.stubEnv("SESSION_SECRET", "integration-test-secret-123456");

type Studio = typeof import("@/lib/services/studio");
let S: Studio, P: typeof import("@/lib/services/profile"), M: typeof import("@/lib/memory"), C: typeof import("@/lib/services/challenge");
let T: typeof import("@/lib/services/teacher"), I: typeof import("@/lib/services/insights"), Tok: typeof import("@/lib/question-token");
let R: typeof import("@/lib/engine/concepts/registry"), L: typeof import("@/lib/services/learner");
const { COHORT } = await import("@/lib/roster");
const vinit = COHORT[0];

beforeAll(async () => {
  S = await import("@/lib/services/studio");
  P = await import("@/lib/services/profile");
  M = await import("@/lib/memory");
  C = await import("@/lib/services/challenge");
  T = await import("@/lib/services/teacher");
  I = await import("@/lib/services/insights");
  Tok = await import("@/lib/question-token");
  R = await import("@/lib/engine/concepts/registry");
  L = await import("@/lib/services/learner");
});
beforeEach(async () => {
  for (const p of COHORT) await M.forget({ kind: "student", id: p.id });
});

const profile = {
  educationLevel: "college" as const,
  goal: { discipline: "BSc Data Science", graduationYear: "2028", company: "JPMorgan Chase", role: "Data Analyst" },
  subjects: ["sql", "statistics"], language: "en" as const,
};
const prefs = { interests: ["cricket", "anime", "technology"], customInterests: "", formats: ["real_world"], disabledThemes: [], personalisation: "interests" as const };

async function answer(token: string, ans: string, reasoning: string, working?: Record<string, string>, extra: Partial<{ deferFeedback: boolean }> = {}) {
  return S.answerQuestion(vinit, { token, attemptId: randomUUID(), answer: ans, reasoning, working, lang: "en", deferFeedback: false, ...extra });
}
function solveOf(token: string) {
  const t = Tok.readCanonical(token);
  return R.CONCEPTS[t.q.concept].solve(t.q).answer;
}

describe("profile memory", () => {
  it("saves, reads back, edits and deletes preferences in the student's own space", async () => {
    await P.saveProfile(vinit.id, { profile, preferences: prefs });
    let got = await P.getProfile(vinit.id);
    expect(got.profile?.goal.role).toBe("Data Analyst");
    expect(got.preferences?.interests).toEqual(["cricket", "anime", "technology"]);
    await P.saveProfile(vinit.id, { preferences: { ...prefs, interests: ["gaming"] } });
    got = await P.getProfile(vinit.id);
    expect(got.preferences?.interests).toEqual(["gaming"]);
    const del = await P.deleteProfilePart(vinit.id, "preferences");
    expect(del.verified).toBe(true);
    expect((await P.getProfile(vinit.id)).profile?.goal.role).toBe("Data Analyst");
  });
});

describe("interest-based questions and Change the theme", () => {
  it("uses a student interest, and re-theming keeps the numbers and answer without saving an attempt", async () => {
    await P.saveProfile(vinit.id, { profile, preferences: prefs });
    const n = await S.nextQuestion(vinit, { concept: "probability_basic", mode: "practice", lang: "en" });
    expect(["cricket", "anime", "technology"]).toContain(n.question.interestTheme);
    const answerBefore = solveOf(n.question.token);
    const re = S.retheme(n.question.token, "gaming", "en");
    expect(re.validatedParameters).toEqual(n.question.validatedParameters);
    expect(re.questionId).toBe(n.question.questionId);
    expect(solveOf(re.token)).toBe(answerBefore);
    const { state } = await L.loadLearner({ kind: "student", id: vinit.id });
    expect(state.attempts).toHaveLength(0);
  });
});

describe("placement practice remembers the exact SQL misconception", () => {
  it("LEFT vs INNER confusion is saved and the next SQL session starts there", async () => {
    await P.saveProfile(vinit.id, { profile, preferences: prefs });
    let n = await S.nextQuestion(vinit, { concept: "sql_join", mode: "practice", lang: "en" });
    let t = Tok.readCanonical(n.question.token);
    // Make it a LEFT JOIN question for the scenario.
    for (let i = 0; i < 20 && t.q.params[1] !== 1; i++) { n = await S.nextQuestion(vinit, { concept: "sql_join", mode: "practice", lang: "en" }); t = Tok.readCanonical(n.question.token); }
    const { _test } = await import("@/lib/engine/concepts/sql");
    const x = _test.joinNumbers(t.q.params);
    const r = await answer(n.question.token, String(x.inner), "I dropped the rows with no match");
    expect(r.duplicate).toBe(false);
    if (r.duplicate || r.deferred) throw new Error("expected feedback");
    expect(r.diagnosis.confirmed).toBe("J01");
    const back = await S.nextQuestion(vinit, { concept: "sql_join", mode: "practice", lang: "en" });
    expect(back.plan).toMatchObject({ mode: "targeted", target: "J01" });
    expect(back.plan.why?.en).toMatch(/Today you dropped the left-table rows/);
  });
});

describe("Interest Transfer Test", () => {
  it("themed success alone does not master; a formal verified answer does", async () => {
    await P.saveProfile(vinit.id, { profile, preferences: prefs });
    // a confirmed probability misconception first
    const first = await S.nextQuestion(vinit, { concept: "probability_basic", mode: "practice", lang: "en" });
    const p = Tok.readCanonical(first.question.token).q.params;
    await answer(first.question.token, `${p[0]}/${p[1]}`, `${p[0]} to ${p[1]}`);
    const steps: [1 | 2 | 3, string][] = [[1, "themed"], [2, "transfer"]];
    for (const [stage, pres] of steps) {
      const q = await S.nextQuestion(vinit, { concept: "probability_basic", mode: "practice", stage, lang: "en" });
      expect(q.question.presentation).toBe(pres);
      const qp = Tok.readCanonical(q.question.token).q.params;
      await answer(q.question.token, solveOf(q.question.token), `${qp[0]} out of ${qp[0] + qp[1]} in total`);
    }
    let { state } = await L.loadLearner({ kind: "student", id: vinit.id });
    expect(state.misconceptions.P01).toMatchObject({ status: "VERIFICATION_REQUIRED", needsIndependent: true });
    const s3 = await S.nextQuestion(vinit, { concept: "probability_basic", mode: "practice", stage: 3, lang: "en" });
    expect(s3.question).toMatchObject({ presentation: "formal", interestTheme: "exam" });
    const q3 = Tok.readCanonical(s3.question.token).q.params;
    const r3 = await answer(s3.question.token, solveOf(s3.question.token), `${q3[0]} out of ${q3[0] + q3[1]} in total`);
    if (r3.duplicate || r3.deferred) throw new Error("expected feedback");
    expect(r3.transitions).toContainEqual({ id: "P01", from: "VERIFICATION_REQUIRED", to: "MASTERED" });
    ({ state } = await L.loadLearner({ kind: "student", id: vinit.id }));
    expect(state.misconceptions.P01!.correction.done).toBe(true);
    const report = await S.transferReport(vinit, "probability_basic");
    expect(report.verdict).toBe("transfer_confirmed");
  });
});

describe("exam mode", () => {
  it("defers feedback, then summarises and records the session", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const q = await S.nextQuestion(vinit, { concept: "stack_lifo", mode: "exam", lang: "en" });
      expect(q.question.presentation).toBe("formal");
      expect(q.plan.why).toBeNull();
      const id = randomUUID();
      ids.push(id);
      const r = await S.answerQuestion(vinit, { token: q.question.token, attemptId: id, answer: i === 0 ? "A,B,C" : solveOf(q.question.token), reasoning: "last in first out", lang: "en", deferFeedback: true, ms: 20_000 });
      expect(r).toMatchObject({ deferred: true });
    }
    const sum = await S.examSummary(vinit, { sessionId: randomUUID(), concept: "stack_lifo", attemptIds: ids, ms: 60_000, lang: "en" });
    expect(sum.total).toBe(3);
    expect(sum.correct).toBeGreaterThanOrEqual(2);
    expect(sum.items[0].correctAnswer).toMatch(/^[A-F](,[A-F])+$/);
    const coord = await T.placementOverview();
    expect(coord.students.find((s) => s.id === vinit.id)).toMatchObject({ mockAssessments: 1 });
    expect(JSON.stringify(coord)).not.toMatch(/cricket|anime/); // interests never reach staff views
  });
});

describe("visual challenge and insights", () => {
  it("spot-the-mistake requires reasoning before confirming", async () => {
    const item = C.spotNew("en");
    const id = randomUUID();
    const none = await C.spotCheck(vinit, { token: item.token, attemptId: id, choice: "no_mistake", reasoning: "" });
    expect(none.needReasoning).toBe(true);
    const t = Tok.readCanonical(item.token);
    const variant = t.q.params[5];
    const choice = (["denominator_addition", "incorrect_simplification", "no_mistake"] as const)[variant];
    const r = await C.spotCheck(vinit, { token: item.token, attemptId: id, choice, reasoning: "the denominators must be made common first, and the simplification divides by the hcf" });
    expect(r).toMatchObject({ correct: true });
  });
  it("insights refuse to compare formats without enough attempts", async () => {
    const ins = await I.learningInsights(vinit);
    expect(ins.enoughOverall).toBe(false);
  });
});
