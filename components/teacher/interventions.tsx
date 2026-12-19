"use client";
// Suggested interventions for a class and the targeted practice already assigned from them.
import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { MISCONCEPTION_CONCEPT, type MisconceptionId } from "@/lib/engine/types";
import { api, type ApiError } from "@/components/shared/api";
import { Panel, StatusPill } from "@/components/shared/dash";
import { useApp } from "@/components/shared/providers";
import { ErrorState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { date, num } from "@/lib/i18n";
import type { Assignment, ClassInfo, School } from "@/components/teacher/types";

const PRI = { High: "error", Medium: "warning", Low: "neutral" } as const;

export function Interventions({ d, cls, assignments, onChanged }: { d: School; cls: ClassInfo; assignments: Assignment[]; onChanged: () => void }) {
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
  const assignedIds = new Set(assignments.map((a) => a.misconception));
  const assignControl = (r: School["rows"][number]) => {
    if (r.affected === 0) return null;
    if (assignedIds.has(r.id)) return <StatusPill tone="success">Assigned</StatusPill>;
    const body = { action: "create", classId: cls.id, concept: MISCONCEPTION_CONCEPT[r.id as MisconceptionId], misconception: r.id, note: r.intervention.en.slice(0, 300), dueDays: 3 };
    return <Button size="sm" variant="secondary" disabled={!!assigning} onClick={() => assign(body, r.id)}>{assigning === r.id ? "…" : "Assign"}</Button>;
  };

  return (
    <>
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
                {assignControl(r)}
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
                    {assignControl(r)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      </Panel>

      <Panel title={<span className="flex items-center gap-2"><ClipboardList className="size-4 text-accent" /> Assignments</span>} tools={<span className="text-[11.5px] text-muted">completion is judged from each student&apos;s memory evidence</span>}>
        {assignments.length === 0 ? <p className="text-[13px] text-muted">Nothing assigned yet. Use Assign on an intervention.</p> : (
          <ul className="space-y-2">
            {assignments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-3 text-[13px]">
                <span className="min-w-0 flex-1"><span className="font-medium">{a.misconception ? `${a.misconception} · ${d.rows.find((r) => r.id === a.misconception)?.name[lang] ?? ""}` : a.concept}</span>
                  <span className="block text-[11.5px] text-muted">due {date(lang, a.dueAt)} · set {date(lang, a.createdAt)}</span></span>
                <Button size="sm" variant="ghost" className="text-error" disabled={!!assigning} onClick={() => assign({ action: "delete", id: a.id }, a.id)}>{assigning === a.id ? "…" : "Remove"}</Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
