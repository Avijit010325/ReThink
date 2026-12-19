"use client";
import { motion, useReducedMotion } from "framer-motion";
import { AlertCircle, CheckCircle2, HelpCircle, Sparkles, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AnswerText } from "@/components/shared/math";
import { useApp } from "@/components/shared/providers";
import { MISCONCEPTIONS } from "@/lib/engine/misconceptions";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { AttemptData } from "@/lib/validation";

export function ResultPanel({ r }: { r: AttemptData }) {
  const { t, lang } = useApp();
  const reduce = useReducedMotion();
  const d = r.diagnosis;
  const kind = d.result === "correct" ? (r.understanding.status === "verified" ? "verified" : "unverified") : d.clarificationRequired ? "clarify" : d.result;
  const look = {
    verified: { Icon: CheckCircle2, cls: "border-success/30 bg-success-soft", icon: "text-success", title: `${t("correct")} · ${t("understandingVerified")}` },
    unverified: { Icon: AlertCircle, cls: "border-warning/30 bg-warning-soft", icon: "text-warning", title: t("understandingUnverified") },
    correct_unsimplified: { Icon: AlertCircle, cls: "border-warning/30 bg-warning-soft", icon: "text-warning", title: t("correctUnsimplified") },
    incorrect: { Icon: XCircle, cls: "border-error/25 bg-error-soft", icon: "text-error", title: t("incorrect") },
    clarify: { Icon: HelpCircle, cls: "border-accent/25 bg-accent-soft", icon: "text-accent", title: t("clarifyTitle") },
    invalid: { Icon: AlertCircle, cls: "border-line bg-white", icon: "text-muted", title: t("invalid") },
    correct: { Icon: CheckCircle2, cls: "border-success/30 bg-success-soft", icon: "text-success", title: t("correct") },
  }[kind as "verified"];

  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}
      className={cn("rounded-2xl border p-5", look.cls)} aria-live="polite"
    >
      <div className="flex flex-wrap items-center gap-2">
        <look.Icon className={cn("size-5", look.icon)} />
        <h2 className="text-[16px] font-semibold">{look.title}</h2>
        {d.correctAnswer && <span className="ml-auto text-[13px] text-muted">{t("correctAnswer")}: <b className="text-ink"><AnswerText value={d.correctAnswer} lang={lang} /></b></span>}
        {r.duplicate && <Badge tone="neutral">already recorded</Badge>}
      </div>

      <p className="mt-3 text-[15px] leading-relaxed">{r.feedback.text}</p>
      <p className="mt-1 flex items-center gap-1 text-[11px] text-muted">{r.feedback.source === "gemini" && <Sparkles className="size-3" />}{r.feedback.source === "gemini" ? t("feedbackAi") : t("feedbackDeterministic")}</p>

      {(d.confirmed || d.candidates.length > 0) && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-muted">{d.confirmed ? t("confirmed") : t("candidates")}:</span>
          {(d.confirmed ? [d.confirmed] : d.candidates).map((k) => <Badge key={k} tone={d.confirmed ? "error" : "warning"}>{k} · {MISCONCEPTIONS[k].name[lang]}</Badge>)}
        </div>
      )}
      {d.clarification && <p className="mt-3 rounded-xl bg-white/70 p-3 text-[14px]">{d.clarification[lang]}</p>}

      <details className="mt-4 text-[13px]">
        <summary className="cursor-pointer text-muted">{t("evidence")}</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {d.evidence.map((e, i) => <li key={i}>{e}</li>)}
          {r.understanding.checks.map((e, i) => <li key={`u${i}`}>{e}</li>)}
        </ul>
      </details>

      {r.aiReading && (
        <div className="mt-3 rounded-xl border border-line bg-white/70 p-3 text-[13px]">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{t("aiReading")}</p>
          <p className="mt-1">{r.aiReading.summary}</p>
          {r.aiReading.describesValidMethod && r.understanding.status !== "verified" && <p className="mt-1 text-accent">{t("workingRequired")}</p>}
        </div>
      )}

      {r.transitions.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {r.transitions.map((x) => (
            <li key={x.id + x.to} className="flex items-center justify-between rounded-xl bg-white/70 px-3 py-2 text-[13px]">
              <span>{MISCONCEPTIONS[x.id].name[lang]}</span>
              <span className="text-muted">{x.from ? t(`status${x.from}` as MessageKey) : "—"} → <b className="text-ink">{t(`status${x.to}` as MessageKey)}</b></span>
            </li>
          ))}
        </ul>
      )}
    </motion.section>
  );
}
