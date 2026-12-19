import "server-only";
import { demoOnly } from "@/lib/demo-guard";
import { route } from "@/lib/http";
import { seedClass, seedCohort } from "@/lib/services/seed";

/** Writes the synthetic class and college cohort history through the real engine (idempotent). Teacher-only. */
export const POST = route({ name: "teacher.seed", auth: "teacher", rate: { limit: 3, windowMs: 60_000 }, timeoutMs: 120_000 }, async ({ user }) => ({
  ...demoOnly(user!),
  seeded: [...(await seedClass()), ...(await seedCohort())],
}));
