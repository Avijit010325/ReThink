"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, GripVertical, HelpCircle, XCircle } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { api, type ApiError } from "@/components/shared/api";
import { Frac } from "@/components/shared/math";
import { useApp } from "@/components/shared/providers";
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { ConceptPicker } from "@/components/learn/concept-picker";
import { QuestionPlayer } from "@/components/learn/question-player";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ConceptId } from "@/lib/engine/types";
import { num } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { orderCheck, orderNew, spotCheck, spotNew } from "@/lib/services/challenge";

export default function ChallengePage() {
  const gate = useRequireRole("student");
  const { lang } = useApp();
  if (!gate.ok) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <section className="hero-soft rounded-[24px] border border-line p-6">
        <p className="text-[13px] font-medium text-accent">{lang === "en" ? "Visual Challenge" : "ভিজ্যুয়াল চ্যালেঞ্জ"}</p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight">{lang === "en" ? "See it, then prove it" : "দেখো, তারপর প্রমাণ করো"}</h1>
        <p className="mt-1 text-[13.5px] text-muted">{lang === "en" ? "Every outcome is saved to your memory. Visual answers help, but only an exam-format answer can confirm mastery." : "প্রতিটি ফল মেমরিতে রাখা হয়। ছবির উত্তর সাহায্য করে, কিন্তু আয়ত্ত নিশ্চিত হয় শুধু পরীক্ষার ধাঁচের উত্তরে।"}</p>
      </section>
      <Tabs defaultValue="spot">
        <TabsList className="flex-wrap">
          <TabsTrigger value="spot">{lang === "en" ? "Spot the mistake" : "ভুল খোঁজো"}</TabsTrigger>
          <TabsTrigger value="order">{lang === "en" ? "Order the fractions" : "ভগ্নাংশ সাজাও"}</TabsTrigger>
          <TabsTrigger value="wheel">{lang === "en" ? "Probability wheel" : "সম্ভাবনার চাকা"}</TabsTrigger>
          <TabsTrigger value="stack">{lang === "en" ? "Stack prediction" : "স্ট্যাক অনুমান"}</TabsTrigger>
          <TabsTrigger value="quick">{lang === "en" ? "Quick Challenge" : "দ্রুত চ্যালেঞ্জ"}</TabsTrigger>
        </TabsList>
        <TabsContent value="spot" className="mt-4"><Spot /></TabsContent>
        <TabsContent value="order" className="mt-4"><Order /></TabsContent>
        <TabsContent value="wheel" className="mt-4"><QuestionPlayer concept="probability_basic" mode="practice" visual /></TabsContent>
        <TabsContent value="stack" className="mt-4"><QuestionPlayer concept="stack_lifo" mode="practice" visual /></TabsContent>
        <TabsContent value="quick" className="mt-4"><Quick /></TabsContent>
      </Tabs>
    </div>
  );
}

type SpotItem = Awaited<ReturnType<typeof spotNew>>;
type SpotResult = Awaited<ReturnType<typeof spotCheck>>;
const SPOT_LABEL: Record<SpotItem["options"][number], { en: string; bn: string }> = {
  numerator_addition: { en: "Numerators added wrongly", bn: "লব ভুলভাবে যোগ" },
  denominator_addition: { en: "Denominators were added", bn: "হর যোগ করা হয়েছে" },
  incorrect_simplification: { en: "Wrong simplification", bn: "ভুল সরলীকরণ" },
  no_mistake: { en: "No mistake", bn: "কোনো ভুল নেই" },
};

