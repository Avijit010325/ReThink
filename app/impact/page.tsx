"use client";
import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { useApi } from "@/components/shared/api";
import { Sum } from "@/components/shared/math";
import { useApp } from "@/components/shared/providers";
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { date } from "@/lib/i18n";
import type { PublicQuestionData } from "@/lib/validation";

type Path = {
  label: string; retrievedEvents: number; misconceptionsRetrieved: number;
  unresolved: { id: string; name: { en: string; bn: string }; status: string; occurrences: number }[];
  mastered: { id: string; name: { en: string; bn: string } }[];
  selection: { mode: string; target: string | null; question: PublicQuestionData; why: { en: string; bn: string }; ranking: { id: string; priority: number }[] };
  evidence: { question: string; answer: string; at: number }[];
  targetTrap: { wrong: string; right: string } | null;
};

export default function ImpactPage() {
  const gate = useRequireRole("teacher");
  const { lang } = useApp();
  const { data: cls } = useApi<{ classes: { kind: string; members: { id: string; name: string }[] }[] }>(gate.ok ? "/api/classes" : null);
  const members = [...new Map((cls?.classes ?? []).filter((c) => c.kind === "school").flatMap((c) => c.members).map((m) => [m.id, m])).values()];
  const [picked, setPicked] = useState<string | null>(null);
  const student = picked ?? members.find((m) => m.id === "s02")?.id ?? members[0]?.id ?? null;
  const setStudent = setPicked;
  const { data, error, loading, reload } = useApi<{ note: string; paths: Path[] }>(gate.ok && student ? `/api/impact?student=${student}` : null);
  if (!gate.ok) return <PageSkeleton />;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="neutral"><FlaskConical className="size-3" /> Engineering comparison</Badge>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">What memory changes</h1>
          <p className="mt-1 max-w-2xl text-[14px] text-muted">The same selection engine and random seed run twice. The only difference is what was retrieved from Geniffy. This shows behaviour, not a measured learning outcome.</p>
        </div>
        <label htmlFor="returning-learner" className="text-[13px]">
          <span className="mr-2 text-muted">Returning learner</span>
          <select id="returning-learner" name="student" value={student ?? ""} onChange={(e) => setStudent(e.target.value)} className="h-9 rounded-xl border border-line bg-white px-3">
            {members.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      </div>
      {loading && !data && <PageSkeleton />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (
        <div className="grid gap-4 md:grid-cols-2">
          {data.paths.map((p, i) => (
            <Card key={i} className={i === 1 ? "border-accent/30" : ""}>
              <CardHeader>
                <CardDescription>{i === 0 ? "Path A" : "Path B"}</CardDescription>
                <CardTitle>{p.label}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-[13px]">
                <dl className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-bg p-3"><dt className="text-muted">Events retrieved</dt><dd className="tabular text-xl font-semibold">{p.retrievedEvents}</dd></div>
                  <div className="rounded-xl bg-bg p-3"><dt className="text-muted">Misconceptions retrieved</dt><dd className="tabular text-xl font-semibold">{p.misconceptionsRetrieved}</dd></div>
                </dl>
                <div>
                  <p className="mb-2 text-muted">Selected question</p>
                  <div className="flex items-center gap-3"><Sum {...p.selection.question} size="lg" lang={lang} /><Badge tone={p.selection.mode === "targeted" ? "accent" : p.selection.mode === "verification" ? "warning" : "neutral"}>{p.selection.mode}</Badge></div>
                </div>
                <div><p className="text-muted">Reason for selection</p><p className="mt-1 leading-relaxed">{p.selection.why[lang]}</p></div>
                {p.targetTrap && <p className="rounded-xl bg-accent-soft/60 p-3">On this question the targeted mistake gives <b>{p.targetTrap.wrong}</b>; the correct answer is <b>{p.targetTrap.right}</b>, so the two can&apos;t be confused.</p>}
                <div>
                  <p className="text-muted">Relevant past evidence</p>
                  {p.evidence.length ? <ul className="mt-1 space-y-0.5">{p.evidence.map((e, j) => <li key={j} className="tabular">{e.question} → {e.answer} · {date(lang, e.at)}</li>)}</ul> : <p className="mt-1 text-muted">None: nothing was retrieved.</p>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {p.unresolved.map((u) => <Badge key={u.id} tone="warning">{u.name[lang]} · {u.status}</Badge>)}
                  {p.mastered.map((m) => <Badge key={m.id} tone="success">{m.name[lang]} · mastered</Badge>)}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {data && <p className="text-[12px] text-muted">{data.note}</p>}
    </div>
  );
}
