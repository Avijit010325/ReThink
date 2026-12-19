"use client";
import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowUpRight, BookMarked, ChevronDown, ClipboardList, Copy, Database, Lightbulb, Plus, RefreshCw } from "lucide-react";
import { MISCONCEPTION_CONCEPT, type MisconceptionId } from "@/lib/engine/types";
import { useRequireRole } from "@/components/shared/app-shell";
import { api, type ApiError, useApi } from "@/components/shared/api";
import { FilterChips, Kpi, MeterLine, PageHeader, Panel, StatusPill } from "@/components/shared/dash";
import { GlassNav } from "@/components/shared/glass-nav";
import { useApp } from "@/components/shared/providers";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { date, num } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { classOverview, placementOverview } from "@/lib/services/teacher";

type School = Awaited<ReturnType<typeof classOverview>>;
type Placement = Awaited<ReturnType<typeof placementOverview>>;
type ClassInfo = { id: string; name: string; kind: "school" | "placement"; joinCode: string; members?: number };
type Assignment = { id: string; concept: string; misconception: string | null; note: string; dueAt: number; createdAt: number };
type Extra = { sharedInterests: Record<string, string[]>; assignments: Assignment[] };
type Resp =
  | { noClass: true; view: string; classes: ClassInfo[] }
  | { noClass: false; empty: true; cls: ClassInfo; classes: ClassInfo[] }
  | ({ noClass: false; empty: false; cls: ClassInfo; classes: ClassInfo[]; kind: "school"; overview: School } & Extra)
  | ({ noClass: false; empty: false; cls: ClassInfo; classes: ClassInfo[]; kind: "placement"; overview: Placement } & Extra);

const PRI = { High: "error", Medium: "warning", Low: "neutral" } as const;

