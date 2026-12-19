"use client";
import { motion, useReducedMotion } from "framer-motion";
import type { Exhibit as ExhibitT } from "@/lib/engine/concepts/types";
import { num, type Lang } from "@/lib/i18n";
import { Sum } from "@/components/shared/math";
import { FractionExplainer } from "@/components/practice/fraction-explainer";

/** Counts drawn as dots: exact numbers, original artwork. */
function Jar({ counts, lang }: { counts: { label: string; n: number; colour: string }[]; lang: Lang }) {
  const dots = counts.flatMap((c) => Array.from({ length: c.n }, () => c.colour));
  const cols = Math.min(10, dots.length);
  return (
    <div className="flex flex-col items-center gap-3">
      <svg viewBox={`0 0 ${cols * 34 + 16} ${Math.ceil(dots.length / cols) * 34 + 16}`} className="w-full max-w-sm" role="img" aria-label={counts.map((c) => `${c.n} ${c.label}`).join(", ")}>
        {dots.map((fill, i) => <circle key={i} cx={8 + 17 + (i % cols) * 34} cy={8 + 17 + Math.floor(i / cols) * 34} r={13} fill={fill} stroke="#00000022" strokeWidth={1} />)}
      </svg>
      <div className="flex flex-wrap justify-center gap-3 text-[13px]">
        {counts.map((c) => <span key={c.label} className="flex items-center gap-1.5"><span className="size-3 rounded-full" style={{ background: c.colour }} />{num(lang, c.n)} {c.label}</span>)}
      </div>
    </div>
  );
}

/** A probability wheel: sectors in exact proportion to the counts. */
function Wheel({ counts, lang }: { counts: { label: string; n: number; colour: string }[]; lang: Lang }) {
  const reduce = useReducedMotion();
  const total = counts.reduce((s, c) => s + c.n, 0);
  const R = 90, C = 100;
  const sectors = counts.flatMap((c) => Array.from({ length: c.n }, () => c.colour)).map((fill, i) => {
    const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / total, a1 = a0 + (2 * Math.PI) / total;
    const p = (a: number) => `${C + R * Math.cos(a)} ${C + R * Math.sin(a)}`;
    return <path key={i} d={`M ${C} ${C} L ${p(a0)} A ${R} ${R} 0 0 1 ${p(a1)} Z`} fill={fill} stroke="#fff" strokeWidth={2} />;
  });
  return (
    <div className="flex flex-col items-center gap-3">
      <motion.svg viewBox="0 -12 200 214" className="w-56" role="img" aria-label={`Wheel with ${total} equal sectors: ${counts.map((c) => `${c.n} ${c.label}`).join(", ")}`}
        initial={reduce ? false : { rotate: -40, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} transition={{ duration: 0.6 }}>
        {sectors}
        <circle cx={C} cy={C} r={10} fill="#fff" />
        <path d={`M ${C} 6 l -8 -14 h 16 z`} fill="#172033" />
      </motion.svg>
      <div className="flex flex-wrap justify-center gap-3 text-[13px]">
        {counts.map((c) => <span key={c.label} className="flex items-center gap-1.5"><span className="size-3 rounded-full" style={{ background: c.colour }} />{num(lang, c.n)} {c.label}</span>)}
      </div>
    </div>
  );
}

function Tables({ tables, query }: { tables: { name: string; columns: string[]; rows: (string | number)[][] }[]; query: string }) {
  return (
    <div className="space-y-3">
      <pre className="overflow-x-auto rounded-xl bg-[#16191e] p-3 font-mono text-[12.5px] leading-relaxed text-[#e6eaf0]">{query}</pre>
      <div className="flex flex-wrap gap-3">
        {tables.map((t) => (
          <div key={t.name} className="min-w-[180px] flex-1 overflow-hidden rounded-xl border border-line bg-white">
            <p className="border-b border-line bg-accent-soft/60 px-3 py-1.5 font-mono text-[12px] font-semibold text-accent">{t.name}</p>
            <table className="w-full text-[12.5px]">
              <thead><tr>{t.columns.map((c) => <th key={c} scope="col" className="px-3 py-1.5 text-left font-mono font-medium text-muted">{c}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">{t.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className="px-3 py-1.5 tabular">{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}

function StackOps({ ops }: { ops: { op: "push" | "pop"; item?: string }[] }) {
  return (
    <ol className="flex flex-wrap gap-2" aria-label="Operations, in order">
      {ops.map((o, i) => (
        <li key={i} className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[13px] ${o.op === "push" ? "border-accent/30 bg-accent-soft/50" : "border-warning/30 bg-warning-soft"}`}>
          <span className="tabular text-[11px] text-muted">{i + 1}.</span>
          <span className="font-mono font-semibold">{o.op}</span>{o.item && <span>{o.item}</span>}
        </li>
      ))}
    </ol>
  );
}

export function Exhibit({ exhibit, lang, visual }: { exhibit: ExhibitT; lang: Lang; visual?: boolean }) {
  switch (exhibit.kind) {
    case "fraction_sum":
      return (
        <div className="space-y-3">
          <div className="flex justify-center py-2"><Sum {...exhibit} size="lg" lang={lang} /></div>
          {visual && <FractionExplainer a={exhibit.a} b={exhibit.b} c={exhibit.c} d={exhibit.d} unlocked={false} />}
        </div>
      );
    case "jar": return visual ? <Wheel counts={exhibit.counts} lang={lang} /> : <Jar counts={exhibit.counts} lang={lang} />;
    case "tables": return <Tables tables={exhibit.tables} query={exhibit.query} />;
    case "stack_ops": return <StackOps ops={exhibit.ops} />;
  }
}
