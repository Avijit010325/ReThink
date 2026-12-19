// Teacher intelligence: each student's space is read separately at request time; only counts are combined.
// Nothing from a student's history is copied into the shared batch space.
import "server-only";
import { MISCONCEPTIONS } from "../engine/misconceptions";
import { unresolved } from "../engine/mastery";
import { MISCONCEPTION_CONCEPT, MISCONCEPTION_IDS, type ConceptId, type MisconceptionId } from "../engine/types";
import { CONCEPTS } from "../engine/concepts/registry";
import { sessionFromLabels } from "../engine/records";
import { externalIds } from "../engine/records";
import { recall, remember } from "../memory";
import { BATCH, CLASS, COHORT, type Person } from "../roster";
import { getProfile } from "./profile";
import { SYLLABUS_FILENAME, SYLLABUS_MD } from "../content/syllabus";
import { loadLearner } from "./learner";

/** Runs tasks with at most `limit` in flight; each result is kept or its error recorded. */
export async function boundedAll<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>) {
  const out: ({ ok: true; value: R } | { ok: false; error: string })[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        try {
          out[idx] = { ok: true, value: await fn(items[idx]) };
        } catch (e) {
          out[idx] = { ok: false, error: (e as Error).message };
        }
      }
    }),
  );
  return out;
}

const PRIORITY = (share: number) => (share >= 0.4 ? "High" : share >= 0.2 ? "Medium" : "Low");

const DOING: Record<MisconceptionId, string> = {
  M01: "adding the denominators directly",
  M02: "multiplying the denominators without scaling the numerators",
  M03: "keeping the first denominator",
  M04: "keeping the second denominator",
  M05: "leaving answers unsimplified",
  M06: "multiplying across instead of adding",
  P01: "using odds instead of probability",
  P02: "treating colours as equally likely",
  P03: "giving the probability of the other outcome",
  J01: "treating LEFT JOIN like INNER JOIN",
  J02: "keeping unmatched rows in an INNER JOIN",
  J03: "expecting one output row per left row in a join",
  G01: "counting rows instead of summing",
  G02: "ignoring GROUP BY",
  G03: "taking one row's value as the group total",
  S01: "using queue order for a stack",
  S02: "reversing all pushes without following the pops",
};

const REVISION: Record<MisconceptionId, { en: string; bn: string }> = {
  M01: { en: "Start with a five-minute visual exercise on equivalent fractions using fraction bars, then two common-denominator questions on the board.", bn: "ভগ্নাংশ-দণ্ড দিয়ে সমতুল ভগ্নাংশের পাঁচ মিনিটের অনুশীলন দিয়ে শুরু করুন, তারপর বোর্ডে সমহরের দুটো প্রশ্ন।" },
  M02: { en: "Model rewriting one fraction at a time (1/2 = ?/6), stressing that the numerator is multiplied too.", bn: "একটা একটা করে ভগ্নাংশ নতুন হরে লেখা দেখান (১/২ = ?/৬), লবকেও যে গুণ করতে হয় তা জোর দিয়ে।" },
  M03: { en: "Put the two fractions side by side on fraction bars so the class sees the pieces are different sizes.", bn: "দুটো ভগ্নাংশ ভগ্নাংশ-দণ্ডে পাশাপাশি রাখুন, যাতে ক্লাস দেখে টুকরোগুলো আলাদা মাপের।" },
  M04: { en: "Put the two fractions side by side on fraction bars so the class sees the pieces are different sizes.", bn: "দুটো ভগ্নাংশ ভগ্নাংশ-দণ্ডে পাশাপাশি রাখুন, যাতে ক্লাস দেখে টুকরোগুলো আলাদা মাপের।" },
  M05: { en: "Five minutes on finding the HCF and simplifying, with answers that look right but aren't simplest.", bn: "গসাগু বের করে সরল করার পাঁচ মিনিট, এমন উত্তর দিয়ে যা ঠিক দেখায় কিন্তু সরলতম নয়।" },
  M06: { en: "Sort a mixed set of + and × fraction questions by rule before solving any of them.", bn: "সমাধানের আগে + আর × এর মিশ্র প্রশ্নগুলো নিয়ম অনুযায়ী ভাগ করান।" },
  ...(Object.fromEntries((["P01", "P02", "P03", "J01", "J02", "J03", "G01", "G02", "G03", "S01", "S02"] as const).map((k) => [k, MISCONCEPTIONS[k].intervention])) as Record<"P01", { en: string; bn: string }>),
} as Record<MisconceptionId, { en: string; bn: string }>;

