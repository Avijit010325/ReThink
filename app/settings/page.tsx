"use client";
import { useState } from "react";
import { Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { useRequireRole } from "@/components/shared/app-shell";
import { api, type ApiError, useApi } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { EMPTY_PREFS, ProfileWizard } from "@/components/learn/profile-wizard";
import { AccountPanel } from "@/components/shared/account-panel";
import { PrivacyPanel } from "@/components/shared/privacy-panel";
import { PersonalisationControl } from "@/components/learn/personalisation-control";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { INTERESTS, SUBJECTS, THEMES } from "@/lib/engine/concepts/registry";
import type { Preferences, Profile } from "@/lib/validation";

type Data = { profile: Profile | null; preferences: Preferences | null };

export default function SettingsPage() {
  const gate = useRequireRole("student");
  const { lang, refreshSession } = useApp();
  const { data, error, loading, reload } = useApi<Data>(gate.ok ? "/api/profile" : null);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (!gate.ok || (loading && !data)) return <PageSkeleton />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;
  if (editing !== null) return <ProfileWizard initialProfile={data.profile} initialPrefs={data.preferences} startStep={editing} onDone={async () => { setEditing(null); await refreshSession(); reload(); }} />;

  async function remove(part: "profile" | "preferences") {
    setBusy(part);
    setActionError(null);
    try {
      await api("/api/profile", { method: "DELETE", json: { part } });
      setDone(part);
      await refreshSession();
      reload();
    } catch (e) {
      setActionError(e as ApiError);
    } finally {
      setBusy(null);
    }
  }

  async function toggleTheme(theme: keyof typeof THEMES) {
    const prefs = data!.preferences ?? EMPTY_PREFS;
    const disabledThemes = prefs.disabledThemes.includes(theme) ? prefs.disabledThemes.filter((x) => x !== theme) : [...prefs.disabledThemes, theme];
    setBusy(`theme-${theme}`);
    try {
      await api("/api/profile", { method: "PUT", json: { preferences: { ...prefs, disabledThemes } } });
      reload();
    } catch (e) {
      setActionError(e as ApiError);
    } finally {
      setBusy(null);
    }
  }

  const p = data.profile, pr = data.preferences;
  const row = (k: string, v: React.ReactNode) => <div className="flex flex-wrap justify-between gap-2 py-2 text-[14px]"><span className="text-muted">{k}</span><span className="text-right font-medium">{v || "—"}</span></div>;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{lang === "en" ? "My profile" : "আমার প্রোফাইল"}</h1>
        <p className="mt-1 flex items-center gap-2 text-[13px] text-muted"><ShieldCheck className="size-4" /> {lang === "en" ? "Stored only in your own memory space. Teachers and coordinators see your interests only if you switch on sharing below." : "শুধু তোমার নিজের মেমরিতে। শেয়ারিং চালু না করলে শিক্ষক তোমার আগ্রহ দেখতে পান না।"}</p>
      </div>
      {actionError && <ErrorState error={actionError} />}
      {done && <p role="status" className="rounded-xl bg-success-soft p-3 text-[14px]">{lang === "en" ? `Deleted your ${done}. Geniffy confirmed the source is gone.` : `তোমার ${done} মুছে দেওয়া হয়েছে।`}</p>}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="flex-row items-center justify-between"><CardTitle>{lang === "en" ? "Profile" : "প্রোফাইল"}</CardTitle>{p && <Button size="sm" variant="subtle" onClick={() => setEditing(0)}><Pencil /> {lang === "en" ? "Edit" : "বদলাও"}</Button>}</CardHeader>
          <CardContent className="divide-y divide-line">
            {!p ? <EmptyState title={lang === "en" ? "No profile saved" : "প্রোফাইল নেই"} action={<Button onClick={() => setEditing(0)}>{lang === "en" ? "Set up" : "তৈরি করো"}</Button>} /> : <>
              {row(lang === "en" ? "Name" : "নাম", p.displayName)}
              {row(lang === "en" ? "Level" : "স্তর", p.educationLevel)}
              {row(lang === "en" ? "Goal" : "লক্ষ্য", Object.values(p.goal).filter(Boolean).join(" · "))}
              {row(lang === "en" ? "Subjects" : "বিষয়", p.subjects.map((s) => SUBJECTS.find((x) => x.id === s)?.name[lang] ?? s).join(", "))}
              {row(lang === "en" ? "Language" : "ভাষা", p.language === "bn" ? "বাংলা" : "English")}
              <div className="pt-2"><ConfirmDelete lang={lang} busy={!!busy} onConfirm={() => remove("profile")} label={lang === "en" ? "Delete profile" : "প্রোফাইল মুছে দাও"} /></div>
            </>}
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader className="flex-row items-center justify-between"><CardTitle>{lang === "en" ? "Interests & preferences" : "আগ্রহ ও পছন্দ"}</CardTitle>{pr && <Button size="sm" variant="subtle" onClick={() => setEditing(3)}><Pencil /> {lang === "en" ? "Edit" : "বদলাও"}</Button>}</CardHeader>
          <CardContent className="min-w-0 space-y-3">
            {!pr ? <EmptyState title={lang === "en" ? "No preferences saved" : "পছন্দ নেই"} action={<Button onClick={() => setEditing(3)}>{lang === "en" ? "Add" : "যোগ করো"}</Button>} /> : <>
              <div className="flex flex-wrap gap-1.5">{pr.interests.map((i) => <Badge key={i} tone="accent">{INTERESTS.find((x) => x.id === i)?.name[lang] ?? i}</Badge>)}{pr.customInterests && <Badge tone="neutral">{pr.customInterests}</Badge>}</div>
              <div>
                <p className="mb-2 text-[13px] text-muted">{lang === "en" ? "Question style" : "প্রশ্নের ধরন"}</p>
                <PersonalisationControl value={pr.personalisation} onChange={() => reload()} />
              </div>
              <div>
                <p className="mb-2 text-[13px] text-muted">{lang === "en" ? "Themes allowed (tap to turn on or off)" : "যে থিম ব্যবহার হবে (ট্যাপ করে চালু বা বন্ধ করো)"}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(THEMES) as (keyof typeof THEMES)[]).filter((k) => k !== "exam").map((k) => (
                    <button key={k} onClick={() => toggleTheme(k)} disabled={!!busy} aria-pressed={!pr.disabledThemes.includes(k)}
                      className={pr.disabledThemes.includes(k) ? "rounded-full border border-line px-3 py-1 text-[12px] text-muted line-through" : "rounded-full border border-accent/40 bg-accent-soft px-3 py-1 text-[12px] text-accent"}>
                      {THEMES[k].name[lang]}
                    </button>
                  ))}
                </div>
              </div>
              <ConfirmDelete lang={lang} busy={!!busy} onConfirm={() => remove("preferences")} label={lang === "en" ? "Delete interests & preferences" : "আগ্রহ ও পছন্দ মুছে দাও"} />
            </>}
          </CardContent>
        </Card>
      </div>
      <PrivacyPanel />
      <AccountPanel />
    </div>
  );
}

function ConfirmDelete({ label, lang, busy, onConfirm }: { label: string; lang: "en" | "bn"; busy: boolean; onConfirm: () => void }) {
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="ghost" size="sm" className="text-error"><Trash2 /> {label}</Button></DialogTrigger>
      <DialogContent title={label} description={lang === "en" ? "This deletes the stored source from your Geniffy memory space. Your practice history is kept." : "এটি তোমার Geniffy মেমরি থেকে উৎসটি মুছে দেবে। অনুশীলনের ইতিহাস থাকবে।"}>
        <div className="flex justify-end gap-2">
          <DialogClose asChild><Button variant="secondary">{lang === "en" ? "Cancel" : "বাতিল"}</Button></DialogClose>
          <DialogClose asChild><Button variant="destructive" onClick={onConfirm} disabled={busy}>{lang === "en" ? "Delete" : "মুছে দাও"}</Button></DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
