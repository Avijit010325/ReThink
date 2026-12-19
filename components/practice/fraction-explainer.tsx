"use client";
import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp } from "@/components/shared/providers";
import { gcd, lcm } from "@/lib/engine/fractions";
import { num } from "@/lib/i18n";

const W = 560, X0 = 20, BAR_H = 34;
const C1 = "#2F6BFF", C2 = "#C47A15";

function Bar({ y, parts, shaded, color, offset = 0, color2, shaded2 = 0, label, reduce }: {
  y: number; parts: number; shaded: number; color: string; offset?: number; color2?: string; shaded2?: number; label: string; reduce: boolean;
}) {
  const w = W / parts;
  return (
    <g>
      <rect x={X0} y={y} width={W} height={BAR_H} rx={8} fill="#fff" stroke="#CBD2DC" />
      {Array.from({ length: parts }).map((_, i) => {
        const fill = i >= offset && i < offset + shaded ? color : color2 && i >= offset + shaded && i < offset + shaded + shaded2 ? color2 : null;
        return fill ? (
          <motion.rect key={`f${parts}-${i}`} x={X0 + i * w + 1} y={y + 1} width={w - 2} height={BAR_H - 2} rx={i === 0 ? 7 : 2} fill={fill} fillOpacity={0.85}
            initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, delay: reduce ? 0 : i * 0.03 }} />
        ) : null;
      })}
      {Array.from({ length: parts - 1 }).map((_, i) => (
        <motion.line key={`l${parts}-${i}`} x1={X0 + (i + 1) * w} x2={X0 + (i + 1) * w} y1={y} y2={y + BAR_H} stroke="#CBD2DC" strokeWidth={1.5}
          initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }} />
      ))}
      <text x={X0} y={y - 7} fontSize={17} fill="#64748B">{label}</text>
    </g>
  );
}

/**
 * Step-by-step picture of a/b + c/d drawn from the real operands, with exact proportions.
 * Before the student answers only step 1 is shown, so the picture never gives the answer away.
 */
export function FractionExplainer({ a, b, c, d, unlocked }: { a: number; b: number; c: number; d: number; unlocked: boolean }) {
  const { t, lang } = useApp();
  const reduce = !!useReducedMotion();
  const [step, setStep] = useState(1);
  const L = lcm(b, d), x = (a * L) / b, y = (c * L) / d, sum = x + y;
  const g = gcd(sum, L);
  const n = (v: number | string) => num(lang, v);
  const max = unlocked ? 4 : 1;
  const s = Math.min(step, max);

  const text = lang === "bn"
    ? [
        `${n(a)}/${n(b)} আর ${n(c)}/${n(d)}: ${b === d ? "টুকরোগুলো একই মাপের।" : "টুকরোগুলো আলাদা মাপের, তাই সরাসরি যোগ করা যায় না।"}`,
        `দুটো দণ্ডকেই ${n(L)}টা সমান টুকরোয় কাটো: ${n(a)}/${n(b)} = ${n(x)}/${n(L)}, ${n(c)}/${n(d)} = ${n(y)}/${n(L)}।`,
        `এখন সব টুকরো ১/${n(L)} মাপের, তাই ${n(x)} + ${n(y)} টুকরো যোগ করা যায়।`,
        `${n(x)}/${n(L)} + ${n(y)}/${n(L)} = ${n(sum)}/${n(L)}${g > 1 ? ` = ${n(sum / g)}/${n(L / g)}` : ""}।`,
      ]
    : [
        `${a}/${b} and ${c}/${d}: ${b === d ? "the pieces are already the same size." : "the pieces are different sizes, so they can't be added directly."}`,
        `Cut both bars into ${L} equal pieces: ${a}/${b} = ${x}/${L} and ${c}/${d} = ${y}/${L}.`,
        `Every piece is now 1/${L}, so the ${x} + ${y} pieces can be added.`,
        `${x}/${L} + ${y}/${L} = ${sum}/${L}${g > 1 ? ` = ${sum / g}/${L / g}` : ""}.`,
      ];

  const rows = sum > L ? 2 : 1;
  const H = s === 4 ? 70 + rows * 60 : 150;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[13px] font-medium">{t("visualExplainer")}</p>
        <p className="text-[12px] text-muted">{t("stepOf")} {n(s)} / {n(4)}</p>
      </div>
      <svg viewBox={`0 0 600 ${H}`} className="w-full" role="img" aria-label={text[s - 1]}>
        {s < 4 && (
          <>
            <Bar y={26} parts={s === 1 ? b : L} shaded={s === 1 ? a : x} color={C1} label={s === 1 ? `${n(a)}/${n(b)}` : `${n(a)}/${n(b)} = ${n(x)}/${n(L)}`} reduce={reduce} />
            <Bar y={100} parts={s === 1 ? d : L} shaded={s === 1 ? c : y} color={C2} label={s === 1 ? `${n(c)}/${n(d)}` : `${n(c)}/${n(d)} = ${n(y)}/${n(L)}`} reduce={reduce} />
          </>
        )}
        {s === 4 && Array.from({ length: rows }).map((_, r) => {
          const firstInRow = Math.max(0, Math.min(L, x - r * L));
          const secondInRow = Math.max(0, Math.min(L - firstInRow, sum - r * L - firstInRow));
          return <Bar key={r} y={26 + r * 60} parts={L} shaded={firstInRow} color={C1} color2={C2} shaded2={secondInRow} label={r === 0 ? `${n(sum)}/${n(L)}${rows > 1 ? (lang === "bn" ? " (দুটো দণ্ডে)" : " (across two bars)") : ""}` : ""} reduce={reduce} />;
        })}
      </svg>
      <p className="min-h-[2.5rem] text-[14px] leading-relaxed" aria-live="polite">{text[s - 1]}</p>
      <div className="mt-2 flex items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => setStep(Math.max(1, s - 1))} disabled={s === 1}><ChevronLeft /> {t("previous")}</Button>
        <Button variant="secondary" size="sm" onClick={() => setStep(Math.min(max, s + 1))} disabled={s >= max}>{t("next")} <ChevronRight /></Button>
        {!unlocked && <span className="flex items-center gap-1 text-[12px] text-muted"><Lock className="size-3" /> {lang === "bn" ? "উত্তর দেওয়ার পর বাকি ধাপ খুলবে" : "The other steps open after you answer"}</span>}
      </div>
    </div>
  );
}