function Spot() {
  const { lang } = useApp();
  const [item, setItem] = useState<SpotItem | null>(null);
  const [choice, setChoice] = useState<SpotItem["options"][number] | null>(null);
  const [reasoning, setReasoning] = useState("");
  const [result, setResult] = useState<SpotResult | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const attemptId = useRef("");
  const load = () =>
    api<SpotItem>("/api/challenge/spot", { method: "POST", json: { action: "new", lang } }).then(
      (x) => { setItem(x); setChoice(null); setReasoning(""); setResult(null); attemptId.current = crypto.randomUUID(); },
      (e: ApiError) => setError(e),
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load one item on mount; a language switch must not replace the question
  useEffect(() => { void load(); }, []);

  async function check() {
    if (!item || !choice) return;
    setBusy(true);
    try {
      setResult(await api<SpotResult>("/api/challenge/spot", { method: "POST", json: { action: "check", token: item.token, attemptId: attemptId.current, choice, reasoning } }));
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(false);
    }
  }

  if (error && !item) return <ErrorState error={error} onRetry={() => { setError(null); void load(); }} />;
  if (!item) return <Skeleton className="h-64" />;
  const done = !!result && !result.needReasoning;
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <p className="text-[15px]">{lang === "en" ? "A student solved this. Which step went wrong?" : "এক ছাত্র এটি করেছে। কোন ধাপে ভুল?"}</p>
        <div className="flex items-center gap-2 text-[20px]"><Frac n={item.a} d={item.b} lang={lang} /> <span>+</span> <Frac n={item.c} d={item.d} lang={lang} /></div>
        <ol className="space-y-2">
          {item.steps.map((s, i) => <li key={i} className="flex gap-3 rounded-xl border border-line bg-white px-3 py-2 text-[14px]"><span className="tabular text-muted">{num(lang, i + 1)}</span>{s[lang]}</li>)}
        </ol>
        <fieldset disabled={done}>
          <legend className="mb-2 text-[13px] font-medium">{lang === "en" ? "The mistake is…" : "ভুলটা হল…"}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {item.options.map((o) => (
              <button key={o} type="button" aria-pressed={choice === o} onClick={() => setChoice(o)}
                className={cn("rounded-xl border px-3 py-2.5 text-left text-[14px]", choice === o ? "border-accent bg-accent-soft" : "border-line bg-white")}>{SPOT_LABEL[o][lang]}</button>
            ))}
          </div>
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="spot-r">{lang === "en" ? "Why? (required before you confirm)" : "কেন? (নিশ্চিত করার আগে লিখতে হবে)"}</Label>
          <Textarea id="spot-r" value={reasoning} onChange={(e) => setReasoning(e.target.value)} disabled={done} />
        </div>
        {result?.needReasoning && <p className="text-[13px] text-warning">{lang === "en" ? "Write a short reason first." : "আগে ছোট করে কারণ লেখো।"}</p>}
        {error && <ErrorState error={error} />}
        {!done ? <Button onClick={check} disabled={busy || !choice || reasoning.trim().length < 3}>{lang === "en" ? "Confirm" : "নিশ্চিত করো"}</Button> : (
          <div className={cn("rounded-2xl border p-4", result.correct ? "border-success/30 bg-success-soft" : "border-error/25 bg-error-soft")} aria-live="polite">
            <p className="flex items-center gap-2 font-semibold">{result.correct ? <CheckCircle2 className="size-5 text-success" /> : <XCircle className="size-5 text-error" />}{"explanation" in result && result.explanation ? result.explanation[lang] : ""}</p>
            {"correctAnswer" in result && <p className="mt-1 text-[13px] text-muted">{lang === "en" ? "Correct sum" : "সঠিক যোগফল"}: <b className="tabular text-ink">{result.correctAnswer}</b></p>}
            <Button className="mt-3" onClick={() => void load()}>{lang === "en" ? "Another one" : "আরেকটা"}</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

type OrderItem = Awaited<ReturnType<typeof orderNew>>;
type OrderResult = Awaited<ReturnType<typeof orderCheck>>;

function Order() {
  const { lang } = useApp();
  const [item, setItem] = useState<OrderItem | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const [reasoning, setReasoning] = useState("");
  const [result, setResult] = useState<OrderResult | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");
  const attemptId = useRef("");
  const load = () =>
    api<OrderItem>("/api/challenge/order", { method: "POST", json: { action: "new" } }).then(
      (x) => { setItem(x); setOrder(x.fractions.map((f) => f.index)); setReasoning(""); setResult(null); attemptId.current = crypto.randomUUID(); },
      (e: ApiError) => setError(e),
    );
  useEffect(() => { void load(); }, []);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || !item) return;
    const next = [...order];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    setOrder(next);
    const f = item.fractions[x];
    setAnnounce(`${f.n}/${f.d} moved to position ${to + 1}`);
  };

  async function check() {
    try {
      setResult(await api<OrderResult>("/api/challenge/order", { method: "POST", json: { action: "check", token: item!.token, attemptId: attemptId.current, order, reasoning } }));
    } catch (e) {
      setError(e as ApiError);
    }
  }

  if (error && !item) return <ErrorState error={error} onRetry={() => { setError(null); void load(); }} />;
  if (!item) return <Skeleton className="h-64" />;
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <p className="text-[15px]">{lang === "en" ? "Drag into order from smallest to largest. With a keyboard, use the arrow buttons." : "ছোট থেকে বড় ক্রমে টেনে সাজাও। কিবোর্ডে তীর বোতাম ব্যবহার করো।"}</p>
        <ol className="space-y-2" aria-label={lang === "en" ? "Fractions, smallest first" : "ভগ্নাংশ, ছোট আগে"}>
          {order.map((idx, pos) => {
            const f = item.fractions[idx];
            const wrong = result && !result.correct && result.correctOrder[pos] !== idx;
            return (
              <li key={idx} draggable={!result} onDragStart={() => setDrag(pos)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag !== null) move(drag, pos); setDrag(null); }}
                className={cn("flex items-center gap-3 rounded-2xl border bg-white px-3 py-2.5", drag === pos ? "border-accent opacity-60" : "border-line", wrong && "border-error/50 bg-error-soft")}>
                <GripVertical className="size-4 cursor-grab text-muted" aria-hidden />
                <span className="tabular w-5 text-[12px] text-muted">{num(lang, pos + 1)}</span>
                <span className="text-[19px]"><Frac n={f.n} d={f.d} lang={lang} /></span>
                <svg viewBox="0 0 120 12" className="h-3 w-32" aria-hidden><rect width="120" height="12" rx="6" fill="#e9f0ff" /><rect width={(120 * f.n) / f.d} height="12" rx="6" fill="#2f6bff" opacity={result ? 1 : 0} /></svg>
                <span className="ml-auto flex gap-1">
                  <Button size="icon" variant="ghost" aria-label={`Move ${f.n}/${f.d} up`} disabled={!!result || pos === 0} onClick={() => move(pos, pos - 1)}><ArrowUp /></Button>
                  <Button size="icon" variant="ghost" aria-label={`Move ${f.n}/${f.d} down`} disabled={!!result || pos === order.length - 1} onClick={() => move(pos, pos + 1)}><ArrowDown /></Button>
                </span>
              </li>
            );
          })}
        </ol>
        <p className="sr-only" aria-live="polite">{announce}</p>
        <div className="space-y-1.5">
          <Label htmlFor="ord-r">{lang === "en" ? "How did you compare them?" : "কীভাবে তুলনা করলে?"}</Label>
          <Textarea id="ord-r" value={reasoning} onChange={(e) => setReasoning(e.target.value)} disabled={!!result} />
        </div>
        {error && <ErrorState error={error} />}
        {!result ? <Button onClick={check}>{lang === "en" ? "Check order" : "ক্রম যাচাই"}</Button> : (
          <div className={cn("rounded-2xl border p-4", result.correct ? "border-success/30 bg-success-soft" : "border-error/25 bg-error-soft")} aria-live="polite">
            <p className="font-semibold">{result.explanation[lang]}</p>
            {result.denominatorRule && <Badge tone="error" className="mt-2">{lang === "en" ? "Pattern: compared denominators only" : "ধরন: শুধু হর তুলনা"}</Badge>}
            {!result.correct && <p className="mt-2 text-[14px]">{lang === "en" ? "Correct order" : "সঠিক ক্রম"}: {result.correctOrder.map((i) => `${item.fractions[i].n}/${item.fractions[i].d}`).join(" < ")}</p>}
            <Button className="mt-3" onClick={() => void load()}>{lang === "en" ? "New set" : "নতুন সেট"}</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Quick() {
  const { lang } = useApp();
  const [concept, setConcept] = useState<ConceptId>("fractions_add");
  const [started, setStarted] = useState(false);
  const [results, setResults] = useState<boolean[]>([]);
  const [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [final, setFinal] = useState<null | { correct: boolean; verified: boolean }>(null);
  const TOTAL = 5;

  if (!started) {
    return (
      <Card><CardContent className="space-y-4 p-5">
        <p className="text-[15px]">{lang === "en" ? "Five quick visual questions, then one exam-format question to check it holds without the pictures." : "পাঁচটা দ্রুত ছবির প্রশ্ন, তারপর একটা পরীক্ষার ধাঁচের প্রশ্ন।"}</p>
        <ConceptPicker value={concept} onChange={setConcept} />
        <Button onClick={() => setStarted(true)}>{lang === "en" ? "Start Quick Challenge" : "শুরু করো"}</Button>
      </CardContent></Card>
    );
  }
  const inFinal = index >= TOTAL;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5" aria-label="Progress">
        {Array.from({ length: TOTAL + 1 }, (_, i) => (
          <span key={i} className={cn("h-2 flex-1 rounded-full", i < results.length ? (results[i] ? "bg-success" : "bg-error") : i === TOTAL ? "bg-warning/40" : "bg-accent/15")} />
        ))}
      </div>
      {final ? (
        <Card><CardContent className="space-y-3 p-5">
          <p className="text-[20px] font-semibold tabular">{num(lang, results.filter(Boolean).length)} / {num(lang, TOTAL)} {lang === "en" ? "visual" : "ছবি"}</p>
          <p className="flex items-center gap-2 text-[15px]">
            {final.verified ? <CheckCircle2 className="size-5 text-success" /> : final.correct ? <HelpCircle className="size-5 text-warning" /> : <XCircle className="size-5 text-error" />}
            {final.verified ? (lang === "en" ? "Final check passed with your method shown." : "শেষ যাচাই পদ্ধতিসহ পাস।")
              : final.correct ? (lang === "en" ? "Final answer right, but the method wasn't shown, so it isn't verified yet." : "উত্তর ঠিক, কিন্তু পদ্ধতি দেখানো হয়নি।")
              : (lang === "en" ? "The final exam-format question went wrong. That's saved, and your next practice will target it." : "শেষ প্রশ্ন ভুল হয়েছে; পরের অনুশীলন সেটাই ধরবে।")}
          </p>
          <Button onClick={() => { setStarted(false); setResults([]); setIndex(0); setFinal(null); setAnswered(false); }}>{lang === "en" ? "Play again" : "আবার খেলো"}</Button>
        </CardContent></Card>
      ) : (
        <>
          <QuestionPlayer key={inFinal ? "final" : "quick"} concept={concept} mode="practice" visual={!inFinal} stage={inFinal ? 3 : undefined}
            badge={inFinal ? { en: "Final verification · exam format", bn: "শেষ যাচাই · পরীক্ষার ধাঁচ" } : { en: `Quick ${index + 1} of ${TOTAL}`, bn: `দ্রুত ${index + 1} / ${TOTAL}` }}
            controlledNext reloadKey={index}
            onRecorded={({ result }) => {
              setAnswered(true);
              const ok = result?.diagnosis.result === "correct";
              if (inFinal) setFinal({ correct: ok, verified: ok && result?.understanding.status === "verified" });
              else setResults((r) => [...r, ok]);
            }} />
          {answered && !inFinal && <div className="flex justify-end"><Button onClick={() => { setIndex((i) => i + 1); setAnswered(false); }}>{index + 1 < TOTAL ? (lang === "en" ? "Next" : "পরের") : (lang === "en" ? "Final verification" : "শেষ যাচাই")}</Button></div>}
        </>
      )}
    </div>
  );
}
