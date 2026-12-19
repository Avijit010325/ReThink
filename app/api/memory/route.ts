import "server-only";
import { route } from "@/lib/http";
import { memoryInspector } from "@/lib/services/inspector";

export const GET = route({ name: "memory.view", auth: "student" }, async ({ user }) => memoryInspector(user!));
