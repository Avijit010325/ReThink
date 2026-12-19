import "server-only";
import { z } from "zod";
import { audit, classMembers, teacherClasses } from "@/lib/db/accounts";
import { classAssignments, sharingInterests } from "@/lib/db/features";
import { INTERESTS } from "@/lib/engine/concepts/registry";
import { getProfile } from "@/lib/services/profile";
import { route } from "@/lib/http";
import { classOverview, placementOverview } from "@/lib/services/teacher";

/** Reads only the students who joined one of this teacher's classes (membership comes from Postgres). */
export const GET = route(
  { name: "teacher.view", auth: "teacher", timeoutMs: 55_000, body: z.object({ view: z.enum(["school", "placement"]).default("school"), classId: z.string().max(40).optional() }) },
  async ({ user, body }) => {
    const all = await teacherClasses(user!.id);
    const classes = all.map((c) => ({ id: c.id, name: c.name, kind: c.kind, joinCode: c.join_code, members: c.members ?? 0 }));
    const chosen = body.classId ? all.find((c) => c.id === body.classId) : all.find((c) => c.kind === body.view);
    if (!chosen) return { noClass: true as const, view: body.view, classes };
    const { members } = await classMembers(user!.id, chosen.id);
    const cls = { id: chosen.id, name: chosen.name, kind: chosen.kind, joinCode: chosen.join_code };
    if (members.length === 0) return { noClass: false as const, empty: true as const, cls, classes };
    const overview = chosen.kind === "placement" ? await placementOverview(members) : await classOverview(members);
    // Every teacher read is logged with the students it covered, so each student can see who viewed their data.
    await audit(user!.id, "teacher.view_class", { classId: cls.id, students: members.map((m) => m.id) });
    // Interests only for students who explicitly chose to share them (consent table; default is no).
    const consenting = await sharingInterests(members.map((m) => m.id));
    const sharedInterests = Object.fromEntries(await Promise.all([...consenting].map(async (id) => {
      const p = await getProfile(id).catch(() => null);
      const names = (p?.preferences?.interests ?? []).map((i) => INTERESTS.find((x) => x.id === i)?.name.en ?? i);
      return [id, names] as const;
    })));
    const assignments = (await classAssignments(user!.id, cls.id)).map((a) => ({ id: a.id, concept: a.concept, misconception: a.misconception, note: a.note, dueAt: new Date(a.due_at).getTime(), createdAt: new Date(a.created_at).getTime() }));
    return { noClass: false as const, empty: false as const, cls, classes, kind: chosen.kind, sharedInterests, assignments, overview: { ...overview, batch: { id: cls.id, name: cls.name } } };
  },
);
