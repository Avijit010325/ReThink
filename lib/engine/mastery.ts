// Learning state, rebuilt by replaying the attempts stored in Geniffy. Pure and deterministic.
import { signature } from "./questions";
import { INDEPENDENT, MISCONCEPTION_CONCEPT, type AttemptRecord, type ConceptId, type DisputeEvent, type MasteryEvent, type MisconceptionId, type MisconceptionStatus } from "./types";

/** Identity of a question across concepts: fractions are order-insensitive operands, others their parameters. */
export function recordSignature(a: AttemptRecord): string {
  const c = a.concept ?? "fractions_add";
  return c === "fractions_add" ? signature(a) : `${c}:${(a.params ?? []).join("-")}`;
}
const isIndependent = (a: AttemptRecord) => INDEPENDENT.includes(a.presentation ?? "standard");

export const MASTERY_REQUIRED = 2;
export const UNRESOLVED: MisconceptionStatus[] = ["NEW", "ACTIVE", "PRACTICING", "VERIFICATION_REQUIRED", "REOPENED"];

export type MisconceptionState = {
  id: MisconceptionId;
  status: MisconceptionStatus;
  occurrences: number; // confirmed occurrences, all cycles
  firstObserved: number;
  lastObserved: number;
  evidence: string[]; // attempt ids that confirmed it
  verifications: { attemptId: string; signature: string; at: number; independent: boolean }[]; // current cycle
  pendingVerification: boolean; // last targeted correct answer had no verifiable working
  needsIndependent: boolean; // verified only with themed help so far: an unassisted (formal) check is required
  cycle: number; // 0 first time; +1 each reopening
  masteredAt: number | null;
  correction: { done: boolean; at: number | null; corrected: number[]; replacements: number[] };
  history: { at: number; status: MisconceptionStatus; attemptId: string | null }[];
  disputes: number;
};

/** Understanding of the core skill (adding unlike fractions), independent of any one misconception. */
export type SkillState = {
  verified: number;
  pendingVerification: boolean; // last right answer had no verifiable working
  lastUnverified: string | null;
  lastVerified: string | null;
};

export type LearnerState = {
  attempts: AttemptRecord[];
  /** fractions skill (v1 field, kept) */
  skill: SkillState;
  skills: Partial<Record<ConceptId, SkillState>>;
  misconceptions: Partial<Record<MisconceptionId, MisconceptionState>>;
  recentSignatures: string[];
  totals: { attempts: number; correct: number; verified: number; incorrect: number };
};

function derive(s: MisconceptionState): MisconceptionStatus {
  if (s.masteredAt !== null) return "MASTERED";
  if (s.pendingVerification || s.needsIndependent) return "VERIFICATION_REQUIRED";
  if (s.verifications.length > 0) return "PRACTICING";
  if (s.cycle > 0) return "REOPENED";
  return s.occurrences >= 2 ? "ACTIVE" : "NEW";
}

function touch(s: MisconceptionState, at: number, attemptId: string | null) {
  const status = derive(s);
  if (s.status !== status || s.history.length === 0) s.history.push({ at, status, attemptId });
  s.status = status;
}

