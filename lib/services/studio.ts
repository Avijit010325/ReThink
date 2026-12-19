// Study Studio, Placement Studio, Transfer Test and Quick Challenge all run through this one loop:
// briefing → retrieve evidence → plan → choose a presentation → validate it → (attempt) verify → remember.
import "server-only";
import { UnreadableAnswerError } from "../errors";
import { randomUUID } from "node:crypto";
import { explain } from "../ai/explanation";
import { CONCEPTS, presentValidated, THEMES, themesFor, type ValidatedPresentation } from "../engine/concepts/registry";
import type { Canonical, ThemeId, WorkingValues } from "../engine/concepts/types";
import { replay, transitions, unresolved } from "../engine/mastery";
import { MISCONCEPTIONS } from "../engine/misconceptions";
import { describeAttempt, planNext, type Plan } from "../engine/plan";
import { externalIds } from "../engine/records";
import type { AttemptRecord, ConceptId, Lang, Presentation } from "../engine/types";
import { recall, remember, type Subject } from "../memory";
import { readCanonical, signCanonical, type CanonicalToken } from "../question-token";
import { BATCH, type Person } from "../roster";
import type { Preferences } from "../validation";
import { attemptSummary, loadLearner, reconcileCorrections, summarise, type MemoryLog } from "./learner";
import { getProfile } from "./profile";
import { scheduleReconcile } from "./jobs";

const student = (id: string): Subject => ({ kind: "student", id });
const fmtDate = (t: number) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

export type SessionMode = "learn" | "practice" | "exam";

// ---------- presentation choice ----------

export function chooseTheme(opts: {
  concept: ConceptId; prefs: Preferences | null; mode: SessionMode; stage?: 1 | 2 | 3; requireIndependent: boolean; explicit?: ThemeId; visual?: boolean; rand: () => number;
}): { theme: ThemeId; presentation: Presentation } {
  const def = CONCEPTS[opts.concept];
  const disabled = new Set(opts.prefs?.disabledThemes ?? []);
  const usable = (t: ThemeId) => t === "exam" || (def.themes.includes(t) && !disabled.has(t));
  const mine = themesFor(opts.concept, opts.prefs?.interests ?? []).filter(usable);
  if (opts.visual) return { theme: "exam", presentation: "visual" };
  if (opts.stage === 3 || opts.mode === "exam" || opts.requireIndependent) return { theme: "exam", presentation: "formal" };
  if (opts.stage === 1) return { theme: mine[0] ?? "real_world", presentation: "themed" };
  if (opts.stage === 2) {
    const first = mine[0] ?? "real_world";
    const other = (["real_world", ...def.themes] as ThemeId[]).find((t) => t !== "exam" && t !== first && usable(t)) ?? "real_world";
    return { theme: other, presentation: "transfer" };
  }
  if (opts.explicit && usable(opts.explicit)) return { theme: opts.explicit, presentation: opts.explicit === "exam" ? "standard" : "themed" };
  const mode = opts.prefs?.personalisation ?? "interests";
  if (mode === "exam") return { theme: "exam", presentation: "formal" };
  if (mode === "academic") return { theme: "exam", presentation: "standard" };
  if (mode === "surprise") {
    const pool = def.themes.filter((t) => t !== "exam" && usable(t));
    return pool.length ? { theme: pool[Math.floor(opts.rand() * pool.length)], presentation: "themed" } : { theme: "exam", presentation: "standard" };
  }
  return mine.length ? { theme: mine[Math.floor(opts.rand() * mine.length)], presentation: "themed" } : { theme: "exam", presentation: "standard" };
}

// ---------- the question payload (spec schema) ----------

function payload(t: CanonicalToken, vp: ValidatedPresentation, lang: Lang, academic: { level: string | null; goal: string | null }) {
  const def = CONCEPTS[t.q.concept];
  const canonical = def.present(t.q, "exam", lang);
  return {
    questionId: t.q.id,
    conceptId: t.q.concept,
    conceptName: def.name,
    subject: def.subject,
    academicLevel: academic.level,
    examGoal: academic.goal,
    difficulty: t.q.difficulty,
    interestTheme: vp.theme,
    requestedTheme: vp.requested,
    themeFallback: vp.fallback ? vp.reason : null,
    presentation: t.presentation,
    mode: t.mode,
    stage: t.stage,
    canonicalProblem: canonical.prompt,
    contextualProblem: { title: vp.title, prompt: vp.prompt, exhibit: vp.exhibit },
    validatedParameters: t.q.params,
    answerKind: def.answerKind,
    items: def.items?.(t.q) ?? null,
    workingFields: def.workingFields,
    misconceptionRules: def.misconceptions.map((m) => ({ id: m, name: MISCONCEPTIONS[m].name })),
    visualSpecification: { kind: vp.exhibit.kind },
    answerVerifier: `deterministic:${t.q.concept}`,
    availableThemes: (["exam", ...def.themes.filter((x) => x !== "exam")] as ThemeId[]).map((id) => ({ id, name: THEMES[id].name })),
    token: signCanonical(t),
  };
}
export type ConceptQuestion = ReturnType<typeof payload>;

