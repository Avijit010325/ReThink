// End-to-end learning loop through the real services and lib/memory.ts, on the explicit local test adapter.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { lcm } from "@/lib/engine/fractions";
import { makeQuestion } from "@/lib/engine/questions";
import type { Question } from "@/lib/engine/types";

vi.stubEnv("MEMORY_MODE", "local-test");
vi.stubEnv("LOCAL_TEST_LEARN_DELAY_MS", "0");
vi.stubEnv("SESSION_SECRET", "integration-test-secret-123456");

type Learner = typeof import("@/lib/services/learner");
type Inspector = typeof import("@/lib/services/inspector");
type Teacher = typeof import("@/lib/services/teacher");
type Memory = typeof import("@/lib/memory");
let L: Learner, I: Inspector, T: Teacher, M: Memory;
const { CLASS } = await import("@/lib/roster");
const debu = CLASS[0], riya = CLASS[1];
const DAY = 86_400_000;

beforeAll(async () => {
  L = await import("@/lib/services/learner");
  I = await import("@/lib/services/inspector");
  T = await import("@/lib/services/teacher");
  M = await import("@/lib/memory");
});
beforeEach(async () => {
  for (const p of CLASS) await M.forget({ kind: "student", id: p.id });
});

const working = (q: Question) => {
  const Lc = lcm(q.b, q.d);
  return `${q.a}/${q.b} = ${(q.a * Lc) / q.b}/${Lc} and ${q.c}/${q.d} = ${(q.c * Lc) / q.d}/${Lc}`;
};
const answerOf = (q: { a: number; b: number; c: number; d: number }) => {
  const Lc = lcm(q.b, q.d);
  return `${(q.a * Lc) / q.b + (q.c * Lc) / q.d}/${Lc}`;
};
async function submit(p = debu, q: Question, answer: string, reasoning: string, extra: Partial<Parameters<Learner["submitAttempt"]>[1]> = {}, now = Date.now()) {
  return L.submitAttempt(p, { token: "", attemptId: randomUUID(), answer, reasoning, lang: "en", ...extra }, { question: q, now, skipAi: true });
}
async function practiceQuestion(p = debu, now = Date.now()) {
  const start = await L.startPractice(p, "en", { now });
  const s = start.selection;
  return { start, q: makeQuestion({ a: s.question.a, b: s.question.b, c: s.question.c, d: s.question.d }, { target: s.target, requireSimplest: s.question.requireSimplest }) };
}

