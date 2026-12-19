import { bn } from "./bn";
import { en, type MessageKey } from "./en";
import { toBengaliDigits } from "../engine/fractions";
import type { Lang } from "../engine/types";

export type { MessageKey, Lang };
export const messages = { en, bn } as const;
export const t = (lang: Lang, key: MessageKey) => messages[lang][key];
/** Numbers in Bengali digits when the interface is in Bengali. */
export const num = (lang: Lang, v: string | number) => (lang === "bn" ? toBengaliDigits(String(v)) : String(v));
export const date = (lang: Lang, ms: number) =>
  new Date(ms).toLocaleDateString(lang === "bn" ? "bn-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
export const dateTime = (lang: Lang, ms: number) =>
  new Date(ms).toLocaleString(lang === "bn" ? "bn-IN" : "en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