// ---------- next question ----------

export async function nextQuestion(person: Person, opts: { concept: ConceptId; mode: SessionMode; stage?: 1 | 2 | 3; visual?: boolean; theme?: ThemeId; lang: Lang; now?: number; rand?: () => number }) {
  const now = opts.now ?? Date.now();
  const rand = opts.rand ?? Math.random;
  const log: MemoryLog = [];
  const subject = student(person.id);
  const def = CONCEPTS[opts.concept];
  const cue = `${def.name.en} ${opts.mode}`;
  const [briefing, { state }, prof, syllabus] = await Promise.all([
    recall(subject, { op: "briefing", cue }),
    loadLearner(subject, log),
    getProfile(person.id),
    recall({ kind: "batch", id: BATCH.id }, { op: "context", question: `What does the syllabus say about ${def.name.en}?`, limit: 3 }).catch(() => ""),
  ]);
  log.unshift({ call: "briefing", detail: `cue: "${cue}"` });
  log.push({ call: "sources.get", detail: `profile and preferences ${prof.profile ? "retrieved" : "not set yet"}` });
  if (syllabus) log.push({ call: "context (batch)", detail: "shared syllabus notes checked" });
  const pending = await reconcileCorrections(subject, state, log);

  let plan = planNext(opts.concept, state, now, rand);
  const pick = chooseTheme({ concept: opts.concept, prefs: prof.preferences, mode: opts.mode, stage: opts.stage, requireIndependent: plan.requireIndependent, explicit: opts.theme, visual: opts.visual, rand });
  let vp = presentValidated(plan.question, pick.theme, opts.lang);
  // The canonical problem always comes first. If the chosen story can't carry it (e.g. a "one whole" story with a sum
  // above 1), plan another canonical problem with the same mode and target and validate again; else fall back.
  for (let i = 0; vp.fallback && pick.theme !== "exam" && i < 10; i++) {
    const again = planNext(opts.concept, state, now, rand);
    if (again.mode !== plan.mode || again.target !== plan.target) continue;
    const v = presentValidated(again.question, pick.theme, opts.lang);
    if (!v.fallback) { plan = again; vp = v; }
  }
  const token: CanonicalToken = { q: plan.question, theme: vp.fallback ? "exam" : pick.theme, presentation: pick.presentation, mode: opts.mode, stage: opts.stage ?? 0 };
  if (vp.fallback) log.push({ call: "-", detail: `theme ${pick.theme} rejected by validation (${vp.reason}); exam format used` });

  const intro = opts.mode === "exam"
    ? { text: opts.lang === "bn" ? "পরীক্ষা মোড: কোনো ইঙ্গিত বা সঙ্গে সঙ্গে সংশোধন নেই।" : "Exam mode: no hints and no corrections until the end.", source: "deterministic" as const }
    : await explain({ lang: opts.lang, memory: briefing || "Nothing is known about this student yet.", facts: { mode: plan.mode, target: plan.target, why: plan.why.en }, draft: plan.why });

  return {
    question: payload(token, vp, opts.lang, { level: prof.profile?.educationLevel ?? null, goal: prof.profile?.goal.exam ?? prof.profile?.goal.role ?? prof.profile?.goal.track ?? null }),
    plan: { mode: plan.mode, target: plan.target, why: opts.mode === "exam" ? null : plan.why, requireIndependent: plan.requireIndependent, ranking: plan.ranking },
    intro,
    briefing: briefing || "Nothing is known about this student yet.",
    summary: conceptSummary(state, opts.concept, now),
    memoryLog: log,
    pendingCorrections: pending,
  };
}

/** Change the theme: same canonical question, same numbers, same answer, same attempt. Nothing is saved. */
export function retheme(token: string, theme: ThemeId, lang: Lang) {
  const t = readCanonical(token);
  if (t.mode === "exam") throw Object.assign(new Error("Themes are off in exam mode."), { status: 400 });
  const vp = presentValidated(t.q, theme, lang);
  const next: CanonicalToken = { ...t, theme: vp.theme, presentation: vp.theme === "exam" ? (t.presentation === "formal" ? "formal" : "standard") : t.stage === 2 ? "transfer" : "themed" };
  return payload(next, vp, lang, { level: null, goal: null });
}

