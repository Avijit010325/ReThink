// Applies pending migrations and the demo directory, then prints the schema version. Safe to run repeatedly.
import { db, resetDb } from "../lib/db/client";

async function main() {
  const d = await db();
  const v = await d.query<{ version: number; name: string }>("select version, name from schema_migrations order by version");
  console.log(`Database (${d.kind}) at schema version ${v.rows.at(-1)?.version ?? 0}: ${v.rows.map((r) => r.name).join(", ")}`);
  await resetDb();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