export default function TeacherPage() {
  const gate = useRequireRole("teacher");
  const { user } = useApp();
  const [classId, setClassId] = useState<string | null>(null);
  const { data, error, loading, reload } = useApi<Resp>(gate.ok ? `/api/teacher${classId ? `?classId=${classId}` : ""}` : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<ApiError | null>(null);
  const [copied, setCopied] = useState(false);

  async function action(kind: "seed" | "syllabus") {
    setBusy(kind);
    setMsg(null);
    setActionErr(null);
    try {
      if (kind === "seed") {
        const r = await api<{ seeded: { student: string; attempts: number; skipped: number }[] }>("/api/teacher/seed", { method: "POST" });
        const w = r.seeded.reduce((a, s) => a + s.attempts, 0), sk = r.seeded.reduce((a, s) => a + s.skipped, 0);
        setMsg(`Synthetic history written through the engine: ${w} new attempts${sk ? `, ${sk} already present` : ""}.`);
      } else {
        const r = await api<{ created: boolean; source: { title: string; status: string } }>("/api/teacher/syllabus", { method: "POST" });
        setMsg(r.created ? `Uploaded "${r.source.title}" to the batch space (${r.source.status}).` : `Already uploaded: "${r.source.title}". Nothing duplicated.`);
      }
      reload();
    } catch (e) {
      setActionErr(e as ApiError);
    } finally {
      setBusy(null);
    }
  }

  if (!gate.ok || (loading && !data)) return <PageSkeleton rows={4} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;
  if (data.noClass) {
    return (
      <div>
        <PageHeader title="Teacher Dashboard" subtitle="No classes yet" />
        <EmptyState title="Create your first class" body="Students join with a 6-character code. Their dashboards appear here as soon as they practise." action={<Button asChild><Link href="/teacher/classes"><Plus /> Create a class</Link></Button>} />
      </div>
    );
  }
  const cls = data.cls;
  const copy = async () => { await navigator.clipboard?.writeText(cls.joinCode).catch(() => undefined); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  const switcher = data.classes.length > 1 && (
    <div className="min-w-0 max-w-full overflow-x-auto">
      <GlassNav size="sm" wrap ariaLabel="Class" className="max-w-full" active={cls.id} onSelect={(v) => setClassId(v)} items={data.classes.map((c) => ({ value: c.id, label: c.name.length > 26 ? `${c.name.slice(0, 24)}…` : c.name, title: c.name }))} />
    </div>
  );
  const tools = (
    <>
      {switcher}
      <button className="icon-tile" onClick={reload} aria-label="Refresh" title="Refresh"><RefreshCw className={cn("size-4", loading && "animate-spin")} /></button>
      {user?.isDemo && <Button variant="secondary" size="sm" onClick={() => action("seed")} disabled={!!busy}><Database /> {busy === "seed" ? "Writing…" : "Seed synthetic class"}</Button>}
    </>
  );
  const subtitle = (
    <span className="flex flex-wrap items-center gap-2">
      <span>{cls.kind === "placement" ? "Placement cohort" : "School class"}</span>·
      <button onClick={copy} className="inline-flex items-center gap-1 rounded-md bg-black/[0.05] px-1.5 py-0.5 font-mono text-[11.5px] tracking-widest text-ink" title="Copy join code">{cls.joinCode} <Copy className="size-3" /></button>
      {copied && <span className="text-success">copied</span>}
    </span>
  );

  return (
    <div>
      {msg && <p role="status" className="mb-4 rounded-xl bg-success-soft px-4 py-2.5 text-[13px] text-success">{msg}</p>}
      {actionErr && <div className="mb-4"><ErrorState error={actionErr} /></div>}
      {data.empty ? (
        <>
          <PageHeader title={cls.name} subtitle={subtitle} actions={tools} />
          <EmptyState title="No students yet" body={`Ask students to create an account and enter the code ${cls.joinCode}, or join from My profile.`} />
        </>
      ) : data.kind === "school" ? (
        <SchoolBody d={data.overview} extra={data} cls={cls} subtitle={subtitle} tools={tools} onSyllabus={() => action("syllabus")} busy={busy} onChanged={reload} />
      ) : (
        <PlacementBody d={data.overview} cls={cls} subtitle={subtitle} tools={tools} />
      )}
    </div>
  );
}

function SchoolBody({ d, extra, cls, subtitle, tools, onSyllabus, busy, onChanged }: { d: School; extra: Extra; cls: ClassInfo; subtitle: React.ReactNode; tools: React.ReactNode; onSyllabus: () => void; busy: string | null; onChanged: () => void }) {
  const { lang } = useApp();
  const [assigning, setAssigning] = useState<string | null>(null);
  const [assignErr, setAssignErr] = useState<ApiError | null>(null);
  async function assign(body: Record<string, unknown>, key: string) {
    setAssigning(key);
    setAssignErr(null);
    try {
      await api("/api/assignments", { method: "POST", json: body });
      onChanged();
    } catch (e) {
      setAssignErr(e as ApiError);
    } finally {
      setAssigning(null);
    }
  }
  const assignedIds = new Set(extra.assignments.map((a) => a.misconception));
  const [filter, setFilter] = useState<"all" | "help" | "ok">("all");
  const [open, setOpen] = useState<string | null>(null);
  const T = d.totals;
  const help = d.students.filter((s) => s.ok && (s.open?.length ?? 0) > 0);
  const fine = d.students.filter((s) => s.ok && (s.open?.length ?? 0) === 0);
  const shown = filter === "help" ? help : filter === "ok" ? fine : d.students;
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
        <Panel title="Students" className="lg:row-span-4" tools={<Link href="/teacher/classes" className="icon-tile" aria-label="Manage class"><ArrowUpRight className="size-4" /></Link>}>
          <FilterChips label="Filter students" value={filter} onChange={setFilter} options={[
            { id: "all", label: "All" },
            { id: "help", label: "Needs help", dot: "#ec3f3f", count: help.length },
            { id: "ok", label: "On track", dot: "#1fa64c", count: fine.length },
          ]} />
          <div className="mt-4 space-y-2.5">
            {shown.map((s) => {
              const isOpen = open === s.id;
              const total = (s.open?.length ?? 0) + (s.mastered?.length ?? 0);
              return (
                <div key={s.id} className="rounded-2xl border border-line bg-white">
                  <button className="flex w-full items-center gap-3 p-3 text-left" onClick={() => setOpen(isOpen ? null : s.id)} aria-expanded={isOpen}>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-black/[0.05] text-[11px] font-semibold">{s.initials}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px]">{s.name}</span>
                      <span className="flex items-center gap-1.5 text-[11.5px] text-muted">
                        <span className="size-1.5 rounded-full" style={{ background: !s.ok ? "#d08712" : (s.open?.length ?? 0) ? "#ec3f3f" : "#1fa64c" }} />
                        {!s.ok ? "Unavailable" : (s.open?.length ?? 0) ? `${s.open!.length} open` : "On track"}{(s.disputes ?? 0) > 0 && " · questioned an assessment"}
                      </span>
                    </span>
                    <span className="icon-tile size-7 rounded-[9px]"><ChevronDown className={cn("size-3.5 transition", isOpen && "rotate-180")} /></span>
                  </button>
                  {extra.sharedInterests[s.id]?.length ? <p className="px-3 pb-1 text-[11px] text-muted">Shared interests: {extra.sharedInterests[s.id].join(", ")}</p> : null}
                  {s.ok && <div className="px-3 pb-3"><MeterLine label="Mastered" right={`${num(lang, s.mastered?.length ?? 0)}/${num(lang, total)}`} value={total ? ((s.mastered?.length ?? 0) / total) * 100 : 0} /></div>}
                  {isOpen && s.ok && (
                    <div className="mx-2 mb-2 rounded-xl bg-black/[0.025] p-2 text-[11.5px]">
                      <table className="w-full">
                        <thead><tr className="text-left text-[10.5px] text-muted"><th className="px-1.5 py-1 font-normal">Mistake</th><th className="px-1.5 py-1 font-normal">Status</th></tr></thead>
                        <tbody>
                          {[...(s.open ?? []).map((k) => ({ k, st: s.reopened?.includes(k) ? "reopened" : "open" })), ...(s.mastered ?? []).map((k) => ({ k, st: "mastered" }))].map(({ k, st }) => (
                            <tr key={k}><td className="px-1.5 py-1"><span className="mr-1.5 inline-block size-1.5 rounded-full" style={{ background: st === "mastered" ? "#1fa64c" : "#ec3f3f" }} />{k} · {d.rows.find((r) => r.id === k)?.name[lang] ?? k}</td>
                              <td className="px-1.5 py-1"><StatusPill tone={st === "mastered" ? "success" : "error"}>{st === "mastered" ? "Mastered" : st === "reopened" ? "Reopened" : "Open"}</StatusPill></td></tr>
                          ))}
                        </tbody>
                      </table>
                      <p className="mt-1.5 px-1.5 text-muted">{num(lang, s.attempts ?? 0)} attempts · last active {s.lastActive ? date(lang, s.lastActive) : "—"}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>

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

        <Panel title="Interventions" tools={<span className="text-[11.5px] text-muted">Assign sends targeted practice to every student in the class</span>}>
          {assignErr && <div className="mb-3"><ErrorState error={assignErr} /></div>}
          <ul className="space-y-3 md:hidden">
            {d.rows.map((r) => (
              <li key={r.id} className="rounded-2xl border border-line bg-white p-3.5 text-[13px]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{r.name[lang]}</p>
                    <p className="text-[11.5px] text-muted">{r.students.join(", ")}</p>
                  </div>
                  <Badge tone={PRI[r.priority as keyof typeof PRI] ?? "neutral"}>{r.priority}</Badge>
                </div>
                <p className="mt-2 text-[12.5px] text-muted">{r.intervention[lang]}</p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="tabular text-[12px] text-muted">{num(lang, r.affected)} {r.affected === 1 ? "student" : "students"}</span>
                  {r.affected > 0 && (assignedIds.has(r.id)
                    ? <StatusPill tone="success">Assigned</StatusPill>
                    : <Button size="sm" variant="secondary" disabled={!!assigning} onClick={() => assign({ action: "create", classId: cls.id, concept: MISCONCEPTION_CONCEPT[r.id as MisconceptionId], misconception: r.id, note: r.intervention.en.slice(0, 300), dueDays: 3 }, r.id)}>{assigning === r.id ? "…" : "Assign"}</Button>)}
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden md:block">
            <Table>
              <THead><TR><TH>Misconception</TH><TH>Students</TH><TH>Priority</TH><TH>Intervention</TH><TH><span className="sr-only">Assign</span></TH></TR></THead>
              <TBody>
                {d.rows.map((r) => (
                  <TR key={r.id}>
                    <TD className="font-medium">{r.name[lang]}<p className="text-[11px] font-normal text-muted">{r.students.join(", ")}</p></TD>
                    <TD className="tabular">{num(lang, r.affected)}</TD>
                    <TD><Badge tone={PRI[r.priority as keyof typeof PRI] ?? "neutral"}>{r.priority}</Badge></TD>
                    <TD className="text-muted">{r.intervention[lang]}</TD>
                    <TD className="whitespace-nowrap">
                      {r.affected > 0 && (assignedIds.has(r.id)
                        ? <StatusPill tone="success">Assigned</StatusPill>
                        : <Button size="sm" variant="secondary" disabled={!!assigning} onClick={() => assign({ action: "create", classId: cls.id, concept: MISCONCEPTION_CONCEPT[r.id as MisconceptionId], misconception: r.id, note: r.intervention.en.slice(0, 300), dueDays: 3 }, r.id)}>{assigning === r.id ? "…" : "Assign"}</Button>)}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        </Panel>

        <Panel title={<span className="flex items-center gap-2"><ClipboardList className="size-4 text-accent" /> Assignments</span>} tools={<span className="text-[11.5px] text-muted">completion is judged from each student&apos;s memory evidence</span>}>
          {extra.assignments.length === 0 ? <p className="text-[13px] text-muted">Nothing assigned yet. Use Assign on an intervention.</p> : (
            <ul className="space-y-2">
              {extra.assignments.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-3 text-[13px]">
                  <span className="min-w-0 flex-1"><span className="font-medium">{a.misconception ? `${a.misconception} · ${d.rows.find((r) => r.id === a.misconception)?.name[lang] ?? ""}` : a.concept}</span>
                    <span className="block text-[11.5px] text-muted">due {date(lang, a.dueAt)} · set {date(lang, a.createdAt)}</span></span>
                  <Button size="sm" variant="ghost" className="text-error" disabled={!!assigning} onClick={() => assign({ action: "delete", id: a.id }, a.id)}>{assigning === a.id ? "…" : "Remove"}</Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

function PlacementBody({ d, cls, subtitle, tools }: { d: Placement; cls: ClassInfo; subtitle: React.ReactNode; tools: React.ReactNode }) {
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
