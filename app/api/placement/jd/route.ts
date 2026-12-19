import "server-only";
import { z } from "zod";
import { route } from "@/lib/http";
import { saveJobDescription } from "@/lib/services/placement";

const Body = z.object({ text: z.string().trim().min(40).max(8000), source: z.string().trim().min(3).max(200) });
export const POST = route({ name: "placement.jd", auth: "student", body: Body, rate: { limit: 5, windowMs: 60_000 } }, async ({ user, body }) =>
  saveJobDescription(user!, body));
