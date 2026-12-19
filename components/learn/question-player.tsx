"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Brain, CheckCircle2, ChevronDown, Database, HelpCircle, Info, Palette, RotateCcw, Sparkles, XCircle } from "lucide-react";
import { api, type ApiError } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { ErrorState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { MISCONCEPTIONS } from "@/lib/engine/misconceptions";
import type { ConceptId, MisconceptionStatus } from "@/lib/engine/types";
import { num, type MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { answerQuestion, ConceptQuestion, nextQuestion } from "@/lib/services/studio";
import { Exhibit } from "./exhibit";

type Next = Awaited<ReturnType<typeof nextQuestion>>;
type Answered = Awaited<ReturnType<typeof answerQuestion>>;
type Full = Extract<Answered, { deferred: false; duplicate: false }>;

export type PlayerProps = {
  concept: ConceptId;
  mode: "learn" | "practice" | "exam";
  stage?: 1 | 2 | 3;
  visual?: boolean;
  /** called once per recorded attempt */
  onRecorded?: (info: { attemptId: string; result?: Full }) => void;
  /** exam runner: hide "next" (the parent decides) */
  controlledNext?: boolean;
  reloadKey?: number;
  /** overrides the stage badge text */
  badge?: { en: string; bn: string };
  /** play a problem from the student's own uploaded material instead of a generated one */
  source?: { materialId: string; index: number };
};

const STAGE_LABEL: Record<number, { en: string; bn: string }> = {
  1: { en: "Stage 1 · your interest", bn: "ধাপ ১ · তোমার আগ্রহ" },
  2: { en: "Stage 2 · a different context", bn: "ধাপ ২ · অন্য প্রসঙ্গ" },
  3: { en: "Stage 3 · exam format", bn: "ধাপ ৩ · পরীক্ষার ধাঁচ" },
};

export function QuestionPlayer({ concept, mode, stage, visual, onRecorded, controlledNext, reloadKey = 0, badge, source }: PlayerProps) {
  const { t, lang } = useApp();
  const reduce = useReducedMotion();
  const [data, setData] = useState<Next | null>(null);
  const [q, setQ] = useState<ConceptQuestion | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [answer, setAnswer] = useState("");
  const [seq, setSeq] = useState<string[]>([]);
  const [reasoning, setReasoning] = useState("");
  const [working, setWorking] = useState<Record<string, string>>({});
  const [showWorking, setShowWorking] = useState(false);
  const [attemptId, setAttemptId] = useState("");
  const [result, setResult] = useState<Full | null>(null);
  const [recorded, setRecorded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [showWhy, setShowWhy] = useState(false);
  const started = useRef(0);
  const langRef = useRef(lang);
  useEffect(() => { langRef.current = lang; }, [lang]);

  const srcId = source?.materialId, srcIdx = source?.index;
  const fetchNext = useCallback(
    () =>
      (srcId !== undefined && srcIdx !== undefined
        ? api<Next>("/api/material/question", { method: "POST", json: { id: srcId, index: srcIdx, lang: langRef.current } })
        : api<Next>("/api/questions/next", { method: "POST", json: { concept, mode, stage, presentation: visual ? "visual" : undefined, lang: langRef.current } })
      ).then(
        (d) => {
          setData(d); setQ(d.question); setAnswer(""); setSeq([]); setReasoning(""); setWorking({}); setResult(null); setRecorded(false);
          setShowWorking(!!d.plan.requireIndependent || d.plan.mode === "verification"); setShowWhy(false); setAttemptId(crypto.randomUUID());
          started.current = performance.now(); setBusy(null);
        },
        (e: ApiError) => { setError(e); setBusy(null); },
      ),
    [concept, mode, stage, visual, srcId, srcIdx],
  );
  useEffect(() => { void fetchNext(); }, [fetchNext, reloadKey]);

  async function changeTheme(theme: string) {
    if (!q || busy) return;
    setBusy("theme");
    try {
      setQ(await api<ConceptQuestion>("/api/questions/retheme", { method: "POST", json: { token: q.token, theme, lang } }));
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(null);
    }
  }

  async function submit() {
    if (!q || busy) return;
    const ans = q.answerKind === "sequence" ? (seq.length ? seq.join(",") : answer) : answer;
    setBusy("submit");
    setError(null);
    try {
      const r = await api<Answered>("/api/questions/answer", {
        method: "POST",
        json: { token: q.token, attemptId, answer: ans, reasoning, working: Object.fromEntries(Object.entries(working).filter(([, v]) => v.trim() !== "")), lang, ms: Math.round(performance.now() - started.current), deferFeedback: mode === "exam" },
      });
      setRecorded(true);
      if (!r.deferred && !r.duplicate) {
        setResult(r);
        if (r.diagnosis.clarificationRequired) setShowWorking(true);
      }
      onRecorded?.({ attemptId, result: !r.deferred && !r.duplicate ? r : undefined });
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(null);
    }
  }

  if (error && !q) return <ErrorState error={error} onRetry={() => { setError(null); setBusy("load"); void fetchNext(); }} />;
  if (!q || !data) return <Card className="p-6"><Skeleton className="h-6 w-48" /><Skeleton className="mt-4 h-28" /><Skeleton className="mt-4 h-10" /></Card>;

  const locked = mode === "exam" ? recorded : !!result && !result.diagnosis.clarificationRequired;
  const canTheme = mode !== "exam" && stage !== 3 && !visual;
  const items = q.items ?? [];

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="hero-soft border-b border-line px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{q.conceptName[lang]}</Badge>
            {badge ? <Badge tone="warning">{badge[lang]}</Badge> : stage ? <Badge tone="warning">{STAGE_LABEL[stage][lang]}</Badge> : <Badge tone="neutral">{mode === "exam" ? t("examMode") : mode === "learn" ? t("learnMode") : t("practiceMode")}</Badge>}
            {data.plan.target && mode !== "exam" && <Badge tone="error">{t("aimedAt")}: {MISCONCEPTIONS[data.plan.target].name[lang]}</Badge>}
            {data.plan.requireIndependent && <Badge tone="warning">{t("independentCheck")}</Badge>}
            <span className="ml-auto text-[12px] text-muted">{q.interestTheme === "exam" ? t("examFormat") : `${t("themeLabel")}: ${q.availableThemes.find((x) => x.id === q.interestTheme)?.name[lang]}`}</span>
          </div>
          {canTheme && (
            <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1" role="group" aria-label={t("changeTheme")}>
              <span className="flex shrink-0 items-center gap-1 text-[12px] font-medium text-muted"><Palette className="size-3.5" /> {t("changeTheme")}</span>
              {q.availableThemes.map((th) => (
                <button key={th.id} onClick={() => changeTheme(th.id)} disabled={!!busy} aria-pressed={q.interestTheme === th.id}
                  className={cn("shrink-0 rounded-full border px-3 py-1 text-[12px] transition", q.interestTheme === th.id ? "border-accent bg-accent text-white" : "border-line bg-white hover:border-accent/50")}>
                  {th.name[lang]}
                </button>
              ))}
            </div>
          )}
        </div>
        <CardContent className="space-y-4 p-5">
          <AnimatePresence mode="wait">
            <motion.div key={q.interestTheme + q.questionId} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -6 }} transition={{ duration: 0.22 }} className="space-y-4">
              <p className="text-[17px] leading-relaxed">{q.contextualProblem.prompt}</p>
              <Exhibit exhibit={q.contextualProblem.exhibit} lang={lang} visual={visual} />
            </motion.div>
          </AnimatePresence>
          {q.themeFallback && <p className="text-[12px] text-muted">{t("themeFallback")}: {q.themeFallback}</p>}
          {q.interestTheme !== "exam" && (
            <details className="text-[12px] text-muted">
              <summary className="cursor-pointer">{t("canonicalProblem")}</summary>
              <p className="mt-1">{q.canonicalProblem}</p>
            </details>
          )}
          {data.plan.why && mode !== "exam" && (
            <div>
              <Button variant="subtle" size="sm" onClick={() => setShowWhy((v) => !v)} aria-expanded={showWhy}><Info /> {t("whyPractising")}</Button>
              {showWhy && <p className="mt-2 rounded-xl bg-accent-soft/60 p-3 text-[13px] leading-relaxed">{data.plan.why[lang]}</p>}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="grid gap-4 md:grid-cols-[minmax(180px,240px)_1fr]">
            <div className="space-y-1.5">
              <Label htmlFor={`ans-${q.questionId}`}>{t("yourAnswer")}</Label>
              {q.answerKind === "sequence" ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("pickOrder")}>
                    {items.map((it) => (
                      <Button key={it} size="sm" variant={seq.includes(it) ? "subtle" : "secondary"} disabled={locked || seq.includes(it)} onClick={() => setSeq((s) => [...s, it])}>{it}</Button>
                    ))}
                    <Button size="sm" variant="ghost" onClick={() => setSeq([])} disabled={locked} aria-label={t("clear")}><RotateCcw /></Button>
                  </div>
                  <Input id={`ans-${q.questionId}`} value={seq.length ? seq.join(", ") : answer} onChange={(e) => { setSeq([]); setAnswer(e.target.value); }} placeholder="C, B, A" disabled={locked} className="tabular" />
                </div>
              ) : (
                <Input id={`ans-${q.questionId}`} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder={q.answerKind === "fraction" ? t("answerPlaceholder") : "0"} disabled={locked} className="tabular h-12 text-[19px]" autoComplete="off" />
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`rs-${q.questionId}`}>{t("howDidYouSolve")}</Label>
              <Textarea id={`rs-${q.questionId}`} value={reasoning} onChange={(e) => setReasoning(e.target.value)} disabled={locked} placeholder={t("reasoningGeneric")} />
            </div>
          </div>
          {q.workingFields.length > 0 && (
            <div>
              <button type="button" className="flex items-center gap-1.5 text-[13px] font-medium text-accent" onClick={() => setShowWorking((v) => !v)} aria-expanded={showWorking}>
                <ChevronDown className={showWorking ? "size-4 rotate-180" : "size-4"} /> {t("showWorking")}
              </button>
              {showWorking && (
                <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                  {q.workingFields.map((f) => (
                    <div key={f.key} className="space-y-1">
                      <Label htmlFor={`w-${q.questionId}-${f.key}`}>{f.label[lang]}</Label>
                      <Input id={`w-${q.questionId}-${f.key}`} value={working[f.key] ?? ""} onChange={(e) => setWorking({ ...working, [f.key]: e.target.value })} disabled={locked} className="tabular" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {error && <ErrorState error={error} />}
          <div className="flex flex-wrap gap-2">
            {!locked && <Button size="lg" onClick={submit} disabled={!!busy || !(answer.trim() || seq.length)}>{busy === "submit" ? t("checking") : result?.diagnosis.clarificationRequired ? t("clarifySubmit") : t("submit")}</Button>}
            {locked && mode !== "exam" && !controlledNext && <Button size="lg" onClick={() => { setBusy("load"); void fetchNext(); }}>{t("nextQuestion")}</Button>}
            {mode === "exam" && recorded && <p className="self-center text-[13px] text-muted">{t("recordedForExam")}</p>}
          </div>
        </CardContent>
      </Card>

      {result && <ResultCard r={result} />}
      {result && (
        <Card>
          <details className="group p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between text-[14px] font-medium">
              <span className="flex items-center gap-2"><Database className="size-4 text-accent" /> {t("memoryActivity")}</span>
              <ChevronDown className="size-4 transition group-open:rotate-180" />
            </summary>
            <ul className="mt-3 space-y-1.5">
              {[...data.memoryLog, ...result.memoryLog].map((e, i) => (
                <li key={i} className="flex gap-2 text-[12px]"><code className="shrink-0 rounded-md bg-accent-soft px-1.5 py-0.5 font-mono text-[11px] text-accent">{e.call}</code><span className="text-muted">{e.detail}</span></li>
              ))}
            </ul>
          </details>
        </Card>
      )}
      {!result && data.intro && mode !== "exam" && !(data.plan.why && data.intro.text === data.plan.why[lang]) && (
        <p className="flex items-start gap-2 text-[13px] text-muted"><Brain className="mt-0.5 size-4 shrink-0 text-accent" /> {data.intro.text}</p>
      )}
    </div>
  );
}

function ResultCard({ r }: { r: Full }) {
  const { t, lang } = useApp();
  const d = r.diagnosis;
  const kind = d.result === "correct" ? (r.understanding.status === "verified" ? "verified" : "unverified") : d.clarificationRequired ? "clarify" : d.result === "invalid" ? "invalid" : "incorrect";
  const look = {
    verified: { Icon: CheckCircle2, cls: "border-success/30 bg-success-soft", icon: "text-success", title: t("understandingVerified") },
    unverified: { Icon: AlertCircle, cls: "border-warning/30 bg-warning-soft", icon: "text-warning", title: t("understandingUnverified") },
    incorrect: { Icon: XCircle, cls: "border-error/25 bg-error-soft", icon: "text-error", title: t("incorrect") },
    clarify: { Icon: HelpCircle, cls: "border-accent/25 bg-accent-soft", icon: "text-accent", title: t("clarifyTitle") },
    invalid: { Icon: AlertCircle, cls: "border-line bg-white", icon: "text-muted", title: t("invalid") },
  }[kind];
  return (
    <section className={cn("rounded-2xl border p-5", look.cls)} aria-live="polite">
      <div className="flex flex-wrap items-center gap-2">
        <look.Icon className={cn("size-5", look.icon)} />
        <h3 className="text-[16px] font-semibold">{look.title}</h3>
        {d.correct && <span className="ml-auto text-[13px] text-muted">{t("correctAnswer")}: <b className="tabular text-ink">{num(lang, d.correct)}</b></span>}
      </div>
      <p className="mt-3 text-[15px] leading-relaxed">{r.feedback.text}</p>
      <p className="mt-1 flex items-center gap-1 text-[11px] text-muted">{r.feedback.source === "gemini" && <Sparkles className="size-3" />}{r.feedback.source === "gemini" ? t("feedbackAi") : t("feedbackDeterministic")}</p>
      {(d.confirmed || d.candidates.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-muted">{d.confirmed ? t("confirmed") : t("candidates")}:</span>
          {(d.confirmed ? [d.confirmed] : d.candidates).map((k) => <Badge key={k} tone={d.confirmed ? "error" : "warning"}>{k} · {MISCONCEPTIONS[k].name[lang]}</Badge>)}
        </div>
      )}
      {d.clarification && <p className="mt-3 rounded-xl bg-white/70 p-3 text-[14px]">{d.clarification[lang]}</p>}
      {r.solution && (
        <details className="mt-3 text-[13px]">
          <summary className="cursor-pointer text-muted">{t("solutionSteps")}</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">{r.solution.steps.map((s, i) => <li key={i}>{s[lang]}</li>)}</ol>
        </details>
      )}
      <details className="mt-2 text-[13px]">
        <summary className="cursor-pointer text-muted">{t("evidence")}</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">{[...d.evidence, ...r.understanding.checks].map((e, i) => <li key={i}>{e}</li>)}</ul>
      </details>
      {r.transitions.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {r.transitions.map((x) => (
            <li key={x.id + x.to} className="flex items-center justify-between rounded-xl bg-white/70 px-3 py-2 text-[13px]">
              <span>{MISCONCEPTIONS[x.id].name[lang]}</span>
              <span className="text-muted">{x.from ? t(`status${x.from}` as MessageKey) : "—"} → <b className="text-ink">{t(`status${x.to as MisconceptionStatus}` as MessageKey)}</b></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
