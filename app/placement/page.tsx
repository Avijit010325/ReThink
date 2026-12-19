"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Briefcase, ClipboardCheck, FileText, Info, Lock, Play } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { api, type ApiError, useApi } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { ExamRunner } from "@/components/learn/exam-runner";
import { QuestionPlayer } from "@/components/learn/question-player";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { CONCEPT_IDS, type ConceptId } from "@/lib/engine/types";
import { num } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { placementView } from "@/lib/services/placement";
import type { Preferences, Profile } from "@/lib/validation";

type View = Awaited<ReturnType<typeof placementView>>;

export default function PlacementPage() {
  return <Suspense fallback={<PageSkeleton />}><Placement /></Suspense>;
}

function Placement() {
  const gate = useRequireRole("student");
  const { lang } = useApp();
  const params = useSearchParams();
  const { data, error, loading, reload } = useApi<View>(gate.ok ? "/api/placement" : null);
  const fromUrl = params.get("concept");
  const [session, setSession] = useState<{ concept: ConceptId; kind: "practice" | "mock" } | null>(
    (CONCEPT_IDS as readonly string[]).includes(fromUrl ?? "") ? { concept: fromUrl as ConceptId, kind: "practice" } : null,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [jd, setJd] = useState("");
  const [jdSource, setJdSource] = useState("");
  const [jdOpen, setJdOpen] = useState(false);

  if (!gate.ok || (loading && !data)) return <PageSkeleton />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;

  async function setGoal(patch: { role?: string; company?: string }) {
    setBusy("goal");
    setActionError(null);
    try {
      const { profile } = await api<{ profile: Profile | null; preferences: Preferences | null }>("/api/profile");
      const base: Profile = profile ?? { educationLevel: "placement", goal: {}, subjects: ["sql", "dsa", "quant"], language: lang };
      await api("/api/profile", { method: "PUT", json: { profile: { ...base, goal: { ...base.goal, ...patch } } } });
      reload();
    } catch (e) {
      setActionError(e as ApiError);
    } finally {
      setBusy(null);
    }
  }

  async function saveJd() {
    setBusy("jd");
    setActionError(null);
    try {
      await api("/api/placement/jd", { method: "POST", json: { text: jd, source: jdSource } });
      setJd(""); setJdSource(""); setJdOpen(false);
      reload();
    } catch (e) {
      setActionError(e as ApiError);
    } finally {
      setBusy(null);
    }
  }

  const label = `${data.profile.company ? `${data.profile.company} · ` : ""}${data.profile.role}`;

  if (session) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent"><Briefcase className="size-3" /> {lang === "en" ? "Company-oriented practice" : "কোম্পানিমুখী অনুশীলন"}</Badge>
            <span className="text-[13px] text-muted">{label}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => { setSession(null); reload(); }}>{lang === "en" ? "Back to tracks" : "ট্র্যাকে ফেরো"}</Button>
        </div>
        <p className="text-[12px] text-muted">{lang === "en" ? "Practice aligned to your target role. These are not actual interview questions." : "লক্ষ্য রোলের সঙ্গে মেলানো অনুশীলন। এগুলো আসল ইন্টারভিউয়ের প্রশ্ন নয়।"}</p>
        {session.kind === "practice"
          ? <QuestionPlayer concept={session.concept} mode="practice" />
          : <ExamRunner concept={session.concept} questions={5} minutes={10} onExit={() => { setSession(null); reload(); }} />}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="hero rounded-[24px] p-6 md:p-8">
        <p className="text-[13px] text-muted">{lang === "en" ? "Placement Studio" : "প্লেসমেন্ট স্টুডিও"}</p>
        <h1 className="mt-1 text-[28px] font-semibold tracking-tight">{label}</h1>
        {data.recommended && (
          <div className="mt-4 rounded-2xl border border-line bg-white/70 p-4">
            <p className="text-[14.5px] leading-relaxed">{data.recommended.why[lang]}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button className="h-auto min-h-10 max-w-full whitespace-normal py-2 text-left" onClick={() => setSession({ concept: data.recommended!.concept, kind: "practice" })}><Play /> {lang === "en" ? "Start where my evidence points" : "প্রমাণ যেখানে বলছে সেখান থেকে শুরু"}</Button>
              <Button className="h-auto min-h-10 max-w-full whitespace-normal py-2 text-left" variant="secondary" onClick={() => setSession({ concept: data.recommended!.concept, kind: "mock" })}><ClipboardCheck /> {lang === "en" ? "Mock assessment (10 min)" : "মক পরীক্ষা (১০ মিনিট)"}</Button>
            </div>
          </div>
        )}
      </section>

      {actionError && <ErrorState error={actionError} />}

      <Card>
        <CardHeader><CardTitle>{lang === "en" ? "Target" : "লক্ষ্য"}</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="role">{lang === "en" ? "Role" : "রোল"}</Label>
            <select id="role" name="role" autoComplete="off" value={data.profile.role} disabled={!!busy} onChange={(e) => setGoal({ role: e.target.value })} className="h-11 w-full rounded-xl border border-line bg-white px-3 text-[14px]">
              {data.roles.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="company">{lang === "en" ? "Company (label only)" : "কোম্পানি (শুধু লেবেল)"}</Label>
            <select id="company" name="company" autoComplete="off" value={data.profile.company ?? ""} disabled={!!busy} onChange={(e) => setGoal({ company: e.target.value || undefined })} className="h-11 w-full rounded-xl border border-line bg-white px-3 text-[14px]">
              <option value="">{lang === "en" ? "No specific company" : "নির্দিষ্ট কোম্পানি নেই"}</option>
              {data.companies.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <p className="flex items-start gap-2 text-[12.5px] text-muted md:col-span-2"><Info className="mt-0.5 size-4 shrink-0" /> {data.note}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><FileText className="size-4 text-accent" /> {lang === "en" ? "Official job description" : "অফিসিয়াল জব ডেসক্রিপশন"}</CardTitle>
          <Button size="sm" variant="subtle" onClick={() => setJdOpen((v) => !v)} aria-expanded={jdOpen}>{data.jobDescription ? (lang === "en" ? "Replace" : "বদলাও") : (lang === "en" ? "Paste one" : "পেস্ট করো")}</Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.jobDescription
            ? <p className="text-[13.5px]">{lang === "en" ? `Saved (${num(lang, data.jobDescription.chars)} characters) from: ${data.jobDescription.source}. Skills it mentions are marked below by exact keyword match.` : `রাখা আছে (${num(lang, data.jobDescription.chars)} অক্ষর), উৎস: ${data.jobDescription.source}।`}</p>
            : <p className="text-[13.5px] text-muted">{lang === "en" ? "Paste a job description from the company's official careers page. Only then are company-specific skills highlighted." : "কোম্পানির অফিসিয়াল কেরিয়ার পেজ থেকে জব ডেসক্রিপশন পেস্ট করো।"}</p>}
          {jdOpen && (
            <div className="space-y-3 rounded-2xl border border-line p-4">
              <div className="space-y-1.5"><Label htmlFor="jd">{lang === "en" ? "Job description text" : "জব ডেসক্রিপশন"}</Label><Textarea id="jd" rows={6} maxLength={8000} value={jd} onChange={(e) => setJd(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="src">{lang === "en" ? "Where is it from? (official URL)" : "কোথা থেকে? (অফিসিয়াল লিংক)"}</Label><Input id="src" value={jdSource} maxLength={200} onChange={(e) => setJdSource(e.target.value)} placeholder="https://careers.example.com/…" /></div>
              <Button onClick={saveJd} disabled={busy === "jd" || jd.trim().length < 40 || jdSource.trim().length < 4}>{busy === "jd" ? "…" : lang === "en" ? "Save to my memory" : "মেমরিতে রাখো"}</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div>
        <h2 className="mb-3 text-[17px] font-semibold">{lang === "en" ? `${data.profile.role} track` : `${data.profile.role} ট্র্যাক`}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((it) => (
            <div key={it.id} className={cn("flex flex-col rounded-3xl border p-4", it.available ? "border-line bg-white" : "border-dashed border-line bg-white/60")}>
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold">{it.name[lang]}</p>
                {!it.available && <Badge tone="neutral"><Lock className="size-3" /> {lang === "en" ? "Coming soon" : "শীঘ্রই"}</Badge>}
              </div>
              {it.jd?.mentioned && <p className="mt-1 text-[12px] text-accent">{lang === "en" ? "In your job description" : "তোমার জেডিতে আছে"}: {it.jd.matched.join(", ")}</p>}
              {it.available && (
                <>
                  <p className="mt-2 text-[12.5px] text-muted">{lang === "en" ? `${it.attempts} attempts · ${it.verified} verified right` : `${num(lang, it.attempts)} চেষ্টা · ${num(lang, it.verified)} যাচাই করে ঠিক`}</p>
                  {it.open.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{it.open.map((o) => <Badge key={o.id} tone={o.status === "VERIFICATION_REQUIRED" ? "warning" : "error"}>{o.name[lang]}</Badge>)}</div>}
                  <div className="mt-auto flex flex-wrap gap-2 pt-3">
                    {it.concepts.map((c) => <Button key={c.id} size="sm" variant="subtle" onClick={() => setSession({ concept: c.id, kind: "practice" })}>{c.name[lang]}</Button>)}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
