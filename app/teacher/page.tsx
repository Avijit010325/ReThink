"use client";
import Link from "next/link";
import { useState } from "react";
import { Copy, Database, Plus, RefreshCw } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { api, type ApiError, useApi } from "@/components/shared/api";
import { PageHeader } from "@/components/shared/dash";
import { GlassNav } from "@/components/shared/glass-nav";
import { useApp } from "@/components/shared/providers";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PlacementDashboard } from "@/components/teacher/placement-dashboard";
import { SchoolDashboard } from "@/components/teacher/school-dashboard";
import type { Resp } from "@/components/teacher/types";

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
        <SchoolDashboard d={data.overview} extra={data} cls={cls} subtitle={subtitle} tools={tools} onSyllabus={() => action("syllabus")} busy={busy} onChanged={reload} />
      ) : (
        <PlacementDashboard d={data.overview} cls={cls} subtitle={subtitle} tools={tools} />
      )}
    </div>
  );
}
