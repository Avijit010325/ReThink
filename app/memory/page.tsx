"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Brain, FileText, History, Info, MessageSquareWarning, Trash2 } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { api, type ApiError, useApi } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { Progression, StatusBadge } from "@/components/shared/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { date, dateTime, num } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { LearnerSummary, MisconceptionView } from "@/lib/validation";

type Timeline = { at: number; kind: string; misconception: string | null; title: string; detail: string; attemptId: string | null }[];
type View = { context: string; summary: LearnerSummary; timeline: Timeline; pendingCorrections: string[]; memoryLog: { call: string; detail: string }[]; eventCount: number };
type History = { items: { id: number; text: string; status: string; saidAt: string | null; history: { id: number; text: string; status: string }[] }[]; learning: boolean };

const DOT: Record<string, string> = {
  mistake: "bg-error", reopened: "bg-error", candidate: "bg-warning", practice_unverified: "bg-warning", practice_verified: "bg-accent", correct: "bg-accent", mastered: "bg-success", dispute: "bg-muted",
};

export default function MemoryPage() {
  const gate = useRequireRole("student");
  const { t, lang } = useApp();
  const { data, error, loading, reload } = useApi<View>(gate.ok ? "/api/memory" : null);
  if (!gate.ok || (loading && !data)) return <PageSkeleton />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;
  const mis = data.summary.misconceptions;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("memoryTitle")}</h1>
        <p className="mt-1 text-[14px] text-muted">{t("memoryIntro")} · {num(lang, data.eventCount)} {lang === "bn" ? "টি সংরক্ষিত ঘটনা" : "stored learning events"}</p>
      </div>

      {mis.length === 0 ? (
        <EmptyState title={t("emptyHistory")} action={<Button asChild><Link href="/practice">{t("startPractice")}</Link></Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {mis.map((m) => <MisconceptionCard key={m.id} m={m} onChange={reload} />)}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader><CardTitle>{t("timeline")}</CardTitle></CardHeader>
          <CardContent>
            {data.timeline.length === 0 ? <p className="text-[13px] text-muted">{t("emptyHistory")}</p> : (
              <ol className="relative space-y-4 border-l border-line pl-5">
                {data.timeline.map((e, i) => (
                  <li key={i} className="relative">
                    <span className={cn("absolute -left-[25px] top-1.5 size-2.5 rounded-full ring-4 ring-white", DOT[e.kind] ?? "bg-muted")} />
                    <p className="text-[13px] font-medium">{e.title}</p>
                    <p className="tabular text-[13px] text-muted">{e.detail}</p>
                    <p className="text-[11px] text-muted">{dateTime(lang, e.at)}{e.attemptId ? <> · <OriginalAttempt id={e.attemptId} /></> : null}</p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Brain className="size-4 text-accent" /> {t("geniffyContext")}</CardTitle>
              <CardDescription>context()</CardDescription>
            </CardHeader>
            <CardContent><pre className="max-h-72 overflow-auto whitespace-pre-wrap font-sans text-[12px] leading-relaxed text-muted">{data.context}</pre></CardContent>
          </Card>
          <ForgetCard />
        </div>
      </div>
    </div>
  );
}

function MisconceptionCard({ m, onChange }: { m: MisconceptionView; onChange: () => void }) {
  const { t, lang } = useApp();
  const first = m.evidence.find((e) => e.confirmed === m.id);
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] text-muted">{m.id}</p>
            <CardTitle>{m.name[lang]}</CardTitle>
          </div>
          <StatusBadge status={m.status} />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
          <div><dt className="text-muted">{t("firstObserved")}</dt><dd>{date(lang, m.firstObserved)}</dd></div>
          <div><dt className="text-muted">{t("lastObserved")}</dt><dd>{date(lang, m.lastObserved)}</dd></div>
          <div><dt className="text-muted">{t("evidence")}</dt><dd className="tabular">{first ? `${num(lang, first.question)} = ${num(lang, first.answer)}` : "—"}{m.occurrences > 1 ? ` (+${num(lang, m.occurrences - 1)})` : ""}</dd></div>
          <div><dt className="text-muted">{t("verification")}</dt><dd>{num(lang, m.verificationsDone)} / {num(lang, m.verificationsRequired)} {t("verificationProgress")}</dd></div>
        </dl>
        <Progression m={m} />
        <div className="rounded-xl bg-bg p-3 text-[13px]">
          <p className="text-[12px] font-medium text-muted">{t("recommendedAction")}</p>
          <p className="mt-0.5">{m.status === "MASTERED" ? (lang === "bn" ? "কিছু লাগবে না। আবার ফিরলে অনুশীলনে আসবে।" : "Nothing needed. It comes back into practice only if the mistake recurs.") : m.intervention[lang]}</p>
        </div>
        {m.disputes > 0 && <Badge tone="neutral">{lang === "bn" ? "তুমি এই মূল্যায়ন নিয়ে প্রশ্ন তুলেছ" : "You questioned this assessment"}</Badge>}
        <div className="flex flex-wrap gap-2">
          {first && <OriginalAttempt id={first.attemptId} asButton />}
          <HistoryDialog id={m.id} />
          <ExplainDialog m={m} />
          <DisputeDialog m={m} onDone={onChange} />
        </div>
      </CardContent>
    </Card>
  );
}

function OriginalAttempt({ id, asButton }: { id: string; asButton?: boolean }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  const { data, error, loading, reload } = useApi<{ text: string | null }>(open ? `/api/memory/attempt?id=${encodeURIComponent(id)}` : null);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {asButton ? <Button variant="secondary" size="sm"><FileText /> {t("viewOriginal")}</Button> : <button className="text-accent hover:underline">{t("viewOriginal")}</button>}
      </DialogTrigger>
      <DialogContent title={t("viewOriginal")} description="sources.text(): the attempt exactly as it was saved">
        {loading && <Skeleton className="h-24" />}
        {error && <ErrorState error={error} onRetry={reload} />}
        {data && <p className="whitespace-pre-wrap rounded-xl bg-bg p-3 text-[13px] leading-relaxed">{data.text ?? "Not found in memory."}</p>}
      </DialogContent>
    </Dialog>
  );
}

function HistoryDialog({ id }: { id: string }) {
  const { t, lang } = useApp();
  const [open, setOpen] = useState(false);
  const { data, error, loading, reload } = useApi<History>(open ? `/api/memory/history?misconception=${id}` : null);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary" size="sm"><History /> {t("viewHistory")}</Button></DialogTrigger>
      <DialogContent title={t("viewHistory")} description="memories.list + memories.get: each assessment and the values it held before">
        {loading && <Skeleton className="h-32" />}
        {error && <ErrorState error={error} onRetry={reload} />}
        {data && data.items.length === 0 && <p className="text-[13px] text-muted">{data.learning ? (lang === "bn" ? "Geniffy এখনও এটা শিখছে। একটু পরে আবার দেখো।" : "Geniffy is still learning this assessment. Check again in a moment.") : "No assessment memories yet."}</p>}
        <ul className="space-y-3">
          {data?.items.map((it) => (
            <li key={it.id} className="rounded-xl border border-line p-3 text-[13px]">
              <div className="mb-1 flex items-center gap-2"><Badge tone={it.status === "corrected" ? "neutral" : "success"}>{it.status}</Badge><span className="text-[11px] text-muted">#{it.id}{it.saidAt ? ` · ${it.saidAt.slice(0, 10)}` : ""}</span></div>
              <p className={it.status === "corrected" ? "text-muted line-through" : ""}>{it.text}</p>
              {it.history.length > 0 && (
                <div className="mt-2 border-t border-line pt-2">
                  <p className="text-[11px] font-medium text-muted">{lang === "bn" ? "আগের মান" : "Earlier value"}</p>
                  {it.history.map((h) => <p key={h.id} className="mt-1 text-muted line-through">{h.text}</p>)}
                </div>
              )}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

function ExplainDialog({ m }: { m: MisconceptionView }) {
  const { t, lang } = useApp();
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="secondary" size="sm"><Info /> {t("explainRecommendation")}</Button></DialogTrigger>
      <DialogContent title={t("explainRecommendation")}>
        <div className="space-y-3 text-[14px] leading-relaxed">
          <p>{m.explanation[lang]}</p>
          <p className="text-muted">
            {lang === "bn"
              ? `অগ্রাধিকার = বার × সাম্প্রতিকতা = ${num(lang, m.priority)} (${num(lang, m.occurrences)}বার নিশ্চিত, শেষবার ${date(lang, m.lastObserved)}; সাম্প্রতিকতার মান প্রতি ৭ দিনে অর্ধেক হয়)।`
              : `Priority = frequency × recency weight = ${m.priority} (confirmed ${m.occurrences} time${m.occurrences === 1 ? "" : "s"}, last on ${date(lang, m.lastObserved)}; the recency weight halves every 7 days).`}
          </p>
          <ul className="list-disc space-y-1 pl-5 text-[13px]">
            {m.evidence.map((e) => <li key={e.attemptId} className="tabular">{e.question} → {e.answer} ({date(lang, e.at)}){e.confirmed ? ` · ${e.confirmed}` : e.verified ? " · verified" : ""}</li>)}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DisputeDialog({ m, onDone }: { m: MisconceptionView; onDone: () => void }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [done, setDone] = useState<string | null>(null);
  async function send() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ correctedMemories: number; learning: boolean }>("/api/memory/dispute", { method: "POST", json: { misconception: m.id, reason } });
      setDone(r.learning ? "Saved. Geniffy is still learning the assessment, so it will be corrected on a later visit." : `Saved, and ${r.correctedMemories} memory corrected with correct().`);
      onDone();
    } catch (e) {
      setErr(e as ApiError);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setDone(null); setReason(""); } }}>
      <DialogTrigger asChild><Button variant="ghost" size="sm"><MessageSquareWarning /> {t("requestCorrection")}</Button></DialogTrigger>
      <DialogContent title={t("requestCorrection")} description="Your words are saved and the assessment memory is corrected to note it. The maths record itself is kept.">
        {done ? <p className="text-[14px]">{done}</p> : (
          <div className="space-y-3">
            <Label htmlFor="reason">{t("correctionReason")}</Label>
            <Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={400} />
            {err && <ErrorState error={err} />}
            <Button onClick={send} disabled={busy || reason.trim().length < 5}>{busy ? t("loading") : t("sendCorrection")}</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ForgetCard() {
  const { t, refreshSession } = useApp();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [result, setResult] = useState<{ verified: boolean; remainingEvents: number } | null>(null);
  async function go() {
    setBusy(true);
    setErr(null);
    try {
      setResult(await api("/api/memory/forget", { method: "POST", json: { confirm: "DELETE" } }));
    } catch (e) {
      setErr(e as ApiError);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="border-error/20">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-error"><Trash2 className="size-4" /> {t("forgetTitle")}</CardTitle>
        <CardDescription>{t("forgetBody")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button variant="destructive" size="sm">{t("forgetButton")}</Button></DialogTrigger>
          <DialogContent title={t("forgetTitle")} description={t("forgetBody")}>
            {result ? (
              <div className="space-y-3 text-[14px]">
                <p>{result.verified ? t("forgetDone") : `Deleted, but a fresh read still returned ${result.remainingEvents} event(s). Geniffy may still be processing the deletion; check again shortly.`}</p>
                <Button onClick={async () => { await refreshSession(); router.replace("/"); }}>{t("close")}</Button>
              </div>
            ) : (
              <div className="space-y-3">
                <Label htmlFor="confirm">{t("forgetType")}</Label>
                <Input id="confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
                {err && <ErrorState error={err} />}
                <Button variant="destructive" onClick={go} disabled={busy || typed !== "DELETE"}>{busy ? t("loading") : t("forgetButton")}</Button>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
