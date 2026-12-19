"use client";
import { useState } from "react";
import { CheckCircle2, Circle, HelpCircle, XCircle } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { api, type ApiError } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { ConceptPicker } from "@/components/learn/concept-picker";
import { QuestionPlayer } from "@/components/learn/question-player";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CONCEPTS } from "@/lib/engine/concepts/registry";
import type { ConceptId } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import type { transferReport } from "@/lib/services/studio";

type Report = Awaited<ReturnType<typeof transferReport>>;
const STAGES = [
  { en: "Your interest", bn: "তোমার আগ্রহ", sub: { en: "A story from something you like", bn: "তোমার পছন্দের গল্পে" } },
  { en: "New context", bn: "নতুন প্রসঙ্গ", sub: { en: "Different story, different numbers", bn: "অন্য গল্প, অন্য সংখ্যা" } },
  { en: "Exam format", bn: "পরীক্ষার ধাঁচ", sub: { en: "No story at all", bn: "কোনো গল্প নেই" } },
];
const VERDICT: Record<Report["verdict"], { en: string; bn: string; tone: "good" | "warn" | "bad" }> = {
  transfer_confirmed: { en: "Transfer confirmed: you solved it with a story, in a new context and in exam format, with your method shown each time.", bn: "ট্রান্সফার নিশ্চিত: গল্পে, নতুন প্রসঙ্গে আর পরীক্ষার ধাঁচে, প্রতিবার পদ্ধতিসহ।", tone: "good" },
  needs_independent_verification: { en: "You can do it inside the story, but not yet without it. The themed success doesn't count as mastery; practise the exam format next.", bn: "গল্পের মধ্যে পারছ, গল্প ছাড়া এখনও নয়। থিমের সাফল্য আয়ত্ত হিসেবে গোনা হয় না।", tone: "warn" },
  independent_but_not_contextual: { en: "You can do the exam format, but the story version tripped you up. Worth practising word problems.", bn: "পরীক্ষার ধাঁচে পারছ, কিন্তু গল্পের প্রশ্নে আটকেছ।", tone: "warn" },
  needs_practice: { en: "Not yet verified in any form. Your next practice will target the mistakes recorded here.", bn: "এখনও কোনো ধাঁচেই যাচাই হয়নি। পরের অনুশীলন এই ভুলগুলো ধরবে।", tone: "bad" },
  incomplete: { en: "Not all three stages are done yet.", bn: "তিনটি ধাপ এখনও শেষ হয়নি।", tone: "warn" },
};

export default function TransferPage() {
  const gate = useRequireRole("student");
  const { lang } = useApp();
  const [concept, setConcept] = useState<ConceptId>("fractions_add");
  const [stage, setStage] = useState<0 | 1 | 2 | 3>(0);
  const [answered, setAnswered] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  if (!gate.ok) return <PageSkeleton />;

  async function finish() {
    try {
      setReport(await api<Report>(`/api/transfer?concept=${concept}`));
    } catch (e) {
      setError(e as ApiError);
    }
  }

  const stepper = (
    <ol className="grid grid-cols-3 gap-2">
      {STAGES.map((s, i) => {
        const n = (i + 1) as 1 | 2 | 3;
        const done = stage > n || !!report;
        return (
          <li key={s.en} className={cn("rounded-2xl border p-3", stage === n && !report ? "border-accent bg-accent-soft" : done ? "border-success/30 bg-success-soft" : "border-line bg-white")}>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{lang === "en" ? `Stage ${n}` : `ধাপ ${n}`}</p>
            <p className="font-semibold">{s[lang]}</p>
            <p className="hidden text-[12px] text-muted sm:block">{s.sub[lang]}</p>
          </li>
        );
      })}
    </ol>
  );

  return (
    <div className="space-y-5">
      <section className="hero-soft rounded-[24px] border border-line p-6">
        <p className="text-[13px] font-medium text-accent">{lang === "en" ? "Interest Transfer Test" : "আগ্রহ ট্রান্সফার টেস্ট"}</p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight">{lang === "en" ? "Does it still work without the story?" : "গল্প ছাড়াও কি পারো?"}</h1>
        <p className="mt-1 text-[13.5px] text-muted">{lang === "en" ? "Success inside a theme never marks a concept as mastered on its own." : "শুধু থিমের মধ্যে সাফল্য কখনও আয়ত্ত হিসেবে গোনা হয় না।"}</p>
      </section>
      {stepper}
      {stage === 0 && !report && (
        <Card><CardContent className="space-y-4 p-5">
          <ConceptPicker value={concept} onChange={setConcept} />
          <Button size="lg" onClick={() => { setStage(1); setAnswered(false); }}>{lang === "en" ? `Start with ${CONCEPTS[concept].name.en}` : "শুরু করো"}</Button>
        </CardContent></Card>
      )}
      {stage > 0 && !report && (
        <>
          <QuestionPlayer key={stage} concept={concept} mode="practice" stage={stage as 1 | 2 | 3} controlledNext onRecorded={() => setAnswered(true)} />
          {answered && (
            <div className="flex justify-end">
              {stage < 3 ? <Button onClick={() => { setStage((s) => (s + 1) as 2 | 3); setAnswered(false); }}>{lang === "en" ? "Next stage" : "পরের ধাপ"}</Button>
                : <Button onClick={finish}>{lang === "en" ? "See transfer report" : "রিপোর্ট দেখো"}</Button>}
            </div>
          )}
        </>
      )}
      {error && <ErrorState error={error} />}
      {report && (
        <Card>
          <CardHeader><CardTitle>{lang === "en" ? "Transfer report" : "ট্রান্সফার রিপোর্ট"} · {CONCEPTS[concept].name[lang]}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {(["guided", "transfer", "formal"] as const).map((k, i) => {
              const s = report.stages[k];
              const Icon = !s ? Circle : s.verified ? CheckCircle2 : s.correct ? HelpCircle : XCircle;
              return (
                <div key={k} className="flex items-center gap-3 rounded-xl border border-line p-3 text-[14px]">
                  <Icon className={cn("size-5", !s ? "text-muted" : s.verified ? "text-success" : s.correct ? "text-warning" : "text-error")} />
                  <span className="font-medium">{STAGES[i][lang]}</span>
                  <span className="ml-auto text-muted">{!s ? "—" : s.verified ? (lang === "en" ? "right, method shown" : "ঠিক, পদ্ধতিসহ") : s.correct ? (lang === "en" ? "right, method not shown" : "ঠিক, পদ্ধতি ছাড়া") : (lang === "en" ? "wrong" : "ভুল")}</span>
                </div>
              );
            })}
            <p className={cn("rounded-2xl p-4 text-[14.5px]", { good: "bg-success-soft", warn: "bg-warning-soft", bad: "bg-error-soft" }[VERDICT[report.verdict].tone])}>{VERDICT[report.verdict][lang]}</p>
            <Button variant="secondary" onClick={() => { setReport(null); setStage(0); }}>{lang === "en" ? "Run again" : "আবার"}</Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
