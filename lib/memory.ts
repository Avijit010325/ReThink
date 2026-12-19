// lib/memory.ts — the ONLY module that talks to Geniffy. Server-side only; GENIFFY_API_KEY never leaves the server.
//
// Four public functions:
//   space_for(subject)        → the isolated Geniffy space for one student, the batch, or a throwaway probe
//   recall(subject, query)    → typed reads: briefing, context, labelled events, memories, history, original text
//   remember(subject, write)  → typed writes: attempts, assessments, corrections, mastery, disputes, syllabus
//   forget(subject)           → delete everything held for that subject
//
// remember() has no operation that stores model output: generated explanations can never become student facts.
import "server-only";
import { Geniffy, GeniffyError } from "geniffy";
import type { LabelFilter, Memory, MemoryDetail, Source } from "geniffy";
import { env, memoryMode, ConfigError } from "./env";
import { log } from "./log";
import { LocalTestClient } from "./memory-local";
import {
  APP_FILTER, APP_LABEL, assessmentLabels, attemptLabels, disputeLabels, externalIds, masteryLabels, sessionLabels, type SessionEvent,
} from "./engine/records";
import type { AttemptRecord, MasteryEvent, MisconceptionId } from "./engine/types";

// ---------- the slice of the SDK we use (the local test adapter implements exactly this) ----------
export type SpaceApi = {
  briefing: Geniffy["briefing"];
  context: Geniffy["context"];
  memories: Pick<Geniffy["memories"], "add" | "addFile" | "list" | "get" | "correct">;
  sources: Pick<Geniffy["sources"], "list" | "get" | "text" | "wait" | "delete">;
};
export type ClientApi = { space(name: string): SpaceApi; forgetSpace(name: string): Promise<void>; ping(): Promise<unknown> };

class LiveClient implements ClientApi {
  private readonly g: Geniffy;
  constructor(apiKey: string) {
    this.g = new Geniffy({ apiKey, integration: "rethink/1.0.0", timeout: 20_000, maxRetries: 2 });
  }
  space(name: string): SpaceApi {
    return this.g.space(name);
  }
  forgetSpace(name: string) {
    return this.g.forgetSpace(name);
  }
  ping() {
    return this.g.usage();
  }
}

// ---------- errors ----------
export class MemoryUnavailableError extends Error {}
export class MemoryError extends Error {
  constructor(message: string, public readonly requestId?: string, public readonly status?: number) {
    super(message);
  }
}

// ---------- one shared client per server process ----------
const holder = globalThis as unknown as { __rethinkClient?: { mode: string; client: ClientApi } };
function client(): ClientApi {
  let mode: "live" | "local-test";
  try {
    mode = memoryMode();
  } catch (e) {
    throw new MemoryUnavailableError((e as ConfigError).message);
  }
  if (holder.__rethinkClient?.mode === mode) return holder.__rethinkClient.client;
  let c: ClientApi;
  if (mode === "local-test") {
    c = new LocalTestClient(env().LOCAL_TEST_LEARN_DELAY_MS);
    log("warn", "memory.local_test_mode", { note: "MEMORY_MODE=local-test: memory is in-process and not Geniffy" });
  } else {
    const key = env().GENIFFY_API_KEY;
    if (!key) throw new MemoryUnavailableError("Geniffy is not configured: set GENIFFY_API_KEY on the server.");
    c = new LiveClient(key);
  }
  holder.__rethinkClient = { mode, client: c };
  return c;
}

/** Every Geniffy call goes through here: failures are logged with Geniffy's X-Request-ID and surfaced, never hidden. */
async function call<T>(what: string, space: string, fn: () => Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    return await fn();
  } catch (e) {
    if (e instanceof GeniffyError) {
      // A 404 on a lookup is an expected "not there yet", not a failure.
      log(e.status === 404 ? "info" : "error", e.status === 404 ? "geniffy.not_found" : "geniffy.call_failed", { what, space, status: e.status, code: e.code, geniffyRequestId: e.requestId, ms: Date.now() - started });
      throw new MemoryError(`Geniffy ${what} failed: ${e.message}`, e.requestId, e.status);
    }
    throw e;
  }
}

const isNotFound = (e: unknown) => e instanceof MemoryError && e.status === 404;

// ---------- 1. space_for ----------
export type Subject = { kind: "student"; id: string } | { kind: "batch"; id: string } | { kind: "probe"; id: string };

export function spaceName(subject: Subject): string {
  const id = subject.id.replace(/[^A-Za-z0-9._-]/g, "");
  if (!id) throw new Error("A memory subject needs an id.");
  return `${subject.kind}_${id}`;
}

