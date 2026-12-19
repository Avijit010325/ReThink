import "server-only";
import { route } from "@/lib/http";
import { deleteProfilePart, getProfile, saveProfile } from "@/lib/services/profile";
import { ProfileDelete, ProfileUpdate } from "@/lib/validation";

export const GET = route({ name: "profile.get", auth: "student" }, async ({ user }) => getProfile(user!.id));
export const PUT = route({ name: "profile.put", auth: "student", body: ProfileUpdate, rate: { limit: 20, windowMs: 60_000 } }, async ({ user, body }) => saveProfile(user!.id, body));
export const DELETE = route({ name: "profile.delete", auth: "student", body: ProfileDelete, rate: { limit: 10, windowMs: 60_000 } }, async ({ user, body }) => deleteProfilePart(user!.id, body.part));
