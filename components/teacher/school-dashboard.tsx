"use client";
// Dashboard for a school class: totals, students, open misconceptions, syllabus and interventions.
import { AlertTriangle, BookMarked, Lightbulb } from "lucide-react";
import { Kpi, PageHeader, Panel } from "@/components/shared/dash";
import { useApp } from "@/components/shared/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { num } from "@/lib/i18n";
import { Interventions } from "@/components/teacher/interventions";
import { StudentRoster } from "@/components/teacher/student-roster";
import type { ClassInfo, Extra, School } from "@/components/teacher/types";

export function SchoolDashboard({ d, extra, cls, subtitle, tools, onSyllabus, busy, onChanged }: { d: School; extra: Extra; cls: ClassInfo; subtitle: React.ReactNode; tools: React.ReactNode; onSyllabus: () => void; busy: string | null; onChanged: () => void }) {
  const { lang } = useApp();
  const T = d.totals;
  const maxAffected = Math.max(1, ...d.rows.map((r) => r.affected));

  return (
    <>
      <PageHeader title={cls.name} subtitle={subtitle} actions={tools}
        kpis={<>
          <Kpi value={num(lang, T.students)} label="Students" />
          <Kpi value={num(lang, T.needingIntervention)} label="Need intervention" />
          <Kpi value={num(lang, T.activeMisconceptions)} label="Active misconceptions" />
          <Kpi value={num(lang, T.verifiedMastery)} label="Verified mastery" />
        </>} />
      <p className="-mt-3 mb-5 text-[11.5px] text-muted">Read from {T.read} of {T.students} student memory spaces at {new Date(d.generatedAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
      {!d.complete && (
        <div className="mb-4 rounded-2xl border border-warning/40 bg-warning-soft p-4" role="alert">
          <p className="flex items-center gap-2 text-[14px] font-medium text-warning"><AlertTriangle className="size-4" /> Incomplete results: {d.failed.length} student space{d.failed.length === 1 ? "" : "s"} could not be read</p>
          <ul className="mt-1 text-[12px] text-muted">{d.failed.map((f) => <li key={f.id}>{f.name}: {f.error}</li>)}</ul>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[340px_1fr] [&>*]:min-w-0">
        <StudentRoster d={d} sharedInterests={extra.sharedInterests} />

        {d.recommendation ? (
          <section className="hero rounded-[20px] p-5 md:p-6">
            <p className="flex items-center gap-2 text-[12px] font-medium uppercase tracking-wide text-accent"><Lightbulb className="size-4" /> Tomorrow&apos;s recommended revision</p>
            <p className="mt-2 text-[16px] leading-relaxed">{d.recommendation[lang]}</p>
          </section>
        ) : <section className="hero rounded-[20px] p-5 text-[14px] text-muted">No open misconceptions in this class.</section>}

        <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <Panel title="Active misconceptions" tools={T.mostFrequent ? <span className="text-[11.5px] text-muted">most frequent: {T.mostFrequent.id}</span> : null}>
            <div className="mb-3 flex items-baseline gap-1.5"><span className="tabular text-[30px] leading-none">{num(lang, T.activeMisconceptions)}</span><span className="text-[12px] text-muted">/ open</span></div>
            {d.rows.filter((r) => r.affected > 0).length === 0 ? <p className="text-[13px] text-muted">None open.</p> : (
              <ul className="space-y-2.5">
                {d.rows.filter((r) => r.affected > 0).map((r) => (
                  <li key={r.id}>
                    <div className="mb-1 flex justify-between gap-2 text-[12px]"><span className="truncate">{r.name[lang]}</span><span className="tabular text-muted">{num(lang, r.affected)} · {num(lang, r.percent)}%</span></div>
                    <div className="h-[6px] rounded-full bg-black/[0.06]"><div className="h-full rounded-full bg-success" style={{ width: `${(r.affected / maxAffected) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title={<span className="flex items-center gap-2"><BookMarked className="size-4 text-accent" /> Shared syllabus</span>}>
            <p className="text-[12.5px] text-muted">One upload to the batch space with memories.addFile. No student data goes there.</p>
            <div className="mt-3 text-[13px]">{d.syllabus.uploaded ? <p>Uploaded: <b>{d.syllabus.title}</b> <Badge tone={d.syllabus.status === "learned" ? "success" : "warning"}>{d.syllabus.status}</Badge></p> : <p className="text-muted">Not uploaded yet.</p>}</div>
            <Button className="mt-3" size="sm" variant={d.syllabus.uploaded ? "secondary" : "default"} onClick={onSyllabus} disabled={!!busy}>{busy === "syllabus" ? "Uploading…" : d.syllabus.uploaded ? "Check upload" : "Upload class notes"}</Button>
          </Panel>
        </div>

        <Interventions d={d} cls={cls} assignments={extra.assignments} onChanged={onChanged} />
      </div>
    </>
  );
}
