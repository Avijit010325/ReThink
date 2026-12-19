import { describe, expect, it } from "vitest";
import { diagnose } from "@/lib/engine/misconceptions";
import { assessUnderstanding, verifyWorking } from "@/lib/engine/verification";
import { discriminatesAll, generateQuestion, seededRandom, signature, validForTarget, publicQuestion } from "@/lib/engine/questions";
import { replay } from "@/lib/engine/mastery";
import { priority, recencyWeight, selectNext } from "@/lib/engine/adaptive";
import { attemptFromLabels, attemptLabels } from "@/lib/engine/records";
import { MISCONCEPTION_CONCEPT, MISCONCEPTION_IDS, type AttemptRecord, type Question } from "@/lib/engine/types";

const Q = (a: number, b: number, c: number, d: number, extra: Partial<Question> = {}): Question => ({
  a, b, c, d, id: "q", type: "mixed", difficulty: 1, target: null, requireSimplest: false, ...extra,
});
const half_third = Q(1, 2, 1, 3);

describe("Test 1 — misconception detection", () => {
  it("1/2 + 1/3 = 2/5 is a candidate for adding denominators, confirmed by reasoning", () => {
    const d = diagnose(half_third, "2/5", "I added the tops and the bottoms");
    expect(d.result).toBe("incorrect");
    expect(d.candidates).toEqual(["M01"]);
    expect(d.confirmed).toBe("M01");
    expect(d.clarificationRequired).toBe(false);
  });
  it("without evidence it stays a candidate and asks for working", () => {
    const d = diagnose(half_third, "2/5", "");
    expect(d.candidates).toEqual(["M01"]);
    expect(d.confirmed).toBeNull();
    expect(d.clarificationRequired).toBe(true);
  });
  it("structured working confirms it too, and Bengali reasoning works", () => {
    expect(diagnose(half_third, "2/5", "", { commonDenominator: 5, firstNumerator: 1, secondNumerator: 1, final: "2/5" }).confirmed).toBe("M01");
    expect(diagnose(half_third, "২/৫", "হর যোগ করেছি").confirmed).toBe("M01");
  });
  it("when two rules give the same answer it asks instead of guessing", () => {
    // 2/3 + 2/5 = 4/15 is produced by M02 ((2+2)/15) and by M06 ((2·2)/15).
    const d = diagnose(Q(2, 3, 2, 5), "4/15", "");
    expect(d.candidates).toEqual(["M02", "M06"]);
    expect(d.confirmed).toBeNull();
    expect(d.clarificationRequired).toBe(true);
    // The student's working then settles it.
    const w = diagnose(Q(2, 3, 2, 5), "4/15", "", { commonDenominator: 15, firstNumerator: 2, secondNumerator: 2, final: "4/15" });
    expect(w.confirmed).toBe("M02");
    expect(diagnose(Q(2, 3, 2, 5), "4/15", "I multiplied the numerators and the denominators").confirmed).toBe("M06");
  });
  it("an unknown wrong answer is unclassified, never an invented misconception", () => {
    const d = diagnose(half_third, "7/9", "");
    expect(d.candidates).toEqual([]);
    expect(d.confirmed).toBeNull();
    expect(d.clarificationRequired).toBe(true);
  });
  it("invalid denominators and malformed answers are rejected", () => {
    expect(diagnose(half_third, "5/0", "").result).toBe("invalid");
    expect(diagnose(half_third, "five sixths", "").result).toBe("invalid");
  });
});

describe("Test 2 — equivalent fractions", () => {
  it("1/2 + 1/4 = 6/8 is mathematically correct", () => {
    const d = diagnose(Q(1, 2, 1, 4), "6/8", "");
    expect(d.result).toBe("correct");
    expect(d.confirmed).toBeNull();
  });
  it("only flags simplification when the task asks for simplest form", () => {
    const d = diagnose(Q(1, 2, 1, 4, { requireSimplest: true }), "6/8", "");
    expect(d.result).toBe("correct_unsimplified");
    expect(d.confirmed).toBe("M05");
  });
});