export function space_for(subject: Subject): { name: string; api: SpaceApi } {
  const name = spaceName(subject);
  return { name, api: client().space(name) };
}

// ---------- 2. recall ----------
export type RecallQuery =
  | { op: "briefing"; cue: string; budgetChars?: number }
  | { op: "context"; question: string; limit?: number; labels?: LabelFilter }
  | { op: "events"; labels?: LabelFilter }
  | { op: "memories"; labels?: LabelFilter; limit?: number }
  | { op: "memory_history"; id: number }
  | { op: "source_text"; externalId: string }
  | { op: "source"; externalId: string };

type RecallResult = {
  briefing: string;
  context: string;
  events: Source[];
  memories: Memory[];
  memory_history: MemoryDetail | null;
  source_text: string | null;
  source: Source | null;
};

export async function recall<Q extends RecallQuery>(subject: Subject, query: Q): Promise<RecallResult[Q["op"]]> {
  const { name, api } = space_for(subject);
  type R = RecallResult[Q["op"]];
  switch (query.op) {
    case "briefing":
      return (await call("briefing", name, () => api.briefing({ cue: query.cue, budgetChars: query.budgetChars ?? 3000 }))).trim() as R;
    case "context":
      return (await call("context", name, () => api.context(query.question, { limit: query.limit ?? 12, labels: query.labels }))) as R;
    case "events": {
      // Every labelled event for this subject, all pages.
      const out: Source[] = [];
      let cursor: number | null = 0;
      for (let page = 0; cursor !== null && page < 50; page++) {
        const res = await call("sources.list", name, () => api.sources.list({ labels: { ...APP_FILTER, ...query.labels }, limit: 100, cursor: cursor ?? 0 }));
        out.push(...res.sources);
        cursor = res.next;
      }
      return out as R;
    }
    case "memories":
      return (await call("memories.list", name, () => api.memories.list({ labels: query.labels, limit: query.limit ?? 25 }))).memories as R;
    case "memory_history":
      try {
        return (await call("memories.get", name, () => api.memories.get(query.id))) as R;
      } catch (e) {
        if (isNotFound(e)) return null as R;
        throw e;
      }
    case "source_text":
      try {
        return (await call("sources.text", name, () => api.sources.text({ externalId: query.externalId }))) as R;
      } catch (e) {
        if (isNotFound(e)) return null as R;
        throw e;
      }
    case "source":
      try {
        return (await call("sources.get", name, () => api.sources.get({ externalId: query.externalId }))) as R;
      } catch (e) {
        if (isNotFound(e)) return null as R;
        throw e;
      }
  }
}

// ---------- 3. remember ----------
export type RememberWrite =
  | { op: "attempt"; record: AttemptRecord; text: string }
  | { op: "assessment"; misconception: MisconceptionId; cycle: number; at: number; text: string }
  | { op: "mastery"; event: MasteryEvent; text: string }
  | { op: "dispute"; misconception: MisconceptionId; at: number; text: string }
  | { op: "correct"; memoryId: number; text: string }
  | { op: "syllabus"; bytes: Uint8Array; filename: string; title: string }
  /** a document the student confirmed (profile, preferences, a pasted job description); JSON kept word for word */
  | { op: "document"; kind: "profile" | "preferences" | "jd"; summary: string; data: unknown }
  | { op: "material"; id: string; title: string; summary: string }
  | { op: "session"; event: SessionEvent };

type RememberResult = {
  attempt: Source;
  assessment: Source;
  mastery: Source;
  dispute: Source;
  correct: { id: number; corrected: boolean; source: Source };
  syllabus: Source;
  document: Source;
  material: Source;
  session: Source;
};

