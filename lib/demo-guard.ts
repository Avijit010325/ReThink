import "server-only";
import { AccountError } from "./db/accounts";
import type { Person } from "./roster";

/** Seeding synthetic history and the side-by-side comparison act on demo accounts only, so only the demo teacher may run them. */
export function demoOnly(user: Person): Record<string, never> {
  if (!user.isDemo) throw new AccountError("This demo tool is available to the demo teacher account only.", 403);
  return {};
}
