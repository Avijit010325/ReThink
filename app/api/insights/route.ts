import "server-only";
import { route } from "@/lib/http";
import { learningInsights } from "@/lib/services/insights";

export const GET = route({ name: "insights", auth: "student" }, async ({ user }) => learningInsights(user!));
