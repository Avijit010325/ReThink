"use client";
import { useCallback, useEffect, useState } from "react";
import { RotateCcw, Shuffle } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { api, type ApiError } from "@/components/shared/api";
import { AnswerText, Sum } from "@/components/shared/math";
import { useApp } from "@/components/shared/providers";
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status";
import { emptyWorking, toWorking, WorkingFields, type WorkingDraft } from "@/components/practice/working-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { lcm } from "@/lib/engine/fractions";
import { MISCONCEPTIONS } from "@/lib/engine/misconceptions";
import type { AttemptData, LearnerSummary, PublicQuestionData } from "@/lib/validation";

type SlotView = { slot: "A" | "B"; student: { id: string; name: string }; briefing: string; briefingEmpty: boolean; summary: LearnerSummary };
type Start = { question: PublicQuestionData; token: string; slots: { A: SlotView; B: SlotView } };
type Draft = { attemptId: string; answer: string; reasoning: string; working: WorkingDraft; showWorking: boolean };

function defaults(q: PublicQuestionData): { A: Draft; B: Draft } {
  const L = lcm(q.b, q.d), x = (q.a * L) / q.b, y = (q.c * L) / q.d;
  const sum = `${x + y}/${L}`;
  const id = () => crypto.randomUUID();
  return {
    A: { attemptId: id(), answer: sum, reasoning: `I converted both fractions to ${L}ths and added ${x}/${L} and ${y}/${L}.`, working: emptyWorking, showWorking: false },
    B: { attemptId: id(), answer: sum, reasoning: "I guessed.", working: emptyWorking, showWorking: false },
  };
}

