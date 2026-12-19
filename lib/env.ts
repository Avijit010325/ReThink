// Environment configuration, validated with Zod. Read lazily so `next build` never needs secrets.
import "server-only";
import { z } from "zod";

const Schema = z.object({
  GENIFFY_API_KEY: z.string().trim().optional(),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODEL: z.string().trim().default("gemini-3.5-flash-lite"),
  SESSION_SECRET: z.string().trim().optional(),
  TEACHER_DEMO_PASSWORD: z.string().trim().optional(),
  APP_URL: z.string().trim().default("http://localhost:3000"),
  MEMORY_MODE: z.enum(["live", "local-test"]).default("live"),
  LOCAL_TEST_LEARN_DELAY_MS: z.coerce.number().int().min(0).max(60_000).default(1200),
  VERCEL_ENV: z.string().optional(),
  RAILWAY_ENVIRONMENT_NAME: z.string().optional(),
  NODE_ENV: z.string().optional(),
});

export type Env = z.infer<typeof Schema>;
let cached: Env | null = null;

export function env(): Env {
  if (!cached) {
    const parsed = Schema.safeParse(process.env);
    if (!parsed.success) throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
    cached = { ...parsed.data, GENIFFY_API_KEY: parsed.data.GENIFFY_API_KEY || undefined, GEMINI_API_KEY: parsed.data.GEMINI_API_KEY || undefined };
  }
  return cached;
}

/** For tests only. */
export function resetEnvCache() {
  cached = null;
}

export class ConfigError extends Error {}

/**
 * "local-test" is an explicit, development-only adapter. It must be asked for (MEMORY_MODE=local-test) and is
 * refused on a production deployment (Railway or Vercel). Anything else is live Geniffy, which fails loudly without a key.
 */
/** True on a production deployment (Railway or Vercel). */
export function isProductionDeploy() {
  const e = env();
  return e.VERCEL_ENV === "production" || e.RAILWAY_ENVIRONMENT_NAME === "production";
}

export function memoryMode(): "live" | "local-test" {
  const e = env();
  if (e.MEMORY_MODE === "local-test") {
    if (isProductionDeploy()) throw new ConfigError("MEMORY_MODE=local-test is not allowed on a production deployment.");
    return "local-test";
  }
  return "live";
}

export function sessionSecret(): string {
  const s = env().SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (isProductionDeploy()) throw new ConfigError("SESSION_SECRET (16+ characters) is required in production.");
  return "development-only-session-secret-not-for-production";
}

export function geminiConfigured() {
  return Boolean(env().GEMINI_API_KEY);
}
