// Optional AI reading of a student's natural-language reasoning. ADVISORY ONLY: it can suggest that the student
// add structured working, but it never marks an answer verified, confirms a misconception or decides mastery.
import "server-only";
import { z } from "zod";
import { geminiJSON, wrapUntrusted } from "./gemini";

const Reading = z.object({
  describes_valid_method: z.boolean(),
  sounds_like_guess: z.boolean(),
  summary: z.string().max(300),
});
export type ReasoningReading = z.infer<typeof Reading>;

export async function readReasoning(opts: { question: string; answer: string; reasoning: string; memory: string }): Promise<ReasoningReading | null> {
  if (!opts.reasoning.trim()) return null;
  return geminiJSON(
    Reading,
    "You read a school student's explanation of how they added two fractions. The explanation may be in Bengali or English. " +
      "Say whether it describes a valid method (rewriting both fractions over a common denominator, then adding numerators), " +
      "whether it sounds like a guess, and summarise it in one short English sentence. Reply only as JSON with keys " +
      "describes_valid_method, sounds_like_guess, summary. Your reading is advisory; the app checks the arithmetic itself.\n\n" +
      wrapUntrusted(opts.memory, opts.reasoning),
    `Question: ${opts.question}. Student's answer: ${opts.answer}.`,
  );
}