describe("PS-03 demo: save → return → retrieve → continue", () => {
  it("runs the full cycle with real memory writes and corrections", async () => {
    const t0 = Date.now() - 5 * DAY;
    // Save: 1/2 + 1/3 = 2/5, with the student's reasoning.
    const first = await submit(debu, makeQuestion({ a: 1, b: 2, c: 1, d: 3 }), "2/5", "I added the tops and the bottoms", {}, t0);
    expect(first.diagnosis.confirmed).toBe("M01");
    expect(first.summary.misconceptions[0]).toMatchObject({ id: "M01", status: "NEW" });

    // Return days later: the session opens aimed at that mistake, from retrieved memory.
    const { start, q } = await practiceQuestion(debu);
    expect(start.briefingEmpty).toBe(false);
    expect(start.selection).toMatchObject({ mode: "targeted", target: "M01" });
    expect(start.selection.why.en).toContain("1/2 + 1/3 → 2/5");
    expect(start.memoryLog.map((e) => e.call)).toContain("briefing");

    // A right answer that was guessed: verification required, no mastery.
    const guessed = await submit(debu, q, answerOf(q), "I guessed");
    expect(guessed.understanding.status).toBe("unverified");
    expect(guessed.summary.misconceptions[0].status).toBe("VERIFICATION_REQUIRED");
    expect(guessed.next?.mode).toBe("verification");

    // Two different questions with valid working → mastered, memory corrected.
    const q2 = makeQuestion({ a: 1, b: 4, c: 1, d: 6 }, { target: "M01" });
    const ok1 = await submit(debu, q2, answerOf(q2), working(q2));
    expect(ok1.summary.misconceptions[0]).toMatchObject({ status: "PRACTICING", verificationsDone: 1 });
    const q3 = makeQuestion({ a: 2, b: 5, c: 1, d: 3 }, { target: "M01" });
    const ok2 = await submit(debu, q3, answerOf(q3), working(q3));
    expect(ok2.transitions).toContainEqual({ id: "M01", from: "PRACTICING", to: "MASTERED" });
    expect(ok2.memoryLog.map((e) => e.call)).toContain("memories.correct");
    expect(ok2.summary.misconceptions[0].correction.done).toBe(true);

    // It stops coming up.
    const after = await L.startPractice(debu, "en");
    expect(after.selection.target).toBeNull();
    expect(after.selection.mode).toBe("review");

    // The correction keeps the old assessment in its history, and the original attempt is still readable.
    const history = await I.memoryHistory(debu, "M01");
    const corrected = history.items.find((i) => i.status === "corrected" || i.history.length > 0);
    expect(corrected).toBeTruthy();
    expect(JSON.stringify(history.items)).toContain("needs practice");
    expect(JSON.stringify(history.items)).toContain("MASTERED");
    const original = await I.originalAttempt(debu, first.attemptId);
    expect(original.text).toContain('"I added the tops and the bottoms"');
  });

  it("reopens a mastered misconception when it is confirmed again (Test 5)", async () => {
    const t = Date.now() - 4 * DAY;
    await submit(debu, makeQuestion({ a: 1, b: 2, c: 1, d: 3 }), "2/5", "added the denominators", {}, t);
    for (const ops of [{ a: 1, b: 4, c: 1, d: 6 }, { a: 2, b: 5, c: 1, d: 3 }]) {
      const q = makeQuestion(ops, { target: "M01" });
      await submit(debu, q, answerOf(q), working(q), {}, t + DAY);
    }
    const again = await submit(debu, makeQuestion({ a: 1, b: 3, c: 1, d: 4 }), "2/7", "I added the bottoms", {}, t + 2 * DAY);
    expect(again.transitions).toContainEqual({ id: "M01", from: "MASTERED", to: "REOPENED" });
    expect(again.summary.misconceptions[0]).toMatchObject({ status: "REOPENED", cycle: 1 });
    expect(again.memoryLog.some((e) => e.detail.includes("cycle 1"))).toBe(true);
  });
});

