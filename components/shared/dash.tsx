"use client";
import { ArrowDownRight, ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** Thin vertical bars; the latest `highlight` bars are coloured. Values are real counts, never smoothed. */
export function SparkBars({ values, tone = "success", highlight = 2, className, label }: { values: number[]; tone?: "success" | "error" | "accent"; highlight?: number; className?: string; label?: string }) {
  const max = Math.max(1, ...values);
  const colour = { success: "#1fa64c", error: "#ec3f3f", accent: "#2f6bff" }[tone];
  const w = values.length * 5;
  return (
    <svg viewBox={`0 0 ${w} 32`} className={cn("h-8 w-[74px]", className)} role="img" aria-label={label ?? `Last ${values.length} days: ${values.join(", ")}`} preserveAspectRatio="none">
      {values.map((v, i) => {
        const h = v === 0 ? 2 : 4 + (v / max) * 28;
        const on = i >= values.length - highlight && v > 0;
        return <rect key={i} x={i * 5 + 1.5} y={32 - h} width={2} height={h} rx={1} fill={on ? colour : "#cfd4da"} />;
      })}
    </svg>
  );
}

export function Trend({ now, before }: { now: number; before: number }) {
  if (now === before) return null;
  const up = now > before;
  return (
    <span role="img" className={cn("inline-flex size-[18px] items-center justify-center rounded-[5px] text-white", up ? "bg-success" : "bg-error")} title={`${now} vs ${before} the week before`} aria-label={up ? "up on last week" : "down on last week"}>
      {up ? <ArrowUpRight className="size-3.5" strokeWidth={2.6} /> : <ArrowDownRight className="size-3.5" strokeWidth={2.6} />}
    </span>
  );
}

/** "72 ↗ Robots ▌▌▌": a big number, a week-on-week trend chip and a daily bar strip. */
export function Kpi({ value, label, series, tone = "success" }: { value: React.ReactNode; label: string; series?: number[]; tone?: "success" | "error" | "accent" }) {
  const now = series ? series.slice(-7).reduce((a, b) => a + b, 0) : 0;
  const before = series ? series.slice(-14, -7).reduce((a, b) => a + b, 0) : 0;
  return (
    <div className="flex items-end gap-3">
      <div>
        <div className="flex items-start gap-1.5">
          <span className="tabular text-[30px] font-normal leading-none tracking-tight text-ink md:text-[34px]">{value}</span>
          {series && <Trend now={now} before={before} />}
        </div>
        <p className="mt-1.5 text-[12px] text-muted">{label}</p>
      </div>
      {series && <SparkBars values={series} tone={tone} />}
    </div>
  );
}

export function PageHeader({ title, subtitle, back, kpis, actions }: { title: React.ReactNode; subtitle?: React.ReactNode; back?: string; kpis?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-10 gap-y-5">
      <div className="flex items-center gap-4">
        {back && <Link href={back} className="icon-tile" aria-label="Back"><ArrowLeft className="size-4" /></Link>}
        <div>
          <h1 className="text-[26px] font-normal tracking-tight text-ink md:text-[30px]">{title}</h1>
          {subtitle && <p className="mt-0.5 text-[12.5px] text-muted">{subtitle}</p>}
        </div>
      </div>
      {kpis && <div className="flex flex-wrap items-end gap-x-9 gap-y-4">{kpis}</div>}
      {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:ml-auto">{actions}</div>}
    </div>
  );
}

/** Filter chips with a status dot, like "● Available  ● Employed". */
export function FilterChips<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string; dot?: string; count?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] transition", value === o.id ? "border-ink/10 bg-white text-ink shadow-[0_2px_8px_-4px_rgba(16,24,40,0.3)]" : "border-line bg-white/50 text-muted hover:text-ink")}>
          {o.dot && <span className="size-1.5 rounded-full" style={{ background: o.dot }} />}
          {o.label}
          {o.count !== undefined && <span className="tabular text-muted">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Solid status pill: Done / Error style. */
export function StatusPill({ tone, children }: { tone: "success" | "error" | "warning" | "neutral" | "accent"; children: React.ReactNode }) {
  const cls = { success: "bg-success text-white", error: "bg-error text-white", warning: "bg-warning text-white", neutral: "bg-black/[0.06] text-muted", accent: "bg-accent text-white" }[tone];
  return <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium", cls)}>{children}</span>;
}

/** A slim progress line with a caret marker, like "Battery life 72% ▾". */
export function MeterLine({ value, tone = "success", label, right }: { value: number; tone?: "success" | "error" | "accent"; label?: React.ReactNode; right?: React.ReactNode }) {
  const v = Math.max(0, Math.min(100, value));
  const colour = { success: "#1fa64c", error: "#ec3f3f", accent: "#2f6bff" }[tone];
  return (
    <div>
      {(label || right) && <div className="mb-1.5 flex items-center justify-between text-[12px]"><span className="text-ink/80">{label}</span><span className="tabular text-muted">{right}</span></div>}
      <div className="relative h-[3px] rounded-full bg-black/[0.07]">
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${v}%`, background: colour }} />
        <span className="absolute -top-[5px] size-0 border-x-[4px] border-t-[5px] border-x-transparent" style={{ left: `calc(${v}% - 4px)`, borderTopColor: "#4b5563" }} />
      </div>
    </div>
  );
}

/** A panel matching the reference's soft white cards with an icon-tile toolbar. */
export function Panel({ title, tools, children, className }: { title?: React.ReactNode; tools?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-[20px] border border-white/80 bg-white/75 p-4 shadow-[var(--shadow-card)] backdrop-blur md:p-5", className)}>
      {(title || tools) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-[14.5px] font-medium tracking-tight text-ink">{title}</h2>
          {tools && <div className="flex items-center gap-1.5">{tools}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
