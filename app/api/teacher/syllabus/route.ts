import "server-only";
import { route } from "@/lib/http";
import { ingestSyllabus } from "@/lib/services/teacher";

export const POST = route({ name: "teacher.syllabus", auth: "teacher", rate: { limit: 5, windowMs: 60_000 } }, async () => ingestSyllabus());
