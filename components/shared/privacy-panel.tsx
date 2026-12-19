"use client";
import { useState } from "react";
import { Eye, ShieldCheck } from "lucide-react";
import { api, type ApiError, useApi } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { ErrorState } from "@/components/shared/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Privacy = { consent: { shareInterests: boolean; updatedAt: string | null }; viewers: { name: string; action: string; at: number }[]; activity: { action: string; at: number }[] };

const ACTION: Record<string, { en: string; bn: string }> = {
  "teacher.view_class": { en: "viewed your class dashboard", bn: "তোমার ক্লাস ড্যাশবোর্ড দেখেছেন" },
};

/** Consent to share interests with teachers (default off) and a log of who read this student's learning data. */
export function PrivacyPanel() {
  const { lang } = useApp();
  const { data, error, reload } = useApi<Privacy>("/api/privacy");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  async function toggle(v: boolean) {
    setBusy(true);
    setErr(null);
    try {
      await api("/api/privacy", { method: "PUT", json: { shareInterests: v } });
      reload();
    } catch (e) {
      setErr(e as ApiError);
    } finally {
      setBusy(false);
    }
  }
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const on = !!data?.consent.shareInterests;
  const when = (t: number) => new Date(t).toLocaleString(lang === "en" ? "en-IN" : "bn-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-accent" /> {lang === "en" ? "Sharing" : "শেয়ার করা"}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p id="share-label" className="text-[14px] font-medium">{lang === "en" ? "Share my interests with my teachers" : "আমার আগ্রহ শিক্ষকদের দেখাও"}</p>
              <p className="mt-0.5 text-[12.5px] text-muted">{lang === "en" ? "Off by default. Teachers always see your mistakes and progress, never your hobbies, unless you switch this on." : "ডিফল্টে বন্ধ। চালু না করলে শিক্ষক তোমার শখ দেখতে পান না।"}</p>
            </div>
            <button role="switch" aria-checked={on} aria-labelledby="share-label" disabled={busy || !data} onClick={() => toggle(!on)}
              className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-success" : "bg-black/15")}>
              <span className={cn("absolute top-1 size-5 rounded-full bg-white shadow transition-all", on ? "left-6" : "left-1")} />
            </button>
          </div>
          {err && <ErrorState error={err} />}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Eye className="size-4 text-accent" /> {lang === "en" ? "Who viewed my data" : "কে আমার তথ্য দেখেছেন"}</CardTitle></CardHeader>
        <CardContent>
          {!data ? null : data.viewers.length === 0 ? <p className="text-[13px] text-muted">{lang === "en" ? "No teacher has opened a dashboard that includes you yet." : "এখনও কেউ দেখেননি।"}</p> : (
            <ul className="space-y-1.5 text-[13px]">
              {data.viewers.slice(0, 8).map((v, i) => (
                <li key={i} className="flex justify-between gap-3"><span><b className="font-medium">{v.name}</b> {ACTION[v.action]?.[lang] ?? v.action}</span><span className="shrink-0 text-muted">{when(v.at)}</span></li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-muted">{lang === "en" ? "From the audit log: every teacher read is recorded with the students it covered." : "অডিট লগ থেকে।"}</p>
        </CardContent>
      </Card>
    </div>
  );
}
