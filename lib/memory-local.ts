// LOCAL TEST MODE ONLY. An in-process stand-in for the slice of the Geniffy SDK that ReThink uses, so the app and its
// tests run without credentials. It is selected only by MEMORY_MODE=local-test (refused in production) and the UI shows
// a permanent "Local test mode" banner. Its briefings are built from what was actually stored, never invented.
// Learning is asynchronous here too: memories appear LOCAL_TEST_LEARN_DELAY_MS after a source is added.
import "server-only";
import { NotFoundError, BadRequestError } from "geniffy";
import type { AddInput, LabelFilter, Labels, Memory, MemoryDetail, MemoryPage, Source, SourcePage, SourceLookup } from "geniffy";
import type { ClientApi, SpaceApi } from "./memory";

type StoredSource = Source & { text: string; availableAt: number };
type StoredMemory = Memory & { sourceId: string; availableAt: number; history: Memory[] };

type SpaceData = { sources: StoredSource[]; memories: StoredMemory[] };
const store = globalThis as unknown as { __rethinkLocal?: Map<string, SpaceData>; __rethinkLocalSeq?: number };
if (!store.__rethinkLocal) store.__rethinkLocal = new Map<string, SpaceData>();
const spaces: Map<string, SpaceData> = store.__rethinkLocal;
const seq = () => (store.__rethinkLocalSeq = (store.__rethinkLocalSeq ?? 1000) + 1);

function matches(labels: Labels | undefined, filter?: LabelFilter) {
  if (!filter) return true;
  return Object.entries(filter).every(([k, v]) => (Array.isArray(v) ? v.includes(labels?.[k] ?? "") : labels?.[k] === v));
}

