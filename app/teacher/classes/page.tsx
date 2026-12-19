"use client";
import { useState } from "react";
import { Copy, Trash2, UserMinus } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { api, type ApiError, useApi } from "@/components/shared/api";
import { PageHeader, Panel } from "@/components/shared/dash";
import { GlassNav } from "@/components/shared/glass-nav";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { AccountPanel } from "@/components/shared/account-panel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";

type Member = { id: string; name: string; initials: string; isDemo: boolean };
type Cls = { id: string; name: string; kind: "school" | "placement"; joinCode: string; members: Member[] };

export default function ClassesPage() {
  const gate = useRequireRole("teacher");
  const { data, error, loading, reload } = useApi<{ classes: Cls[] }>(gate.ok ? "/api/classes" : null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"school" | "placement">("school");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<ApiError | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  async function act(key: string, body: unknown) {
    setBusy(key);
    setActionErr(null);
    try {
      const r = await api<{ joinCode?: string }>("/api/classes", { method: "POST", json: body });
      if (r.joinCode) { setCreated(r.joinCode); setName(""); }
      reload();
    } catch (e) {
      setActionErr(e as ApiError);
    } finally {
      setBusy(null);
    }
  }

  if (!gate.ok || (loading && !data)) return <PageSkeleton rows={3} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <div>
      <PageHeader title="Classes" subtitle="Students join with a code; you see only students in your own classes." back="/teacher" />
      {actionErr && <div className="mb-4"><ErrorState error={actionErr} /></div>}
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <Panel title="Create a class">
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void act("create", { action: "create", name, kind }); }}>
            <div className="space-y-1.5"><Label htmlFor="cn">Class name</Label><Input id="cn" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="e.g. Class 8B · Maths" required /></div>
            <div className="space-y-1.5">
              <p className="text-[13px] font-medium">Type</p>
              <GlassNav size="sm" ariaLabel="Class type" active={kind} onSelect={(v) => setKind(v as "school" | "placement")} items={[{ value: "school", label: "School class" }, { value: "placement", label: "Placement cohort" }]} />
            </div>
            <Button type="submit" className="w-full" disabled={busy === "create" || !name.trim()}>{busy === "create" ? "Creating…" : "Create class"}</Button>
            {created && <p role="status" className="rounded-xl bg-success-soft p-3 text-[13px]">Created. Share the join code <b className="font-mono tracking-widest">{created}</b> with your students.</p>}
          </form>
        </Panel>
        <div className="space-y-4">
          {!data?.classes.length && <EmptyState title="No classes yet" body="Create one on the left." />}
          {data?.classes.map((c) => (
            <Panel key={c.id} title={<span>{c.name} <span className="ml-1 text-[12px] font-normal text-muted">· {c.kind === "placement" ? "Placement cohort" : "School class"} · {c.members.length} {c.members.length === 1 ? "student" : "students"}</span></span>}
              tools={<>
                <button className="icon-tile w-auto shrink-0 gap-1.5 whitespace-nowrap px-2.5 font-mono text-[12.5px] tracking-widest" onClick={() => navigator.clipboard?.writeText(c.joinCode)} title="Copy join code" aria-label={`Copy join code ${c.joinCode}`}>{c.joinCode} <Copy className="size-3.5" /></button>
                <Dialog>
                  <DialogTrigger asChild><button className="icon-tile text-error" aria-label={`Delete ${c.name}`}><Trash2 className="size-4" /></button></DialogTrigger>
                  <DialogContent title={`Delete ${c.name}?`} description="Students keep their accounts and learning memory; they just leave this class.">
                    <div className="flex justify-end gap-2">
                      <DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose>
                      <DialogClose asChild><Button variant="destructive" onClick={() => act(`del-${c.id}`, { action: "delete", classId: c.id })}>Delete class</Button></DialogClose>
                    </div>
                  </DialogContent>
                </Dialog>
              </>}>
              {c.members.length === 0 ? <p className="text-[13px] text-muted">No students yet. They join with code <b className="font-mono">{c.joinCode}</b> at sign-up or from My profile.</p> : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {c.members.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-2.5">
                      <span className="flex size-8 items-center justify-center rounded-[10px] bg-black/[0.05] text-[11px] font-semibold">{m.initials}</span>
                      <span className="min-w-0 flex-1 truncate text-[13.5px]">{m.name}{m.isDemo && <span className="ml-1.5 text-[11px] text-muted">synthetic</span>}</span>
                      <button className="icon-tile size-8" aria-label={`Remove ${m.name}`} title="Remove from class" disabled={!!busy} onClick={() => act(`rm-${m.id}`, { action: "remove-member", classId: c.id, userId: m.id })}><UserMinus className="size-3.5" /></button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          ))}
        </div>
      </div>
      <div className="mt-4"><AccountPanel /></div>
    </div>
  );
}