export async function remember<W extends RememberWrite>(subject: Subject, write: W): Promise<RememberResult[W["op"]]> {
  const { name, api } = space_for(subject);
  type R = RememberResult[W["op"]];
  if (write.op === "syllabus" ? subject.kind !== "batch" : subject.kind !== "student") {
    throw new Error(`remember(${write.op}) is not allowed for a ${subject.kind} space.`);
  }
  const iso = (t: number) => new Date(t).toISOString();
  switch (write.op) {
    case "attempt":
      // externalId makes a retried submission update the same source instead of saving it twice.
      return (await call("memories.add (attempt)", name, () =>
        api.memories.add({
          text: write.text, title: `Fractions attempt ${write.record.a}/${write.record.b} + ${write.record.c}/${write.record.d}`,
          externalId: externalIds.attempt(write.record.attemptId), labels: attemptLabels(write.record),
          saidAt: iso(write.record.at), timezone: "Asia/Kolkata",
        }))) as R;
    case "assessment":
      return (await call("memories.add (assessment)", name, () =>
        api.memories.add({
          text: write.text, title: `Assessment ${write.misconception}`, externalId: externalIds.assessment(write.misconception, write.cycle),
          labels: assessmentLabels(write.misconception, write.cycle, write.at), saidAt: iso(write.at), timezone: "Asia/Kolkata",
        }))) as R;
    case "mastery":
      return (await call("memories.add (mastery)", name, () =>
        api.memories.add({
          text: write.text, title: `Mastered ${write.event.misconception}`, externalId: externalIds.mastery(write.event.misconception, write.event.cycle),
          labels: masteryLabels(write.event), saidAt: iso(write.event.at), timezone: "Asia/Kolkata",
        }))) as R;
    case "dispute":
      return (await call("memories.add (dispute)", name, () =>
        api.memories.add({
          messages: [{ role: "user", content: write.text }], title: `Student questions assessment ${write.misconception}`,
          labels: disputeLabels(write.misconception, write.at), saidAt: iso(write.at), timezone: "Asia/Kolkata",
        }))) as R;
    case "correct":
      return (await call("memories.correct", name, () => api.memories.correct(write.memoryId, write.text))) as R;
    case "document": {
      const externalId = write.kind === "profile" ? externalIds.profile : write.kind === "preferences" ? externalIds.preferences : externalIds.jd;
      // Same externalId every time: an edit updates the source, Geniffy re-learns only what changed.
      return (await call(`memories.add (${write.kind})`, name, () =>
        api.memories.add({
          messages: [{ role: "user", content: `${write.summary}\n\n\u0060\u0060\u0060json\n${JSON.stringify(write.data)}\n\u0060\u0060\u0060` }],
          title: write.kind === "profile" ? "Learning profile" : write.kind === "preferences" ? "Learning preferences" : "Target job description",
          externalId, labels: { app: "rethink", event: write.kind }, timezone: "Asia/Kolkata",
        }))) as R;
    }
    case "material":
      // A short summary only: the student's own upload, labelled as such, never presented as a fact about them.
      return (await call("memories.add (material)", name, () =>
        api.memories.add({
          messages: [{ role: "user", content: `I uploaded my study material "${write.title}". ${write.summary}` }],
          title: `Study material: ${write.title}`,
          externalId: `material-${write.id}`, labels: { app: "rethink", event: "material" }, timezone: "Asia/Kolkata",
        }))) as R;
    case "session":
      return (await call("memories.add (session)", name, () =>
        api.memories.add({
          text: `Practice session (${write.event.mode}) on ${write.event.concept}: ${write.event.correct} of ${write.event.total} correct in ${Math.round(write.event.ms / 1000)} seconds.`,
          title: `Session ${write.event.mode}`, externalId: externalIds.session(write.event.id), labels: sessionLabels(write.event),
          saidAt: iso(write.event.at), timezone: "Asia/Kolkata",
        }))) as R;
    case "syllabus":
      return (await call("memories.addFile", name, () =>
        api.memories.addFile(write.bytes, {
          filename: write.filename, title: write.title, externalId: externalIds.syllabus, labels: { ...APP_LABEL, event: "syllabus" },
        }))) as R;
  }
}

// ---------- 4. forget ----------
/** Everything for the subject, or one source the student asked to delete (e.g. their preferences). */
export async function forget(subject: Subject, scope?: { externalId: string }): Promise<void> {
  const { name, api } = space_for(subject);
  if (scope) {
    try {
      await call("sources.delete", name, () => api.sources.delete({ externalId: scope.externalId }));
    } catch (e) {
      if (!isNotFound(e)) throw e;
    }
    return;
  }
  await call("forgetSpace", name, () => client().forgetSpace(name));
}

// ---------- health ----------
export async function memoryHealth(): Promise<{ mode: "live" | "local-test"; ok: boolean; detail: string }> {
  let mode: "live" | "local-test";
  try {
    mode = memoryMode();
  } catch (e) {
    return { mode: "live", ok: false, detail: (e as Error).message };
  }
  try {
    await call("ping", "-", () => client().ping());
    return { mode, ok: true, detail: mode === "live" ? "Geniffy reachable" : "Local test adapter (not Geniffy)" };
  } catch (e) {
    return { mode, ok: false, detail: e instanceof MemoryError ? `${e.message}${e.requestId ? ` (request ${e.requestId})` : ""}` : (e as Error).message };
  }
}