function conceptSummary(state: ReturnType<typeof replay>, concept: ConceptId, now: number) {
  const s = summarise(state, now);
  return { ...s, misconceptions: s.misconceptions.filter((m) => CONCEPTS[concept].misconceptions.includes(m.id)), recent: s.recent.filter((r) => r.concept === concept) };
}

// ---------- an answer ----------

export type ConceptAnswer = { token: string; attemptId: string; answer: string; reasoning: string; working?: WorkingValues; lang: Lang; ms?: number; deferFeedback: boolean };

function attemptText(t: CanonicalToken, r: AttemptRecord, prompt: string, canonical: string, a: ConceptAnswer, d: ReturnType<typeof CONCEPTS.fractions_add.diagnose>, u: { status: string; method: string | null; guessed: boolean }) {
  const def = CONCEPTS[t.q.concept];
  const w = a.working && Object.values(a.working).some((v) => v !== undefined && v !== "")
    ? ` Working: ${Object.entries(a.working).filter(([, v]) => v !== "" && v !== undefined).map(([k, v]) => `${k} ${v}`).join(", ")}.` : "";
  const verdict = d.result === "invalid" ? "unreadable answer" : d.result === "correct" ? `correct (${d.correct})` : d.result === "correct_unsimplified" ? `right value, not simplest (${d.correct})` : `incorrect; correct answer ${d.correct}`;
  return (
    `${def.name.en} attempt on ${fmtDate(r.at)} (${r.presentation}${t.theme !== "exam" ? `, ${t.theme} theme` : ""}${t.mode === "exam" ? ", exam mode" : ""}). ` +
    `Question: ${canonical}${prompt !== canonical ? ` Shown as: ${prompt}` : ""} The student answered: ${r.answer || "(unreadable)"}. ` +
    `The student's own reasoning: "${a.reasoning.trim() || "(none given)"}".${w} Checked by ReThink's engine: ${verdict}.` +
    (d.confirmed ? ` Confirmed misconception: ${d.confirmed} ${MISCONCEPTIONS[d.confirmed].name.en}.` : d.candidates.length ? ` Possible misconceptions (not confirmed): ${d.candidates.join(", ")}.` : "") +
    (d.result === "correct" ? ` Understanding: ${u.status === "verified" ? `verified by ${u.method}` : "not verified"}${u.guessed ? "; the student said they guessed" : ""}.` : "")
  );
}

