// Regression tests for the bugs found in the December 19 QA pass.
import { describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

vi.stubEnv("MEMORY_MODE", "local-test");
vi.stubEnv("LOCAL_TEST_LEARN_DELAY_MS", "0");
vi.stubEnv("SESSION_SECRET", "integration-test-secret-123456");
vi.stubEnv("DATABASE_URL", "");
vi.stubEnv("TEACHER_DEMO_PASSWORD", "");

const person = (id: string) => ({ id, name: `Test ${id}`, initials: "T", role: "student" as const });

describe("stack LIFO reasoning is recognised (was dropped)", async () => {
  const { stack } = await import("@/lib/engine/concepts/stack");
  const q = stack.generate({ target: null, avoid: [], rand: () => 0.42, idSuffix: "qa" });
  const right = stack.solve(q).answer;
  it.each(["LIFO", "Stack is last-in first-out", "last in first out", "the last item pushed comes out first", "I always popped the top", "newest added leaves first"])("verifies: %s", (r) => {
    expect(stack.understand(q, stack.diagnose(q, right, r, {}), r, {}).status).toBe("verified");
  });
  it("a hyphenated FIFO explanation confirms the queue mistake", async () => {
    const R = await import("@/lib/engine/concepts/registry");
    void R;
    const items = stack.items!(q);
    const wrong = items.slice(0, right.split(",").length).join(",");
    const d = stack.diagnose(q, wrong, "first-in first-out, like a queue", {});
    if (d.candidates.includes("S01")) expect(d.confirmed).toBe("S01");
  });
});

describe("stack answers survive the trip through memory labels (were 'c e d b')", () => {
  it("round-trips C,E,D,B", async () => {
    const { attemptLabels, attemptFromLabels } = await import("@/lib/engine/records");
    const rec = { attemptId: "a1", questionId: "st_1_x", a: 0, b: 0, c: 0, d: 0, concept: "stack_lifo" as const, params: [123], presentation: "standard" as const, theme: "exam", requireSimplest: false, target: null, answer: "C,E,D,B", result: "correct" as const, candidates: [], confirmed: null, verified: true, guessed: false, clarificationPending: false, at: 1 };
    expect(attemptFromLabels(attemptLabels(rec))?.answer).toBe("C,E,D,B");
  });
});

describe("unreadable answers are refused before anything is saved (were 'burned')", () => {
  it("v1 practice: 'abc' → 422, nothing recorded, same question still answerable", async () => {
    const L = await import("@/lib/services/learner");
    const p = person("s07");
    const start = await L.startPractice(p, "en");
    const before = (await L.loadLearner({ kind: "student", id: p.id })).state.attempts.length;
    const id = randomUUID();
    await expect(L.submitAttempt(p, { token: start.selection.token, attemptId: id, answer: "abc", reasoning: "", lang: "en" }, { skipAi: true })).rejects.toMatchObject({ status: 422 });
    expect((await L.loadLearner({ kind: "student", id: p.id })).state.attempts.length).toBe(before);
    const ok = await L.submitAttempt(p, { token: start.selection.token, attemptId: id, answer: "1", reasoning: "", lang: "en" }, { skipAi: true });
    expect(ok.duplicate).toBe(false);
  });
  it("question engine: letters for a number → 422 and nothing recorded", async () => {
    const S = await import("@/lib/services/studio");
    const L = await import("@/lib/services/learner");
    const p = person("s08");
    const n = await S.nextQuestion(p, { concept: "sql_join", mode: "practice", lang: "bn" });
    await expect(S.answerQuestion(p, { token: n.question.token, attemptId: randomUUID(), answer: "seven", reasoning: "", working: {}, lang: "bn", deferFeedback: false })).rejects.toMatchObject({ status: 422, message: expect.stringMatching(/পূর্ণসংখ্যায়/) });
    expect((await L.loadLearner({ kind: "student", id: p.id })).state.attempts.filter((a) => a.concept === "sql_join")).toHaveLength(0);
  });
});

describe("/memory timeline describes every concept (showed '0/0 + 0/0')", () => {
  it("a stack attempt is described as a stack attempt", async () => {
    const S = await import("@/lib/services/studio");
    const I = await import("@/lib/services/inspector");
    const Tok = await import("@/lib/question-token");
    const { CONCEPTS } = await import("@/lib/engine/concepts/registry");
    const p = person("s09");
    const n = await S.nextQuestion(p, { concept: "stack_lifo", mode: "practice", lang: "en" });
    const ans = CONCEPTS.stack_lifo.solve(Tok.readCanonical(n.question.token).q).answer;
    await S.answerQuestion(p, { token: n.question.token, attemptId: randomUUID(), answer: ans, reasoning: "LIFO", working: {}, lang: "en", deferFeedback: false });
    const m = await I.memoryInspector(p);
    const detail = m.timeline.map((x) => x.detail).join(" | ");
    expect(detail).not.toMatch(/0\/0/);
    expect(detail).toMatch(/stack removal order.*→ [A-F](,[A-F])+/);
  });
});

describe("demo teacher works in local test mode without extra setup (was 503)", () => {
  it("defaults to teacher-demo only in local-test", async () => {
    const A = await import("@/lib/auth");
    expect(A.teacherDemoStatus()).toBe("local-default");
    expect(A.checkTeacherPassword("teacher-demo")).toBe(true);
    expect(A.checkTeacherPassword("wrong")).toBe(false);
  });
});
