import "server-only";
import { route } from "@/lib/http";
import { homeView } from "@/lib/services/home";

export const GET = route({ name: "home", auth: "student" }, async ({ user }) => homeView(user!));
