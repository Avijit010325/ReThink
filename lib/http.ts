// One wrapper for every route: request id, auth, rate limit, Zod validation, timeouts and error mapping.
import "server-only";
import { randomUUID } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { AuthError, readSession } from "./auth";
import { ConfigError } from "./env";
import { log } from "./log";
import { MemoryError, MemoryUnavailableError } from "./memory";
import { QuestionTokenError } from "./question-token";
import { AccountError, rateLimit } from "./db/accounts";
import { DbError } from "./db/client";
import type { Person } from "./roster";

type Ctx<B> = { req: Request; user: Person | null; body: B; requestId: string; url: URL };

export function route<S extends z.ZodTypeAny | undefined = undefined>(
  opts: { name: string; auth: "none" | "any" | "student" | "teacher"; body?: S; rate?: { limit: number; windowMs: number }; timeoutMs?: number },
  fn: (ctx: Ctx<S extends z.ZodTypeAny ? z.infer<S> : undefined>) => Promise<unknown | Response>,
) {
  return async (req: Request): Promise<Response> => {
    const requestId = req.headers.get("x-request-id")?.slice(0, 64) || randomUUID();
    const started = Date.now();
    const headers = { "x-request-id": requestId, "cache-control": "no-store" };
    const reply = (status: number, data: unknown, extra: Record<string, string> = {}) => Response.json(data, { status, headers: { ...headers, ...extra } });
    try {
      const user = await readSession(req);
      if (opts.auth !== "none") {
        if (!user) throw new AuthError("Please sign in.", 401);
        if (opts.auth !== "any" && user.role !== opts.auth) throw new AuthError(`This needs a ${opts.auth} account.`, 403);
      }
      const rl = opts.rate ?? { limit: 120, windowMs: 60_000 };
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
      const limited = await rateLimit(`${opts.name}:${user?.id ?? ip}`, rl.limit, rl.windowMs);
      if (!limited.ok) return reply(429, { error: "Too many requests. Wait a moment and try again." }, { "retry-after": String(limited.retryAfter) });

      let body: unknown = undefined;
      if (opts.body) {
        const raw = req.method === "GET" ? Object.fromEntries(new URL(req.url).searchParams) : await req.json().catch(() => ({}));
        const parsed = opts.body.safeParse(raw);
        if (!parsed.success) return reply(400, { error: "Invalid request.", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) });
        body = parsed.data;
      }

      const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new TimeoutError()), opts.timeoutMs ?? 45_000));
      const out = await Promise.race([fn({ req, user, body: body as never, requestId, url: new URL(req.url) }), timeout]);
      log("info", "request", { route: opts.name, requestId, user: user?.id ?? null, ms: Date.now() - started });
      return out instanceof Response ? out : reply(200, out);
    } catch (e) {
      unstable_rethrow(e);
      const base = { route: opts.name, requestId, ms: Date.now() - started };
      if (e instanceof AuthError || e instanceof AccountError) return reply(e.status, { error: e.message });
      if (e instanceof DbError) {
        log("error", "db.unavailable", { ...base, error: e.message });
        return reply(503, { error: "The database is unavailable. Try again in a moment." });
      }
      if (e instanceof QuestionTokenError) return reply(400, { error: e.message });
      if (e instanceof MemoryUnavailableError || e instanceof ConfigError) {
        log("error", "memory.unavailable", { ...base, error: e.message });
        return reply(503, { error: e.message, memoryUnavailable: true });
      }
      if (e instanceof MemoryError) {
        log("error", "memory.error", { ...base, geniffyRequestId: e.requestId });
        return reply(502, { error: "Geniffy memory request failed. Your answer was not lost if it was already saved; try again.", geniffyRequestId: e.requestId ?? null, memoryUnavailable: true });
      }
      if (e instanceof TimeoutError) return reply(504, { error: "This took too long. Try again." });
      const status = (e as { status?: number }).status;
      if (status && status >= 400 && status < 500) return reply(status, { error: (e as Error).message });
      log("error", "request.failed", { ...base, error: (e as Error).name });
      return reply(500, { error: "Something went wrong on the server." });
    }
  };
}

class TimeoutError extends Error {}