describe("Test 3 — false mastery", () => {
  it("a correct answer with 'I guessed' is unverified", () => {
    const d = diagnose(half_third, "5/6", "I guessed");
    const u = assessUnderstanding(half_third, d, "I guessed");
    expect(d.result).toBe("correct");
    expect(u.status).toBe("unverified");
    expect(u.guessed).toBe(true);
  });
  it("valid calculation steps verify understanding (text or working)", () => {
    const text = "I converted both fractions to sixths and added 3/6 and 2/6.";
    expect(assessUnderstanding(half_third, diagnose(half_third, "5/6", text), text).status).toBe("verified");
    const w = { commonDenominator: 12, firstNumerator: 6, secondNumerator: 4, final: "10/12" };
    expect(verifyWorking(half_third, w).valid).toBe(true);
    expect(assessUnderstanding(half_third, diagnose(half_third, "5/6", ""), "", w)).toMatchObject({ status: "verified", method: "working" });
  });
  it("naming a method without the numbers is not enough; buggy reasoning never verifies", () => {
    expect(assessUnderstanding(half_third, diagnose(half_third, "5/6", "used the LCM"), "used the LCM").status).toBe("unverified");
    const r = "3/6 + 2/6 but really I added the denominators";
    expect(assessUnderstanding(half_third, diagnose(half_third, "5/6", r), r).status).toBe("unverified");
  });
  it("wrong working is caught step by step", () => {
    const w = verifyWorking(half_third, { commonDenominator: 6, firstNumerator: 1, secondNumerator: 1, final: "5/6" });
    expect(w.valid).toBe(false);
    expect(w.checks).toMatchObject({ commonDenominator: true, firstNumerator: false, secondNumerator: false });
  });
});

const rec = (over: Partial<AttemptRecord> & Pick<AttemptRecord, "attemptId" | "at">): AttemptRecord => ({
  questionId: "q", a: 1, b: 2, c: 1, d: 3, requireSimplest: false, target: null, answer: "5/6", result: "correct",
  candidates: [], confirmed: null, verified: false, guessed: false, clarificationPending: false, ...over,
});
const DAY = 86_400_000;

describe("Tests 4 and 5 — mastery state machine", () => {
  const wrong = rec({ attemptId: "a1", at: 1 * DAY, answer: "2/5", result: "incorrect", candidates: ["M01"], confirmed: "M01" });
  it("moves NEW → VERIFICATION_REQUIRED → PRACTICING → MASTERED; a guess never counts", () => {
    let s = replay([wrong]);
    expect(s.misconceptions.M01!.status).toBe("NEW");
    const guess = rec({ attemptId: "a2", at: 2 * DAY, a: 1, b: 4, c: 1, d: 6, target: "M01", verified: false, guessed: true });
    s = replay([wrong, guess]);
    expect(s.misconceptions.M01!.status).toBe("VERIFICATION_REQUIRED");
    const ok1 = rec({ attemptId: "a3", at: 3 * DAY, a: 1, b: 4, c: 1, d: 6, target: "M01", verified: true });
    s = replay([wrong, guess, ok1]);
    expect(s.misconceptions.M01!.status).toBe("PRACTICING");
    const sameAgain = rec({ attemptId: "a4", at: 4 * DAY, a: 1, b: 6, c: 1, d: 4, target: "M01", verified: true });
    s = replay([wrong, guess, ok1, sameAgain]);
    expect(s.misconceptions.M01!.status).toBe("PRACTICING"); // same operands (swapped) can't count twice
    const ok2 = rec({ attemptId: "a5", at: 5 * DAY, a: 2, b: 5, c: 1, d: 3, target: "M01", verified: true });
    s = replay([wrong, guess, ok1, sameAgain, ok2]);
    expect(s.misconceptions.M01!.status).toBe("MASTERED");
    expect(s.misconceptions.M01!.evidence).toEqual(["a1"]); // original evidence kept
  });
  it("a confirmed recurrence after mastery reopens it (Test 5)", () => {
    const ok1 = rec({ attemptId: "b1", at: 2 * DAY, a: 1, b: 4, c: 1, d: 6, target: "M01", verified: true });
    const ok2 = rec({ attemptId: "b2", at: 3 * DAY, a: 2, b: 5, c: 1, d: 3, target: "M01", verified: true });
    const again = rec({ attemptId: "b3", at: 4 * DAY, a: 1, b: 3, c: 1, d: 4, answer: "2/7", result: "incorrect", candidates: ["M01"], confirmed: "M01" });
    const s = replay([wrong, ok1, ok2, again]);
    expect(s.misconceptions.M01!.status).toBe("REOPENED");
    expect(s.misconceptions.M01!.cycle).toBe(1);
  });
  it("duplicate records of one attempt (network retry) count once", () => {
    const ok1 = rec({ attemptId: "c1", at: 2 * DAY, a: 1, b: 4, c: 1, d: 6, target: "M01", verified: true });
    const s = replay([wrong, ok1, { ...ok1 }, { ...ok1 }]);
    expect(s.misconceptions.M01!.verifications).toHaveLength(1);
  });
});

