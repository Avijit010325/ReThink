"use client";
import { useState } from "react";
import { api } from "@/components/shared/api";
import { GlassNav } from "@/components/shared/glass-nav";
import { useApp } from "@/components/shared/providers";
import type { Preferences, Profile } from "@/lib/validation";

const MODES = [
  { id: "interests", en: "Use my interests", bn: "আমার আগ্রহ" },
  { id: "academic", en: "Standard academic", bn: "সাধারণ পড়া" },
  { id: "surprise", en: "Surprise me", bn: "চমক দাও" },
  { id: "exam", en: "Examination mode", bn: "পরীক্ষা মোড" },
] as const;

const DEFAULT: Preferences = { interests: [], customInterests: "", formats: [], disabledThemes: [], personalisation: "interests" };

/** Saved to the student's preferences in Geniffy; every next question reads it. */
export function PersonalisationControl({ value, onChange }: { value: Preferences["personalisation"]; onChange?: (v: Preferences["personalisation"]) => void; light?: boolean }) {
  const { lang } = useApp();
  const [current, setCurrent] = useState(value);
  const [saving, setSaving] = useState(false);
  async function pick(v: Preferences["personalisation"]) {
    const before = current;
    setCurrent(v);
    setSaving(true);
    try {
      const { preferences } = await api<{ profile: Profile | null; preferences: Preferences | null }>("/api/profile");
      await api("/api/profile", { method: "PUT", json: { preferences: { ...(preferences ?? DEFAULT), personalisation: v } } });
      onChange?.(v);
    } catch {
      setCurrent(before); // the server didn't save it, so don't pretend it did
    } finally {
      setSaving(false);
    }
  }
  return (
    <div aria-busy={saving} className="-m-1.5 max-w-[calc(100%+12px)] overflow-x-auto p-1.5">
      <GlassNav size="sm" ariaLabel="Personalisation" active={current} onSelect={(v) => pick(v as Preferences["personalisation"])} items={MODES.map((m) => ({ value: m.id, label: m[lang] }))} />
    </div>
  );
}
