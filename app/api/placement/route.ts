import "server-only";
import { route } from "@/lib/http";
import { placementView } from "@/lib/services/placement";

export const GET = route({ name: "placement.view", auth: "student" }, async ({ user }) => placementView(user!));
