// The personalised home dashboard: everything comes from the student's memory space.
import "server-only";
import { priority } from "../engine/adaptive";
import { CONCEPTS, SUBJECTS, THEMES, themesFor } from "../engine/concepts/registry";
import { reviewQueue, streak } from "../engine/review";
import type { ConceptId } from "../engine/types";
import { studentAssignments } from "../db/features";
import { unresolved } from "../engine/mastery";
import { MISCONCEPTIONS } from "../engine/misconceptions";
import { describeAttempt } from "../engine/plan";
import type { Bilingual } from "../engine/types";
import type { Person } from "../roster";
import { loadLearner, summarise } from "./learner";
import { getProfile } from "./profile";

const dayWord = (t: number, now: number): Bilingual => {
  const days = Math.floor((now - t) / 86_400_000);
  if (days <= 0) return { en: "Today", bn: "আজ" };
  if (days === 1) return { en: "Yesterday", bn: "গতকাল" };
  const d = (l: string) => new Date(t).toLocaleDateString(l, { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  return { en: `On ${d("en-IN")}`, bn: `${d("bn-IN")} তারিখে` };
};

export async function homeView(person: Person) {
  const now = Date.now();
  const [{ profile, preferences }, { state }] = await Promise.all([getProfile(person.id), loadLearner({ kind: "student", id: person.id })]);
  const level = profile?.educationLevel ?? null;
  const placement = level === "college" || level === "placement";
  const goal = profile ? (profile.goal.role ? `${profile.goal.role} preparation` : profile.goal.exam ? `${profile.goal.exam} preparation` : profile.goal.track ?? null) : null;

  const open = unresolved(state).sort((x, y) => priority(y, now) - priority(x, now));
  const top = open[0];
  let recommendation: { text: Bilingual; concept: string; theme: string | null } | null = null;
  if (top) {
    const concept = MISCONCEPTIONS[top.id].concept;
    const last = state.attempts.filter((a) => top.evidence.includes(a.attemptId)).at(-1);
    const theme = themesFor(concept, preferences?.interests ?? []).find((t) => !(preferences?.disabledThemes ?? []).includes(t)) ?? null;
    const w = last ? dayWord(last.at, now) : { en: "Recently", bn: "সম্প্রতি" };
    const tn = theme ? THEMES[theme].name : null;
    recommendation = {
      concept, theme,
      text: {
        en: `${w.en} you ${MISCONCEPTIONS[top.id].did.en}${last ? ` on “${describeAttempt(last)}”, answering ${last.answer}` : ""}. Let's revisit it${tn && preferences?.personalisation !== "academic" && preferences?.personalisation !== "exam" ? ` with a ${tn.en.toLowerCase()} version` : ""}.`,
        bn: `${w.bn} তুমি ${MISCONCEPTIONS[top.id].did.bn}${last ? `, “${describeAttempt(last)}”-এ উত্তর ${last.answer}` : ""}। চলো আবার দেখি${tn && preferences?.personalisation !== "academic" && preferences?.personalisation !== "exam" ? `, ${tn.bn}-এর গল্পে` : ""}।`,
      },
    };
  }
  const lastAttempt = state.attempts.at(-1);
  // Daily counts for the last 14 days (India time), from stored attempts only.
  const dayKey = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const days = Array.from({ length: 14 }, (_, i) => dayKey(now - (13 - i) * 86_400_000));
  const activity = days.map((d) => {
    const on = state.attempts.filter((a) => dayKey(a.at) === d);
    return { day: d, attempts: on.length, correct: on.filter((a) => a.result === "correct").length, verified: on.filter((a) => a.verified).length };
  });
  // Spaced review and streak (pure functions over stored attempts).
  const review = reviewQueue(state.attempts, open.map((m) => ({ id: m.id, concept: MISCONCEPTIONS[m.id].concept })), now)
    .map((r) => ({ ...r, name: CONCEPTS[r.concept].name }));
  // Assignments come from Postgres (who set what); completion is decided from Geniffy evidence, never self-reported.
  const assignments = (await studentAssignments(person.id)).map((a) => {
    const since = new Date(a.created_at).getTime();
    const mis = a.misconception ? state.misconceptions[a.misconception as keyof typeof state.misconceptions] : undefined;
    const verifiedAfter = state.attempts.some((x) => (x.concept ?? "fractions_add") === a.concept && x.at >= since && x.result === "correct" && x.verified);
    const done = mis ? mis.status === "MASTERED" : verifiedAfter;
    return {
      id: a.id, className: a.class_name, teacher: a.teacher_name, concept: a.concept as ConceptId, conceptName: CONCEPTS[a.concept as ConceptId]?.name ?? { en: a.concept, bn: a.concept },
      misconception: a.misconception ? { id: a.misconception, name: MISCONCEPTIONS[a.misconception as keyof typeof MISCONCEPTIONS]?.name ?? { en: a.misconception, bn: a.misconception } } : null,
      note: a.note, dueAt: new Date(a.due_at).getTime(), done, progress: done ? "done" : verifiedAfter ? "started" : "not_started",
    };
  });
  // Learning map: one node per concept the student studies or has attempted; cells are their recent answers.
  const studied = new Set<ConceptId>(SUBJECTS.filter((x) => (profile?.subjects ?? []).includes(x.id)).flatMap((x) => x.concepts));
  for (const a of state.attempts) studied.add(a.concept ?? "fractions_add");
  const map = [...studied].map((c) => {
    const list = state.attempts.filter((a) => (a.concept ?? "fractions_add") === c && a.result !== "invalid");
    const mis = Object.values(state.misconceptions).filter((m) => m && MISCONCEPTIONS[m.id].concept === c).map((m) => ({ id: m!.id, name: MISCONCEPTIONS[m!.id].name, status: m!.status, occurrences: m!.occurrences, verified: m!.verifications.length }));
    const r = review.find((x) => x.concept === c);
    return {
      concept: c, name: CONCEPTS[c].name,
      cells: list.slice(-24).map((a) => (a.result !== "correct" ? "x" : a.verified ? "v" : "c")),
      attempts: list.length, verified: list.filter((a) => a.verified).length,
      status: mis.some((m) => m.status !== "MASTERED") ? "open" : list.length ? "steady" : "new",
      box: r?.box ?? 0, dueAt: r?.dueAt ?? null, misconceptions: mis,
    };
  });
  return {
    needsOnboarding: !profile,
    review, streak: streak(state.attempts, now), assignments, map,
    name: profile?.displayName || person.name.split(" ")[0],
    level, goal, placement,
    personalisation: preferences?.personalisation ?? "interests",
    recommendation,
    continueConcept: lastAttempt ? { id: lastAttempt.concept ?? "fractions_add", name: CONCEPTS[lastAttempt.concept ?? "fractions_add"].name } : null,
    upcomingVerification: open.filter((s) => s.status === "VERIFICATION_REQUIRED").map((s) => ({ id: s.id, name: MISCONCEPTIONS[s.id].name, concept: MISCONCEPTIONS[s.id].concept, independent: s.needsIndependent })),
    summary: summarise(state, now),
    activity,
    subjects: profile?.subjects ?? [],
  };
}
