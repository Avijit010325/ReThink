// Questions travel to the browser as a signed token, so a submission can't change the operands or the target.
// The correct answer and the bug values are never in it: the server recomputes them.
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { sessionSecret } from "./env";
import { MISCONCEPTION_IDS, type Question } from "./engine/types";

const Payload = z.object({
  id: z.string().max(80),
  a: z.number().int().min(1).max(99), b: z.number().int().min(2).max(99),
  c: z.number().int().min(1).max(99), d: z.number().int().min(2).max(99),
  type: z.enum(["same_denominator", "different_denominators", "equivalent", "common_denominator", "simplification", "mixed"]),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  target: z.enum(MISCONCEPTION_IDS).nullable(),
  requireSimplest: z.boolean(),
  iat: z.number(),
});

const MAX_AGE_MS = 1000 * 60 * 60 * 24;
const sig = (p: string) => createHmac("sha256", `q:${sessionSecret()}`).update(p).digest("base64url");

export function signQuestion(q: Question): string {
  const p = Buffer.from(JSON.stringify({ ...q, iat: Date.now() })).toString("base64url");
  return `${p}.${sig(p)}`;
}

export class QuestionTokenError extends Error {}

export function readQuestion(token: string): Question {
  const [p, s] = token.split(".");
  const expected = p ? sig(p) : "";
  if (!p || !s || s.length !== expected.length || !timingSafeEqual(Buffer.from(s), Buffer.from(expected))) {
    throw new QuestionTokenError("This question could not be verified. Load a new one.");
  }
  const parsed = Payload.safeParse(JSON.parse(Buffer.from(p, "base64url").toString()));
  if (!parsed.success) throw new QuestionTokenError("This question is malformed. Load a new one.");
  if (Date.now() - parsed.data.iat > MAX_AGE_MS) throw new QuestionTokenError("This question has expired. Load a new one.");
  const { iat: _iat, ...q } = parsed.data;
  void _iat;
  return q;
}

// ---------- concept questions (any subject) ----------
const CanonicalPayload = z.object({
  q: z.object({
    id: z.string().max(80),
    concept: z.enum(["fractions_add", "probability_basic", "sql_join", "sql_groupby", "stack_lifo"]),
    params: z.array(z.number().int().min(0).max(1_000_000)).max(10),
    difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    target: z.enum(MISCONCEPTION_IDS).nullable(),
  }),
  theme: z.string().max(20),
  presentation: z.enum(["standard", "themed", "transfer", "formal", "visual"]),
  mode: z.enum(["learn", "practice", "exam"]),
  stage: z.number().int().min(0).max(3),
  iat: z.number(),
});
export type CanonicalToken = Omit<z.infer<typeof CanonicalPayload>, "iat">;

export function signCanonical(t: CanonicalToken): string {
  const p = Buffer.from(JSON.stringify({ ...t, iat: Date.now() })).toString("base64url");
  return `c.${p}.${sig(`c.${p}`)}`;
}

export function readCanonical(token: string): CanonicalToken {
  const [prefix, p, s] = token.split(".");
  const expected = p ? sig(`c.${p}`) : "";
  if (prefix !== "c" || !p || !s || s.length !== expected.length || !timingSafeEqual(Buffer.from(s), Buffer.from(expected))) {
    throw new QuestionTokenError("This question could not be verified. Load a new one.");
  }
  const parsed = CanonicalPayload.safeParse(JSON.parse(Buffer.from(p, "base64url").toString()));
  if (!parsed.success) throw new QuestionTokenError("This question is malformed. Load a new one.");
  if (Date.now() - parsed.data.iat > MAX_AGE_MS) throw new QuestionTokenError("This question has expired. Load a new one.");
  const { iat: _iat, ...rest } = parsed.data;
  void _iat;
  return rest;
}
