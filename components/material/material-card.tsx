"use client";
// One saved piece of material: start its questions, practise its problems, or delete it.
import Link from "next/link";
import { useState } from "react";
import { ListChecks, Trash2 } from "lucide-react";
import { api, type ApiError } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { ErrorState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { num } from "@/lib/i18n";
import { ENGINE } from "@/components/material/types";
import type { Engine, Material } from "@/components/material/types";

export function MaterialCard({ m, onQuiz, onPlay, onDeleted }: { m: Material; onQuiz: () => void; onPlay: (index: number) => void; onDeleted: () => void }) {
  const { lang } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  async function remove() {
    setBusy(true);
    try {
      await api("/api/material", { method: "DELETE", json: { id: m.id } });
      onDeleted();
    } catch (e) {
      setError(e as ApiError);
      setBusy(false);
    }
  }
  return (
    <li className="flex flex-col rounded-2xl border border-line bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[14.5px] font-medium">{m.title}</p>
          <p className="text-[11.5px] text-muted">{new Date(m.createdAt).toLocaleDateString(lang === "en" ? "en-IN" : "bn-IN", { day: "numeric", month: "short" })} · {ENGINE[m.engine as Engine]?.[lang] ?? m.engine}</p>
        </div>
        <Dialog>
          <DialogTrigger asChild><Button size="icon" variant="ghost" aria-label={lang === "en" ? `Delete ${m.title}` : "মুছে দাও"} disabled={busy}><Trash2 className="text-error" /></Button></DialogTrigger>
          <DialogContent title={lang === "en" ? "Delete this material?" : "মুছে দেবে?"} description={lang === "en" ? "Removes the text from ReThink and its summary from your memory space. Practice you've already done is kept." : "লেখা ও মেমরির সারাংশ মুছে যাবে।"}>
            <div className="flex justify-end gap-2">
              <DialogClose asChild><Button variant="secondary">{lang === "en" ? "Cancel" : "বাতিল"}</Button></DialogClose>
              <DialogClose asChild><Button variant="destructive" onClick={remove}>{lang === "en" ? "Delete" : "মুছে দাও"}</Button></DialogClose>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      <p className="mt-2 line-clamp-3 whitespace-pre-line text-[12.5px] text-ink/70">{m.preview}</p>
      {m.chapters.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{m.chapters.map((c) => <Badge key={c.concept} tone="accent">{c.name[lang]}</Badge>)}</div>}
      <div className="mt-auto flex flex-wrap gap-2 pt-3">
        {m.questions !== 0 && <Button size="sm" onClick={onQuiz}><ListChecks /> {lang === "en" ? `Questions from this${m.questions ? ` (${m.questions})` : ""}` : `এখান থেকে প্রশ্ন${m.questions ? ` (${num(lang, m.questions)})` : ""}`}</Button>}
        {m.problems.length > 0 && <Button size="sm" variant={m.questions !== 0 ? "secondary" : "default"} onClick={() => onPlay(0)}>{lang === "en" ? `Practise my ${m.problems.length} problem${m.problems.length > 1 ? "s" : ""}` : `আমার ${num(lang, m.problems.length)}টি প্রশ্ন অনুশীলন`}</Button>}
        {m.chapters[0] && <Button asChild size="sm" variant="secondary"><Link href={`/study?concept=${m.chapters[0].concept}&mode=practice`}>{lang === "en" ? "More on this chapter" : "এই অধ্যায়ে আরও"}</Link></Button>}
      </div>
      {error && <div className="mt-2"><ErrorState error={error} /></div>}
    </li>
  );
}