export default function ComparePage() {
  const gate = useRequireRole("teacher");
  const { lang } = useApp();
  const [start, setStart] = useState<Start | null>(null);
  const [drafts, setDrafts] = useState<{ A: Draft; B: Draft } | null>(null);
  const [results, setResults] = useState<{ A?: AttemptData; B?: AttemptData }>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [ops, setOps] = useState({ a: "1", b: "2", c: "1", d: "3" });

  const fetchStart = useCallback(
    (operands?: { a: number; b: number; c: number; d: number }) =>
      api<Start>("/api/compare", { method: "POST", json: { action: "start", operands, lang: "en" } }).then(
        (s) => { setStart(s); setDrafts(defaults(s.question)); setResults({}); setBusy(null); },
        (e: ApiError) => { setError(e); setBusy(null); },
      ),
    [],
  );
  const load = (operands?: { a: number; b: number; c: number; d: number }) => {
    setBusy("start");
    setError(null);
    return fetchStart(operands);
  };
  useEffect(() => {
    if (gate.ok && !start && !error) void fetchStart();
  }, [gate.ok, start, error, fetchStart]);

  async function submit(slot: "A" | "B") {
    if (!start || !drafts) return;
    const d = drafts[slot];
    setBusy(slot);
    setError(null);
    try {
      const r = await api<{ result: AttemptData }>("/api/compare", { method: "POST", json: { action: "attempt", slot, token: start.token, attemptId: d.attemptId, answer: d.answer, reasoning: d.reasoning, working: toWorking(d.working), lang } });
      setResults((p) => ({ ...p, [slot]: r.result }));
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(null);
    }
  }

  async function reset() {
    setBusy("reset");
    try {
      await api("/api/compare", { method: "POST", json: { action: "reset" } });
      await load();
    } catch (e) {
      setError(e as ApiError);
      setBusy(null);
    }
  }

  if (!gate.ok || (!start && !error)) return <PageSkeleton />;
  if (!start || !drafts) return error ? <ErrorState error={error} onRetry={() => load()} /> : <PageSkeleton />;
  const q = start.question;
  const set = (slot: "A" | "B", patch: Partial<Draft>) => setDrafts((p) => p && { ...p, [slot]: { ...p[slot], ...patch } });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Same Answer, Different Thinking</h1>
          <p className="mt-1 max-w-2xl text-[14px] text-muted">Two synthetic students with separate Geniffy spaces answer the same question. Everything below comes from their real submissions and memory reads. Edit any answer or reasoning.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {(["a", "b", "c", "d"] as const).map((k) => (
            <div key={k} className="w-14"><Label htmlFor={`op-${k}`} className="text-[11px] text-muted">{k}</Label><Input id={`op-${k}`} value={ops[k]} inputMode="numeric" onChange={(e) => setOps({ ...ops, [k]: e.target.value })} className="h-9 text-center" /></div>
          ))}
          <Button variant="secondary" size="sm" disabled={!!busy} onClick={() => load({ a: +ops.a, b: +ops.b, c: +ops.c, d: +ops.d })}><Shuffle /> New question</Button>
          <Button variant="ghost" size="sm" disabled={!!busy} onClick={reset}><RotateCcw /> Reset both</Button>
        </div>
      </div>
      {error && <ErrorState error={error} />}

      <Card className="flex justify-center p-6"><Sum a={q.a} b={q.b} c={q.c} d={q.d} size="xl" lang={lang} /></Card>

      <div className="grid gap-4 md:grid-cols-2">
        {(["A", "B"] as const).map((slot) => {
          const s = start.slots[slot], d = drafts[slot], r = results[slot];
          return (
            <Card key={slot}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between"><CardTitle>Student {slot}: {s.student.name}</CardTitle><Badge tone="neutral">space student_{s.student.id}</Badge></div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-[110px_1fr] gap-3">
                  <div className="space-y-1"><Label htmlFor={`ans-${slot}`}>Answer</Label><Input id={`ans-${slot}`} value={d.answer} onChange={(e) => set(slot, { answer: e.target.value })} disabled={!!r} className="tabular" /></div>
                  <div className="space-y-1"><Label htmlFor={`rs-${slot}`}>Reasoning</Label><Textarea id={`rs-${slot}`} value={d.reasoning} onChange={(e) => set(slot, { reasoning: e.target.value })} disabled={!!r} className="min-h-[60px]" /></div>
                </div>
                <button type="button" className="text-[12px] font-medium text-accent" onClick={() => set(slot, { showWorking: !d.showWorking })}>{d.showWorking ? "Hide working" : "Add structured working"}</button>
                {d.showWorking && <WorkingFields value={d.working} onChange={(w) => set(slot, { working: w })} a={q.a} b={q.b} c={q.c} d={q.d} disabled={!!r} />}
                {!r ? (
                  <Button onClick={() => submit(slot)} disabled={!!busy || !d.answer.trim()}>{busy === slot ? "Checking…" : `Submit as ${s.student.name.split(" ")[0]}`}</Button>
                ) : (
                  <Button variant="secondary" size="sm" onClick={() => { set(slot, { attemptId: crypto.randomUUID() }); setResults((p) => ({ ...p, [slot]: undefined })); }}>Edit and resubmit as a new attempt</Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader><CardTitle>Side by side</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <thead className="text-[12px] text-muted"><tr><th className="w-44 py-2 font-medium"></th><th className="py-2 font-medium">Student A · {start.slots.A.student.name}</th><th className="py-2 font-medium">Student B · {start.slots.B.student.name}</th></tr></thead>
            <tbody className="divide-y divide-line align-top">
              <Row label="Previous memory" render={(slot) => {
                const s = start.slots[slot];
                const open = s.summary.misconceptions.filter((m) => m.status !== "MASTERED");
                return s.briefingEmpty ? <span className="text-muted">Nothing retrieved: new learner</span> : (
                  <div className="space-y-1">{open.length ? open.map((m) => <div key={m.id} className="flex items-center gap-2">{m.name.en} <StatusBadge status={m.status} /></div>) : <span className="text-muted">History retrieved; no open mistakes</span>}<p className="text-[11px] text-muted">{s.summary.totals.attempts} earlier attempts</p></div>
                );
              }} />
              <Row label="Submitted answer" render={(slot) => results[slot] ? <AnswerText value={results[slot]!.diagnosis.answer} /> : <span className="text-muted">Not submitted</span>} />
              <Row label="Mathematical correctness" render={(slot) => { const r = results[slot]; return r ? <Badge tone={r.diagnosis.result === "correct" ? "success" : r.diagnosis.result === "correct_unsimplified" ? "warning" : "error"}>{r.diagnosis.result.replace("_", " ")}</Badge> : "—"; }} />
              <Row label="Reasoning evidence" render={(slot) => { const r = results[slot]; return r ? <ul className="list-disc space-y-0.5 pl-4">{[...r.understanding.checks, ...(r.diagnosis.confirmed ? [`Confirmed: ${MISCONCEPTIONS[r.diagnosis.confirmed].name.en}`] : [])].map((c, i) => <li key={i}>{c}</li>)}</ul> : "—"; }} />
              <Row label="Understanding" render={(slot) => { const r = results[slot]; return r ? <Badge tone={r.understanding.status === "verified" ? "success" : r.understanding.status === "unverified" ? "warning" : "neutral"}>{r.understanding.status.replace("_", " ")}{r.understanding.method ? ` (${r.understanding.method})` : ""}</Badge> : "—"; }} />
              <Row label="Memory now" render={(slot) => { const r = results[slot]; const writes = r ? r.memoryLog.filter((e) => e.call.startsWith("memories")).length : 0; return r ? <div className="space-y-1">{r.summary.misconceptions.length ? r.summary.misconceptions.map((m) => <div key={m.id} className="flex items-center gap-2">{m.name.en} <StatusBadge status={m.status} /></div>) : <span className="text-muted">No misconception recorded</span>}<p className="text-[11px] text-muted">{writes} memory {writes === 1 ? "write" : "writes"}</p></div> : "—"; }} />
              <Row label="Next recommended question" render={(slot) => {
                const n = results[slot]?.next;
                return n ? <div className="space-y-1"><Sum a={n.question.a} b={n.question.b} c={n.question.c} d={n.question.d} size="sm" /> <Badge tone={n.mode === "verification" ? "warning" : n.mode === "targeted" ? "accent" : "neutral"}>{n.mode}</Badge><p className="text-muted">{n.why[lang]}</p></div> : results[slot]?.diagnosis.clarificationRequired ? <span className="text-muted">Waiting for working before choosing</span> : "—";
              }} />
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, render }: { label: string; render: (slot: "A" | "B") => React.ReactNode }) {
  return <tr><th scope="row" className="py-3 pr-4 font-medium text-muted">{label}</th><td className="py-3 pr-4">{render("A")}</td><td className="py-3">{render("B")}</td></tr>;
}
