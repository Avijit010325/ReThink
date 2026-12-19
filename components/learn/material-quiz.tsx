"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Eye, Quote, RotateCcw, X } from "lucide-react";
import { api, type ApiError } from "@/components/shared/api";
import { Panel } from "@/components/shared/dash";
import { useApp } from "@/components/shared/providers";
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import { num } from "@/lib/i18n";
import type { answerQuiz, materialQuiz } from "@/lib/services/material";
import { cn } from "@/lib/utils";

type Quiz = Awaited<ReturnType<typeof materialQuiz>>;
type Result = Awaited<ReturnType<typeof answerQuiz>>;

const ORIGIN = {
  printed: { en: "Printed in your material", bn: "তোমার নোটে ছাপা প্রশ্ন" },
  text: { en: "Fill the gap with the word your material uses", bn: "তোমার নোটের শব্দ দিয়ে ফাঁকা জায়গা পূরণ করো" },
  ai: { en: "Written by Gemini from your material", bn: "তোমার নোট থেকে Gemini-র লেখা" },
};

/** Revision questions drawn from one saved material. Marked on the server; never counted towards mastery. */
export function MaterialQuiz({ id, title, onBack }: { id: string; title: string; onBack: () => void }) {
  const { lang } = useApp();
  const en = lang === "en";
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [at, setAt] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [written, setWritten] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let live = true;
    api<Quiz>("/api/material/quiz", { method: "POST", json: { id } }).then((q) => live && setQuiz(q), (e: ApiError) => live && setError(e));
    return () => { live = false; };
  }, [id]);
  useEffect(() => { if (at > 0) heading.current?.focus(); }, [at]);

  const back = <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft /> {en ? "Back to my material" : "আমার নোটে ফেরো"}</Button>;
  if (!quiz) return error ? <div className="space-y-4">{back}<ErrorState error={error} /></div> : <PageSkeleton />;

  const total = quiz.questions.length;
  const go = (n: number) => { setAt(n); setChoice(null); setWritten(""); setResult(null); setError(null); };

  if (total === 0 || at >= total) {
    const right = Object.values(marks).filter(Boolean).length;
    const answered = Object.keys(marks).length;
    return (
      <div className="space-y-4">
        {back}
        <Panel title={title}>
          <h1 ref={heading} tabIndex={-1} className="text-[22px] font-semibold tracking-tight outline-none">
            {total === 0 ? (en ? "No questions found in this one" : "এখানে প্রশ্ন পাওয়া যায়নি") : en ? `You got ${right} of ${answered} right` : `${num(lang, answered)}টির মধ্যে ${num(lang, right)}টি ঠিক`}
          </h1>
          <p className="mt-1 text-[13.5px] text-muted">
            {total === 0
              ? en ? "Full sentences or numbered questions work best." : "পুরো বাক্য বা নম্বর দেওয়া প্রশ্ন থাকলে ভালো হয়।"
              : en ? "This is revision of your own notes, so it doesn't change your mastery record." : "এটা নিজের নোট ঝালানো, তাই দক্ষতার রেকর্ড বদলায় না।"}
          </p>
          {total > 0 && <Button className="mt-4" onClick={() => { setMarks({}); go(0); }}><RotateCcw /> {en ? "Try again" : "আবার করো"}</Button>}
        </Panel>
      </div>
    );
  }

  const q = quiz.questions[at];
  const open = q.options.length === 0;
  const selfCheck = result !== null && result.correct === null;

  async function check() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<Result>("/api/material/quiz/answer", { method: "POST", json: { id, question: q.id, choice } });
      setResult(r);
      if (r.correct !== null) setMarks((m) => ({ ...m, [q.id]: r.correct! }));
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(false);
    }
  }
  const selfMark = (ok: boolean) => { setMarks((m) => ({ ...m, [q.id]: ok })); go(at + 1); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {back}
        <span className="min-w-0 truncate text-[12.5px] text-muted">{title} · {en ? "question" : "প্রশ্ন"} {num(lang, at + 1)}/{num(lang, total)}</span>
      </div>
      <Panel title={en ? "Questions from your material" : "তোমার নোট থেকে প্রশ্ন"}>
        <Badge tone="accent">{ORIGIN[q.origin][lang]}</Badge>
        <h1 ref={heading} tabIndex={-1} className="mt-3 text-[18px] font-medium leading-relaxed outline-none">{q.prompt}</h1>

        {open ? (
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="quiz-answer">{en ? "Your answer" : "তোমার উত্তর"}</Label>
            <Textarea id="quiz-answer" rows={4} maxLength={2000} value={written} disabled={!!result} onChange={(e) => setWritten(e.target.value)} />
          </div>
        ) : (
          <fieldset className="mt-4 grid gap-2 sm:grid-cols-2" disabled={!!result}>
            <legend className="sr-only">{en ? "Choose one answer" : "একটা উত্তর বাছো"}</legend>
            {q.options.map((o, i) => {
              const right = result?.answer === i, wrong = !!result && result.correct === false && choice === i;
              return (
                <label key={o} className={cn("flex min-w-0 items-center gap-3 rounded-xl border px-4 py-3 text-[14.5px] transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/60", !result && "cursor-pointer hover:border-accent",
                  right ? "border-success bg-success-soft" : wrong ? "border-error bg-error-soft" : choice === i ? "border-accent bg-accent-soft" : "border-line bg-white")}>
                  <input type="radio" name={`q-${q.id}`} className="size-4 shrink-0 accent-[var(--color-accent)]" checked={choice === i} onChange={() => setChoice(i)} />
                  <span className="min-w-0 break-words">{o}</span>
                  {right && <Check className="ml-auto size-4 shrink-0 text-success" aria-label={en ? "right answer" : "ঠিক উত্তর"} />}
                  {wrong && <X className="ml-auto size-4 shrink-0 text-error" aria-label={en ? "your answer, not right" : "তোমার উত্তর, ঠিক নয়"} />}
                </label>
              );
            })}
          </fieldset>
        )}

        <div aria-live="polite">
          {result && (
            <div className="mt-4 space-y-2">
              {result.correct !== null && <p className={cn("text-[15px] font-semibold", result.correct ? "text-success" : "text-error")}>{result.correct ? (en ? "Correct" : "ঠিক") : (en ? "Not quite" : "ঠিক হয়নি")}</p>}
              {result.passage ? (
                <div className="rounded-xl bg-black/[0.03] px-4 py-3">
                  <p className="flex items-center gap-1.5 text-[12px] font-medium text-muted"><Quote className="size-3.5" /> {selfCheck ? (en ? "Closest part of your material. Compare it with your answer." : "তোমার নোটের সবচেয়ে কাছের অংশ। উত্তরের সঙ্গে মেলাও।") : (en ? "From your material" : "তোমার নোট থেকে")}</p>
                  <p className="mt-1 whitespace-pre-line text-[14px]">{result.passage}</p>
                </div>
              ) : selfCheck && <p className="text-[13.5px] text-muted">{en ? "Your material doesn't seem to answer this one. Check it in your book or with your teacher." : "তোমার নোটে এর উত্তর পাওয়া যায়নি। বই বা শিক্ষকের কাছে মিলিয়ে নাও।"}</p>}
            </div>
          )}
        </div>
        {error && <div className="mt-3"><ErrorState error={error} /></div>}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {!result && <Button variant="ghost" onClick={() => go(at + 1)}>{en ? "Skip" : "বাদ দাও"}</Button>}
          {!result && <Button onClick={check} disabled={busy || (open ? !written.trim() : choice === null)}>{q.markable ? (en ? "Check my answer" : "উত্তর দেখো") : <><Eye /> {en ? "Compare with my material" : "নোটের সঙ্গে মেলাও"}</>}</Button>}
          {selfCheck && <Button variant="secondary" onClick={() => selfMark(false)}>{en ? "I missed it" : "পারিনি"}</Button>}
          {selfCheck && <Button onClick={() => selfMark(true)}>{en ? "I got it right" : "ঠিক পেরেছি"}</Button>}
          {result && !selfCheck && <Button onClick={() => go(at + 1)}>{at + 1 < total ? (en ? "Next question" : "পরের প্রশ্ন") : (en ? "See my score" : "ফল দেখো")} <ArrowRight /></Button>}
        </div>
      </Panel>
    </div>
  );
}
