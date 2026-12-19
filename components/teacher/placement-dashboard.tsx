"use client";
// Dashboard for a placement cohort: verified skills, shared gaps and suggested training. Never shows interests.
import { Kpi, PageHeader, Panel, StatusPill } from "@/components/shared/dash";
import { useApp } from "@/components/shared/providers";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { num } from "@/lib/i18n";
import type { ClassInfo, Placement } from "@/components/teacher/types";

export function PlacementDashboard({ d, cls, subtitle, tools }: { d: Placement; cls: ClassInfo; subtitle: React.ReactNode; tools: React.ReactNode }) {
  const { lang } = useApp();
  const ok = d.students.filter((s) => s.ok);
  const sum = (k: "sql" | "dsa" | "aptitude") => ok.reduce((a, s) => a + (s.ok ? s[k].verified : 0), 0);
  const skillCell = (x: { attempts: number; verified: number }) => <span className="tabular whitespace-nowrap">{num(lang, x.verified)}<span className="text-muted"> / {num(lang, x.attempts)}</span></span>;
  return (
    <>
      <PageHeader title={cls.name} subtitle={subtitle} actions={tools}
        kpis={<>
          <Kpi value={num(lang, d.students.length)} label="Students" />
          <Kpi value={num(lang, sum("sql"))} label="SQL verified" />
          <Kpi value={num(lang, sum("dsa"))} label="DSA verified" />
          <Kpi value={num(lang, ok.reduce((a, s) => a + (s.ok ? s.mockAssessments : 0), 0))} label="Mock tests" />
        </>} />
      <p className="-mt-3 mb-5 text-[11.5px] text-muted">{d.note} Interests and hobbies are never shown here.</p>
      {!d.complete && <p className="mb-4 rounded-xl bg-warning-soft p-3 text-[13px]">Some students could not be read from memory: {d.failed.map((f) => f!.name).join(", ")}. Totals exclude them.</p>}
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr] [&>*]:min-w-0">
        <Panel title="Students" tools={<span className="text-[11.5px] text-muted">verified right / attempts</span>}>
          <Table>
            <THead><TR><TH>Student</TH><TH>Target role</TH><TH>SQL</TH><TH>DSA</TH><TH>Aptitude</TH><TH>Mocks</TH></TR></THead>
            <TBody>
              {d.students.map((s) => s.ok ? (
                <TR key={s.id}>
                  <TD className="font-medium">{s.name}</TD><TD className="text-muted">{s.role ?? "—"}</TD>
                  <TD>{skillCell(s.sql)}</TD><TD>{skillCell(s.dsa)}</TD><TD>{skillCell(s.aptitude)}</TD><TD className="tabular">{num(lang, s.mockAssessments)}</TD>
                </TR>
              ) : <TR key={s.id}><TD className="font-medium">{s.name}</TD><TD colSpan={5} className="text-error">Unavailable: {s.error}</TD></TR>)}
            </TBody>
          </Table>
        </Panel>
        <Panel title="Suggested training sessions">
          {d.training.length === 0 ? <p className="text-[13px] text-muted">No open programming or aptitude mistakes recorded.</p> : (
            <div className="space-y-2.5">
              {d.training.map((m) => (
                <div key={m.id} className="rounded-2xl border border-line bg-white p-3">
                  <div className="flex items-start justify-between gap-2"><p className="text-[13.5px]">{m.name[lang]}</p><StatusPill tone="error">{num(lang, m.affected)} {m.affected === 1 ? "student" : "students"}</StatusPill></div>
                  <p className="mt-1 text-[12px] text-muted">{m.intervention[lang]}</p>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
      <Panel title="By target role" className="mt-4">
        <div className="grid gap-3 md:grid-cols-2">
          {d.roles.map((r) => (
            <div key={r.role} className="rounded-2xl border border-line bg-white p-3">
              <p className="text-[14px]">{r.role} <span className="text-[12px] text-muted">· {num(lang, r.students)} {r.students === 1 ? "student" : "students"}</span></p>
              {r.gaps.length === 0 ? <p className="mt-1 text-[12.5px] text-muted">No open gaps recorded.</p> : (
                <ul className="mt-2 space-y-1 text-[12.5px]">{r.gaps.map((g) => <li key={g.id} className="flex justify-between"><span>{g.name[lang]}</span><span className="tabular text-muted">{num(lang, g.students)}</span></li>)}</ul>
              )}
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
