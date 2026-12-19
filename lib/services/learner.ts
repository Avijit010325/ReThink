// The learning loop: recall → decide in code → (optionally) word it → remember.
import "server-only";
import { UnreadableAnswerError } from "../errors";
import { randomUUID } from "node:crypto";
import { explain } from "../ai/explanation";
import { readReasoning } from "../ai/reasoning";
import { priority, selectNext, type Selection } from "../engine/adaptive";
import { format } from "../engine/fractions";
import { MASTERY_REQUIRED, progression, replay, transitions, type LearnerState, type MisconceptionState } from "../engine/mastery";
import { MISCONCEPTIONS, correctAnswer, diagnose } from "../engine/misconceptions";
import { publicQuestion, type Rand } from "../engine/questions";
import { attemptFromLabels, disputeFromLabels, externalIds, masteryFromLabels } from "../engine/records";
import type { AttemptRecord, Lang, MisconceptionId, Question, Working } from "../engine/types";
import { assessUnderstanding } from "../engine/verification";
import { describeAttempt } from "../engine/plan";
import { recall, remember, type Subject } from "../memory";
import { readQuestion, signQuestion } from "../question-token";
import type { Person } from "../roster";
import {
  AttemptResponse, PracticeStartResponse, type AttemptData, type AttemptSummary, type LearnerSummary, type MisconceptionView, type SelectionData,
} from "../validation";

export type MemoryLog = { call: string; detail: string }[];
const student = (id: string): Subject => ({ kind: "student", id });
const fmtDate = (t: number) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

// ---------- reconstruct the learning state from Geniffy ----------

export async function loadLearner(subject: Subject, log?: MemoryLog) {
  const sources = await recall(subject, { op: "events" });
  log?.push({ call: "sources.list", detail: `${sources.length} labelled learning event${sources.length === 1 ? "" : "s"} retrieved (app=rethink, topic=fractions)` });
  const attempts = sources.map((s) => attemptFromLabels(s.labels, s.id)).filter((a): a is AttemptRecord => !!a);
  const mastery = sources.map((s) => masteryFromLabels(s.labels)).filter((m) => !!m);
  const disputes = sources.map((s) => disputeFromLabels(s.labels, s.id)).filter((d) => !!d);
  return { state: replay(attempts, mastery, disputes), sources };
}

// ---------- summaries for the UI ----------

export function attemptSummary(a: AttemptRecord): AttemptSummary {
  return {
    attemptId: a.attemptId, question: describeAttempt(a), answer: a.answer, result: a.result, confirmed: a.confirmed,
    candidates: a.candidates, verified: a.verified, guessed: a.guessed, target: a.target, at: a.at,
    concept: a.concept ?? "fractions_add", presentation: a.presentation ?? "standard", theme: a.theme ?? null,
  };
}

export function misconceptionView(s: MisconceptionState, state: LearnerState, now: number): MisconceptionView {
  const p = progression(s);
  const def = MISCONCEPTIONS[s.id];
  return {
    id: s.id, name: def.name, status: s.status, occurrences: s.occurrences, cycle: s.cycle, firstObserved: s.firstObserved, lastObserved: s.lastObserved,
    verificationsDone: p.done, verificationsRequired: MASTERY_REQUIRED,
    progression: { identified: p.identified, practicing: p.practicing, verified: p.verified, mastered: p.mastered },
    priority: s.status === "MASTERED" ? 0 : priority(s, now), intervention: def.intervention, explanation: def.explanation,
    evidence: state.attempts.filter((a) => s.evidence.includes(a.attemptId) || s.verifications.some((v) => v.attemptId === a.attemptId)).map(attemptSummary),
    correction: { done: s.correction.done, at: s.correction.at, pending: s.status === "MASTERED" && !s.correction.done }, disputes: s.disputes,
  };
}

export function summarise(state: LearnerState, now: number): LearnerSummary {
  return {
    misconceptions: Object.values(state.misconceptions).filter((s): s is MisconceptionState => !!s).map((s) => misconceptionView(s, state, now))
      .sort((x, y) => y.priority - x.priority || y.lastObserved - x.lastObserved),
    totals: state.totals,
    recent: state.attempts.slice(-10).reverse().map(attemptSummary),
  };
}

