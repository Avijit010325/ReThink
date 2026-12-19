"use client";
import { AnimatePresence } from "framer-motion";
import { useState } from "react";
import { ArrowLeft, Lock } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { useApi } from "@/components/shared/api";
import { Panel } from "@/components/shared/dash";
import { useApp } from "@/components/shared/providers";
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { MaterialQuiz } from "@/components/learn/material-quiz";
import { QuestionPlayer } from "@/components/learn/question-player";
import { Button } from "@/components/ui/button";
import type { ConceptId } from "@/lib/engine/types";
import { num } from "@/lib/i18n";
import { MaterialCard } from "@/components/material/material-card";
import { ReviewDraft } from "@/components/material/review-draft";
import { Uploader } from "@/components/material/uploader";
import type { Draft, Material } from "@/components/material/types";

export default function MaterialPage() {
  const gate = useRequireRole("student");
  const { lang } = useApp();
  const { data, error, loading, reload } = useApi<{ materials: Material[] }>(gate.ok ? "/api/material" : null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [quiz, setQuiz] = useState<{ id: string; title: string } | null>(null);
  const [playing, setPlaying] = useState<{ material: Material; index: number } | null>(null);

  if (!gate.ok || (loading && !data)) return <PageSkeleton />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  if (quiz) return <MaterialQuiz key={quiz.id} id={quiz.id} title={quiz.title} onBack={() => { setQuiz(null); reload(); }} />;

  if (playing) {
    const p = playing.material.problems[playing.index];
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={() => setPlaying(null)}><ArrowLeft /> {lang === "en" ? "Back to my material" : "আমার নোটে ফেরো"}</Button>
          <span className="text-[12.5px] text-muted">{playing.material.title} · {lang === "en" ? "problem" : "প্রশ্ন"} {num(lang, playing.index + 1)}/{num(lang, playing.material.problems.length)}</span>
        </div>
        <p className="rounded-xl bg-black/[0.03] px-3.5 py-2.5 text-[13px] text-muted">“{p.source}”</p>
        <QuestionPlayer key={`${playing.material.id}-${playing.index}`} concept={p.concept as ConceptId} mode="practice" source={{ materialId: playing.material.id, index: playing.index }}
          badge={{ en: "From your material", bn: "তোমার নোট থেকে" }} controlledNext />
        {playing.index + 1 < playing.material.problems.length && (
          <div className="flex justify-end"><Button onClick={() => setPlaying({ ...playing, index: playing.index + 1 })}>{lang === "en" ? "Next problem" : "পরের প্রশ্ন"}</Button></div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="hero rounded-[20px] p-6">
        <p className="text-[12.5px] font-medium text-accent">{lang === "en" ? "My material" : "আমার নোট"}</p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight">{lang === "en" ? "Practise from your own notes" : "নিজের নোট থেকে অনুশীলন"}</h1>
        <p className="mt-1 max-w-2xl text-[13.5px] text-muted">
          {lang === "en"
            ? "Upload a textbook page, worksheet or your notes. You check the text, then ReThink asks you questions from it. Fraction and probability problems it finds also go into your mistake memory."
            : "পাঠ্যবইয়ের পাতা, ওয়ার্কশিট বা নোট আপলোড করো। লেখাটা তুমি মিলিয়ে নাও, তারপর ReThink সেখান থেকেই প্রশ্ন করবে।"}
        </p>
        <p className="mt-3 flex items-center gap-1.5 text-[12px] text-muted"><Lock className="size-3.5" /> {lang === "en" ? "Private to you. The file itself isn't stored, only the text you confirm. Delete it any time." : "শুধু তোমার। ফাইল রাখা হয় না, শুধু তোমার মিলিয়ে নেওয়া লেখা।"}</p>
      </section>

      <AnimatePresence mode="wait">
        {draft ? (
          <ReviewDraft key="review" draft={draft} setDraft={setDraft} onSaved={(m) => { setDraft(null); reload(); if (m.questions > 0) setQuiz({ id: m.id, title: m.title }); }} />
        ) : (
          <Uploader key="upload" onDraft={setDraft} />
        )}
      </AnimatePresence>

      <Panel title={lang === "en" ? "Saved material" : "রাখা নোট"} tools={<span className="text-[12px] text-muted">{num(lang, data?.materials.length ?? 0)}</span>}>
        {!data?.materials.length ? (
          <p className="text-[13px] text-muted">{lang === "en" ? "Nothing saved yet." : "এখনও কিছু রাখা নেই।"}</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {data.materials.map((m) => <MaterialCard key={m.id} m={m} onQuiz={() => setQuiz({ id: m.id, title: m.title })} onPlay={(index) => setPlaying({ material: m, index })} onDeleted={reload} />)}
          </ul>
        )}
      </Panel>
    </div>
  );
}