export async function answerQuestion(person: Person, a: ConceptAnswer, opts: { now?: number; rand?: () => number } = {}) {
  const now = opts.now ?? Date.now();
  const t = readCanonical(a.token);
  const def = CONCEPTS[t.q.concept];
  const subject = student(person.id);
  const log: MemoryLog = [];
  const { state: before } = await loadLearner(subject, log);
  const existing = before.attempts.find((x) => x.attemptId === a.attemptId);
  const isClarification = !!existing?.clarificationPending;
  if (existing && !isClarification) {
    log.push({ call: "-", detail: "duplicate submission detected by attempt id; nothing saved again" });
    return { duplicate: true, attemptId: a.attemptId, deferred: a.deferFeedback, memoryLog: log } as const;
  }

  const d = def.diagnose(t.q, a.answer, a.reasoning, a.working);
  const u = def.understand(t.q, d, a.reasoning, a.working);
  if (d.result === "invalid") throw new UnreadableAnswerError(d.explanation[a.lang] ?? d.explanation.en);
  const [pa, pb, pc, pd] = t.q.concept === "fractions_add" ? t.q.params : [0, 0, 0, 0];
  const record: AttemptRecord = {
    attemptId: a.attemptId, questionId: t.q.id, a: pa, b: pb, c: pc, d: pd, concept: t.q.concept, params: t.q.params,
    presentation: t.presentation, theme: t.theme, ms: a.ms,
    requireSimplest: t.q.concept === "fractions_add" && t.q.params[4] === 1, target: t.q.target,
    answer: d.answer, result: d.result, candidates: d.candidates, confirmed: d.confirmed,
    verified: u.status === "verified", guessed: u.guessed, clarificationPending: d.clarificationRequired && !a.deferFeedback,
    at: existing?.at ?? now,
  };
  const vp = presentValidated(t.q, t.theme as ThemeId, "en");
  const canonical = def.present(t.q, "exam", "en").prompt;
  await remember(subject, { op: "attempt", record, text: attemptText(t, record, vp.prompt, canonical, a, d, u) });
  log.push({ call: "memories.add", detail: `attempt saved (${record.presentation}, theme ${t.theme}; result=${record.result}, misconception=${record.confirmed ?? "none"}, verified=${record.verified ? "yes" : "no"})` });

  const after = replay([...before.attempts.filter((x) => x.attemptId !== record.attemptId), record], [], []);
  for (const s of Object.values(after.misconceptions)) {
    const prev = s && before.misconceptions[s.id];
    if (s && prev && prev.cycle === s.cycle && prev.correction.done) s.correction = prev.correction;
    if (s && prev) s.disputes = prev.disputes;
  }
  const trans = transitions(before, after);
  if (record.confirmed) {
    const s = after.misconceptions[record.confirmed]!;
    const ev = after.attempts.filter((x) => s.evidence.includes(x.attemptId)).slice(-3).map((x) => `${describeAttempt(x)} → ${x.answer} on ${fmtDate(x.at)}`).join("; ");
    await remember(subject, {
      op: "assessment", misconception: s.id, cycle: s.cycle, at: now,
      text: `Learning assessment (${def.name.en}, ${s.id} ${MISCONCEPTIONS[s.id].name.en}): the student ${MISCONCEPTIONS[s.id].did.en}. Confirmed ${s.occurrences} time${s.occurrences === 1 ? "" : "s"}. Evidence: ${ev}. Current status: needs practice. Mastery requires 2 different questions answered correctly with verified reasoning, at least one without a theme.`,
    });
    log.push({ call: "memories.add", detail: `assessment ${s.id} cycle ${s.cycle} saved (status ${s.status})` });
  }
  for (const tr of trans.filter((x) => x.to === "MASTERED")) {
    if ((await reconcileCorrections(subject, after, log, tr.id)).length) await scheduleReconcile(person.id);
  }

  if (a.deferFeedback) return { duplicate: false, attemptId: a.attemptId, deferred: true, memoryLog: log } as const;

  const draft = d.result === "correct"
    ? u.status === "verified"
      ? trans.some((x) => x.to === "MASTERED") ? { en: "Correct, with verified reasoning, and this mistake is now mastered.", bn: "ঠিক, যুক্তিও প্রমাণিত, আর এই ভুলটা এখন আয়ত্তে।" } : { en: "Correct, and your reasoning shows the method.", bn: "ঠিক, আর তোমার যুক্তিতে পদ্ধতিটা দেখা যাচ্ছে।" }
      : { en: `The answer is right, but ${u.guessed ? "you said you guessed" : "your reasoning doesn't show how"}, so it doesn't count as understanding yet.`, bn: `উত্তর ঠিক, কিন্তু ${u.guessed ? "তুমি অনুমান করেছ বলেছ" : "কীভাবে পেলে দেখা যাচ্ছে না"}, তাই এখনও বোঝা প্রমাণিত নয়।` }
    : d.confirmed
      ? { en: `Not quite: you ${MISCONCEPTIONS[d.confirmed].did.en}. ${d.explanation.en} The answer is ${d.correct}.`, bn: `হল না: তুমি ${MISCONCEPTIONS[d.confirmed].did.bn}। ${d.explanation.bn} সঠিক উত্তর ${d.correct}।` }
      : d.explanation;
  const briefing = await recall(subject, { op: "briefing", cue: `${def.name.en} feedback` });
  log.push({ call: "briefing", detail: "recalled before the explanation was written" });
  const feedback = await explain({ lang: a.lang, memory: briefing || "Nothing is known about this student yet.", facts: { result: d.result, correct: d.correct, confirmed: d.confirmed, understanding: u.status }, draft });
  const next = d.clarificationRequired ? null : planNext(t.q.concept, after, now, opts.rand ?? Math.random);

  return {
    duplicate: false, deferred: false, attemptId: a.attemptId,
    diagnosis: { ...d, correct: d.clarificationRequired ? null : d.correct },
    understanding: u,
    solution: d.clarificationRequired ? null : def.solve(t.q),
    transitions: trans,
    feedback,
    summary: conceptSummary(after, t.q.concept, now),
    next: next ? { mode: next.mode, target: next.target, why: next.why } : null,
    memoryLog: log,
  } as const;
}

// ---------- exam summary ----------

