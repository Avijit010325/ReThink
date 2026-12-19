import { num, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** A fraction set as in a textbook: numerator over a rule over denominator. */
export function Frac({ n, d, lang = "en", size = "md", className }: { n: number | string; d: number | string; lang?: Lang; size?: "sm" | "md" | "lg" | "xl"; className?: string }) {
  const s = { sm: "text-[14px]", md: "text-[18px]", lg: "text-[28px]", xl: "text-[44px]" }[size];
  return (
    <span className={cn("tabular inline-flex flex-col items-center align-middle font-medium leading-none", s, className)} aria-label={`${n} over ${d}`}>
      <span className="px-[0.15em] pb-[0.12em]">{num(lang, n)}</span>
      <span className="h-[0.06em] min-h-[1.5px] w-full rounded-full bg-current" />
      <span className="px-[0.15em] pt-[0.12em]">{num(lang, d)}</span>
    </span>
  );
}

/** "a/b + c/d" as typeset fractions. */
export function Sum({ a, b, c, d, lang = "en", size = "md", answer }: { a: number; b: number; c: number; d: number; lang?: Lang; size?: "sm" | "md" | "lg" | "xl"; answer?: React.ReactNode }) {
  const op = { sm: "text-[13px]", md: "text-[16px]", lg: "text-[24px]", xl: "text-[34px]" }[size];
  return (
    <span className="inline-flex items-center gap-[0.4em]">
      <Frac n={a} d={b} lang={lang} size={size} />
      <span className={cn("text-muted", op)}>+</span>
      <Frac n={c} d={d} lang={lang} size={size} />
      {answer !== undefined && <><span className={cn("text-muted", op)}>=</span>{answer}</>}
    </span>
  );
}

/** Renders "2/5" or "1 1/6" or "3" inline. */
export function AnswerText({ value, lang = "en", size = "sm" }: { value: string; lang?: Lang; size?: "sm" | "md" | "lg" }) {
  const m = value.match(/^(?:(\d+) )?(\d+)\/(\d+)$/);
  if (!m) return <span className="tabular">{num(lang, value || "?")}</span>;
  return <span className="inline-flex items-center gap-1">{m[1] && <span className="tabular">{num(lang, m[1])}</span>}<Frac n={m[2]} d={m[3]} lang={lang} size={size} /></span>;
}
