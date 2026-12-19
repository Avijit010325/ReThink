// Shapes shared by the My material screens, plus the label for each way of reading a page.
import type { analyse, Extracted, listMaterials } from "@/lib/services/material";

export type Analysis = ReturnType<typeof analyse>;
export type Material = Awaited<ReturnType<typeof listMaterials>>[number];
export type Engine = Extracted["engine"] | "device-ocr" | "typed";
export type Draft = { title: string; text: string; engine: Engine; note: string | null; file: File | null; preview: string | null };

/** How the text was read, in words the student can act on. */
export const ENGINE: Record<Engine, { en: string; bn: string; tone: "success" | "warning" | "neutral" }> = {
  "pdf-text": { en: "Read from the PDF's own text (no AI)", bn: "PDF-এর নিজস্ব লেখা থেকে (AI নয়)", tone: "success" },
  gemini: { en: "Read by Gemini: check it against the page", bn: "Gemini পড়েছে: পাতার সঙ্গে মিলিয়ে দেখো", tone: "warning" },
  "device-ocr": { en: "Read on this device: check it carefully", bn: "এই ডিভাইসে পড়া: ভালো করে মিলিয়ে দেখো", tone: "warning" },
  typed: { en: "Typed or pasted", bn: "টাইপ বা পেস্ট করা", tone: "neutral" },
  none: { en: "Not read yet", bn: "এখনও পড়া হয়নি", tone: "neutral" },
};
