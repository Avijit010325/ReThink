// Writes the synthetic class history into the configured memory (live Geniffy by default).
// Same code path as the teacher dashboard's "Seed synthetic class" button. Idempotent.
// Run: npm run seed
import { db } from "../lib/db/client";
import { ingestSyllabus } from "../lib/services/teacher";
import { seedClass, seedCohort } from "../lib/services/seed";

async function main() {
  await db(); // migrations + demo students, teacher and classes in Postgres
  const syllabus = await ingestSyllabus();
  console.log(`syllabus: ${syllabus.created ? "uploaded" : "already present"} (${syllabus.source.title})`);
  for (const r of [...(await seedClass()), ...(await seedCohort())]) console.log(`  ${r.student}: ${r.attempts} new attempts, ${r.skipped} already present`);
}
main().catch((e) => {
  console.error("seed failed:", e.message, e.requestId ? `(Geniffy request ${e.requestId})` : "");
  process.exit(1);
});
