"use client";
// Shows what was found in the text before saving: questions, chapters and problems ReThink can mark exactly.
import { ListChecks, ScanText, Sparkles } from "lucide-react";
import { useApp } from "@/components/shared/providers";
import { Badge } from "@/components/ui/badge";
import { num } from "@/lib/i18n";
import type { Analysis } from "@/components/material/types";

export function AnalysisPreview({ analysis: a }: { analysis: Analysis }) {
  const { lang } = useApp();
  return (
    <div className="mt-4 grid gap-3 md:grid-cols-2">
      <p role="status" className="flex items-center gap-2 rounded-xl bg-accent-soft px-3.5 py-2.5 text-[13.5px] font-medium text-accent md:col-span-2">
        <ListChecks className="size-4 shrink-0" />
        {a.questions > 0
          ? lang === "en" ? `${a.questions} question${a.questions === 1 ? "" : "s"} ready from this material. Save it to start.` : `এই নোট থেকে ${num(lang, a.questions)}টি প্রশ্ন তৈরি। রাখলেই শুরু।`
          : lang === "en" ? "No questions yet. Full sentences or numbered questions work best." : "এখনও প্রশ্ন পাওয়া যায়নি। পুরো বাক্য বা নম্বর দেওয়া প্রশ্ন থাকলে ভালো হয়।"}
      </p>
      <div className="rounded-xl border border-line bg-white p-3">
        <p className="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wide text-muted"><ScanText className="size-3.5" /> {lang === "en" ? "Topics found" : "পাওয়া বিষয়"}</p>
        {a.chapters.length === 0 ? <p className="mt-1.5 text-[13px] text-muted">{lang === "en" ? "Not one of ReThink's built-in chapters. You still get questions from it." : "কোনো অধ্যায় মেলেনি।"}</p> : (
          <ul className="mt-1.5 space-y-1.5">{a.chapters.map((c) => <li key={c.concept} className="text-[13px]"><Badge tone="accent">{c.name[lang]}</Badge> <span className="text-[11.5px] text-muted">{lang === "en" ? "because of" : "কারণ"}: {c.matched.join(", ")}</span></li>)}</ul>
        )}
      </div>
      <div className="rounded-xl border border-line bg-white p-3">
        <p className="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wide text-muted"><Sparkles className="size-3.5" /> {lang === "en" ? "Maths for your mistake memory" : "ভুলের স্মৃতিতে যাবে যে অঙ্ক"} · {num(lang, a.problems.length)}</p>
        {a.problems.length === 0 ? <p className="mt-1.5 text-[13px] text-muted">{lang === "en" ? "None found. Fraction sums (3/4 + 2/5) and coloured-ball probability questions are recognised." : "কিছু পাওয়া যায়নি।"}</p> : (
          <ul className="mt-1.5 flex flex-wrap gap-1.5">{a.problems.map((p) => <li key={p.label}><Badge tone="neutral"><span className="tabular">{p.label}</span></Badge></li>)}</ul>
        )}
      </div>
    </div>
  );
}
