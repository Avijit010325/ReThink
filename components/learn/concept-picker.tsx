"use client";
import { useApp } from "@/components/shared/providers";
import { CONCEPTS, SUBJECTS } from "@/lib/engine/concepts/registry";
import type { ConceptId } from "@/lib/engine/types";
import { cn } from "@/lib/utils";

/** Subject → chapter picker over the concepts that actually exist. Future subjects are shown, not selectable. */
export function ConceptPicker({ value, onChange, subjects }: { value: ConceptId; onChange: (c: ConceptId) => void; subjects?: string[] }) {
  const { lang } = useApp();
  const list = SUBJECTS.filter((s) => s.concepts.length > 0 && (!subjects?.length || subjects.includes(s.id)));
  const shown = list.length ? list : SUBJECTS.filter((s) => s.concepts.length > 0);
  const seen = new Set<ConceptId>();
  return (
    <div className="space-y-3">
      {shown.map((s) => {
        const cs = s.concepts.filter((c) => !seen.has(c));
        cs.forEach((c) => seen.add(c));
        if (!cs.length) return null;
        return (
          <div key={s.id}>
            <p className="mb-1.5 text-[12px] font-medium uppercase tracking-wide text-muted">{s.name[lang]}</p>
            <div className="flex flex-wrap gap-2">
              {cs.map((c) => (
                <button key={c} type="button" aria-pressed={value === c} onClick={() => onChange(c)}
                  className={cn("rounded-2xl border px-3.5 py-2 text-[13.5px] transition", value === c ? "border-accent bg-accent text-white shadow-[0_6px_18px_-8px_rgba(47,107,255,0.5)]" : "border-line bg-white hover:border-accent/50")}>
                  {CONCEPTS[c].name[lang]}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
