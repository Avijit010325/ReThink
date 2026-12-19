// Spaced review and practice streaks, derived only from stored attempts (pure, deterministic, testable).
//
// Review uses a Leitner schedule per concept. The "box" is the number of consecutive verified-correct answers at the
// end of the concept's history: a wrong answer resets it to 0, a correct-but-unverified answer leaves it unchanged
// (a guess is not evidence), a verified answer moves it up one box. The next review is due
//   lastAttempt + INTERVAL_DAYS[box]
// and any concept with an open (unmastered) misconception is due now, whatever its box.
import type { AttemptRecord, ConceptId, MisconceptionId } from "./types";

export const INTERVAL_DAYS = [0, 1, 3, 7, 16, 35] as const;
const DAY = 86_400_000;

export type ReviewItem = {
  concept: ConceptId;
  box: number;
  lastAt: number;
  dueAt: number;
  due: boolean;
  reason: "open_mistake" | "scheduled" | "recent_error";
};

export function reviewQueue(attempts: AttemptRecord[], openMisconceptions: { id: MisconceptionId; concept: ConceptId }[], now: number): ReviewItem[] {
  const byConcept = new Map<ConceptId, AttemptRecord[]>();
  for (const a of [...attempts].sort((x, y) => x.at - y.at)) {
    if (a.result === "invalid" || a.questionId.startsWith("vc_")) continue;
    const c = a.concept ?? "fractions_add";
    byConcept.set(c, [...(byConcept.get(c) ?? []), a]);
  }
  const open = new Set(openMisconceptions.map((m) => m.concept));
  const items: ReviewItem[] = [];
  for (const [concept, list] of byConcept) {
    let box = 0;
    for (const a of list) {
      if (a.result !== "correct") box = 0;
      else if (a.verified) box = Math.min(box + 1, INTERVAL_DAYS.length - 1);
    }
    const last = list.at(-1)!;
    const lastWrong = last.result !== "correct";
    const dueAt = open.has(concept) || lastWrong ? last.at : last.at + INTERVAL_DAYS[box] * DAY;
    items.push({ concept, box, lastAt: last.at, dueAt, due: dueAt <= now, reason: open.has(concept) ? "open_mistake" : lastWrong ? "recent_error" : "scheduled" });
  }
  return items.sort((a, b) => Number(b.due) - Number(a.due) || a.dueAt - b.dueAt);
}

/** Calendar day in India time, as YYYY-MM-DD. */
export const istDay = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/**
 * Current streak: consecutive India-time days with at least one answer, ending today, or ending yesterday when
 * nothing has been answered yet today (then `atRisk` is true). Best: the longest run ever.
 */
export function streak(attempts: AttemptRecord[], now: number) {
  const days = new Set(attempts.map((a) => istDay(a.at)));
  const step = (d: string, n: number) => istDay(Date.parse(`${d}T12:00:00+05:30`) + n * DAY);
  const today = istDay(now);
  let start = days.has(today) ? today : days.has(step(today, -1)) ? step(today, -1) : null;
  let current = 0;
  while (start && days.has(start)) { current++; start = step(start, -1); }
  let best = 0;
  for (const d of days) {
    if (days.has(step(d, -1))) continue; // only count from the first day of each run
    let n = 0, x = d;
    while (days.has(x)) { n++; x = step(x, 1); }
    best = Math.max(best, n);
  }
  return { current, best, today: days.has(today), atRisk: current > 0 && !days.has(today) };
}