export async function examSummary(person: Person, input: { sessionId: string; concept: ConceptId; attemptIds: string[]; ms: number; lang: Lang }) {
  const now = Date.now();
  const subject = student(person.id);
  const { state } = await loadLearner(subject);
  const def = CONCEPTS[input.concept];
  const mine = state.attempts.filter((a) => input.attemptIds.includes(a.attemptId));
  const items = mine.map((a) => {
    const q: Canonical = { id: a.questionId, concept: input.concept, params: a.params ?? [], difficulty: 1, target: a.target };
    return {
      ...attemptSummary(a),
      correctAnswer: def.solve(q).answer,
      steps: def.solve(q).steps,
      prompt: def.present(q, "exam", input.lang).prompt,
      reasoningMistake: a.confirmed ? MISCONCEPTIONS[a.confirmed].name : null,
      ms: a.ms ?? null,
    };
  });
  const correct = mine.filter((a) => a.result === "correct").length;
  const confirmedHere = [...new Set(mine.map((a) => a.confirmed).filter((x): x is NonNullable<typeof x> => !!x))];
  const recurring = confirmedHere.filter((k) => (state.misconceptions[k]?.occurrences ?? 0) > 1).map((k) => ({ id: k, name: MISCONCEPTIONS[k].name, occurrences: state.misconceptions[k]!.occurrences }));
  const revision = unresolved(state, input.concept).map((s) => ({ id: s.id, name: MISCONCEPTIONS[s.id].name, status: s.status }));
  const plan = planNext(input.concept, state, now, Math.random);
  await remember(subject, { op: "session", event: { id: input.sessionId, concept: input.concept, mode: "exam", correct, total: mine.length, ms: input.ms, at: now } });
  return {
    concept: { id: input.concept, name: def.name },
    correct, incorrect: mine.length - correct, total: mine.length, ms: input.ms,
    items, recurring, revision,
    recommended: { mode: plan.mode, target: plan.target, why: plan.why },
    savedSession: externalIds.session(input.sessionId),
  };
}

// ---------- transfer test report ----------

export async function transferReport(person: Person, concept: ConceptId) {
  const { state } = await loadLearner(student(person.id));
  const of = (p: Presentation) => state.attempts.filter((a) => a.concept === concept && a.presentation === p && a.result !== "invalid").at(-1) ?? null;
  const stage = (p: Presentation) => {
    const a = of(p);
    return a ? { attemptId: a.attemptId, correct: a.result === "correct", verified: a.result === "correct" && a.verified, theme: a.theme ?? null, at: a.at, answer: a.answer } : null;
  };
  const s1 = stage("themed"), s2 = stage("transfer"), s3 = stage("formal");
  const verdict =
    !s1 || !s2 || !s3 ? "incomplete"
    : s1.verified && s2.verified && s3.verified ? "transfer_confirmed"
    : s1.verified && !s3.verified ? "needs_independent_verification"
    : !s1.verified && s3.verified ? "independent_but_not_contextual"
    : "needs_practice";
  return { concept, stages: { guided: s1, transfer: s2, formal: s3 }, verdict };
}

export const newId = () => randomUUID();
export type { Plan };

/**
 * A problem the student brought from their own material, checked by the same exact verifier. Presented in exam
 * format ("standard"), so a verified answer is independent evidence like any other.
 */
export async function ownQuestion(person: Person, q: Canonical, source: string, lang: Lang) {
  const log: MemoryLog = [];
  const subject = student(person.id);
  const [{ state }, prof] = await Promise.all([loadLearner(subject, log), getProfile(person.id)]);
  const token: CanonicalToken = { q, theme: "exam", presentation: "standard", mode: "practice", stage: 0 };
  const vp = presentValidated(q, "exam", lang);
  const why = {
    en: `This problem comes from your own material: “${source}”. ReThink checks it with the same exact verifier and remembers any mistake.`,
    bn: `এই প্রশ্নটা তোমার নিজের পড়ার জিনিস থেকে: “${source}”। একই যাচাই পদ্ধতিতে দেখা হবে, ভুল হলে মনে রাখা হবে।`,
  };
  log.push({ call: "-", detail: "question taken from the student's uploaded material; numbers checked by the deterministic parser" });
  return {
    question: payload(token, vp, lang, { level: prof.profile?.educationLevel ?? null, goal: prof.profile?.goal.exam ?? prof.profile?.goal.track ?? null }),
    plan: { mode: "material" as const, target: null, why, requireIndependent: false, ranking: [] },
    intro: { text: why[lang], source: "deterministic" as const },
    briefing: "",
    summary: conceptSummary(state, q.concept, Date.now()),
    memoryLog: log,
    pendingCorrections: [] as string[],
  };
}
