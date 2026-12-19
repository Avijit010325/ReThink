// Exact rational arithmetic and answer parsing. Integers only: no floating-point comparisons anywhere.

export type Rational = { n: number; d: number }; // d > 0

export function gcd(x: number, y: number): number {
  x = Math.abs(x);
  y = Math.abs(y);
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

export function lcm(x: number, y: number): number {
  return (x / gcd(x, y)) * y;
}

export function reduce(r: Rational): Rational {
  const g = gcd(r.n, r.d);
  return { n: r.n / g, d: r.d / g };
}

export function isReduced(r: Rational): boolean {
  return gcd(r.n, r.d) === 1;
}

/** Exact equality of values by cross-multiplication (BigInt, so it can never overflow). */
export function sameValue(x: Rational, y: Rational): boolean {
  return BigInt(x.n) * BigInt(y.d) === BigInt(y.n) * BigInt(x.d);
}

/** Same written form (5/6 and 10/12 are the same value but not the same form). */
export function sameForm(x: Rational, y: Rational): boolean {
  return x.n === y.n && x.d === y.d;
}

export function add(x: Rational, y: Rational): Rational {
  const d = lcm(x.d, y.d);
  return reduce({ n: x.n * (d / x.d) + y.n * (d / y.d), d });
}

export function format(r: Rational): string {
  return r.d === 1 ? String(r.n) : `${r.n}/${r.d}`;
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Bengali digits → ASCII digits; other text unchanged. */
export function normaliseDigits(s: string): string {
  return s.replace(/[০-৯]/g, (ch) => String(BN_DIGITS.indexOf(ch)));
}

/** ASCII digits → Bengali digits, for display. */
export function toBengaliDigits(s: string): string {
  return s.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

export type ParseError = "empty" | "malformed" | "zero_denominator" | "negative" | "too_large" | "decimal";

export type ParsedAnswer =
  | { ok: true; value: Rational; form: "fraction" | "whole" | "mixed"; normalised: string }
  | { ok: false; error: ParseError };

const MAX = 9999;

/**
 * Parses a student's answer. Accepts "5/6", "৫/৬", " 5 / 6 ", "1 1/6" (mixed), "2" (whole number) and the
 * fraction slash "⁄". The written form is kept (10/12 stays 10/12) so simplification can be judged separately.
 */
export function parseAnswer(raw: string): ParsedAnswer {
  const s = normaliseDigits(raw ?? "")
    .replace(/[⁄∕]/g, "/")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return { ok: false, error: "empty" };
  if (/^-/.test(s)) return { ok: false, error: "negative" };
  if (/^\d*[.,]\d+$/.test(s)) return { ok: false, error: "decimal" };

  let m = s.match(/^(\d+) (\d+) ?\/ ?(\d+)$/);
  if (m) {
    const [w, n, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (d === 0) return { ok: false, error: "zero_denominator" };
    if (w > MAX || n > MAX || d > MAX) return { ok: false, error: "too_large" };
    return { ok: true, value: { n: w * d + n, d }, form: "mixed", normalised: `${w} ${n}/${d}` };
  }
  m = s.match(/^(\d+) ?\/ ?(\d+)$/);
  if (m) {
    const [n, d] = [Number(m[1]), Number(m[2])];
    if (d === 0) return { ok: false, error: "zero_denominator" };
    if (n > MAX || d > MAX) return { ok: false, error: "too_large" };
    return { ok: true, value: { n, d }, form: "fraction", normalised: `${n}/${d}` };
  }
  m = s.match(/^(\d+)$/);
  if (m) {
    const n = Number(m[1]);
    if (n > MAX) return { ok: false, error: "too_large" };
    return { ok: true, value: { n, d: 1 }, form: "whole", normalised: String(n) };
  }
  return { ok: false, error: "malformed" };
}

/** Every "x/y" written in free text (Bengali digits included), in order. */
export function fractionsInText(text: string): Rational[] {
  const out: Rational[] = [];
  const re = /(\d+)\s*[/⁄]\s*(\d+)/g;
  for (const m of normaliseDigits(text).matchAll(re)) {
    const d = Number(m[2]);
    if (d > 0) out.push({ n: Number(m[1]), d });
  }
  return out;
}