export function replay(attemptsIn: AttemptRecord[], mastery: MasteryEvent[] = [], disputes: DisputeEvent[] = []): LearnerState {
  // One record per attempt id (a clarification updates the same attempt), oldest first.
  const byId = new Map<string, AttemptRecord>();
  for (const a of attemptsIn) byId.set(a.attemptId, a);
  const attempts = [...byId.values()].sort((x, y) => x.at - y.at || x.attemptId.localeCompare(y.attemptId));

  const m: LearnerState["misconceptions"] = {};
  const skills: Partial<Record<ConceptId, SkillState>> = {};
  for (const a of attempts) {
    const concept = a.concept ?? "fractions_add";
    const skill = (skills[concept] ??= { verified: 0, pendingVerification: false, lastUnverified: null, lastVerified: null });
    // Visual-challenge items (ids "vc_…") are recorded but don't drive the skill-level verification track.
    if (a.result === "correct" && !a.questionId.startsWith("vc_")) {
      if (a.verified) {
        skill.verified += 1;
        skill.pendingVerification = false;
        skill.lastVerified = a.attemptId;
      } else {
        skill.pendingVerification = true;
        skill.lastUnverified = a.attemptId;
      }
    }
    const sig = recordSignature(a);
    if (a.confirmed) {
      const k = a.confirmed;
      let s = m[k];
      if (!s) {
        s = m[k] = {
          id: k, status: "NEW", occurrences: 0, firstObserved: a.at, lastObserved: a.at, evidence: [], verifications: [],
          pendingVerification: false, needsIndependent: false, cycle: 0, masteredAt: null,
          correction: { done: false, at: null, corrected: [], replacements: [] }, history: [], disputes: 0,
        };
      } else if (s.masteredAt !== null) {
        s.cycle += 1; // a confirmed recurrence after mastery reopens it
        s.masteredAt = null;
        s.correction = { done: false, at: null, corrected: [], replacements: [] };
      }
      s.occurrences += 1;
      s.lastObserved = a.at;
      s.evidence.push(a.attemptId);
      s.verifications = [];
      s.pendingVerification = false;
      s.needsIndependent = false;
      touch(s, a.at, a.attemptId);
      continue;
    }
    const t = a.target ? m[a.target] : undefined;
    if (!t || t.masteredAt !== null) continue;
    if (a.result === "correct") {
      if (a.verified) {
        // Same question twice never counts twice; operands must differ.
        if (!t.verifications.some((v) => v.signature === sig)) t.verifications.push({ attemptId: a.attemptId, signature: sig, at: a.at, independent: isIndependent(a) });
        t.pendingVerification = false;
        // Interest transfer rule: themed success alone never masters a concept; one unassisted check is required.
        const enough = t.verifications.length >= MASTERY_REQUIRED;
        const independent = t.verifications.some((v) => v.independent);
        t.needsIndependent = enough && !independent;
        if (enough && independent) t.masteredAt = a.at;
      } else {
        t.pendingVerification = true;
      }
      touch(t, a.at, a.attemptId);
    } else if (a.result === "incorrect" && !a.clarificationPending) {
      // Wrong on its own target question: progress starts again.
      t.verifications = [];
      t.pendingVerification = false;
      t.needsIndependent = false;
      touch(t, a.at, a.attemptId);
    }
  }

  for (const ev of mastery) {
    const s = m[ev.misconception];
    if (s && s.masteredAt !== null && s.cycle === ev.cycle) {
      s.correction = { done: ev.corrected.length > 0 || ev.replacements.length > 0, at: ev.at, corrected: ev.corrected, replacements: ev.replacements };
    }
  }
  for (const d of disputes) {
    const s = m[d.misconception];
    if (s) s.disputes += 1;
  }

  const answered = attempts.filter((a) => a.result !== "invalid");
  const empty: SkillState = { verified: 0, pendingVerification: false, lastUnverified: null, lastVerified: null };
  return {
    attempts,
    skill: skills.fractions_add ?? empty,
    skills,
    misconceptions: m,
    recentSignatures: attempts.slice(-12).map((a) => recordSignature(a)),
    totals: {
      attempts: answered.length,
      correct: answered.filter((a) => a.result === "correct").length,
      verified: answered.filter((a) => a.result === "correct" && a.verified).length,
      incorrect: answered.filter((a) => a.result === "incorrect").length,
    },
  };
}

export function unresolved(state: LearnerState, concept?: ConceptId): MisconceptionState[] {
  return Object.values(state.misconceptions).filter((s): s is MisconceptionState => !!s && UNRESOLVED.includes(s.status) && (!concept || MISCONCEPTION_CONCEPT[s.id] === concept));
}

export function mastered(state: LearnerState, concept?: ConceptId): MisconceptionState[] {
  return Object.values(state.misconceptions).filter((s): s is MisconceptionState => !!s && s.status === "MASTERED" && (!concept || MISCONCEPTION_CONCEPT[s.id] === concept));
}

/** Identified → Practicing → Verified → Mastered (memory corrected). */
export function progression(s: MisconceptionState): { identified: boolean; practicing: boolean; verified: boolean; mastered: boolean; done: number } {
  const verified = s.masteredAt !== null;
  return {
    identified: true,
    practicing: verified || s.verifications.length > 0 || s.pendingVerification,
    verified,
    mastered: verified && s.correction.done,
    done: verified ? MASTERY_REQUIRED : s.verifications.length,
  };
}

/** Compare two states and report what changed for each misconception. */
export function transitions(before: LearnerState, after: LearnerState) {
  const out: { id: MisconceptionId; from: MisconceptionStatus | null; to: MisconceptionStatus }[] = [];
  for (const s of Object.values(after.misconceptions)) {
    if (!s) continue;
    const prev = before.misconceptions[s.id]?.status ?? null;
    if (prev !== s.status) out.push({ id: s.id, from: prev, to: s.status });
  }
  return out;
}