function selectionData(sel: Selection): SelectionData {
  return {
    mode: sel.mode, target: sel.target, question: publicQuestion(sel.question), token: signQuestion(sel.question), why: sel.why,
    ranking: sel.ranking, requireWorking: sel.mode === "verification",
  };
}

// ---------- assessments and their correction ----------

function assessmentText(s: MisconceptionState, state: LearnerState): string {
  const def = MISCONCEPTIONS[s.id];
  const ev = state.attempts.filter((a) => s.evidence.includes(a.attemptId)).slice(-3)
    .map((a) => `${describeAttempt(a)} → ${a.answer} on ${fmtDate(a.at)}`).join("; ");
  return (
    `Learning assessment (fractions, ${s.id} ${def.name.en}): the student ${def.did.en}. ` +
    `Confirmed ${s.occurrences} time${s.occurrences === 1 ? "" : "s"}${s.cycle ? ` (reopened after mastery ${s.cycle} time${s.cycle === 1 ? "" : "s"})` : ""}. ` +
    `Evidence: ${ev}. Current status: needs practice. Mastery requires ${MASTERY_REQUIRED} different questions answered correctly with verified working.`
  );
}

function masteredText(s: MisconceptionState, state: LearnerState): string {
  const def = MISCONCEPTIONS[s.id];
  const proof = state.attempts.filter((a) => s.verifications.some((v) => v.attemptId === a.attemptId))
    .map((a) => `${describeAttempt(a)} = ${a.answer} (${fmtDate(a.at)})`).join("; ");
  return (
    `Learning assessment (${s.id} ${def.name.en}): MASTERED on ${fmtDate(s.masteredAt!)}. ` +
    `The student answered ${MASTERY_REQUIRED} different questions correctly with verified reasoning, at least one without a theme: ${proof}. ` +
    `Earlier mistakes remain in the attempt history. Do not drill this again unless the mistake is confirmed again.`
  );
}

/**
 * For each mastered misconception whose memory hasn't been corrected yet: correct() the assessment memories, then
 * record a mastery event. Geniffy learns asynchronously, so a just-written assessment may not be correctable yet;
 * that stays "pending" and is retried on the next load. Never reported as done until it is.
 */
export async function reconcileCorrections(subject: Subject, state: LearnerState, log: MemoryLog, only?: MisconceptionId) {
  const pending: MisconceptionId[] = [];
  for (const s of Object.values(state.misconceptions)) {
    if (!s || s.status !== "MASTERED" || s.correction.done || (only && s.id !== only)) continue;
    const mems = await recall(subject, { op: "memories", labels: { event: "assessment", misconception: s.id.toLowerCase(), cycle: String(s.cycle) }, limit: 10 });
    const current = mems.filter((m) => m.status !== "corrected");
    if (!current.length) {
      pending.push(s.id);
      log.push({ call: "memories.list", detail: `${s.id}: assessment memory not learned yet, correction pending` });
      continue;
    }
    const corrected: number[] = [], replacements: number[] = [];
    for (const m of current.slice(0, 3)) {
      const r = await remember(subject, { op: "correct", memoryId: m.id, text: masteredText(s, state) });
      if (r.corrected) {
        corrected.push(m.id);
        replacements.push(r.id);
      }
    }
    log.push({ call: "memories.correct", detail: `${s.id}: ${corrected.length} assessment memor${corrected.length === 1 ? "y" : "ies"} corrected to MASTERED; the old version stays in history` });
    const at = Date.now();
    await remember(subject, { op: "mastery", event: { misconception: s.id, cycle: s.cycle, at, corrected, replacements }, text: masteredText(s, state) });
    log.push({ call: "memories.add", detail: `${s.id}: mastery event saved` });
    s.correction = { done: corrected.length > 0, at, corrected, replacements };
    if (!corrected.length) pending.push(s.id);
  }
  return pending;
}

// ---------- session start ----------

