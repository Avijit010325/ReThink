"use client";
// The student corrects the text that was read, then saves it. Nothing is stored before this step.
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { Cpu, Loader2 } from "lucide-react";
import { api, type ApiError } from "@/components/shared/api";
import { Panel, StatusPill } from "@/components/shared/dash";
import { useApp } from "@/components/shared/providers";
import { ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { AnalysisPreview } from "@/components/material/analysis-preview";
import { ENGINE } from "@/components/material/types";
import type { Analysis, Draft } from "@/components/material/types";

export function ReviewDraft({ draft, setDraft, onSaved }: { draft: Draft; setDraft: (d: Draft | null) => void; onSaved: (m: { id: string; title: string; questions: number }) => void }) {
  const { lang } = useApp();
  const reduce = useReducedMotion();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [ocr, setOcr] = useState<{ progress: number; status: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  // Re-analyse as the student edits (debounced); the server re-checks again on save.
  useEffect(() => {
    if (!draft.text.trim()) return;
    const t = setTimeout(() => {
      api<Analysis>("/api/material/analyse", { method: "POST", json: { text: draft.text } }).then(setAnalysis, () => undefined);
    }, 450);
    return () => clearTimeout(t);
  }, [draft.text]);
  useEffect(() => () => { if (draft.preview) URL.revokeObjectURL(draft.preview); }, [draft.preview]);

  async function readOnDevice() {
    if (!draft.file) return;
    setOcr({ progress: 0, status: "loading" });
    setError(null);
    try {
      // Open-source OCR in the browser: the image never leaves this device. Best on clear printed text.
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker(["eng", "ben"], 1, { workerPath: "/tesseract/worker.min.js", corePath: "/tesseract", workerBlobURL: false, logger: (m: { status: string; progress: number }) => setOcr({ status: m.status, progress: m.progress }) });
      const { data } = await worker.recognize(draft.file);
      await worker.terminate();
      setDraft({ ...draft, text: data.text.trim(), engine: "device-ocr", note: null });
    } catch {
      setError({ status: 0, message: lang === "en" ? "On-device reading couldn't start (it downloads its language files the first time). Type the text instead." : "ডিভাইসে পড়া শুরু হল না। লেখাটা টাইপ করো।" } as ApiError);
    } finally {
      setOcr(null);
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const saved = await api<Analysis & { id: string }>("/api/material", { method: "POST", json: { title: draft.title, text: draft.text, engine: draft.engine === "none" ? "typed" : draft.engine } });
      onSaved({ id: saved.id, title: draft.title, questions: saved.questions });
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setSaving(false);
    }
  }

  const shownAnalysis = draft.text.trim() ? analysis : null;
  const e = ENGINE[draft.engine];
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -8 }}>
      <Panel title={lang === "en" ? "Check the text" : "লেখাটা মিলিয়ে নাও"} tools={<StatusPill tone={e.tone}>{e[lang]}</StatusPill>}>
        <div className={cn("grid gap-4", draft.preview && "lg:grid-cols-[minmax(0,320px)_1fr]")}>
          {draft.preview && (
            // eslint-disable-next-line @next/next/no-img-element -- a local blob preview, not an optimisable asset
            <img src={draft.preview} alt={lang === "en" ? "Your uploaded page" : "তোমার আপলোড করা পাতা"} className="max-h-[420px] w-full rounded-xl border border-line object-contain" />
          )}
          <div className="space-y-3">
            {draft.note && (
              <div className="rounded-xl border border-warning/30 bg-warning-soft p-3 text-[13px]">
                <p>{draft.note}</p>
                {draft.file?.type.startsWith("image/") && (
                  <Button size="sm" variant="secondary" className="mt-2" onClick={readOnDevice} disabled={!!ocr}>
                    {ocr ? <><Loader2 className="animate-spin" /> {ocr.status === "recognizing text" ? `${Math.round(ocr.progress * 100)}%` : lang === "en" ? "Preparing…" : "তৈরি হচ্ছে…"}</> : <><Cpu /> {lang === "en" ? "Read on this device" : "এই ডিভাইসে পড়ো"}</>}
                  </Button>
                )}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="mt">{lang === "en" ? "Title" : "শিরোনাম"}</Label>
              <Input id="mt" value={draft.title} maxLength={120} onChange={(ev) => setDraft({ ...draft, title: ev.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mx">{lang === "en" ? "Text (fix anything that was misread)" : "লেখা (ভুল পড়া থাকলে ঠিক করো)"}</Label>
              <Textarea id="mx" rows={10} maxLength={20000} value={draft.text} onChange={(ev) => setDraft({ ...draft, text: ev.target.value, engine: draft.engine === "none" ? "typed" : draft.engine })}
                placeholder={lang === "en" ? "e.g.  Q1. 3/4 + 2/5   Q2. A bag has 3 red and 5 blue balls. Find the probability that it is red." : "যেমন ৩/৪ + ২/৫"} className="font-mono text-[13px]" />
            </div>
          </div>
        </div>

        {shownAnalysis && <AnalysisPreview analysis={shownAnalysis} />}

        {error && <div className="mt-3"><ErrorState error={error} /></div>}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => setDraft(null)} disabled={saving}>{lang === "en" ? "Cancel" : "বাতিল"}</Button>
          <Button onClick={save} disabled={saving || draft.text.trim().length < 10 || !draft.title.trim()}>{saving ? "…" : lang === "en" ? "Looks right, save it" : "ঠিক আছে, রাখো"}</Button>
        </div>
      </Panel>
    </motion.div>
  );
}
