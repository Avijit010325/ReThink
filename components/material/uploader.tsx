"use client";
// Takes a photo, PDF or pasted text and turns it into a draft for the student to check.
import { motion, useReducedMotion } from "framer-motion";
import { useRef, useState } from "react";
import { Camera, FileText, Loader2, Type, Upload } from "lucide-react";
import { api, type ApiError } from "@/components/shared/api";
import { Panel } from "@/components/shared/dash";
import { useApp } from "@/components/shared/providers";
import { ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { MAX_UPLOAD_BYTES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Extracted } from "@/lib/services/material";
import type { Draft } from "@/components/material/types";

export function Uploader({ onDraft }: { onDraft: (d: Draft) => void }) {
  const { lang } = useApp();
  const reduce = useReducedMotion();
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    if (file.size > MAX_UPLOAD_BYTES) {
      setError({ status: 413, message: lang === "en" ? "That file is over 4 MB. Try a smaller photo or fewer pages." : "ফাইলটা ৪ MB-এর বেশি। ছোট ছবি বা কম পাতা দাও।" });
      return;
    }
    setBusy(true);
    setError(null);
    const preview = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await api<Extracted>("/api/material/extract", { method: "POST", body: fd });
      onDraft({ title: file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 120) || "My notes", text: r.text, engine: r.engine, note: r.note, file, preview });
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(false);
    }
  }
  const pick = (f: FileList | null) => { if (f?.[0]) void upload(f[0]); };

  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -8 }}>
      <Panel title={lang === "en" ? "Add material" : "নোট যোগ করো"}>
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files); }}
          className={cn("flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center transition", drag ? "border-accent bg-accent-soft/60" : "border-line bg-white/60")}
        >
          {busy ? (
            <>
              <Loader2 className="size-8 animate-spin text-accent" />
              <p className="text-[14px] font-medium">{lang === "en" ? "Reading your page…" : "পাতা পড়া হচ্ছে…"}</p>
              <p className="text-[12px] text-muted">{lang === "en" ? "Photos can take up to half a minute." : "ছবিতে আধ মিনিট লাগতে পারে।"}</p>
            </>
          ) : (
            <>
              <span className="flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent"><Upload className="size-6" /></span>
              <p className="text-[14px] font-medium">{lang === "en" ? "Drop a photo or PDF here" : "ছবি বা PDF এখানে ছাড়ো"}</p>
              <p className="text-[12px] text-muted">JPG, PNG, WebP, HEIC · PDF ≤ 20 {lang === "en" ? "pages" : "পাতা"} · ≤ 4 MB</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => fileRef.current?.click()}><FileText /> {lang === "en" ? "Choose file" : "ফাইল বাছো"}</Button>
                <Button variant="secondary" onClick={() => camRef.current?.click()}><Camera /> {lang === "en" ? "Take a photo" : "ছবি তোলো"}</Button>
                <Button variant="ghost" onClick={() => onDraft({ title: lang === "en" ? "My notes" : "আমার নোট", text: "", engine: "typed", note: null, file: null, preview: null })}><Type /> {lang === "en" ? "Type or paste" : "টাইপ বা পেস্ট"}</Button>
              </div>
            </>
          )}
          <input ref={fileRef} type="file" accept="image/*,application/pdf" className="sr-only" aria-label={lang === "en" ? "Choose a photo or PDF" : "ছবি বা PDF বাছো"} onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
          <input ref={camRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
        </div>
        {error && <div className="mt-3"><ErrorState error={error} /></div>}
      </Panel>
    </motion.div>
  );
}
