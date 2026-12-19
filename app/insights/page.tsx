"use client";
import Link from "next/link";
import { Info, SlidersHorizontal } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { useApi } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { num } from "@/lib/i18n";
import type { learningInsights } from "@/lib/services/insights";

type Data = Awaited<ReturnType<typeof learningInsights>>;
type Cell = Data["byConcept"][number]["overall"];
const FORMAT_NAME: Record<string, { en: string; bn: string }> = {
  guided_theme: { en: "Interest theme", bn: "আগ্রহের থিম" },
  transfer: { en: "New context", bn: "নতুন প্রসঙ্গ" },
  visual: { en: "Visual", bn: "ছবি" },
  standard: { en: "Standard", bn: "সাধারণ" },
  formal: { en: "Exam format", bn: "পরীক্ষার ধাঁচ" },
};

function Bar({ label, c, min }: { label: string; c: Cell; min: number }) {
  const { lang } = useApp();
  return (
    <div className="grid grid-cols-[minmax(110px,160px)_1fr_auto] items-center gap-3 text-[13.5px]">
      <span>{label}</span>
      {c.enough && c.accuracy !== null ? (
        <div className="relative h-3 overflow-hidden rounded-full bg-accent/10" role="img" aria-label={`${c.accuracy}% correct, ${c.verifiedRate}% verified`}>
          <div className="absolute inset-y-0 left-0 rounded-full bg-accent/35" style={{ width: `${c.accuracy}%` }} />
          <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${c.verifiedRate}%` }} />
        </div>
      ) : (
        <span className="text-[12px] text-muted">{lang === "en" ? `${c.attempts} of ${min} attempts needed` : `${num(lang, c.attempts)} / ${num(lang, min)} চেষ্টা দরকার`}</span>
      )}
      <span className="tabular w-24 text-right text-[12.5px] text-muted">{c.enough ? `${num(lang, c.accuracy!)}% · ${num(lang, c.attempts)}` : num(lang, c.attempts)}</span>
    </div>
  );
}

export default function InsightsPage() {
  const gate = useRequireRole("student");
  const { lang } = useApp();
  const { data, error, loading, reload } = useApi<Data>(gate.ok ? "/api/insights" : null);
  if (!gate.ok || (loading && !data)) return <PageSkeleton />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{lang === "en" ? "Learning Insights" : "শেখার অন্তর্দৃষ্টি"}</h1>
          <p className="mt-1 text-[13px] text-muted">{lang === "en" ? `From ${data.totalAttempts} of your own attempts.` : `তোমার নিজের ${num(lang, data.totalAttempts)}টি চেষ্টা থেকে।`}</p>
        </div>
        <Button asChild variant="subtle"><Link href="/settings"><SlidersHorizontal /> {lang === "en" ? "Change my personalisation" : "ব্যক্তিগতকরণ বদলাও"}</Link></Button>
      </div>
      <p className="flex items-start gap-2 rounded-2xl bg-accent-soft/60 p-4 text-[13px]"><Info className="mt-0.5 size-4 shrink-0 text-accent" /> {data.caveat}</p>

      {!data.enoughOverall && (
        <EmptyState title={lang === "en" ? "Complete more questions to discover your learning patterns." : "তোমার শেখার ধরন জানতে আরও প্রশ্ন করো।"} body={lang === "en" ? `Patterns appear after ${data.minSample} answered questions in a group.` : `একটি দলে ${num(lang, data.minSample)}টি প্রশ্নের পরে ধরন দেখা যায়।`}
          action={<Button asChild><Link href="/study">{lang === "en" ? "Practise now" : "এখন অনুশীলন"}</Link></Button>} />
      )}

      {data.enoughOverall && (
        <div className="flex items-center gap-4 text-[12px] text-muted">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded-full bg-accent/35" /> {lang === "en" ? "correct" : "ঠিক"}</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded-full bg-accent" /> {lang === "en" ? "verified (method shown)" : "যাচাই করা (পদ্ধতিসহ)"}</span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {data.byConcept.map((c) => (
          <Card key={c.concept}>
            <CardHeader><CardTitle>{c.name[lang]}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <Bar label={lang === "en" ? "Overall" : "সব মিলিয়ে"} c={c.overall} min={data.minSample} />
              <div className="space-y-2">
                <p className="text-[12px] font-medium uppercase tracking-wide text-muted">{lang === "en" ? "By format" : "ধাঁচ অনুযায়ী"}</p>
                {c.formats.map((f) => <Bar key={f.format} label={FORMAT_NAME[f.format][lang]} c={f} min={data.minSample} />)}
              </div>
              {c.themes.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[12px] font-medium uppercase tracking-wide text-muted">{lang === "en" ? "By theme" : "থিম অনুযায়ী"}</p>
                  {c.themes.map((t) => <Bar key={t.theme} label={t.name[lang]} c={t} min={data.minSample} />)}
                </div>
              )}
              {c.guided.enough && c.independent.enough && (
                <p className="text-[12.5px] text-muted">{lang === "en"
                  ? `With guidance (themes, visuals): ${c.guided.accuracy}% correct. Independently (standard, exam format): ${c.independent.accuracy}%. This is an observation, not a cause.`
                  : `সাহায্যসহ: ${num(lang, c.guided.accuracy!)}% ঠিক। নিজে নিজে: ${num(lang, c.independent.accuracy!)}%। এটা পর্যবেক্ষণ, কারণ নয়।`}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{lang === "en" ? "Recurring mistakes" : "বারবার হওয়া ভুল"}</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {data.recurring.length === 0 ? <p className="text-[13px] text-muted">{lang === "en" ? "None seen more than once." : "কোনোটা একবারের বেশি নয়।"}</p> : data.recurring.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 text-[14px]"><span>{r.name[lang]} · {num(lang, r.occurrences)}×</span><StatusBadge status={r.status} /></div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{lang === "en" ? "Attempts until mastered" : "আয়ত্ত হতে কত চেষ্টা"}</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {data.toMastery.length === 0 ? <p className="text-[13px] text-muted">{lang === "en" ? "Nothing mastered yet." : "এখনও কিছু আয়ত্ত হয়নি।"}</p> : data.toMastery.map((m) => (
              <div key={m.id} className="flex justify-between text-[14px]"><span>{m.name[lang]}</span><span className="tabular text-muted">{num(lang, m.attempts)}</span></div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