export async function startPractice(person: Person, lang: Lang, opts: { now?: number; rand?: Rand } = {}) {
  const now = opts.now ?? Date.now();
  const log: MemoryLog = [];
  const subject = student(person.id);
  const [briefing, loaded] = await Promise.all([recall(subject, { op: "briefing", cue: "fractions" }), loadLearner(subject, log)]);
  log.unshift({ call: "briefing", detail: 'cue: "fractions" (before any question or explanation)' });
  const pendingCorrections = await reconcileCorrections(subject, loaded.state, log);
  const sel = selectNext(loaded.state, now, opts.rand);

  const name = person.name.split(" ")[0];
  const draft = {
    en: sel.mode === "diagnostic" ? `Hi ${name}. ${sel.why.en}` : `Welcome back, ${name}. ${sel.why.en}`,
    bn: sel.mode === "diagnostic" ? `নমস্কার ${name}। ${sel.why.bn}` : `আবার স্বাগত, ${name}। ${sel.why.bn}`,
  };
  const intro = await explain({ lang, memory: briefing || "Nothing is known about this student yet.", facts: { mode: sel.mode, target: sel.target, why: sel.why.en }, draft });

  return PracticeStartResponse.parse({
    student: { id: person.id, name: person.name },
    briefing: briefing || "Nothing is known about this student yet.",
    briefingEmpty: !briefing,
    intro,
    selection: selectionData(sel),
    summary: summarise(loaded.state, now),
    memoryLog: log,
    pendingCorrections,
  });
}

// ---------- an attempt ----------

export type AttemptInput = { token: string; attemptId: string; answer: string; reasoning: string; working?: Working; lang: Lang };

function attemptText(q: Question, r: AttemptRecord, reasoning: string, working: Working | undefined, d: ReturnType<typeof diagnose>, u: ReturnType<typeof assessUnderstanding>) {
  const w = working && Object.values(working).some((v) => v !== undefined && v !== "")
    ? ` Working: common denominator ${working.commonDenominator ?? "-"}, numerators ${working.firstNumerator ?? "-"} and ${working.secondNumerator ?? "-"}, final ${working.final ?? "-"}.`
    : "";
  const verdict =
    d.result === "invalid" ? "unreadable answer" :
    d.result === "correct" ? `correct (value ${format(d.correctAnswer)})` :
    d.result === "correct_unsimplified" ? `correct value but not in simplest form (${format(d.correctAnswer)})` :
    `incorrect; correct value ${format(d.correctAnswer)}`;
  const mis = d.confirmed ? ` Confirmed misconception: ${d.confirmed} ${MISCONCEPTIONS[d.confirmed].name.en}.` : d.candidates.length ? ` Possible misconceptions (not confirmed): ${d.candidates.join(", ")}.` : "";
  return (
    `Fractions attempt on ${fmtDate(r.at)}. Question: ${q.a}/${q.b} + ${q.c}/${q.d}${q.requireSimplest ? " (simplest form required)" : ""}` +
    `${q.target ? `, aimed at ${q.target} ${MISCONCEPTIONS[q.target].name.en}` : ""}. The student answered: ${r.answer || "(unreadable)"}.` +
    ` The student's own reasoning: "${reasoning.trim() || "(none given)"}".${w}` +
    ` Checked by ReThink's maths engine: ${verdict}.${mis}` +
    (d.result === "correct" ? ` Understanding: ${u.status === "verified" ? `verified by ${u.method}` : "not verified (no valid calculation steps)"}${u.guessed ? "; the student said they guessed" : ""}.` : "")
  );
}

