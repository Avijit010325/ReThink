"use client";
import { Input, Label } from "@/components/ui/input";
import { useApp } from "@/components/shared/providers";
import { normaliseDigits } from "@/lib/engine/fractions";

export type WorkingDraft = { commonDenominator: string; firstNumerator: string; secondNumerator: string; final: string };
export const emptyWorking: WorkingDraft = { commonDenominator: "", firstNumerator: "", secondNumerator: "", final: "" };

/** Converts typed working (Bengali digits allowed) into the API shape; blank fields are left out. */
export function toWorking(w: WorkingDraft) {
  const int = (s: string) => {
    const v = normaliseDigits(s).trim();
    return /^\d{1,5}$/.test(v) ? Number(v) : undefined;
  };
  const out = { commonDenominator: int(w.commonDenominator), firstNumerator: int(w.firstNumerator), secondNumerator: int(w.secondNumerator), final: w.final.trim() || undefined };
  return Object.values(out).some((v) => v !== undefined) ? out : undefined;
}

export function WorkingFields({ value, onChange, a, b, c, d, disabled }: { value: WorkingDraft; onChange: (w: WorkingDraft) => void; a: number; b: number; c: number; d: number; disabled?: boolean }) {
  const { t } = useApp();
  const field = (key: keyof WorkingDraft, label: string, hint: string) => (
    <div className="space-y-1">
      <Label htmlFor={`w-${key}`}>{label}</Label>
      <Input id={`w-${key}`} inputMode="numeric" value={value[key]} disabled={disabled} onChange={(e) => onChange({ ...value, [key]: e.target.value })} placeholder={hint} className="tabular" />
    </div>
  );
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {field("commonDenominator", t("commonDenominator"), `${b}, ${d} → ?`)}
      {field("firstNumerator", t("firstNumerator"), `${a}/${b} → ?/…`)}
      {field("secondNumerator", t("secondNumerator"), `${c}/${d} → ?/…`)}
      {field("final", t("finalAnswer"), "?/?")}
    </div>
  );
}
