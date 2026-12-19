// Chooses the next question from the retrieved learning state, and explains why from real evidence.
import { format } from "./fractions";
import { MISCONCEPTIONS, correctAnswer } from "./misconceptions";
import { type LearnerState, type MisconceptionState, MASTERY_REQUIRED, mastered, unresolved } from "./mastery";
import { generateQuestion, signature, type Rand } from "./questions";
import type { AttemptRecord, Bilingual, MisconceptionId, Question } from "./types";

/** Recency weight: exponential decay with a 7-day half-life. A mistake seen today weighs 1, a week ago 0.5. */
export const HALF_LIFE_DAYS = 7;
export function recencyWeight(lastObserved: number, now: number): number {
  const days = Math.max(0, (now - lastObserved) / 86_400_000);
  return Math.pow(0.5, days / HALF_LIFE_DAYS);
}

/** priority = frequency × recency_weight */
export function priority(s: MisconceptionState, now: number): number {
  return Math.round(s.occurrences * recencyWeight(s.lastObserved, now) * 1000) / 1000;
}

export type Mode = "diagnostic" | "targeted" | "verification" | "review" | "advance";

export type Selection = {
  mode: Mode;
  target: MisconceptionId | null;
  question: Question;
  ranking: { id: MisconceptionId; priority: number; status: string }[];
  evidence: AttemptRecord[];
  why: Bilingual;
};

const shortDate = (t: number, lang: "en" | "bn") =>
  new Date(t).toLocaleDateString(lang === "bn" ? "bn-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function evidenceLine(a: AttemptRecord, lang: "en" | "bn") {
  return lang === "bn"
    ? `${a.a}/${a.b} + ${a.c}/${a.d} → ${a.answer}, ${shortDate(a.at, lang)}`
    : `${a.a}/${a.b} + ${a.c}/${a.d} → ${a.answer} on ${shortDate(a.at, lang)}`;
}

function why(mode: Mode, s: MisconceptionState | null, ev: AttemptRecord[], state: LearnerState): Bilingual {
  if (mode === "verification" && !s) {
    const last = state.attempts.find((a) => a.attemptId === state.skill.lastUnverified);
    const guessed = last?.guessed;
    return {
      en: `Your last answer${last ? `, ${evidenceLine(last, "en")},` : ""} was right, but ${guessed ? "you said you guessed" : "it didn't show the calculation steps"}, so it doesn't yet show understanding. This question checks the same skill with different numbers: show the common denominator and both new numerators.`,
      bn: `তোমার শেষ উত্তর${last ? ` (${evidenceLine(last, "bn")})` : ""} ঠিক ছিল, কিন্তু ${guessed ? "তুমি অনুমান করেছ বলেছ" : "হিসাবের ধাপ দেখানো হয়নি"}, তাই এখনও বোঝার প্রমাণ নেই। এই প্রশ্নে অন্য সংখ্যায় একই দক্ষতা দেখা হবে: সমহর আর দুটো নতুন লব দেখাও।`,
    };
  }
  if (mode === "advance") {
    const last = state.attempts.find((a) => a.attemptId === state.skill.lastVerified);
    return {
      en: `You showed the full method last time${last ? ` (${evidenceLine(last, "en")})` : ""}, so this question moves on to a harder pair of denominators.`,
      bn: `গতবার তুমি পুরো পদ্ধতি দেখিয়েছ${last ? ` (${evidenceLine(last, "bn")})` : ""}, তাই এই প্রশ্নে আরও কঠিন হরের জোড়া।`,
    };
  }
  if (mode === "diagnostic" && fractionAttempts(state).length) {
    return {
      en: "Your last answer didn't match the correct value or a known mistake, so this question checks again where the difficulty is.",
      bn: "তোমার শেষ উত্তর সঠিক মান বা চেনা কোনো ভুলের সঙ্গে মেলেনি, তাই এই প্রশ্নে আবার দেখা হবে অসুবিধাটা কোথায়।",
    };
  }
  if (mode === "diagnostic") {
    return {
      en: "No learning history was retrieved for you, so this is a diagnostic question: each common mistake would give a different wrong answer here.",
      bn: "তোমার কোনো শেখার ইতিহাস পাওয়া যায়নি, তাই এটা যাচাইয়ের প্রশ্ন: এখানে প্রতিটা চেনা ভুল আলাদা ভুল উত্তর দেয়।",
    };
  }
  if (mode === "review") {
    const n = mastered(state, "fractions_add").length;
    return {
      en: `All ${n} mistake${n === 1 ? "" : "s"} in your history ${n === 1 ? "is" : "are"} mastered. This mixed question checks that they stay fixed.`,
      bn: `তোমার ইতিহাসের ${n}টা ভুলই আয়ত্তে এসেছে। এই মিশ্র প্রশ্নটা দেখবে সেগুলো ঠিক আছে কি না।`,
    };
  }
  const def = MISCONCEPTIONS[s!.id];
  const lines = (lang: "en" | "bn") => ev.slice(-2).map((a) => evidenceLine(a, lang)).join("; ");
  if (mode === "verification") {
    const last = state.attempts.filter((a) => a.target === s!.id && a.result === "correct" && !a.verified).at(-1);
    return {
      en: `Your last correct answer on this skill${last ? `, ${evidenceLine(last, "en")},` : ""} didn't show verifiable working, so it couldn't count. This question asks you to show each step.`,
      bn: `এই দক্ষতায় তোমার শেষ ঠিক উত্তরে${last ? ` (${evidenceLine(last, "bn")})` : ""} যাচাই করার মতো কাজ দেখানো ছিল না, তাই সেটা গোনা হয়নি। এই প্রশ্নে প্রতিটা ধাপ দেখাও।`,
    };
  }
  const times = s!.occurrences;
  return {
    en: `You ${def.did.en} in ${times} problem${times === 1 ? "" : "s"}: ${lines("en")}. This question checks whether you can avoid that: ${def.name.en.toLowerCase()} gives a different answer here. Verified so far: ${s!.verifications.length} of ${MASTERY_REQUIRED}.`,
    bn: `তুমি ${times}টা প্রশ্নে ${def.did.bn}: ${lines("bn")}। এই প্রশ্নটা দেখবে তুমি সেটা এড়াতে পারো কি না: এখানে ওই ভুলে আলাদা উত্তর আসে। এখন পর্যন্ত যাচাই হয়েছে ${MASTERY_REQUIRED}টার মধ্যে ${s!.verifications.length}টা।`,
  };
}