describe("reliability and safety", () => {
  it("a retried submission (same attempt id) is recorded once", async () => {
    const q = makeQuestion({ a: 1, b: 2, c: 1, d: 3 });
    const id = randomUUID();
    const a = await L.submitAttempt(debu, { token: "", attemptId: id, answer: "2/5", reasoning: "added the denominators", lang: "en" }, { question: q, skipAi: true });
    const b = await L.submitAttempt(debu, { token: "", attemptId: id, answer: "2/5", reasoning: "added the denominators", lang: "en" }, { question: q, skipAi: true });
    expect(a.duplicate).toBe(false);
    expect(b.duplicate).toBe(true);
    const { state } = await L.loadLearner({ kind: "student", id: debu.id });
    expect(state.attempts).toHaveLength(1);
    expect(state.misconceptions.M01!.occurrences).toBe(1);
  });

  it("clarification: an unconfirmed candidate is confirmed only after working is shown", async () => {
    const q = makeQuestion({ a: 1, b: 2, c: 1, d: 3 });
    const id = randomUUID();
    const first = await L.submitAttempt(debu, { token: "", attemptId: id, answer: "2/5", reasoning: "", lang: "en" }, { question: q, skipAi: true });
    expect(first.diagnosis).toMatchObject({ confirmed: null, clarificationRequired: true, correctAnswer: null });
    expect(first.next).toBeNull();
    const clarified = await L.submitAttempt(debu, { token: "", attemptId: id, answer: "2/5", reasoning: "", working: { commonDenominator: 5, firstNumerator: 1, secondNumerator: 1, final: "2/5" }, lang: "en" }, { question: q, skipAi: true });
    expect(clarified.duplicate).toBe(false);
    expect(clarified.diagnosis.confirmed).toBe("M01");
    const { state } = await L.loadLearner({ kind: "student", id: debu.id });
    expect(state.attempts).toHaveLength(1); // same attempt, updated
  });

  it("keeps each student's memory separate", async () => {
    await submit(debu, makeQuestion({ a: 1, b: 2, c: 1, d: 3 }), "2/5", "added the denominators");
    const riyaStart = await L.startPractice(riya, "en");
    expect(riyaStart.briefingEmpty).toBe(true);
    expect(riyaStart.selection.mode).toBe("diagnostic");
    expect(riyaStart.summary.misconceptions).toHaveLength(0);
  });

  it("Forget me deletes the history and a fresh read confirms it", async () => {
    await submit(debu, makeQuestion({ a: 1, b: 2, c: 1, d: 3 }), "2/5", "added the denominators");
    const r = await I.forgetStudent(debu);
    expect(r).toMatchObject({ deleted: true, verified: true, remainingEvents: 0, briefingEmpty: true });
    expect((await L.startPractice(debu, "en")).selection.mode).toBe("diagnostic");
  });

  it("uploads the syllabus once to the batch space", async () => {
    const a = await T.ingestSyllabus();
    const b = await T.ingestSyllabus();
    expect(b.created).toBe(false);
    expect(b.source.id).toBe(a.source.id);
  });

  it("teacher view aggregates per-student reads and reports partial failure", async () => {
    await submit(debu, makeQuestion({ a: 1, b: 2, c: 1, d: 3 }), "2/5", "added the denominators");
    await submit(riya, makeQuestion({ a: 1, b: 2, c: 1, d: 3 }), "2/5", "added the bottoms");
    const view = await T.classOverview();
    expect(view.totals).toMatchObject({ students: 8, read: 8, needingIntervention: 2, activeMisconceptions: 2 });
    expect(view.rows[0]).toMatchObject({ id: "M01", affected: 2, percent: 25, priority: "Medium" });
    expect(view.recommendation?.en).toMatch(/^2 of 8 students are adding the denominators directly/);
    const partial = await T.boundedAll([1, 2, 3, 4], 2, async (x) => { if (x === 3) throw new Error("boom"); return x * 2; });
    expect(partial.map((r) => r.ok)).toEqual([true, true, false, true]);
  });

  it("live mode without a key fails loudly instead of using simulated memory", async () => {
    vi.stubEnv("MEMORY_MODE", "live");
    vi.stubEnv("GENIFFY_API_KEY", "");
    const env = await import("@/lib/env");
    env.resetEnvCache();
    (globalThis as { __rethinkClient?: unknown }).__rethinkClient = undefined;
    await expect(M.recall({ kind: "student", id: "s01" }, { op: "briefing", cue: "fractions" })).rejects.toThrow(/not configured/);
    vi.stubEnv("MEMORY_MODE", "local-test");
    env.resetEnvCache();
    (globalThis as { __rethinkClient?: unknown }).__rethinkClient = undefined;
  });
});

describe("asynchronous learning", () => {
  it("reports a correction as pending while Geniffy is still learning, then completes it", async () => {
    vi.stubEnv("LOCAL_TEST_LEARN_DELAY_MS", "400");
    const env = await import("@/lib/env");
    env.resetEnvCache();
    (globalThis as { __rethinkClient?: unknown }).__rethinkClient = undefined;
    await submit(debu, makeQuestion({ a: 1, b: 2, c: 1, d: 3 }), "2/5", "added the denominators", {}, Date.now() - DAY);
    for (const ops of [{ a: 1, b: 4, c: 1, d: 6 }, { a: 2, b: 5, c: 1, d: 3 }]) {
      const q = makeQuestion(ops, { target: "M01" });
      const r = await submit(debu, q, answerOf(q), working(q));
      if (r.transitions.some((t) => t.to === "MASTERED")) expect(r.summary.misconceptions[0].correction.pending).toBe(true);
    }
    await new Promise((r) => setTimeout(r, 450));
    const start = await L.startPractice(debu, "en");
    expect(start.pendingCorrections).toEqual([]);
    expect(start.summary.misconceptions[0].correction.done).toBe(true);
    vi.stubEnv("LOCAL_TEST_LEARN_DELAY_MS", "0");
    env.resetEnvCache();
    (globalThis as { __rethinkClient?: unknown }).__rethinkClient = undefined;
  });
});