function feedbackDraft(d: ReturnType<typeof diagnose>, u: ReturnType<typeof assessUnderstanding>, trans: ReturnType<typeof transitions>) {
  const mastered = trans.find((t) => t.to === "MASTERED");
  const reopened = trans.find((t) => t.to === "REOPENED");
  if (d.result === "correct") {
    if (mastered) return {
      en: `Correct, with verified working. That's ${MASTERY_REQUIRED} different questions in a row, so "${MISCONCEPTIONS[mastered.id].name.en}" is now mastered and won't be practised again unless it comes back.`,
      bn: `ঠিক, আর কাজটাও যাচাই হল। পরপর ${MASTERY_REQUIRED}টা আলাদা প্রশ্ন, তাই "${MISCONCEPTIONS[mastered.id].name.bn}" এখন আয়ত্তে; আবার না ফিরলে এটা আর অনুশীলনে আসবে না।`,
    };
    if (u.status === "verified") return { en: "Correct, and your working shows the method.", bn: "ঠিক, আর তোমার কাজে পদ্ধতিটা দেখা যাচ্ছে।" };
    return {
      en: `The answer is right, but it can't count as understanding yet: ${u.guessed ? "you said you guessed" : "no calculation steps were shown"}. Show the common denominator and both converted numerators next time.`,
      bn: `উত্তরটা ঠিক, কিন্তু এখনও বোঝার প্রমাণ হিসেবে ধরা যাচ্ছে না: ${u.guessed ? "তুমি অনুমান করেছ বলেছ" : "হিসাবের ধাপ দেখানো হয়নি"}। পরের বার সমহর আর দুটো নতুন লব দেখাও।`,
    };
  }
  if (d.result === "correct_unsimplified") return d.explanation;
  if (d.result === "invalid") return d.explanation;
  if (reopened) return {
    en: `This mistake had been mastered, but it's back: you ${MISCONCEPTIONS[reopened.id].did.en}. I've reopened it. ${MISCONCEPTIONS[reopened.id].explanation.en} The answer is ${format(d.correctAnswer)}.`,
    bn: `এই ভুলটা আয়ত্তে এসেছিল, কিন্তু আবার ফিরে এসেছে: তুমি ${MISCONCEPTIONS[reopened.id].did.bn}। তাই এটা আবার খোলা হল। ${MISCONCEPTIONS[reopened.id].explanation.bn} সঠিক উত্তর ${format(d.correctAnswer)}।`,
  };
  if (d.confirmed) return {
    en: `Not quite: you ${MISCONCEPTIONS[d.confirmed].did.en}. ${d.explanation.en} The answer is ${format(d.correctAnswer)}.`,
    bn: `হল না: তুমি ${MISCONCEPTIONS[d.confirmed].did.bn}। ${d.explanation.bn} সঠিক উত্তর ${format(d.correctAnswer)}।`,
  };
  return d.explanation;
}

