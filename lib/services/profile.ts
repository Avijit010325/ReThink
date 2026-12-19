// The student's own profile and preferences, kept in their Geniffy space as documents they confirmed.
// Never read by teacher or coordinator views except the academic fields (education level, role).
import "server-only";
import { externalIds } from "../engine/records";
import { INTERESTS, SUBJECTS } from "../engine/concepts/registry";
import { forget, recall, remember, type Subject } from "../memory";
import { PreferencesSchema, ProfileSchema, type Preferences, type Profile } from "../validation";

const student = (id: string): Subject => ({ kind: "student", id });

function parseDoc<T>(text: string | null, schema: { safeParse: (x: unknown) => { success: boolean; data?: T } }): T | null {
  if (!text) return null;
  const m = text.match(/```json\n([\s\S]*?)\n```/);
  if (!m) return null;
  try {
    const r = schema.safeParse(JSON.parse(m[1]));
    return r.success ? (r.data as T) : null;
  } catch {
    return null;
  }
}

export async function getProfile(studentId: string): Promise<{ profile: Profile | null; preferences: Preferences | null }> {
  const s = student(studentId);
  const [p, q] = await Promise.all([
    recall(s, { op: "source_text", externalId: externalIds.profile }),
    recall(s, { op: "source_text", externalId: externalIds.preferences }),
  ]);
  return { profile: parseDoc<Profile>(p, ProfileSchema), preferences: parseDoc<Preferences>(q, PreferencesSchema) };
}

const LEVEL: Record<Profile["educationLevel"], string> = { school: "school student", college: "college student", competitive: "competitive exam aspirant", placement: "preparing for placements", independent: "independent learner" };

export function profileSummary(p: Profile): string {
  const g = p.goal;
  const subjects = p.subjects.map((s) => SUBJECTS.find((x) => x.id === s)?.name.en ?? s).join(", ");
  return [
    `Learning profile confirmed by the student: ${LEVEL[p.educationLevel]}.`,
    g.track ? `Level or course: ${g.track}.` : "", g.board ? `Board: ${g.board}.` : "", g.exam ? `Target examination: ${g.exam}.` : "",
    g.discipline ? `Discipline: ${g.discipline}.` : "", g.role ? `Target role: ${g.role}.` : "", g.company ? `Target company: ${g.company}.` : "",
    g.graduationYear ? `Graduation year: ${g.graduationYear}.` : "", g.timeline ? `Preparation timeline: ${g.timeline}.` : "", g.skillLevel ? `Self-rated skill level: ${g.skillLevel}.` : "",
    subjects ? `Subjects: ${subjects}.` : "", `Preferred language: ${p.language === "bn" ? "Bengali" : "English"}.`,
  ].filter(Boolean).join(" ");
}

export function preferencesSummary(p: Preferences): string {
  const names = p.interests.map((i) => INTERESTS.find((x) => x.id === i)?.name.en ?? i).join(", ");
  return [
    `Learning preferences chosen by the student (adjustable at any time).`,
    names ? `Interests: ${names}.` : "", p.customInterests ? `In their own words: ${p.customInterests}.` : "",
    p.formats.length ? `Preferred formats right now: ${p.formats.join(", ")}.` : "",
    p.disabledThemes.length ? `Themes turned off: ${p.disabledThemes.join(", ")}.` : "",
    `Personalisation mode: ${p.personalisation}.`,
  ].filter(Boolean).join(" ");
}

export async function saveProfile(studentId: string, update: { profile?: Profile; preferences?: Preferences }) {
  const s = student(studentId);
  if (update.profile) await remember(s, { op: "document", kind: "profile", summary: profileSummary(update.profile), data: update.profile });
  if (update.preferences) await remember(s, { op: "document", kind: "preferences", summary: preferencesSummary(update.preferences), data: update.preferences });
  return getProfileFresh(update);
}

const getProfileFresh = (u: { profile?: Profile; preferences?: Preferences }) => ({ saved: { profile: !!u.profile, preferences: !!u.preferences } });

export async function deleteProfilePart(studentId: string, part: "profile" | "preferences") {
  await forget(student(studentId), { externalId: part === "profile" ? externalIds.profile : externalIds.preferences });
  const after = await getProfile(studentId);
  return { deleted: part, verified: part === "profile" ? after.profile === null : after.preferences === null };
}