describe("adaptive selection", () => {
  it("recency weight halves every 7 days and priority = frequency × weight", () => {
    expect(recencyWeight(0, 7 * DAY)).toBeCloseTo(0.5, 6);
    const s = replay([rec({ attemptId: "x", at: 0, answer: "2/5", result: "incorrect", candidates: ["M01"], confirmed: "M01" })]);
    expect(priority(s.misconceptions.M01!, 7 * DAY)).toBe(0.5);
  });
  it("a new learner gets a diagnostic question; a returning learner gets one aimed at their mistake", () => {
    const now = 10 * DAY;
    const fresh = selectNext(replay([]), now, seededRandom(1));
    expect(fresh.mode).toBe("diagnostic");
    expect(discriminatesAll(fresh.question)).toBe(true);
    const back = selectNext(replay([rec({ attemptId: "x", at: 9 * DAY, answer: "2/5", result: "incorrect", candidates: ["M01"], confirmed: "M01" })]), now, seededRandom(1));
    expect(back.mode).toBe("targeted");
    expect(back.target).toBe("M01");
    expect(back.why.en).toContain("1/2 + 1/3 → 2/5");
  });
});

describe("question generator", () => {
  it("never lets the targeted mistake produce the right answer, for every target and many seeds", () => {
    for (const t of MISCONCEPTION_IDS.filter((k) => MISCONCEPTION_CONCEPT[k] === "fractions_add")) {
      const rand = seededRandom(42);
      for (let i = 0; i < 150; i++) {
        const q = generateQuestion({ target: t, rand });
        expect(validForTarget(q, t, false)).toBe(true);
      }
    }
  });
  it("avoids recently asked questions and hides private data from the browser", () => {
    const q = generateQuestion({ target: "M01", avoid: ["1-2-1-3"], rand: seededRandom(3) });
    expect(signature(q)).not.toBe("1-2-1-3");
    const pub = publicQuestion(q) as Record<string, unknown>;
    expect(pub.correct).toBeUndefined();
    expect(pub.bugValues).toBeUndefined();
  });
});

describe("Geniffy label codec", () => {
  it("round-trips an attempt through labels", () => {
    const r = rec({ attemptId: "4f1c2a9e-0b3d-4c55-9e2f-1a2b3c4d5e6f", at: 1734567890123, answer: "1 1/6", result: "incorrect", candidates: ["M01", "M03"], target: "M01" });
    const back = attemptFromLabels(attemptLabels(r));
    expect(back).toMatchObject({ answer: "1 1/6", candidates: ["M01", "M03"], target: "M01", at: 1734567890123 });
    expect(Object.keys(attemptLabels(r)).length).toBeLessThanOrEqual(20);
    for (const v of Object.values(attemptLabels(r))) expect(v).toMatch(/^[a-z0-9_.-]+$/);
  });
});

describe("same answer, different thinking (skill-level understanding)", () => {
  it("a guessed right answer leads to verification; a verified one advances", () => {
    const now = 3 * DAY;
    const guessedState = replay([rec({ attemptId: "g", at: DAY, verified: false, guessed: true })]);
    const shownState = replay([rec({ attemptId: "s", at: DAY, verified: true })]);
    const g = selectNext(guessedState, now, seededRandom(5));
    const s = selectNext(shownState, now, seededRandom(5));
    expect(g.mode).toBe("verification");
    expect(g.why.en).toContain("you said you guessed");
    expect(s.mode).toBe("advance");
    expect(g.question.id).not.toBe(s.question.id);
    expect(Math.max(s.question.b, s.question.d)).toBeGreaterThanOrEqual(6);
  });
});
