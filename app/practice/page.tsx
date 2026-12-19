"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Brain, ChevronDown, Database, Info } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { api, type ApiError } from "@/components/shared/api";
import { Sum } from "@/components/shared/math";
import { useApp } from "@/components/shared/providers";
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { Progression, StatusBadge } from "@/components/shared/status";
import { FractionExplainer } from "@/components/practice/fraction-explainer";
import { ResultPanel } from "@/components/practice/result-panel";
import { emptyWorking, toWorking, WorkingFields, type WorkingDraft } from "@/components/practice/working-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { MISCONCEPTIONS } from "@/lib/engine/misconceptions";
import { num } from "@/lib/i18n";
import type { AttemptData, LearnerSummary, PracticeStartData, SelectionData } from "@/lib/validation";

const newId = () => crypto.randomUUID();

export default function PracticePage() {
  const gate = useRequireRole("student");
  const { t, lang, langReady } = useApp();
  const [start, setStart] = useState<PracticeStartData | null>(null);
  const [sel, setSel] = useState<SelectionData | null>(null);
  const [summary, setSummary] = useState<LearnerSummary | null>(null);
  const [log, setLog] = useState<PracticeStartData["memoryLog"]>([]);
  const [attemptId, setAttemptId] = useState(""); // set when a question arrives (never at render)
  const [answer, setAnswer] = useState("");
  const [reasoning, setReasoning] = useState("");
  const [working, setWorking] = useState<WorkingDraft>(emptyWorking);
  const [showWorking, setShowWorking] = useState(false);
  const [result, setResult] = useState<AttemptData | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [submitError, setSubmitError] = useState<ApiError | null>(null);
  const [showWhy, setShowWhy] = useState(false);
  const [count, setCount] = useState(1);
  const topRef = useRef<HTMLDivElement>(null);

  const resetForm = (s: SelectionData) => {
    setSel(s);
    setAttemptId(newId());
    setAnswer("");
    setReasoning("");
    setWorking(emptyWorking);
    setShowWorking(s.requireWorking);
    setResult(null);
    setSubmitError(null);
    setShowWhy(false);
  };

  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);
  const fetchStart = useCallback(
    () =>
      api<PracticeStartData>("/api/practice", { method: "POST", json: { lang: langRef.current } }).then(
        (s) => {
          setStart(s);
          setSummary(s.summary);
          setLog(s.memoryLog);
          resetForm(s.selection);
        },
        (e: ApiError) => setLoadError(e),
      ),
    [],
  );
  const begin = () => {
    setLoadError(null);
    void fetchStart();
  };
  useEffect(() => {
    if (gate.ok && langReady && !start && !loadError) void fetchStart();
  }, [gate.ok, langReady, start, loadError, fetchStart]);

  async function submit(clarifying = false) {
    if (!sel || busy) return;
    setBusy(true);
    setSubmitError(null);
    try {
      // The same attemptId is reused on retry and for clarification, so nothing is ever counted twice.
      const r = await api<AttemptData>("/api/attempts", { method: "POST", json: { token: sel.token, attemptId, answer, reasoning, working: toWorking(working), lang } });
      setResult(r);
      setSummary(r.summary);
      setLog(r.memoryLog);
      if (r.diagnosis.clarificationRequired) setShowWorking(true);
      void clarifying;
    } catch (e) {
      setSubmitError(e as ApiError);
    } finally {
      setBusy(false);
    }
  }

  function next() {
    if (result?.next) {
      resetForm(result.next);
      setCount((c) => c + 1);
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      setStart(null); // a fresh session start: briefing + new selection
      setCount((c) => c + 1);
    }
  }

  if (!gate.ok || (!start && !loadError)) return <PageSkeleton />;
  if (loadError) return <ErrorState error={loadError} onRetry={begin} />;
  if (!sel || !summary || !start) return <PageSkeleton />;

  const q = sel.question;
  const target = sel.target ? summary.misconceptions.find((m) => m.id === sel.target) : null;
  const locked = !!result && !result.diagnosis.clarificationRequired;
  const modeLabel = { diagnostic: t("diagnostic"), targeted: t("aimedAt"), verification: t("verificationQuestion"), review: t("review"), advance: t("advance") }[sel.mode];

  return (
    <div ref={topRef} className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] text-muted">{t("practice")} · {t("question")} {num(lang, count)}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{q.concept[lang]}</h1>
        </div>
        <Badge tone={sel.mode === "targeted" ? "accent" : sel.mode === "verification" ? "warning" : "neutral"}>
          {modeLabel}{sel.target ? `: ${MISCONCEPTIONS[sel.target].name[lang]}` : ""}
        </Badge>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        {/* Left: the question and the visual working area */}
        <Card>
          <CardContent className="p-6">
            <div className="flex min-h-[150px] items-center justify-center py-4" aria-label={`${q.a}/${q.b} + ${q.c}/${q.d}`}>
              <Sum a={q.a} b={q.b} c={q.c} d={q.d} lang={lang} size="xl" answer={<span className="tabular flex h-[1.6em] min-w-[1.6em] items-center justify-center rounded-xl border-2 border-dashed border-line px-2 text-[34px] text-muted">?</span>} />
            </div>
            {q.requireSimplest && <p className="text-center text-[13px] text-warning">{lang === "bn" ? "উত্তর সরলতম আকারে লেখো।" : "Give the answer in simplest form."}</p>}
            <div className="mt-6 border-t border-line pt-5">
              <FractionExplainer key={q.id + String(locked)} a={q.a} b={q.b} c={q.c} d={q.d} unlocked={locked} />
            </div>
          </CardContent>
        </Card>

        {/* Right: personalised revision and mastery */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>{t("revision")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {target ? (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[14px] font-medium">{target.name[lang]}</p>
                    <StatusBadge status={target.status} />
                  </div>
                  <div className="mt-3"><Progression m={target} /></div>
                </div>
              ) : (
                <p className="text-[14px] text-muted">{summary.misconceptions.length ? t("noMistakes") : start.briefingEmpty ? t("nothingKnown") : t("noMistakes")}</p>
              )}
              <div>
                <Button variant="subtle" size="sm" onClick={() => setShowWhy((v) => !v)} aria-expanded={showWhy}><Info /> {t("whyThisQuestion")}</Button>
                {showWhy && <p className="mt-2 rounded-xl bg-accent-soft/60 p-3 text-[13px] leading-relaxed">{sel.why[lang]}</p>}
              </div>
              {summary.misconceptions.filter((m) => m.id !== sel.target && m.status !== "MASTERED").length > 0 && (
                <div>
                  <p className="mb-1.5 text-[12px] font-medium text-muted">Also open</p>
                  <ul className="space-y-1.5">
                    {summary.misconceptions.filter((m) => m.id !== sel.target && m.status !== "MASTERED").map((m) => (
                      <li key={m.id} className="flex items-center justify-between text-[13px]"><span>{m.name[lang]}</span><StatusBadge status={m.status} /></li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <details className="group p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between text-[14px] font-medium">
                <span className="flex items-center gap-2"><Brain className="size-4 text-accent" /> {t("recalledBefore")}</span>
                <ChevronDown className="size-4 transition group-open:rotate-180" />
              </summary>
              <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap font-sans text-[12px] leading-relaxed text-muted">{start.briefing}</pre>
            </details>
          </Card>

          <Card>
            <details className="group p-5" open>
              <summary className="flex cursor-pointer list-none items-center justify-between text-[14px] font-medium">
                <span className="flex items-center gap-2"><Database className="size-4 text-accent" /> {t("memoryActivity")}</span>
                <ChevronDown className="size-4 transition group-open:rotate-180" />
              </summary>
              <ul className="mt-3 space-y-1.5">
                {log.map((e, i) => (
                  <li key={i} className="flex gap-2 text-[12px]">
                    <code className="shrink-0 rounded-md bg-accent-soft px-1.5 py-0.5 font-mono text-[11px] text-accent">{e.call}</code>
                    <span className="text-muted">{e.detail}</span>
                  </li>
                ))}
              </ul>
            </details>
          </Card>
        </div>
      </div>

      {/* Bottom: reasoning and submission */}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="grid gap-4 md:grid-cols-[200px_1fr]">
            <div className="space-y-1.5">
              <Label htmlFor="answer">{t("yourAnswer")}</Label>
              <Input id="answer" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder={t("answerPlaceholder")} disabled={locked || busy}
                className="tabular h-12 text-[20px]" autoComplete="off" onKeyDown={(e) => e.key === "Enter" && !locked && void submit()} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reasoning">{t("howDidYouSolve")}</Label>
              <Textarea id="reasoning" value={reasoning} onChange={(e) => setReasoning(e.target.value)} placeholder={t("reasoningPlaceholder")} disabled={locked || busy} />
            </div>
          </div>
          <div>
            <button type="button" className="flex items-center gap-1.5 text-[13px] font-medium text-accent" onClick={() => setShowWorking((v) => !v)} aria-expanded={showWorking}>
              <ChevronDown className={showWorking ? "size-4 rotate-180" : "size-4"} /> {sel.requireWorking || result?.diagnosis.clarificationRequired ? t("workingRequired") : t("showWorking")}
            </button>
            {showWorking && <div className="mt-3"><WorkingFields value={working} onChange={setWorking} a={q.a} b={q.b} c={q.c} d={q.d} disabled={locked || busy} /></div>}
          </div>
          {submitError && <ErrorState error={submitError} onRetry={() => void submit()} />}
          <div className="flex flex-wrap gap-2">
            {!locked && (
              <Button size="lg" onClick={() => void submit(!!result?.diagnosis.clarificationRequired)} disabled={busy || !answer.trim()}>
                {busy ? t("checking") : result?.diagnosis.clarificationRequired ? t("clarifySubmit") : t("submit")}
              </Button>
            )}
            {locked && <Button size="lg" onClick={next}>{t("nextQuestion")}</Button>}
            {result?.diagnosis.clarificationRequired && <Button size="lg" variant="secondary" onClick={() => { setStart(null); setCount((c) => c + 1); }}>{t("skip")}</Button>}
          </div>
        </CardContent>
      </Card>

      {result && <ResultPanel r={result} />}
    </div>
  );
}
