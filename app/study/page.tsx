"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { BookOpen, ClipboardCheck, GraduationCap, Repeat } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { useApi } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { PageSkeleton } from "@/components/shared/states";
import { ConceptPicker } from "@/components/learn/concept-picker";
import { QuestionPlayer } from "@/components/learn/question-player";
import { ExamRunner } from "@/components/learn/exam-runner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CONCEPTS } from "@/lib/engine/concepts/registry";
import { MISCONCEPTIONS } from "@/lib/engine/misconceptions";
import { CONCEPT_IDS, MISCONCEPTION_CONCEPT, MISCONCEPTION_IDS, type ConceptId } from "@/lib/engine/types";
import { num } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Preferences, Profile } from "@/lib/validation";

type Mode = "learn" | "practice" | "exam";
const DURATIONS = [{ min: 10, q: 5 }, { min: 20, q: 8 }, { min: 30, q: 12 }];

export default function StudyPage() {
  return <Suspense fallback={<PageSkeleton />}><Study /></Suspense>;
}

function Study() {
  const gate = useRequireRole("student");
  const { lang } = useApp();
  const params = useSearchParams();
  const initial = params.get("concept");
  const [concept, setConcept] = useState<ConceptId>((CONCEPT_IDS as readonly string[]).includes(initial ?? "") ? (initial as ConceptId) : "fractions_add");
  const [mode, setMode] = useState<Mode>((["learn", "practice", "exam"] as const).find((m) => m === params.get("mode")) ?? "practice");
  const [duration, setDuration] = useState(DURATIONS[0]);
  const [running, setRunning] = useState(params.get("mode") === "practice" && !!initial);
  const { data: prof } = useApi<{ profile: Profile | null; preferences: Preferences | null }>(gate.ok ? "/api/profile" : null);
  if (!gate.ok) return <PageSkeleton />;

  const p = prof?.profile;
  const topics = MISCONCEPTION_IDS.filter((m) => MISCONCEPTION_CONCEPT[m] === concept);
  const MODES = [
    { id: "learn" as const, Icon: BookOpen, en: "Learn", bn: "শেখো", sub: { en: "Guided, with your themes and hints", bn: "থিম ও ইঙ্গিতসহ" } },
    { id: "practice" as const, Icon: Repeat, en: "Practice", bn: "অনুশীলন", sub: { en: "Adaptive, targets your stored mistakes", bn: "তোমার ভুল ধরে অভিযোজিত" } },
    { id: "exam" as const, Icon: ClipboardCheck, en: "Exam", bn: "পরীক্ষা", sub: { en: "Timed. No stories, hints or corrections until the end", bn: "সময় বাঁধা। শেষে ফল" } },
  ];

  if (running) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{CONCEPTS[concept].name[lang]}</Badge>
            <Badge tone="neutral">{MODES.find((m) => m.id === mode)![lang]}</Badge>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setRunning(false)}>{lang === "en" ? "Change session" : "সেশন বদলাও"}</Button>
        </div>
        {mode === "exam" ? <ExamRunner concept={concept} questions={duration.q} minutes={duration.min} onExit={() => setRunning(false)} /> : <QuestionPlayer concept={concept} mode={mode} />}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="hero-soft rounded-[24px] border border-line p-6">
        <p className="text-[13px] font-medium text-accent">{lang === "en" ? "Study Studio" : "স্টাডি স্টুডিও"}</p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight">{lang === "en" ? "What are we studying today?" : "আজ কী পড়ব?"}</h1>
        {p && (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-muted">
            <GraduationCap className="size-4" />
            {[p.goal.board, p.goal.track, p.goal.exam, p.goal.discipline].filter(Boolean).join(" · ") || p.educationLevel}
            <Link href="/settings" className="text-accent">{lang === "en" ? "edit" : "বদলাও"}</Link>
          </p>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader><CardTitle>{lang === "en" ? "Subject and chapter" : "বিষয় ও অধ্যায়"}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <ConceptPicker value={concept} onChange={setConcept} subjects={p?.subjects} />
            <div>
              <p className="mb-1.5 text-[12px] font-medium uppercase tracking-wide text-muted">{lang === "en" ? "Topics the engine checks in this chapter" : "এই অধ্যায়ে যা যাচাই হয়"}</p>
              <ul className="flex flex-wrap gap-1.5">{topics.map((m) => <li key={m}><Badge tone="neutral">{MISCONCEPTIONS[m].name[lang]}</Badge></li>)}</ul>
            </div>
            <p className="text-[12.5px] text-muted">{lang === "en" ? "Difficulty is adaptive: it steps up only after you show your method on a verified answer." : "কঠিনতা অভিযোজিত: পদ্ধতি দেখিয়ে ঠিক উত্তর দিলে তবেই বাড়ে।"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{lang === "en" ? "Mode" : "মোড"}</CardTitle></CardHeader>
          <CardContent className="space-y-2.5">
            {MODES.map((m) => (
              <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}
                className={cn("flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition", mode === m.id ? "border-accent bg-accent-soft" : "border-line bg-white hover:border-accent/40")}>
                <m.Icon className="mt-0.5 size-5 text-accent" />
                <span><span className="block font-semibold">{m[lang]}</span><span className="block text-[12.5px] text-muted">{m.sub[lang]}</span></span>
              </button>
            ))}
            {mode === "exam" && (
              <fieldset className="pt-2">
                <legend className="mb-2 text-[13px] font-medium">{lang === "en" ? "Duration" : "সময়"}</legend>
                <div className="flex gap-2">
                  {DURATIONS.map((d) => (
                    <button key={d.min} type="button" aria-pressed={duration.min === d.min} onClick={() => setDuration(d)}
                      className={cn("flex-1 rounded-xl border px-3 py-2 text-[13px]", duration.min === d.min ? "border-accent bg-accent text-white" : "border-line bg-white")}>
                      {num(lang, d.min)} {lang === "en" ? "min" : "মিনিট"}<span className="block text-[11px] opacity-80">{num(lang, d.q)} {lang === "en" ? "questions" : "প্রশ্ন"}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            <Button size="lg" className="mt-2 w-full" onClick={() => setRunning(true)}>{lang === "en" ? "Start session" : "সেশন শুরু"}</Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

