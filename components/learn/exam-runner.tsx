"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { api, type ApiError } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { ErrorState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ConceptId } from "@/lib/engine/types";
import { num } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { examSummary } from "@/lib/services/studio";
import { QuestionPlayer } from "./question-player";

type Summary = Awaited<ReturnType<typeof examSummary>>;

export function ExamRunner({ concept, questions, minutes, onExit }: { concept: ConceptId; questions: number; minutes: number; onExit: () => void }) {
  const { lang } = useApp();
  const [index, setIndex] = useState(0);
  const [ids, setIds] = useState<string[]>([]);
  const [answered, setAnswered] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const session = useRef<{ id: string; start: number } | null>(null);
  const finishing = useRef(false);

  useEffect(() => {
    session.current = { id: crypto.randomUUID(), start: performance.now() };
    const t = setInterval(() => setElapsed(Math.floor((performance.now() - session.current!.start) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  async function finish(all: string[]) {
    if (finishing.current || !all.length) return;
    finishing.current = true;
    setBusy(true);
    try {
      setSummary(await api<Summary>("/api/exam/summary", { method: "POST", json: { sessionId: session.current!.id, concept, attemptIds: all, ms: Math.round(performance.now() - session.current!.start), lang } }));
    } catch (e) {
      setError(e as ApiError);
      finishing.current = false;
    } finally {
      setBusy(false);
    }
  }

  const left = minutes * 60 - elapsed;
  useEffect(() => {
    if (left <= 0 && !summary && ids.length) void finish(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fires once, when the timer reaches zero
  }, [left <= 0]);

  if (summary) return <ExamReport s={summary} onExit={onExit} />;
  const mm = Math.max(0, Math.floor(left / 60)), ss = Math.max(0, left % 60);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-2xl border border-line bg-white px-4 py-3">
        <span className="text-[14px] font-medium">{lang === "en" ? "Question" : "প্রশ্ন"} {num(lang, index + 1)} / {num(lang, questions)}</span>
        <span className={cn("tabular flex items-center gap-1.5 text-[14px]", left < 60 ? "text-error" : "text-muted")}><Clock className="size-4" /> {num(lang, `${mm}:${String(ss).padStart(2, "0")}`)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-accent/10"><div className="h-full bg-accent transition-all" style={{ width: `${(ids.length / questions) * 100}%` }} /></div>
      <QuestionPlayer concept={concept} mode="exam" controlledNext reloadKey={index}
        onRecorded={({ attemptId }) => { setIds((x) => (x.includes(attemptId) ? x : [...x, attemptId])); setAnswered(true); }} />
      {error && <ErrorState error={error} />}
      <div className="flex justify-end gap-2">
        {ids.length > 0 && <Button variant="secondary" onClick={() => finish(ids)} disabled={busy}>{lang === "en" ? "Finish now" : "এখনই শেষ"}</Button>}
        {answered && index + 1 < questions && <Button onClick={() => { setIndex((i) => i + 1); setAnswered(false); }}>{lang === "en" ? "Next question" : "পরের প্রশ্ন"}</Button>}
        {answered && index + 1 >= questions && <Button onClick={() => finish(ids)} disabled={busy}>{busy ? "…" : lang === "en" ? "See results" : "ফল দেখো"}</Button>}
      </div>
    </div>
  );
}

export function ExamReport({ s, onExit }: { s: Summary; onExit: () => void }) {
  const { lang } = useApp();
  const mins = Math.floor(s.ms / 60000), secs = Math.round((s.ms % 60000) / 1000);
  return (
    <div className="space-y-4">
      <section className="hero rounded-[24px] p-6">
        <p className="text-[13px] text-muted">{s.concept.name[lang]} · {lang === "en" ? "exam report" : "পরীক্ষার ফল"}</p>
        <p className="mt-1 text-[34px] font-semibold tabular">{num(lang, s.correct)} / {num(lang, s.total)}</p>
        <p className="text-[14px] text-muted">{lang === "en" ? `correct · ${mins} min ${secs} s` : `ঠিক · ${num(lang, mins)} মিনিট ${num(lang, secs)} সেকেন্ড`}</p>
      </section>
      <Card>
        <CardHeader><CardTitle>{lang === "en" ? "Question by question" : "প্রশ্ন ধরে ধরে"}</CardTitle></CardHeader>
        <CardContent className="space-y-2.5">
          {s.items.map((it, i) => (
            <details key={it.attemptId} className="rounded-xl border border-line p-3">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 text-[14px]">
                {it.result === "correct" ? <CheckCircle2 className="size-4 text-success" /> : <XCircle className="size-4 text-error" />}
                <span className="font-medium">{num(lang, i + 1)}.</span>
                <span className="tabular">{lang === "en" ? "your answer" : "তোমার উত্তর"}: {it.answer || "—"}</span>
                <span className="text-muted">· {lang === "en" ? "correct" : "সঠিক"}: <b className="tabular text-ink">{it.correctAnswer}</b></span>
                {it.ms != null && <span className="ml-auto text-[12px] text-muted">{num(lang, Math.round(it.ms / 1000))} s</span>}
              </summary>
              <p className="mt-2 text-[13.5px]">{it.prompt}</p>
              {it.reasoningMistake && <p className="mt-2 text-[13px]"><Badge tone="error">{it.reasoningMistake[lang]}</Badge></p>}
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px] text-muted">{it.steps.map((x, j) => <li key={j}>{x[lang]}</li>)}</ol>
            </details>
          ))}
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{lang === "en" ? "Recurring mistakes" : "বারবার হওয়া ভুল"}</CardTitle></CardHeader>
          <CardContent>{s.recurring.length ? <ul className="space-y-1.5 text-[14px]">{s.recurring.map((r) => <li key={r.id}>{r.name[lang]} · {num(lang, r.occurrences)}×</li>)}</ul> : <p className="text-[13px] text-muted">{lang === "en" ? "None repeated in this exam." : "এই পরীক্ষায় কোনোটা বারবার হয়নি।"}</p>}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{lang === "en" ? "Revise next" : "এরপর যা দেখবে"}</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-[14px]">
            {s.revision.length ? s.revision.map((r) => <p key={r.id}>{r.name[lang]}</p>) : <p className="text-muted">{lang === "en" ? "Nothing open in this chapter." : "এই অধ্যায়ে কিছু বাকি নেই।"}</p>}
            <p className="rounded-xl bg-accent-soft/60 p-3 text-[13px]">{s.recommended.why[lang]}</p>
          </CardContent>
        </Card>
      </div>
      <p className="text-[12px] text-muted">{lang === "en" ? `Session saved to your memory as ${s.savedSession}.` : `সেশনটি তোমার মেমরিতে ${s.savedSession} নামে রাখা হয়েছে।`}</p>
      <Button onClick={onExit}>{lang === "en" ? "Back to Study Studio" : "স্টাডি স্টুডিওতে ফেরো"}</Button>
    </div>
  );
}
