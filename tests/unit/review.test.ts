import { describe, expect, it } from "vitest";
import { INTERVAL_DAYS, reviewQueue, streak } from "@/lib/engine/review";
import type { AttemptRecord } from "@/lib/engine/types";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-19T12:00:00+05:30");
let n = 0;
const at = (daysAgo: number, result: "correct" | "incorrect", verified = false, concept: AttemptRecord["concept"] = "sql_join"): AttemptRecord => ({
  a: 1, b: 2, c: 1, d: 3, concept, attemptId: `t${n++}`, questionId: `q${n}`, requireSimplest: false, target: null, answer: "x",
  result, candidates: [], confirmed: null, verified, guessed: false, clarificationPending: false, at: NOW - daysAgo * DAY,
});

describe("review queue (Leitner)", () => {
  it("moves up one box per verified answer and schedules by the box interval", () => {
    const q = reviewQueue([at(10, "correct", true), at(9, "correct", true), at(2, "correct", true)], [], NOW);
    expect(q[0].box).toBe(3);
    expect(q[0].dueAt).toBe(NOW - 2 * DAY + INTERVAL_DAYS[3] * DAY);
    expect(q[0].due).toBe(false);
  });
  it("does not promote an unverified (possibly guessed) correct answer", () => {
    expect(reviewQueue([at(5, "correct", true), at(4, "correct", false)], [], NOW)[0].box).toBe(1);
  });
  it("resets on a wrong answer and makes the concept due now", () => {
    const q = reviewQueue([at(9, "correct", true), at(8, "correct", true), at(1, "incorrect")], [], NOW);
    expect(q[0]).toMatchObject({ box: 0, due: true, reason: "recent_error" });
  });
  it("an open misconception is due now even with a high box", () => {
    const q = reviewQueue([at(3, "correct", true), at(2, "correct", true)], [{ id: "J01", concept: "sql_join" }], NOW);
    expect(q[0]).toMatchObject({ due: true, reason: "open_mistake" });
  });
  it("lists due items first", () => {
    const q = reviewQueue([at(1, "correct", true, "stack_lifo"), at(1, "incorrect", false, "sql_join")], [], NOW);
    expect(q.map((x) => x.concept)).toEqual(["sql_join", "stack_lifo"]);
  });
});

describe("streak (India time)", () => {
  it("counts consecutive days ending today", () => {
    expect(streak([at(0, "correct"), at(1, "incorrect"), at(2, "correct"), at(4, "correct")], NOW)).toMatchObject({ current: 3, best: 3, today: true, atRisk: false });
  });
  it("keeps yesterday's streak alive but at risk", () => {
    expect(streak([at(1, "correct"), at(2, "correct")], NOW)).toMatchObject({ current: 2, atRisk: true, today: false });
  });
  it("is zero after a missed day, and best remembers the longest run", () => {
    expect(streak([at(3, "correct"), at(4, "correct"), at(5, "correct"), at(6, "correct")], NOW)).toMatchObject({ current: 0, best: 4 });
  });
});
