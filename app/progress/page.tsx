"use client";
import Link from "next/link";
import { useRequireRole } from "@/components/shared/app-shell";
import { useApi } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { Progression, StatusBadge } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { date, num, type MessageKey } from "@/lib/i18n";
import type { AttemptSummary, LearnerSummary } from "@/lib/validation";

type Data = { summary: LearnerSummary; attempts: AttemptSummary[]; history: { id: string; history: { at: number; status: string; attemptId: string | null }[] }[] };
type ChartRow = { day: string; v: number; u: number; w: number; t: number };

function StackedAttemptsChart({ rows, lang, labels }: { rows: ChartRow[]; lang: "en" | "bn"; labels: { v: string; u: string; w: string } }) {
  const max = Math.max(1, ...rows.map((r) => r.v + r.u + r.w));
  const ticks = [...new Set([max, Math.round(max / 2), 0])];
  const aria = rows.map((r) => `${r.day}: ${r.v} ${labels.v}, ${r.u} ${labels.u}, ${r.w} ${labels.w}`).join("; ");
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[28px_1fr] gap-2">
        <div className="flex h-44 flex-col justify-between text-right text-[12px] text-muted tabular">
          {ticks.map((tk) => <span key={tk}>{num(lang, tk)}</span>)}
        </div>
        <div className="relative h-44" role="img" aria-label={aria}>
          {ticks.map((tk) => (
            <div key={tk} className="pointer-events-none absolute inset-x-0 border-t border-line" style={{ bottom: `${(tk / max) * 100}%` }} />
          ))}
          <div className="relative flex h-full items-end justify-around gap-3 px-2">
            {rows.map((r) => {
              const total = r.v + r.u + r.w;
              const segs = [
                { key: "v", count: r.v, color: "#168566", name: labels.v },
                { key: "u", count: r.u, color: "#C47A15", name: labels.u },
                { key: "w", count: r.w, color: "#D14343", name: labels.w },
              ].filter((s) => s.count > 0);
              return (
                <div
                  key={r.t}
                  className="flex h-full min-w-[28px] max-w-[64px] flex-1 flex-col justify-end"
                  title={`${r.day} · ${labels.v}: ${r.v}, ${labels.u}: ${r.u}, ${labels.w}: ${r.w}`}
                >
                  <div className="flex w-full flex-col-reverse overflow-hidden rounded-t-[6px]" style={{ height: `${(total / max) * 100}%` }}>
                    {segs.map((s) => (
                      <div key={s.key} style={{ height: `${(s.count / total) * 100}%`, backgroundColor: s.color }} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div />
        <div className="flex justify-around gap-3 px-2 text-center text-[12px] text-muted">
          {rows.map((r) => <span key={r.t} className="min-w-[28px] max-w-[64px] flex-1 truncate">{r.day}</span>)}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12px]">
        <span className="flex items-center gap-1.5 text-[#168566]"><span className="size-2.5 rounded-full bg-[#168566]" /> {labels.v}</span>
        <span className="flex items-center gap-1.5 text-[#C47A15]"><span className="size-2.5 rounded-full bg-[#C47A15]" /> {labels.u}</span>
        <span className="flex items-center gap-1.5 text-[#D14343]"><span className="size-2.5 rounded-full bg-[#D14343]" /> {labels.w}</span>
      </div>
    </div>
  );
}

export default function ProgressPage() {
  const gate = useRequireRole("student");
  const { t, lang } = useApp();
  const { data, error, loading, reload } = useApi<Data>(gate.ok ? "/api/progress" : null);
  if (!gate.ok || (loading && !data)) return <PageSkeleton />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;
  if (!data.attempts.length) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">{t("progressTitle")}</h1>
        <EmptyState title={t("emptyHistory")} action={<Button asChild><Link href="/practice">{t("startPractice")}</Link></Button>} />
      </div>
    );
  }

  // Bucket real attempts by IST day.
  const byDay = new Map<string, ChartRow>();
  for (const a of data.attempts) {
    if (a.result === "invalid") continue; // unreadable answers (older data) have nothing to plot
    const key = new Date(a.at + 5.5 * 3600_000).toISOString().slice(0, 10);
    const row = byDay.get(key) ?? { day: date(lang, a.at), v: 0, u: 0, w: 0, t: a.at };
    if (a.result === "correct") {
      if (a.verified) row.v++;
      else row.u++;
    }
    else if (a.result !== "invalid") row.w++;
    byDay.set(key, row);
  }
  const chart = [...byDay.values()].sort((x, y) => x.t - y.t);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("progressTitle")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("attemptsByDay")}</CardTitle>
          <CardDescription>{lang === "bn" ? "তোমার সংরক্ষিত প্রতিটা চেষ্টা থেকে" : "From every attempt stored in your memory"}</CardDescription>
        </CardHeader>
        <CardContent>
          {chart.length === 0 ? <p className="text-[13px] text-muted">{lang === "bn" ? "এখনও দেখানোর মতো উত্তর নেই।" : "No answers to chart yet."}</p> : (
            <StackedAttemptsChart rows={chart} lang={lang} labels={{ v: t("verifiedRight"), u: t("rightUnverified"), w: t("wrong") }} />
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {data.summary.misconceptions.map((m) => {
          const h = data.history.find((x) => x.id === m.id)?.history ?? [];
          return (
            <Card key={m.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2"><CardTitle>{m.name[lang]}</CardTitle><StatusBadge status={m.status} /></div>
              </CardHeader>
              <CardContent className="space-y-3">
                <Progression m={m} />
                <ol className="space-y-1 text-[12px] text-muted">
                  {h.map((s, i) => <li key={i}>{date(lang, s.at)} · {t(`status${s.status}` as MessageKey)}</li>)}
                </ol>
                <p className="text-[12px] text-muted">{num(lang, m.occurrences)} × {lang === "bn" ? "নিশ্চিত" : "confirmed"}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