const SCHOOL_CONCEPTS: ConceptId[] = ["fractions_add", "probability_basic"];
const PLACEMENT_CONCEPTS: ConceptId[] = ["sql_join", "sql_groupby", "stack_lifo", "probability_basic", "fractions_add"];

type Loaded = Awaited<ReturnType<typeof loadLearner>>;
/** Counts only: correct / verified / attempts per concept and format. No reasoning text, no interests. */
function conceptStats(loaded: Loaded[], concepts: ConceptId[]) {
  return concepts.map((c) => {
    const all = loaded.flatMap((l) => l.state.attempts.filter((a) => (a.concept ?? "fractions_add") === c && a.result !== "invalid"));
    const g = all.filter((a) => a.presentation === "themed" || a.presentation === "transfer" || a.presentation === "visual");
    const f = all.filter((a) => a.presentation === "formal" || a.presentation === "standard");
    const pct = (xs: typeof all) => (xs.length >= 5 ? Math.round((xs.filter((a) => a.result === "correct" && a.verified).length / xs.length) * 100) : null);
    return {
      concept: c, name: CONCEPTS[c].name, chapter: CONCEPTS[c].chapter, attempts: all.length,
      verifiedCorrect: all.filter((a) => a.result === "correct" && a.verified).length,
      guided: { attempts: g.length, verifiedPct: pct(g) }, independent: { attempts: f.length, verifiedPct: pct(f) },
      students: loaded.filter((l) => l.state.attempts.some((a) => (a.concept ?? "fractions_add") === c)).length,
    };
  });
}

export async function classOverview(roster: Person[] = CLASS) {
  const now = Date.now();
  const results = await boundedAll(roster, 3, (p) => loadLearner({ kind: "student", id: p.id }));
  const students = roster.map((p, i) => {
    const r = results[i];
    if (!r.ok) return { id: p.id, name: p.name, initials: p.initials, ok: false as const, error: r.error };
    const st = r.value.state;
    const open = unresolved(st);
    return {
      id: p.id, name: p.name, initials: p.initials, ok: true as const,
      attempts: st.totals.attempts, open: open.map((s) => s.id),
      mastered: Object.values(st.misconceptions).filter((s) => s?.status === "MASTERED").map((s) => s!.id),
      reopened: Object.values(st.misconceptions).filter((s) => s?.status === "REOPENED").map((s) => s!.id),
      disputes: Object.values(st.misconceptions).reduce((n, s) => n + (s?.disputes ?? 0), 0),
      lastActive: st.attempts.at(-1)?.at ?? null,
    };
  });
  const read = students.filter((s) => s.ok);
  const n = read.length;
  const rows = MISCONCEPTION_IDS.filter((k) => SCHOOL_CONCEPTS.includes(MISCONCEPTION_CONCEPT[k])).map((k) => {
    const affected = read.filter((s) => s.ok && s.open.includes(k));
    const share = n ? affected.length / n : 0;
    return {
      id: k, name: MISCONCEPTIONS[k].name, affected: affected.length, percent: Math.round(share * 100),
      students: affected.map((s) => s.name), intervention: MISCONCEPTIONS[k].intervention, priority: PRIORITY(share),
      mastered: read.filter((s) => s.ok && s.mastered.includes(k)).length,
    };
  }).sort((x, y) => y.affected - x.affected || x.id.localeCompare(y.id));

  const top = rows[0];
  const recommendation = top && top.affected > 0
    ? {
        en: `${top.affected} of ${n} students ${top.affected === 1 ? "is" : "are"} ${DOING[top.id]}. ${REVISION[top.id].en}`,
        bn: `${n} জনের মধ্যে ${top.affected} জন এই ভুল করছে: ${MISCONCEPTIONS[top.id].name.bn}। ${REVISION[top.id].bn}`,
        misconception: top.id,
      }
    : null;

  const syllabus = await recall({ kind: "batch", id: BATCH.id }, { op: "source", externalId: externalIds.syllabus });
  return {
    batch: BATCH,
    generatedAt: now,
    complete: n === roster.length,
    failed: students.filter((s) => !s.ok).map((s) => ({ id: s.id, name: s.name, error: (s as { error: string }).error })),
    totals: {
      students: roster.length,
      read: n,
      needingIntervention: read.filter((s) => s.ok && s.open.length > 0).length,
      activeMisconceptions: read.reduce((a, s) => a + (s.ok ? s.open.length : 0), 0),
      verifiedMastery: read.reduce((a, s) => a + (s.ok ? s.mastered.length : 0), 0),
      reopened: read.reduce((a, s) => a + (s.ok ? s.reopened.length : 0), 0),
      mostFrequent: top && top.affected ? { id: top.id, name: top.name, affected: top.affected } : null,
    },
    rows,
    students,
    recommendation,
    chapters: conceptStats(results.filter((r) => r.ok).map((r) => (r as { ok: true; value: Loaded }).value), SCHOOL_CONCEPTS),
    syllabus: syllabus ? { uploaded: true, title: syllabus.title, status: syllabus.status, addedAt: syllabus.added_at ?? null } : { uploaded: false as const },
  };
}

