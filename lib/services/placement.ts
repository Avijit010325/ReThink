// Placement Studio: role-based tracks + the student's own evidence. No company criteria are invented.
import "server-only";
import { priority } from "../engine/adaptive";
import { CONCEPTS } from "../engine/concepts/registry";
import { unresolved } from "../engine/mastery";
import { MISCONCEPTIONS } from "../engine/misconceptions";
import { planNext } from "../engine/plan";
import { externalIds } from "../engine/records";
import { COMPANIES, matchJobDescription, ROLES, TRACKS, type Role } from "../content/placement";
import { recall, remember } from "../memory";
import type { Person } from "../roster";
import { loadLearner } from "./learner";
import { getProfile } from "./profile";

export async function placementView(person: Person) {
  const now = Date.now();
  const subject = { kind: "student", id: person.id } as const;
  const [{ profile }, { state }, jdText] = await Promise.all([getProfile(person.id), loadLearner(subject), recall(subject, { op: "source_text", externalId: externalIds.jd })]);
  const role = (profile?.goal.role && (ROLES as readonly string[]).includes(profile.goal.role) ? profile.goal.role : "Data Analyst") as Role;
  const jd = jdText?.match(/```json\n([\s\S]*?)\n```/)?.[1];
  const jdData = jd ? (JSON.parse(jd) as { text: string; source: string }) : null;
  const matches = jdData ? matchJobDescription(role, jdData.text) : null;

  const items = TRACKS[role].map((item) => {
    const attempts = state.attempts.filter((a) => item.concepts.includes(a.concept ?? "fractions_add") && a.result !== "invalid");
    const open = item.concepts.flatMap((c) => unresolved(state, c)).map((s) => ({ id: s.id, name: MISCONCEPTIONS[s.id].name, status: s.status, priority: priority(s, now) }));
    return {
      id: item.id, name: item.name, available: item.concepts.length > 0, concepts: item.concepts.map((c) => ({ id: c, name: CONCEPTS[c].name })),
      attempts: attempts.length, verified: attempts.filter((a) => a.result === "correct" && a.verified).length, open,
      jd: matches?.find((m) => m.id === item.id) ?? null,
    };
  });

  // Start where the evidence points: the highest-priority open mistake in this role's track, else the least practised skill.
  const ranked = items.flatMap((i) => i.open.map((o) => ({ item: i, o }))).sort((x, y) => y.o.priority - x.o.priority)[0];
  const startItem = ranked?.item ?? items.filter((i) => i.available).sort((x, y) => x.attempts - y.attempts)[0];
  const startConcept = ranked ? CONCEPTS[MISCONCEPTIONS[ranked.o.id].concept].id : startItem?.concepts[0]?.id;
  const plan = startConcept ? planNext(startConcept, state, now, Math.random) : null;

  return {
    profile: { role, company: profile?.goal.company ?? null, graduationYear: profile?.goal.graduationYear ?? null, educationLevel: profile?.educationLevel ?? null },
    roles: ROLES, companies: COMPANIES,
    items,
    recommended: startItem && startConcept && plan ? { itemId: startItem.id, concept: startConcept, mode: plan.mode, why: plan.why } : null,
    jobDescription: jdData ? { source: jdData.source, chars: jdData.text.length } : null,
    note: "Tracks list skills commonly required for the role. They are not any company's hiring criteria. Exercises are practice aligned to your target role, not actual interview questions.",
  };
}

export async function saveJobDescription(person: Person, input: { text: string; source: string }) {
  const { profile } = await getProfile(person.id);
  await remember({ kind: "student", id: person.id }, {
    op: "document", kind: "jd",
    summary: `Job description pasted by the student${profile?.goal.company ? ` for ${profile.goal.company}` : ""}${profile?.goal.role ? `, role ${profile.goal.role}` : ""}. Source given by the student: ${input.source}.`,
    data: input,
  });
  return { saved: true };
}
