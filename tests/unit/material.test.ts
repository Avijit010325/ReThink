import { describe, expect, it } from "vitest";
import { findProblems, matchChapters } from "@/lib/engine/material";

describe("findProblems", () => {
  it("finds fraction additions, including Bengali digits and ½-style symbols", () => {
    const p = findProblems("Q1. Add 3/4 + 2/5.\nQ2. ৫/৬ + ১/৩ = ?\nQ3. Find ½ + ⅓ in simplest form.");
    expect(p.map((x) => x.label)).toEqual(["3/4 + 2/5", "5/6 + 1/3", "1/2 + 1/3"]);
    expect(p[2].params[4]).toBe(1); // "simplest form" is carried through
    expect(p[0].params[4]).toBe(0);
  });
  it("ignores dates, ratios and impossible fractions", () => {
    expect(findProblems("Due 12/10/2026. Ratio 3:4. 5/0 + 1/2. Page 2/3")).toHaveLength(0);
  });
  it("finds a probability question only when the colour asked about is one of the two counted", () => {
    const p = findProblems("A bag contains 3 red and 5 blue balls. One ball is drawn at random. What is the probability that it is blue?");
    expect(p).toEqual([expect.objectContaining({ concept: "probability_basic", params: [5, 3] })]);
    expect(findProblems("A bag has 3 red and 5 blue balls. Find the probability of green.")).toHaveLength(0);
    expect(findProblems("There are 3 red and 5 blue pens on the table.")).toHaveLength(0);
  });
  it("dedupes repeated problems and caps the list", () => {
    expect(findProblems("1/2 + 1/3, again 1/2 + 1/3")).toHaveLength(1);
    expect(findProblems(Array.from({ length: 50 }, (_, i) => `${(i % 9) + 1}/${(i % 7) + 2} + 1/${(i % 5) + 3}`).join("\n"), 10)).toHaveLength(10);
  });
});

describe("matchChapters", () => {
  it("needs two different pieces of evidence and reports them", () => {
    const m = matchChapters("Chapter 4: Fractions. To add, make the denominators equal using the LCM.");
    expect(m[0]).toMatchObject({ concept: "fractions_add" });
    expect(m[0].matched.length).toBeGreaterThanOrEqual(2);
    expect(matchChapters("The stack of books")).toHaveLength(0);
  });
  it("recognises SQL and stack notes", () => {
    expect(matchChapters("SELECT * FROM a LEFT JOIN b ON a.id = b.aid; an INNER JOIN drops unmatched rows").map((x) => x.concept)).toContain("sql_join");
    expect(matchChapters("A stack is LIFO: push adds to the top, pop removes it").map((x) => x.concept)).toContain("stack_lifo");
  });
});