/** Upload the class notes once. A second call finds the existing source and does nothing. */
export async function ingestSyllabus() {
  const subject = { kind: "batch", id: BATCH.id } as const;
  const existing = await recall(subject, { op: "source", externalId: externalIds.syllabus });
  if (existing) return { created: false, source: { id: existing.id, title: existing.title, status: existing.status } };
  const src = await remember(subject, { op: "syllabus", bytes: new TextEncoder().encode(SYLLABUS_MD), filename: SYLLABUS_FILENAME, title: "Class 7 fractions notes (synthetic)" });
  return { created: true, source: { id: src.id, title: src.title, status: src.status } };
}

/** Placement coordinator view for the college cohort. Role comes from the student's profile; interests never do. */
export async function placementOverview(roster: Person[] = COHORT) {
  const results = await boundedAll(roster, 3, async (p) => ({ loaded: await loadLearner({ kind: "student", id: p.id }), role: (await getProfile(p.id)).profile?.goal.role ?? null }));
  const ok = results.map((r, i) => ({ r, p: roster[i] })).filter((x) => x.r.ok) as { r: { ok: true; value: { loaded: Loaded; role: string | null } }; p: Person }[];
  const loaded = ok.map((x) => x.r.value.loaded);
  const progMis = MISCONCEPTION_IDS.filter((k) => ["sql_join", "sql_groupby", "stack_lifo"].includes(MISCONCEPTION_CONCEPT[k]));
  const misRows = progMis.map((k) => {
    const affected = ok.filter((x) => unresolved(x.r.value.loaded.state).some((s) => s.id === k));
    return { id: k, name: MISCONCEPTIONS[k].name, affected: affected.length, students: affected.map((x) => x.p.name), intervention: MISCONCEPTIONS[k].intervention };
  }).sort((a, b) => b.affected - a.affected);
  const students = roster.map((p, i) => {
    const r = results[i];
    if (!r.ok) return { id: p.id, name: p.name, ok: false as const, error: r.error };
    const st = r.value.loaded.state;
    const sessions = r.value.loaded.sources.map((s) => sessionFromLabels(s.labels)).filter((s) => !!s);
    const skill = (cs: ConceptId[]) => {
      const xs = st.attempts.filter((a) => cs.includes(a.concept ?? "fractions_add") && a.result !== "invalid");
      return { attempts: xs.length, verified: xs.filter((a) => a.result === "correct" && a.verified).length };
    };
    return {
      id: p.id, name: p.name, ok: true as const, role: r.value.role,
      sql: skill(["sql_join", "sql_groupby"]), dsa: skill(["stack_lifo"]), aptitude: skill(["probability_basic", "fractions_add"]),
      mockAssessments: sessions.filter((s) => s!.mode === "exam").length,
      open: unresolved(st).map((s) => s.id),
    };
  });
  const roles = [...new Set(ok.map((x) => x.r.value.role).filter((r): r is string => !!r))].map((role) => {
    const members = ok.filter((x) => x.r.value.role === role);
    const gaps = progMis.concat(MISCONCEPTION_IDS.filter((k) => MISCONCEPTION_CONCEPT[k] === "probability_basic"))
      .map((k) => ({ id: k, name: MISCONCEPTIONS[k].name, students: members.filter((m) => unresolved(m.r.value.loaded.state).some((s) => s.id === k)).length }))
      .filter((g) => g.students > 0).sort((a, b) => b.students - a.students);
    return { role, students: members.length, gaps };
  });
  return {
    complete: ok.length === roster.length,
    failed: results.map((r, i) => (r.ok ? null : { id: roster[i].id, name: roster[i].name, error: r.error })).filter(Boolean),
    students, roles, misconceptions: misRows,
    skills: conceptStats(loaded, PLACEMENT_CONCEPTS),
    training: misRows.filter((m) => m.affected > 0).slice(0, 3),
    note: "Counts of stored attempts and verified answers only. No readiness scores or hiring probabilities are computed.",
  };
}
