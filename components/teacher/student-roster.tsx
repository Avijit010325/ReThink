"use client";
// The class list: who needs help, and each student's open and mastered mistakes.
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { FilterChips, MeterLine, Panel, StatusPill } from "@/components/shared/dash";
import { useApp } from "@/components/shared/providers";
import { date, num } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Extra, School } from "@/components/teacher/types";

export function StudentRoster({ d, sharedInterests }: { d: School; sharedInterests: Extra["sharedInterests"] }) {
  const { lang } = useApp();
  const [filter, setFilter] = useState<"all" | "help" | "ok">("all");
  const [open, setOpen] = useState<string | null>(null);
  const help = d.students.filter((s) => s.ok && (s.open?.length ?? 0) > 0);
  const fine = d.students.filter((s) => s.ok && (s.open?.length ?? 0) === 0);
  const shown = filter === "help" ? help : filter === "ok" ? fine : d.students;
  return (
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
              {sharedInterests[s.id]?.length ? <p className="px-3 pb-1 text-[11px] text-muted">Shared interests: {sharedInterests[s.id].join(", ")}</p> : null}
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
  );
}
