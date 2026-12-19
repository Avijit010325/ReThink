// "What ReThink remembers": everything shown here is read back from Geniffy at request time.
import "server-only";
import { describeAttempt } from "../engine/plan";
import { MISCONCEPTIONS } from "../engine/misconceptions";
import type { MisconceptionId } from "../engine/types";
import { externalIds } from "../engine/records";
import { forget, recall, remember, type Subject } from "../memory";
import type { Person } from "../roster";
import { attemptSummary, loadLearner, reconcileCorrections, summarise, type MemoryLog } from "./learner";

const student = (id: string): Subject => ({ kind: "student", id });

export type TimelineItem = {
  at: number;
  kind: "mistake" | "candidate" | "practice_verified" | "practice_unverified" | "correct" | "mastered" | "reopened" | "dispute";
  misconception: MisconceptionId | null;
  title: string;
  detail: string;
  attemptId: string | null;
};

export async function memoryInspector(person: Person) {
  const now = Date.now();
  const log: MemoryLog = [];
  const subject = student(person.id);
  const [{ state, sources }, context] = await Promise.all([
    loadLearner(subject, log),
    recall(subject, { op: "context", question: "What does this student find difficult when adding fractions, what evidence shows it, and what have they mastered?" }),
  ]);
  log.push({ call: "context", detail: "Geniffy's own summary of what it holds about this student" });
  const pending = await reconcileCorrections(subject, state, log);

  const timeline: TimelineItem[] = [];
  const seenMis = new Set<string>();
  for (const a of state.attempts) {
    const q = `${describeAttempt(a)} → ${a.answer || "?"}`; // every concept, not only fractions
    if (a.confirmed) {
      const s = state.misconceptions[a.confirmed]!;
      const key = `${a.confirmed}`;
      const reopened = seenMis.has(key) && s.history.some((h) => h.attemptId === a.attemptId && h.status === "REOPENED");
      seenMis.add(key);
      timeline.push({ at: a.at, kind: reopened ? "reopened" : "mistake", misconception: a.confirmed, title: `${reopened ? "Recurred" : "Confirmed"}: ${MISCONCEPTIONS[a.confirmed].name.en}`, detail: q, attemptId: a.attemptId });
    } else if (a.candidates.length) {
      timeline.push({ at: a.at, kind: "candidate", misconception: null, title: `Possible: ${a.candidates.map((k) => MISCONCEPTIONS[k].name.en).join(" or ")}`, detail: `${q} (not confirmed${a.clarificationPending ? ", waiting for working" : ""})`, attemptId: a.attemptId });
    } else if (a.result === "correct") {
      timeline.push({ at: a.at, kind: a.target ? (a.verified ? "practice_verified" : "practice_unverified") : "correct", misconception: a.target, title: a.verified ? "Correct with verified working" : a.guessed ? "Correct, but guessed" : "Correct, working not shown", detail: q, attemptId: a.attemptId });
    }
  }
  for (const s of Object.values(state.misconceptions)) {
    if (s?.masteredAt) timeline.push({ at: s.masteredAt, kind: "mastered", misconception: s.id, title: `Mastered: ${MISCONCEPTIONS[s.id].name.en}`, detail: s.correction.done ? `Memory corrected with correct() (${s.correction.corrected.length} memor${s.correction.corrected.length === 1 ? "y" : "ies"})` : "Memory correction pending: Geniffy is still learning the assessment", attemptId: s.verifications.at(-1)?.attemptId ?? null });
  }
  for (const src of sources.filter((x) => x.labels?.event === "dispute")) {
    const k = (src.labels?.misconception ?? "").toUpperCase() as MisconceptionId;
    if (MISCONCEPTIONS[k]) timeline.push({ at: Number(src.labels?.at ?? 0), kind: "dispute", misconception: k, title: `You questioned: ${MISCONCEPTIONS[k].name.en}`, detail: "Saved in your words for your teacher to review", attemptId: null });
  }
  timeline.sort((x, y) => y.at - x.at);

  return { student: { id: person.id, name: person.name }, context, summary: summarise(state, now), timeline, pendingCorrections: pending, memoryLog: log, eventCount: sources.length };
}

/** The assessment memories for one misconception, each with the values it held before (correct() history). */
export async function memoryHistory(person: Person, k: MisconceptionId) {
  const subject = student(person.id);
  const { state } = await loadLearner(subject);
  const s = state.misconceptions[k];
  const labelled = await recall(subject, { op: "memories", labels: { event: "assessment", misconception: k.toLowerCase() }, limit: 20 });
  const ids = [...new Set([...labelled.map((m) => m.id), ...(s?.correction.replacements ?? [])])];
  const details = (await Promise.all(ids.map((id) => recall(subject, { op: "memory_history", id })))).filter((d) => !!d);
  return {
    misconception: k,
    items: details.map((d) => ({
      id: d.memory.id, text: d.memory.text, status: d.memory.status, saidAt: d.memory.said_at ?? null, learnedAt: d.memory.learned_at ?? null,
      history: d.history.map((h) => ({ id: h.id, text: h.text, status: h.status, saidAt: h.said_at ?? null })),
    })),
    learning: labelled.length === 0 && !!s, // the assessment exists but Geniffy hasn't finished learning it
  };
}

/** The attempt exactly as it was saved (Geniffy returns the source text word for word). */
export async function originalAttempt(person: Person, attemptId: string) {
  const text = await recall(student(person.id), { op: "source_text", externalId: externalIds.attempt(attemptId) });
  return { attemptId, text };
}

/** The student says an assessment is wrong: saved in their words, and the assessment memory corrected to say so. */
export async function disputeAssessment(person: Person, k: MisconceptionId, reason: string) {
  const subject = student(person.id);
  const { state } = await loadLearner(subject);
  const s = state.misconceptions[k];
  if (!s) throw Object.assign(new Error("There is no assessment of that misconception to correct."), { status: 404 });
  const at = Date.now();
  await remember(subject, { op: "dispute", misconception: k, at, text: `I think the assessment "${MISCONCEPTIONS[k].name.en}" is wrong because: ${reason}` });
  const mems = (await recall(subject, { op: "memories", labels: { event: "assessment", misconception: k.toLowerCase(), cycle: String(s.cycle) } })).filter((m) => m.status !== "corrected");
  let corrected = 0;
  for (const m of mems.slice(0, 3)) {
    const r = await remember(subject, { op: "correct", memoryId: m.id, text: `${m.text} The student disputes this assessment ("${reason}"); a teacher should review the original attempts before relying on it.` });
    if (r.corrected) corrected++;
  }
  return { saved: true, correctedMemories: corrected, learning: mems.length === 0 };
}

/** Forget me, then check: a fresh read must return nothing for this student. */
export async function forgetStudent(person: Person) {
  const subject = student(person.id);
  await forget(subject);
  const after = await recall(subject, { op: "events" });
  const briefing = await recall(subject, { op: "briefing", cue: "fractions" });
  return { deleted: true, verified: after.length === 0, remainingEvents: after.length, briefingEmpty: briefing.trim().length === 0 };
}

export { attemptSummary };
