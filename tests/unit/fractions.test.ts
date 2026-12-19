import { describe, expect, it } from "vitest";
import { fractionsInText, isReduced, parseAnswer, sameForm, sameValue } from "@/lib/engine/fractions";

describe("parseAnswer", () => {
  it("reads fractions, spaces, Bengali digits, whole and mixed numbers", () => {
    expect(parseAnswer("5/6")).toMatchObject({ ok: true, value: { n: 5, d: 6 } });
    expect(parseAnswer("  5 /  6 ")).toMatchObject({ ok: true, value: { n: 5, d: 6 } });
    expect(parseAnswer("৫/৬")).toMatchObject({ ok: true, value: { n: 5, d: 6 } });
    expect(parseAnswer("2")).toMatchObject({ ok: true, value: { n: 2, d: 1 }, form: "whole" });
    expect(parseAnswer("1 1/6")).toMatchObject({ ok: true, value: { n: 7, d: 6 }, form: "mixed" });
    expect(parseAnswer("5⁄6")).toMatchObject({ ok: true, value: { n: 5, d: 6 } });
  });
  it("keeps the written form so 10/12 is not silently simplified", () => {
    const p = parseAnswer("10/12");
    expect(p.ok && p.value).toEqual({ n: 10, d: 12 });
  });
  it("rejects bad input with a reason", () => {
    expect(parseAnswer("")).toEqual({ ok: false, error: "empty" });
    expect(parseAnswer("3/0")).toEqual({ ok: false, error: "zero_denominator" });
    expect(parseAnswer("abc")).toEqual({ ok: false, error: "malformed" });
    expect(parseAnswer("0.5")).toEqual({ ok: false, error: "decimal" });
    expect(parseAnswer("-1/2")).toEqual({ ok: false, error: "negative" });
    expect(parseAnswer("1/2/3")).toEqual({ ok: false, error: "malformed" });
    expect(parseAnswer("99999/2")).toEqual({ ok: false, error: "too_large" });
  });
});

describe("exact comparison", () => {
  it("compares values by cross-multiplication, not floats", () => {
    expect(sameValue({ n: 6, d: 8 }, { n: 3, d: 4 })).toBe(true);
    expect(sameValue({ n: 1, d: 3 }, { n: 333333, d: 1000000 })).toBe(false);
    expect(sameForm({ n: 6, d: 8 }, { n: 3, d: 4 })).toBe(false);
    expect(isReduced({ n: 6, d: 8 })).toBe(false);
  });
  it("finds fractions written in reasoning text, Bengali included", () => {
    expect(fractionsInText("I added 3/6 and ২/৬")).toEqual([{ n: 3, d: 6 }, { n: 2, d: 6 }]);
  });
});