function sentences(text: string): string[] {
  const lines = text.split(/\n+/).map((l) => l.replace(/^[-#*\d.\s]+/, "").trim()).filter((l) => l.length > 12);
  return lines.slice(0, 8);
}

class LocalSpace implements SpaceApi {
  constructor(private readonly name: string, private readonly delay: number) {}
  private get s() {
    if (!spaces.has(this.name)) spaces.set(this.name, { sources: [], memories: [] });
    return spaces.get(this.name)!;
  }
  private view(src: StoredSource): Source {
    const { text: _t, availableAt, ...rest } = src;
    void _t;
    return { ...rest, status: Date.now() >= availableAt ? "learned" : "reading" };
  }
  private learn(src: StoredSource, parts: string[]) {
    for (const text of parts) {
      this.s.memories.push({
        id: seq(), text, kind: "detail", status: "current", said_at: src.added_at, learned_at: new Date(src.availableAt).toISOString(),
        source: { id: src.id, kind: src.kind, title: src.title, labels: src.labels }, sourceId: src.id, availableAt: src.availableAt, history: [],
      });
    }
  }
  private visible() {
    const now = Date.now();
    return this.s.memories.filter((m) => m.availableAt <= now).sort((a, b) => b.id - a.id);
  }

  memories: SpaceApi["memories"] = {
    add: async (input: AddInput) => {
      if (typeof input !== "string" && "url" in input) throw new BadRequestError("Local test mode does not read web pages.", { status: 400 });
      const given = typeof input === "string" ? { text: input } : input;
      const text = "text" in given && given.text ? given.text : "messages" in given ? given.messages.map((m) => `${m.role}: ${m.content}`).join("\n") : "";
      const said = "saidAt" in given && given.saidAt ? new Date(given.saidAt).toISOString() : new Date().toISOString();
      const ext = "externalId" in given ? given.externalId : undefined;
      const availableAt = Date.now() + this.delay;
      const existing = ext ? this.s.sources.find((x) => x.external_id === ext) : undefined;
      if (existing) {
        existing.text = text;
        existing.title = given.title ?? existing.title;
        if ("labels" in given && given.labels) existing.labels = given.labels;
        existing.availableAt = availableAt;
        this.s.memories = this.s.memories.filter((m) => m.sourceId !== existing.id); // what changed is learned again
        this.learn(existing, [text]);
        return this.view(existing);
      }
      const src: StoredSource = {
        id: `src_local_${seq()}`, kind: "note", title: given.title ?? text.slice(0, 60), status: "reading", added_at: said,
        external_id: ext ?? null, labels: "labels" in given ? given.labels : undefined, text, availableAt,
      };
      this.s.sources.push(src);
      this.learn(src, [text]);
      return this.view(src);
    },
    addFile: async (file, opts) => {
      const bytes = file instanceof Uint8Array ? file : file instanceof ArrayBuffer ? new Uint8Array(file) : new Uint8Array(await (file as Blob).arrayBuffer());
      const text = new TextDecoder().decode(bytes);
      const existing = opts?.externalId ? this.s.sources.find((x) => x.external_id === opts.externalId) : undefined;
      if (existing) this.s.memories = this.s.memories.filter((m) => m.sourceId !== existing.id);
      const src: StoredSource = existing ?? {
        id: `src_local_${seq()}`, kind: "file", title: opts?.title ?? opts?.filename ?? "file", status: "reading",
        added_at: new Date().toISOString(), external_id: opts?.externalId ?? null, labels: opts?.labels, file_name: opts?.filename ?? null,
        size_bytes: bytes.length, text, availableAt: 0,
      };
      src.text = text;
      src.availableAt = Date.now() + this.delay;
      if (!existing) this.s.sources.push(src);
      this.learn(src, sentences(text));
      return this.view(src);
    },
    list: async (opts = {}): Promise<MemoryPage> => {
      const all = this.visible().filter((m) => matches(m.source?.labels ?? undefined, opts.labels));
      const start = opts.cursor ?? 0, limit = opts.limit ?? 50;
      const page = all.slice(start, start + limit).map(({ sourceId: _s, availableAt: _a, history: _h, ...m }) => m);
      return { memories: page, counts: { all: all.length }, total: all.length, next: start + limit < all.length ? start + limit : null };
    },
    get: async (id: number): Promise<MemoryDetail> => {
      const m = this.s.memories.find((x) => x.id === id);
      if (!m) throw new NotFoundError("No memory has that id.", { status: 404 });
      const src = this.s.sources.find((x) => x.id === m.sourceId);
      const { sourceId: _s, availableAt: _a, history, ...memory } = m;
      return { memory: { ...memory, quote: src?.text.slice(0, 240) ?? null }, history };
    },
    correct: async (id: number, text: string) => {
      const m = this.s.memories.find((x) => x.id === id);
      if (!m) throw new NotFoundError("No memory has that id.", { status: 404 });
      const { sourceId: _s, availableAt: _a, history: _h, ...before } = m;
      m.status = "corrected";
      const src: StoredSource = {
        id: `src_local_${seq()}`, kind: "note", title: "Correction", status: "learned", added_at: new Date().toISOString(),
        external_id: null, labels: undefined, text, availableAt: Date.now(),
      };
      this.s.sources.push(src);
      const replacement: StoredMemory = {
        id: seq(), text, kind: m.kind, status: "current", said_at: src.added_at, learned_at: src.added_at,
        source: { id: src.id, kind: "note", title: "Correction" }, sourceId: src.id, availableAt: Date.now(), history: [{ ...before }],
      };
      this.s.memories.push(replacement);
      return { id: replacement.id, corrected: true, source: this.view(src) };
    },
  };

  sources: SpaceApi["sources"] = {
    list: async (opts = {}): Promise<SourcePage> => {
      const all = [...this.s.sources].reverse().filter((x) => matches(x.labels ?? undefined, opts.labels));
      const start = opts.cursor ?? 0, limit = opts.limit ?? 50;
      return { sources: all.slice(start, start + limit).map((x) => this.view(x)), total: all.length, next: start + limit < all.length ? start + limit : null };
    },
    get: async (ref: SourceLookup) => {
      const src = typeof ref === "string" ? this.s.sources.find((x) => x.id === ref) : this.s.sources.find((x) => x.external_id === ref.externalId);
      if (!src) throw new NotFoundError("No source in this space has that id.", { status: 404 });
      return this.view(src);
    },
    text: async (ref: SourceLookup) => {
      const src = typeof ref === "string" ? this.s.sources.find((x) => x.id === ref) : this.s.sources.find((x) => x.external_id === ref.externalId);
      if (!src) throw new NotFoundError("No source in this space has that id.", { status: 404 });
      return src.text;
    },
    delete: async (ref: SourceLookup) => {
      const src = typeof ref === "string" ? this.s.sources.find((x) => x.id === ref) : this.s.sources.find((x) => x.external_id === ref.externalId);
      if (!src) throw new NotFoundError("No source in this space has that id.", { status: 404 });
      this.s.sources = this.s.sources.filter((x) => x !== src);
      this.s.memories = this.s.memories.filter((m) => m.sourceId !== src.id); // what only it taught
    },
    wait: async (id: string, opts?: { timeoutMs?: number }) => {
      const src = this.s.sources.find((x) => x.id === id);
      if (!src) throw new NotFoundError("No source has that id.", { status: 404 });
      const until = Math.min(src.availableAt, Date.now() + (opts?.timeoutMs ?? 120_000));
      await new Promise((r) => setTimeout(r, Math.max(0, until - Date.now())));
      return this.view(src);
    },
  };

  briefing: SpaceApi["briefing"] = async (opts = {}) => {
    const mems = this.visible().filter((m) => m.status === "current");
    if (!mems.length) return "";
    const lines: string[] = [];
    let used = 0;
    for (const m of mems) {
      const line = `- (${(m.said_at ?? "").slice(0, 10)}) ${m.text.replace(/\s+/g, " ").slice(0, 280)}`;
      if (used + line.length > (opts.budgetChars ?? 6000)) break;
      lines.push(line);
      used += line.length;
    }
    return `Memories relevant to "${opts.cue ?? ""}" (local test mode, newest first):\n${lines.join("\n")}`;
  };

  context: SpaceApi["context"] = async (question, opts = {}) => {
    const mems = this.visible().filter((m) => m.status === "current" && matches(m.source?.labels ?? undefined, opts.labels)).slice(0, opts.limit ?? 12);
    if (!mems.length) return "Nothing in memory bears on this question. Say that you don't know.";
    return `What memory holds about: ${question}\n${mems.map((m) => `- ${m.text.replace(/\s+/g, " ").slice(0, 280)} [${(m.said_at ?? "").slice(0, 10)}]`).join("\n")}`;
  };
}

export class LocalTestClient implements ClientApi {
  constructor(private readonly delay: number) {}
  space(name: string): SpaceApi {
    return new LocalSpace(name, this.delay);
  }
  async forgetSpace(name: string) {
    spaces.delete(name);
  }
  async ping() {
    return { mode: "local-test", spaces: spaces.size };
  }
}
