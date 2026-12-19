import { describe, expect, it } from "vitest";
import { buildQuiz, groundedItem } from "@/lib/engine/quiz";

const BIO = `Photosynthesis
Photosynthesis is the process by which green plants make their own food using
sunlight. The green pigment that absorbs light is called chlorophyll.
Respiration
Respiration is the process of breaking down glucose to release energy. Mitochondria are the organelles where this happens.
Exercises
1. Define respiration.
2. Which pigment absorbs light?
(a) Haemoglobin (b) Chlorophyll
(c) Melanin (d) Keratin
3. 3/4 + 2/5 = ?
4. Why is the sea salty?
Answer Key
2. b`;

describe("buildQuiz", () => {
  const quiz = buildQuiz(BIO);
  const byPrompt = (p: string) => quiz.find((q) => q.prompt === p);

  it("finds printed questions, their options and the answer key", () => {
    expect(byPrompt("Which pigment absorbs light?")).toMatchObject({ origin: "printed", options: ["Haemoglobin", "Chlorophyll", "Melanin", "Keratin"], answer: 1 });
  });
  it("never claims to mark a question the material doesn't answer", () => {
    expect(byPrompt("Define respiration.")).toMatchObject({ options: [], answer: null, passage: expect.stringContaining("breaking down glucose") });
    expect(byPrompt("Why is the sea salty?")).toMatchObject({ answer: null, passage: "" });
  });
  it("leaves fraction sums to the exact verifier", () => {
    expect(quiz.some((q) => q.prompt.includes("3/4"))).toBe(false);
  });
  it("blanks a key term whose answer is the material's own word, across wrapped lines", () => {
    const gaps = quiz.filter((q) => q.origin === "text");
    expect(gaps.length).toBeGreaterThanOrEqual(3);
    for (const g of gaps) {
      expect(new Set(g.options).size).toBe(4);
      const right = g.options[g.answer!].toLowerCase();
      expect(g.passage.toLowerCase()).toContain(right);
      expect(g.prompt.toLowerCase()).not.toContain(right);
      for (const [i, o] of g.options.entries()) if (i !== g.answer) expect(g.passage.toLowerCase()).not.toContain(o.toLowerCase());
    }
    expect(gaps[0].prompt).toBe("_____ is the process by which green plants make their own food using sunlight.");
  });
  it("is stable, and quick on the longest text allowed", () => {
    expect(buildQuiz(BIO)).toEqual(quiz);
    const long = Array.from({ length: 220 }, (_, i) => `Scientist Number${i} studied element${i} and compound${i} during the experiment with material${i}.`).join(" ").slice(0, 20_000);
    const t = performance.now();
    expect(buildQuiz(long).length).toBeGreaterThan(0);
    expect(performance.now() - t).toBeLessThan(1500);
  });
  it("gives nothing when there is nothing to ask", () => {
    expect(buildQuiz("Homework\n12 kg")).toEqual([]);
  });
});

describe("groundedItem", () => {
  const ok = { question: "What absorbs light?", options: ["chlorophyll", "melanin", "keratin", "starch"], answerIndex: 0, evidence: "The green pigment that absorbs light is called chlorophyll." };
  it("accepts an answer quoted from the material", () => {
    const q = groundedItem(BIO, ok)!;
    expect(q.options[q.answer!]).toBe("chlorophyll");
  });
  it("rejects invented evidence, answers outside the quote, and ambiguous or duplicate options", () => {
    expect(groundedItem(BIO, { ...ok, evidence: "Chlorophyll was discovered in 1817." })).toBeNull();
    expect(groundedItem(BIO, { ...ok, answerIndex: 1 })).toBeNull();
    expect(groundedItem(BIO, { ...ok, options: ["chlorophyll", "pigment", "keratin", "starch"] })).toBeNull();
    expect(groundedItem(BIO, { ...ok, options: ["chlorophyll", "Keratin", "keratin", "starch"] })).toBeNull();
    expect(groundedItem(BIO, { ...ok, options: ["chlorophyll", "keratin"] })).toBeNull();
  });
});
