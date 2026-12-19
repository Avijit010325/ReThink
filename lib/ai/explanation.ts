// Explanations: deterministic bilingual text always exists; Gemini may only reword it, with memory as notes.
import "server-only";
import { z } from "zod";
import { geminiJSON, wrapUntrusted } from "./gemini";
import type { Bilingual, Lang } from "../engine/types";

const Out = z.object({ message: z.string().min(1).max(700) });

export type Explained = { text: string; source: "gemini" | "deterministic" };

/**
 * `draft` is the deterministic message in both languages; `facts` are the code's verdicts. The model must keep every
 * fact; if it fails or its output doesn't validate, the draft is used. Memory is retrieved by the caller first.
 */
export async function explain(opts: { lang: Lang; memory: string; facts: Record<string, unknown>; draft: Bilingual }): Promise<Explained> {
  const out = await geminiJSON(
    Out,
    `You are ReThink, a calm maths tutor for a Class 7 student in West Bengal. Reply in ${opts.lang === "bn" ? "simple Bengali" : "simple English"}, ` +
      "at most three short sentences. The FACTS were decided by the app's maths engine and are final: never contradict them, never change " +
      "a number, never say a concept is mastered unless FACTS say so, never invent earlier attempts. You may refer to dated items in <memory>. " +
      'Reply only as JSON: {"message": "..."}.\n\n' + wrapUntrusted(opts.memory),
    `FACTS: ${JSON.stringify(opts.facts)}\nDRAFT (keep every fact; you may make it warmer and clearer):\n${opts.draft[opts.lang]}`,
  );
  return out ? { text: out.message, source: "gemini" } : { text: opts.draft[opts.lang], source: "deterministic" };
}
