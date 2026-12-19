// How learning events are written as Geniffy source labels, and read back. Pure, so it is unit tested.
// Label values use only a–z, 0–9, "-", "_" and "." (Geniffy's docs don't list allowed characters, so we stay safe).
import {
  CONCEPT_IDS, MISCONCEPTION_CONCEPT, MISCONCEPTION_IDS, PRESENTATIONS,
  type AttemptRecord, type ConceptId, type DisputeEvent, type MasteryEvent, type MisconceptionId, type Presentation,
} from "./types";

/** Labels on fraction events (kept as written by v1, so existing memory still reads back). */
export const APP_LABEL = { app: "rethink", topic: "fractions" } as const;
/** Filter that matches every ReThink event, whatever the concept. */
export const APP_FILTER = { app: "rethink" } as const;
/** The topic label for a concept: fractions keep v1's "fractions". */
export const topicFor = (c: ConceptId) => (c === "fractions_add" ? "fractions" : c);
const conceptFromTopic = (t?: string): ConceptId =>
  !t || t === "fractions" ? "fractions_add" : (CONCEPT_IDS as readonly string[]).includes(t) ? (t as ConceptId) : "fractions_add";
const baseFor = (k: MisconceptionId) => ({ app: "rethink", topic: topicFor(MISCONCEPTION_CONCEPT[k]) });
type Labels = Record<string, string>;

const mis = (k: MisconceptionId | null) => (k ? k.toLowerCase() : "none");
const unmis = (v: string | undefined): MisconceptionId | null => {
  const up = (v ?? "").toUpperCase();
  return (MISCONCEPTION_IDS as readonly string[]).includes(up) ? (up as MisconceptionId) : null;
};
const answerLabel = (s: string) => s.toLowerCase().replace(/\//g, "_").replace(/[ ,]+/g, "-").replace(/[^a-z0-9_-]/g, "").slice(0, 40) || "unreadable";
const answerFromLabel = (s: string) => (s === "unreadable" ? "" : s.replace(/-/g, " ").replace(/_/g, "/"));
export const safeId = (s: string) => s.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 64);

export function attemptLabels(r: AttemptRecord): Labels {
  const concept = r.concept ?? "fractions_add";
  return {
    app: "rethink",
    topic: topicFor(concept),
    event: "attempt",
    attempt: safeId(r.attemptId),
    qid: safeId(r.questionId),
    ops: concept === "fractions_add" ? `${r.a}-${r.b}-${r.c}-${r.d}` : (r.params ?? []).join("-") || "0",
    presentation: r.presentation ?? "standard",
    ...(r.theme ? { theme: safeId(r.theme) } : {}),
    ...(r.ms ? { ms: String(Math.round(r.ms)) } : {}),
    simplest: r.requireSimplest ? "1" : "0",
    target: mis(r.target),
    answer: answerLabel(r.answer),
    result: r.result,
    candidates: r.candidates.length ? r.candidates.map((k) => k.toLowerCase()).join(".") : "none",
    misconception: mis(r.confirmed),
    verified: r.verified ? "yes" : "no",
    guessed: r.guessed ? "yes" : "no",
    clarify: r.clarificationPending ? "pending" : "no",
    at: String(r.at),
  };
}