const fractionAttempts = (state: LearnerState) => state.attempts.filter((a) => (a.concept ?? "fractions_add") === "fractions_add");

export function selectNext(state: LearnerState, now: number, rand?: Rand): Selection {
  const open = unresolved(state, "fractions_add");
  const ranking = open
    .map((s) => ({ id: s.id, priority: priority(s, now), status: s.status }))
    .sort((x, y) => y.priority - x.priority || x.id.localeCompare(y.id));
  const avoid = fractionAttempts(state).slice(-12).map((a) => signature(a));

  const verifying = open.filter((s) => s.status === "VERIFICATION_REQUIRED").sort((x, y) => priority(y, now) - priority(x, now))[0];
  let mode: Mode;
  let s: MisconceptionState | null = null;
  if (verifying) {
    mode = "verification";
    s = verifying;
  } else if (ranking.length) {
    mode = "targeted";
    s = state.misconceptions[ranking[0].id]!;
  } else if (state.skill.pendingVerification) {
    mode = "verification"; // right answer without understanding: verify with different numbers
  } else if (mastered(state, "fractions_add").length) {
    mode = "review";
  } else if (state.skill.lastVerified && fractionAttempts(state).at(-1)?.attemptId === state.skill.lastVerified) {
    mode = "advance";
  } else {
    mode = "diagnostic";
  }

  const usedForTarget = s ? s.verifications.map((v) => v.signature) : [];
  const question = generateQuestion({
    target: s?.id ?? null, avoid: [...avoid, ...usedForTarget], rand,
    type: !s && mode === "advance" ? "different_denominators" : undefined,
    harder: !s && mode === "advance",
  });
  const evidence = s
    ? state.attempts.filter((a) => s!.evidence.includes(a.attemptId))
    : state.attempts.filter((a) => a.attemptId === (mode === "verification" ? state.skill.lastUnverified : mode === "advance" ? state.skill.lastVerified : ""));
  return { mode, target: s?.id ?? null, question, ranking, evidence, why: why(mode, s, evidence, state) };
}

/** The answer a targeted mistake would give on this question, used in explanations after answering. */
export function describeTrap(q: Question): string | null {
  if (!q.target || !MISCONCEPTIONS[q.target].rule) return null;
  return `${MISCONCEPTIONS[q.target].name.en}: ${format(MISCONCEPTIONS[q.target].rule!(q))} (correct: ${format(correctAnswer(q))})`;
}
