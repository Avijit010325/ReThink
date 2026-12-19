"use client";
import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { MessageKey } from "@/lib/i18n";
import { num } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { MisconceptionView } from "@/lib/validation";
import { useApp } from "./providers";

const TONE = { NEW: "warning", ACTIVE: "error", PRACTICING: "accent", VERIFICATION_REQUIRED: "warning", MASTERED: "success", REOPENED: "error" } as const;

export function StatusBadge({ status }: { status: MisconceptionView["status"] }) {
  const { t } = useApp();
  return <Badge tone={TONE[status]}>{t(`status${status}` as MessageKey)}</Badge>;
}

/** Identified → Practicing → Verified → Mastered. "Mastered" lights only once Geniffy's memory has been corrected. */
export function Progression({ m, compact }: { m: MisconceptionView; compact?: boolean }) {
  const { t, lang } = useApp();
  const steps: { key: MessageKey; on: boolean; note?: string }[] = [
    { key: "stepIdentified", on: m.progression.identified },
    { key: "stepPracticing", on: m.progression.practicing, note: `${num(lang, m.verificationsDone)}/${num(lang, m.verificationsRequired)}` },
    { key: "stepVerified", on: m.progression.verified },
    { key: "stepMastered", on: m.progression.mastered },
  ];
  return (
    <div>
      <ol className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-1" aria-label={t("mastery")}>
        {steps.map((s, i) => (
          <li key={s.key} className="flex min-w-0 items-center gap-1.5 sm:flex-1 sm:gap-1">
            <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px]", s.on ? "border-success bg-success text-white" : "border-line bg-white text-muted")} aria-hidden>
              {s.on ? <Check className="size-3" /> : i + 1}
            </span>
            {!compact && <span className={cn("truncate text-[12px]", s.on ? "font-medium text-ink" : "text-muted")}>{t(s.key)}{s.note && i === 1 ? ` ${s.note}` : ""}</span>}
            {i < steps.length - 1 && <span className={cn("hidden h-px flex-1 sm:block", steps[i + 1].on ? "bg-success" : "bg-line")} />}
            <span className="sr-only">{s.on ? "done" : "not yet"}</span>
          </li>
        ))}
      </ol>
      {m.correction.pending && <p className="mt-2 text-[12px] text-warning">{t("correctionPending")}</p>}
    </div>
  );
}