export function attemptFromLabels(l: Labels | undefined, sourceId?: string): AttemptRecord | null {
  if (!l || l.event !== "attempt" || !l.attempt || !l.ops || !l.at) return null;
  const concept = conceptFromTopic(l.topic);
  const params = l.ops.split("-").map(Number);
  if (!params.every((x) => Number.isInteger(x) && x >= 0)) return null;
  const [a, b, c, d] = concept === "fractions_add" ? params : [0, 0, 0, 0];
  if (concept === "fractions_add" && ![a, b, c, d].every((x) => Number.isInteger(x) && x > 0)) return null;
  const presentation = (PRESENTATIONS as readonly string[]).includes(l.presentation ?? "") ? (l.presentation as Presentation) : "standard";
  const result = (["correct", "correct_unsimplified", "incorrect", "invalid"] as const).find((r) => r === l.result);
  if (!result) return null;
  return {
    attemptId: l.attempt, questionId: l.qid ?? "", a, b, c, d, concept, params, presentation,
    ms: l.ms ? Number(l.ms) : undefined,
    theme: l.theme,
    requireSimplest: l.simplest === "1",
    target: unmis(l.target),
    answer: concept === "stack_lifo" ? (l.answer && l.answer !== "unreadable" ? l.answer.toUpperCase().split("-").join(",") : "") : answerFromLabel(l.answer ?? ""),
    result,
    candidates: (l.candidates ?? "").split(".").map(unmis).filter((x): x is MisconceptionId => !!x),
    confirmed: unmis(l.misconception),
    verified: l.verified === "yes",
    guessed: l.guessed === "yes",
    clarificationPending: l.clarify === "pending",
    at: Number(l.at),
    sourceId,
  };
}

export function assessmentLabels(k: MisconceptionId, cycle: number, at: number): Labels {
  return { ...baseFor(k), event: "assessment", misconception: mis(k), cycle: String(cycle), at: String(at) };
}

export function masteryLabels(e: MasteryEvent): Labels {
  return {
    ...baseFor(e.misconception), event: "mastery", misconception: mis(e.misconception), cycle: String(e.cycle), at: String(e.at),
    corrected: e.corrected.length ? e.corrected.join(".") : "none",
    replacements: e.replacements.length ? e.replacements.join(".") : "none",
  };
}

export function masteryFromLabels(l: Labels | undefined): MasteryEvent | null {
  if (!l || l.event !== "mastery") return null;
  const k = unmis(l.misconception);
  if (!k) return null;
  const ids = (v?: string) => (v && v !== "none" ? v.split(".").map(Number).filter(Number.isFinite) : []);
  return { misconception: k, cycle: Number(l.cycle ?? 0), at: Number(l.at ?? 0), corrected: ids(l.corrected), replacements: ids(l.replacements) };
}

export function disputeLabels(k: MisconceptionId, at: number): Labels {
  return { ...baseFor(k), event: "dispute", misconception: mis(k), at: String(at) };
}

export function disputeFromLabels(l: Labels | undefined, sourceId?: string): DisputeEvent | null {
  if (!l || l.event !== "dispute") return null;
  const k = unmis(l.misconception);
  return k ? { misconception: k, at: Number(l.at ?? 0), sourceId } : null;
}

export const externalIds = {
  attempt: (id: string) => `attempt-${safeId(id)}`,
  assessment: (k: MisconceptionId, cycle: number) => `assessment-${k.toLowerCase()}-${cycle}`,
  mastery: (k: MisconceptionId, cycle: number) => `mastery-${k.toLowerCase()}-${cycle}`,
  syllabus: "syllabus-fractions-v1",
  profile: "profile-v1",
  preferences: "preferences-v1",
  session: (id: string) => `session-${safeId(id)}`,
  jd: "job-description-v1",
};

export function sessionLabels(s: { id: string; concept: string; mode: string; correct: number; total: number; ms: number; at: number }): Labels {
  return { app: "rethink", topic: s.concept === "fractions_add" ? "fractions" : s.concept, event: "session", session: safeId(s.id), mode: safeId(s.mode), correct: String(s.correct), total: String(s.total), ms: String(Math.round(s.ms)), at: String(s.at) };
}
export type SessionEvent = { id: string; concept: ConceptId; mode: string; correct: number; total: number; ms: number; at: number };
export function sessionFromLabels(l: Labels | undefined): SessionEvent | null {
  if (!l || l.event !== "session" || !l.session) return null;
  return { id: l.session, concept: conceptFromTopic(l.topic), mode: l.mode ?? "exam", correct: Number(l.correct ?? 0), total: Number(l.total ?? 0), ms: Number(l.ms ?? 0), at: Number(l.at ?? 0) };
}
