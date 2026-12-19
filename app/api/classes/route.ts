import "server-only";
import { audit, classMembers, createClass, deleteClass, joinClass, leaveClass, removeMember, studentClasses, teacherClasses } from "@/lib/db/accounts";
import { route } from "@/lib/http";
import { ClassAction } from "@/lib/validation";

export const GET = route({ name: "classes.list", auth: "any" }, async ({ user }) => {
  if (user!.role === "student") return { role: "student", classes: await studentClasses(user!.id) };
  const classes = await teacherClasses(user!.id);
  const detailed = await Promise.all(classes.map(async (c) => ({
    id: c.id, name: c.name, kind: c.kind, joinCode: c.join_code, createdAt: c.created_at,
    members: (await classMembers(user!.id, c.id)).members.map((m) => ({ id: m.id, name: m.name, initials: m.initials, isDemo: !!m.isDemo })),
  })));
  return { role: "teacher", classes: detailed };
});

export const POST = route({ name: "classes.action", auth: "any", body: ClassAction, rate: { limit: 30, windowMs: 60_000 } }, async ({ user, body }) => {
  const u = user!;
  switch (body.action) {
    case "create": {
      const c = await createClass(u, body.name, body.kind);
      await audit(u.id, "class.create", { classId: c.id });
      return { id: c.id, name: c.name, kind: c.kind, joinCode: c.join_code };
    }
    case "join": {
      const c = await joinClass(u, body.code);
      await audit(u.id, "class.join", { classId: c.id });
      return { id: c.id, name: c.name, kind: c.kind };
    }
    case "leave":
      await leaveClass(u.id, body.classId);
      return { ok: true };
    case "remove-member":
      if (u.role !== "teacher") return Response.json({ error: "Teachers only." }, { status: 403 });
      await removeMember(u.id, body.classId, body.userId);
      await audit(u.id, "class.remove_member", { classId: body.classId, userId: body.userId });
      return { ok: true };
    case "delete":
      if (u.role !== "teacher") return Response.json({ error: "Teachers only." }, { status: 403 });
      await deleteClass(u.id, body.classId);
      await audit(u.id, "class.delete", { classId: body.classId });
      return { ok: true };
  }
});