export async function submitAttempt(person: Person, input: AttemptInput, opts: { now?: number; rand?: Rand; question?: Question; skipAi?: boolean } = {}): Promise<AttemptData> {
  const now = opts.now ?? Date.now();
  const q = opts.question ?? readQuestion(input.token);
  const subject = student(person.id);
  const log: MemoryLog = [];
  const { state: before } = await loadLearner(subject, log);

  const existing = before.attempts.find((a) => a.attemptId === input.attemptId);
  const isClarification = !!existing?.clarificationPending;
  const d = diagnose(q, input.answer, input.reasoning, input.working);
  const u = assessUnderstanding(q, d, input.reasoning, input.working);

  if (existing && !isClarification) {
    // A retried or double-clicked submission: nothing is written again, nothing is counted twice.
    log.push({ call: "-", detail: "duplicate submission detected by attempt id; nothing saved again" });
    return AttemptResponse.parse({
      duplicate: true, attemptId: input.attemptId,
      diagnosis: { result: existing.result, answer: existing.answer, correctAnswer: format(correctAnswer(q)), candidates: existing.candidates, confirmed: existing.confirmed, evidence: ["This attempt was already recorded."], explanation: { en: "Already recorded.", bn: "আগেই সংরক্ষিত।" }, intervention: null, clarificationRequired: false, clarification: null },
      understanding: { status: existing.result === "correct" ? (existing.verified ? "verified" : "unverified") : "not_applicable", method: null, guessed: existing.guessed, checks: [] },
      aiReading: null, transitions: [], feedback: { text: "This answer was already recorded.", source: "deterministic" },
      summary: summarise(before, now), next: selectionData(selectNext(before, now, opts.rand)), memoryLog: log,
    });
  }

  if (d.result === "invalid") throw new UnreadableAnswerError(d.explanation[input.lang] ?? d.explanation.en);

  const record: AttemptRecord = {
    attemptId: input.attemptId, questionId: q.id, a: q.a, b: q.b, c: q.c, d: q.d, requireSimplest: q.requireSimplest, target: q.target,
    answer: d.answer, result: d.result, candidates: d.candidates, confirmed: d.confirmed,
    verified: u.status === "verified", guessed: u.guessed, clarificationPending: d.clarificationRequired,
    at: existing?.at ?? now, // a clarification keeps the original date
  };

  // Briefing before any model call (and to give the explanation context).
  const briefing = opts.skipAi ? "" : await recall(subject, { op: "briefing", cue: `fractions ${q.a}/${q.b} + ${q.c}/${q.d}` });
  if (!opts.skipAi) log.push({ call: "briefing", detail: "recalled before any explanation was written" });
  const reading = opts.skipAi || !(d.result === "correct" && u.status !== "verified" && !u.guessed)
    ? null
    : await readReasoning({ question: `${q.a}/${q.b} + ${q.c}/${q.d}`, answer: d.answer, reasoning: input.reasoning, memory: briefing });

  await remember(subject, { op: "attempt", record, text: attemptText(q, record, input.reasoning, input.working, d, u) });
  log.push({ call: "memories.add", detail: `${isClarification ? "attempt updated with clarification" : "attempt saved"} (externalId ${externalIds.attempt(record.attemptId)}; labels: event=attempt, result=${record.result}, misconception=${record.confirmed?.toLowerCase() ?? "none"}, verified=${record.verified ? "yes" : "no"})` });

  const after = replay([...before.attempts.filter((a) => a.attemptId !== record.attemptId), record], [], []);
  // carry correction state forward from what was already stored
  for (const s of Object.values(after.misconceptions)) {
    const prev = s && before.misconceptions[s.id];
    if (s && prev && prev.cycle === s.cycle && prev.correction.done) s.correction = prev.correction;
    if (s && prev) s.disputes = prev.disputes;
  }
  const trans = transitions(before, after);

  if (record.confirmed) {
    const s = after.misconceptions[record.confirmed]!;
    await remember(subject, { op: "assessment", misconception: s.id, cycle: s.cycle, at: now, text: assessmentText(s, after) });
    log.push({ call: "memories.add", detail: `assessment ${s.id} cycle ${s.cycle} ${s.occurrences === 1 || trans.some((t) => t.to === "REOPENED") ? "saved" : "updated"} (status ${s.status})` });
  }
  if (trans.some((t) => t.to === "MASTERED")) {
    for (const t of trans.filter((x) => x.to === "MASTERED")) {
      if ((await reconcileCorrections(subject, after, log, t.id)).length && subject.kind === "student") await (await import("./jobs")).scheduleReconcile(subject.id);
    }
  }

  const draft = feedbackDraft(d, u, trans);
  const feedback = opts.skipAi
    ? { text: draft[input.lang], source: "deterministic" as const }
    : await explain({ lang: input.lang, memory: briefing || "Nothing is known about this student yet.", facts: { result: d.result, correct: format(d.correctAnswer), confirmed: d.confirmed, understanding: u.status, transitions: trans }, draft });

  const next = d.clarificationRequired ? null : selectionData(selectNext(after, now, opts.rand));
  return AttemptResponse.parse({
    duplicate: false, attemptId: record.attemptId,
    diagnosis: {
      result: d.result, answer: d.answer, correctAnswer: d.clarificationRequired ? null : format(d.correctAnswer),
      candidates: d.candidates, confirmed: d.confirmed, evidence: d.evidence, explanation: d.explanation,
      intervention: d.intervention, clarificationRequired: d.clarificationRequired, clarification: d.clarification,
    },
    understanding: { status: u.status, method: u.method, guessed: u.guessed, checks: u.checks },
    aiReading: reading ? { describesValidMethod: reading.describes_valid_method, soundsLikeGuess: reading.sounds_like_guess, summary: reading.summary } : null,
    transitions: trans, feedback, summary: summarise(after, now), next, memoryLog: log,
  });
}

export const newAttemptId = () => randomUUID();
