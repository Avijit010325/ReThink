// Concept-agnostic selection, built on the same mastery state and priority as the fractions engine.
import { priority, type Mode } from "./adaptive";
import { CONCEPTS } from "./concepts/registry";
import type { Canonical } from "./concepts/types";
import { mastered, recordSignature, unresolved, type LearnerState, type MisconceptionState } from "./mastery";
import { MISCONCEPTIONS } from "./misconceptions";
import type { AttemptRecord, Bilingual, ConceptId } from "./types";

export function describeAttempt(a: AttemptRecord): string {
  const c = a.concept ?? "fractions_add";
  if (a.questionId.startsWith("vc_order")) {
    const p = a.params ?? [];
    return `Order ${Array.from({ length: p.length / 2 }, (_, i) => `${p[2 * i]}/${p[2 * i + 1]}`).join(", ")}`;
  }
  if (a.questionId.startsWith("vc_spot")) return `Spot the mistake in ${a.a}/${a.b} + ${a.c}/${a.d}`;
  return c === "fractions_add" ? `${a.a}/${a.b} + ${a.c}/${a.d}` : CONCEPTS[c].describe(a.params ?? []);
}

const when = (t: number, now: number, lang: "en" | "bn") => {
  const days = Math.floor((now - t) / 86_400_000);
  if (days <= 0) return lang === "bn" ? "আজ" : "Today";
  if (days === 1) return lang === "bn" ? "গতকাল" : "Yesterday";
  const d = new Date(t).toLocaleDateString(lang === "bn" ? "bn-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  return lang === "bn" ? `${d} তারিখে` : `On ${d}`;
};

export type Plan = {
  concept: ConceptId;
  mode: Mode;
  target: MisconceptionState["id"] | null;
  requireIndependent: boolean;
  question: Canonical;
  ranking: { id: string; priority: number; status: string }[];
  evidence: AttemptRecord[];
  why: Bilingual;
};

export function planNext(concept: ConceptId, state: LearnerState, now: number, rand: () => number): Plan {
  const def = CONCEPTS[concept];
  const attempts = state.attempts.filter((a) => (a.concept ?? "fractions_add") === concept);
  const open = unresolved(state, concept);
  const ranking = open.map((s) => ({ id: s.id, priority: priority(s, now), status: s.status })).sort((x, y) => y.priority - x.priority || x.id.localeCompare(y.id));
  const skill = state.skills[concept];
  const verifying = open.filter((s) => s.status === "VERIFICATION_REQUIRED").sort((x, y) => priority(y, now) - priority(x, now))[0];

  let mode: Mode, s: MisconceptionState | null = null;
  if (verifying) { mode = "verification"; s = verifying; }
  else if (ranking.length) { mode = "targeted"; s = state.misconceptions[ranking[0].id]!; }
  else if (skill?.pendingVerification) mode = "verification";
  else if (mastered(state, concept).length) mode = "review";
  else if (skill?.lastVerified && attempts.at(-1)?.attemptId === skill.lastVerified) mode = "advance";
  else mode = "diagnostic";

  const avoid = [...attempts.slice(-12).map(recordSignature), ...(s?.verifications.map((v) => v.signature) ?? [])];
  const question = def.generate({ target: s?.id ?? null, avoid, rand, difficulty: mode === "advance" ? 2 : 1 });
  const evidence = s ? state.attempts.filter((a) => s!.evidence.includes(a.attemptId)) : attempts.filter((a) => a.attemptId === (mode === "verification" ? skill?.lastUnverified : skill?.lastVerified));
  const requireIndependent = !!s?.needsIndependent;

  const line = (a: AttemptRecord) => `${describeAttempt(a)} → ${a.answer || "?"}`;
  let why: Bilingual;
  if (s && requireIndependent) {
    why = {
      en: `You've solved this ${s.verifications.length} times with themed or visual help. One standard question with no story is needed to confirm you can do it independently.`,
      bn: `থিম বা ছবির সাহায্যে তুমি এটা ${s.verifications.length}বার করেছ। নিজে নিজে পারো কি না দেখতে গল্প ছাড়া একটা সাধারণ প্রশ্ন দরকার।`,
    };
  } else if (s) {
    const last = evidence.at(-1);
    const def2 = MISCONCEPTIONS[s.id];
    why = {
      en: `${last ? `${when(last.at, now, "en")} you ${def2.did.en} (${line(last)}).` : `You ${def2.did.en}.`} Seen ${s.occurrences} time${s.occurrences === 1 ? "" : "s"}. This question is built so that mistake gives a different answer. Verified so far: ${s.verifications.length} of 2.`,
      bn: `${last ? `${when(last.at, now, "bn")} তুমি ${def2.did.bn} (${line(last)})।` : `তুমি ${def2.did.bn}।`} ${s.occurrences}বার দেখা গেছে। এই প্রশ্নে ওই ভুলে আলাদা উত্তর আসে। এখন পর্যন্ত প্রমাণিত: ২-এর মধ্যে ${s.verifications.length}।`,
    };
  } else if (mode === "verification") {
    const last = evidence.at(-1);
    why = {
      en: `Your last answer${last ? ` (${line(last)})` : ""} was right but didn't show how you got it, so it isn't verified yet. Show your reasoning this time.`,
      bn: `তোমার শেষ উত্তর${last ? ` (${line(last)})` : ""} ঠিক ছিল, কিন্তু কীভাবে পেলে দেখানো হয়নি, তাই এখনও প্রমাণিত নয়। এবার যুক্তি দেখাও।`,
    };
  } else if (mode === "advance") {
    why = { en: "You showed your method last time, so this one is a step harder.", bn: "গতবার তুমি পদ্ধতি দেখিয়েছ, তাই এটা একটু কঠিন।" };
  } else if (mode === "review") {
    why = { en: `Every ${def.name.en.toLowerCase()} mistake in your history is mastered; this checks it stays that way.`, bn: `তোমার ইতিহাসে ${def.name.bn}-এর সব ভুল আয়ত্তে; এটা দেখবে সেগুলো ঠিক আছে কি না।` };
  } else {
    why = attempts.length
      ? { en: "Your recent answers didn't point to one specific mistake, so this question checks several at once.", bn: "সাম্প্রতিক উত্তরে নির্দিষ্ট কোনো ভুল ধরা পড়েনি, তাই এই প্রশ্নে কয়েকটা একসঙ্গে দেখা হবে।" }
      : { en: `No ${def.name.en.toLowerCase()} history was found for you, so this is a diagnostic question: each common mistake gives a different wrong answer.`, bn: `তোমার ${def.name.bn}-এর কোনো ইতিহাস পাওয়া যায়নি, তাই এটা যাচাইয়ের প্রশ্ন।` };
  }
  return { concept, mode, target: s?.id ?? null, requireIndependent, question: { ...question, target: s?.id ?? null }, ranking, evidence, why };
}
