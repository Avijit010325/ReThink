"use client";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useMemo, useState } from "react";
import { Maximize2, Minus, Plus, X } from "lucide-react";
import { MeterLine, StatusPill } from "@/components/shared/dash";
import { useApp } from "@/components/shared/providers";
import { num } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { HomeData } from "./home-dashboard";

type Node = HomeData["map"][number];
type Mis = Node["misconceptions"][number];
type Sel = { kind: "concept"; c: Node } | { kind: "mis"; c: Node; m: Mis } | null;

// Fixed layout in SVG units; the HTML card is positioned with the same numbers as percentages.
const RACK_W = 150, RACK_H = 104, GAP = 52, PAD = 40, BUS_Y = 34, RACK_Y = 70, CHIP_Y = 250, CHIP_W = 46, CHIP_H = 30;
const COLS = 6, ROWS = 4;
const CELL = { v: "#1fa64c", c: "#2f6bff", x: "#ec3f3f", e: "#dfe6f2" } as const;
const LINE = { ok: "#1fa64c", open: "#ec3f3f", verifying: "#d08712", idle: "#c9ced5" } as const;

const misTone = (s: string) => (s === "MASTERED" ? "ok" : s === "VERIFICATION_REQUIRED" ? "verifying" : "open") as keyof typeof LINE;

/** Orthogonal connector with rounded corners: down from (x1,y1), across at yMid, down to (x2,y2). */
function elbow(x1: number, y1: number, x2: number, y2: number, yMid: number, r = 8) {
  if (Math.abs(x2 - x1) < 1) return `M ${x1} ${y1} V ${y2}`;
  const dir = x2 > x1 ? 1 : -1;
  const rr = Math.min(r, Math.abs(x2 - x1) / 2);
  return `M ${x1} ${y1} V ${yMid - rr} Q ${x1} ${yMid} ${x1 + dir * rr} ${yMid} H ${x2 - dir * rr} Q ${x2} ${yMid} ${x2} ${yMid + rr} V ${y2}`;
}

export function LearningMap({ nodes, placement }: { nodes: HomeData["map"]; placement: boolean }) {
  const { lang } = useApp();
  const reduce = useReducedMotion();
  const [sel, setSel] = useState<Sel>(null);
  const [zoom, setZoom] = useState(() => (nodes.length > 3 ? 0.8 : 1));
  const [now] = useState(() => Date.now());
  const width = PAD * 2 + nodes.length * RACK_W + Math.max(0, nodes.length - 1) * GAP;
  const height = CHIP_Y + CHIP_H + 40;
  const layout = useMemo(() => nodes.map((n, i) => {
    const x = PAD + i * (RACK_W + GAP);
    const cx = x + RACK_W / 2;
    const ms = n.misconceptions.slice(0, 3);
    const chips = ms.map((m, j) => ({ m, x: cx + (j - (ms.length - 1) / 2) * (CHIP_W + 10) }));
    return { n, x, cx, chips };
  }), [nodes]);

  if (!nodes.length) {
    return <p className="rounded-2xl bg-black/[0.03] p-5 text-[13px] text-muted">{lang === "en" ? "Your map appears after your first answers." : "প্রথম উত্তরের পরে তোমার ম্যাপ দেখা যাবে।"}</p>;
  }
  const href = (c: string) => (placement ? `/placement?concept=${c}` : `/study?concept=${c}&mode=practice`);
  const anchor = sel ? layout.find((l) => l.n.concept === sel.c.concept)! : null;
  const cardX = anchor ? (sel!.kind === "mis" ? anchor.chips.find((ch) => ch.m.id === sel!.m.id)!.x : anchor.cx) : 0;
  // Card position in map pixels (same coordinate space as the SVG, so scrolling and zoom keep it attached).
  const CARD_W = 250;
  const innerW = width * zoom;
  const half = sel?.kind === "mis" ? CHIP_W / 2 : RACK_W / 2;
  const rightX = (cardX + half + 14) * zoom;
  const cardLeft = rightX + CARD_W <= innerW - 8 ? rightX : Math.max(6, (cardX - half - 14) * zoom - CARD_W);
  const cardTop = Math.max(6, (sel?.kind === "mis" ? CHIP_Y - 150 : RACK_Y - 10) * zoom);

  return (
    <div className="map-canvas relative overflow-hidden rounded-[18px]">
      <div className="overflow-x-auto overscroll-x-contain pb-8">
        <div className="relative mx-auto" style={{ width: innerW }}>
        <motion.svg
          viewBox={`0 0 ${width} ${height}`}
          width={innerW}
          height={height * zoom}
          className="block"
          role="group"
          aria-label={lang === "en" ? "Learning map: concepts and the mistakes recorded under each" : "শেখার ম্যাপ"}
          animate={{ scale: 1 }}
        >
          {/* Bus line: you → every concept */}
          <motion.path d={`M ${PAD - 18} ${BUS_Y} H ${width - PAD + 10}`} stroke={LINE.idle} strokeWidth={1.4} fill="none"
            initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
          <circle cx={PAD - 18} cy={BUS_Y} r={5} fill="#15181d" />
          <text x={PAD - 8} y={BUS_Y - 10} fontSize={10} fill="#59616b">{lang === "en" ? "you" : "তুমি"}</text>

          {layout.map(({ n, x, cx, chips }, i) => {
            const tone = n.status === "open" ? LINE.open : n.status === "steady" ? LINE.ok : LINE.idle;
            const cells: (keyof typeof CELL)[] = Array.from({ length: COLS * ROWS }, (_, k) => n.cells[k - (COLS * ROWS - n.cells.length)] ?? "e");
            const selected = sel?.c.concept === n.concept && sel.kind === "concept";
            return (
              <g key={n.concept}>
                <motion.path d={`M ${cx} ${BUS_Y} V ${RACK_Y}`} stroke={tone} strokeWidth={1.6} fill="none"
                  initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.2 + i * 0.08, duration: 0.4 }} />
                <rect x={cx - 5} y={BUS_Y - 5} width={10} height={10} rx={2.5} fill="#fff" stroke={tone} strokeWidth={1.4} />
                <circle cx={cx} cy={BUS_Y} r={2} fill={tone} />

                {/* Rack: a 6×4 grid of the latest answers, newest bottom-right */}
                <motion.g
                  role="button" tabIndex={0} aria-pressed={selected}
                  aria-label={`${n.name[lang]}: ${n.attempts} ${n.attempts === 1 ? "attempt" : "attempts"}, ${n.verified} verified, ${n.misconceptions.filter((m) => m.status !== "MASTERED").length} open ${n.misconceptions.filter((m) => m.status !== "MASTERED").length === 1 ? "mistake" : "mistakes"}`}
                  onClick={() => setSel(selected ? null : { kind: "concept", c: n })}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(selected ? null : { kind: "concept", c: n }); } }}
                  className="map-node cursor-pointer outline-none"
                  initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: selected ? -4 : 0 }}
                  transition={{ type: "spring", stiffness: 380, damping: 30, delay: reduce ? 0 : 0.1 + i * 0.07 }}
                >
                  <rect x={x + 4} y={RACK_Y + 8} width={RACK_W} height={RACK_H} rx={6} fill="#000" opacity={0.08} />
                  <rect x={x} y={RACK_Y} width={RACK_W} height={RACK_H} rx={6} fill="#fbfcfd" stroke={selected ? "#2f6bff" : "#e1e5ea"} strokeWidth={selected ? 2 : 1} />
                  {cells.map((c, k) => {
                    const col = k % COLS, row = Math.floor(k / COLS);
                    const cw = (RACK_W - 16) / COLS, ch = (RACK_H - 34) / ROWS;
                    return (
                      <motion.rect key={k} x={x + 8 + col * cw + 1} y={RACK_Y + 8 + row * ch + 1} width={cw - 2} height={ch - 2} rx={2}
                        fill={CELL[c as keyof typeof CELL]} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: c === "e" ? 0.9 : 1 }}
                        transition={{ delay: reduce ? 0 : 0.25 + i * 0.07 + k * 0.012 }} />
                    );
                  })}
                  <text aria-hidden="true" x={x + 8} y={RACK_Y + RACK_H - 9} fontSize={11.5} fontWeight={500} fill="#15181d">{n.name[lang].length > 20 ? `${n.name[lang].slice(0, 19)}…` : n.name[lang]}</text>
                  <text aria-hidden="true" x={x + RACK_W - 8} y={RACK_Y + RACK_H - 9} fontSize={10} fill="#59616b" textAnchor="end">{num(lang, n.attempts)}</text>
                </motion.g>

                {chips.map(({ m, x: mx }, j) => {
                  const t = misTone(m.status);
                  const on = sel?.kind === "mis" && sel.m.id === m.id;
                  return (
                    <g key={m.id}>
                      <motion.path d={elbow(cx, RACK_Y + RACK_H, mx, CHIP_Y, CHIP_Y - 26)} stroke={LINE[t]} strokeWidth={1.5} fill="none"
                        initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.45 + i * 0.08 + j * 0.05, duration: 0.5 }} />
                      {t === "open" && !reduce && (
                        <circle r={2.4} fill={LINE.open}>
                          <animateMotion dur="2.4s" repeatCount="indefinite" path={elbow(cx, RACK_Y + RACK_H, mx, CHIP_Y, CHIP_Y - 26)} />
                        </circle>
                      )}
                      <motion.g role="button" tabIndex={0} aria-pressed={on} aria-label={`${m.id} ${m.name[lang]}: ${m.status}`}
                        onClick={() => setSel(on ? null : { kind: "mis", c: n, m })}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(on ? null : { kind: "mis", c: n, m }); } }}
                        className="map-node cursor-pointer outline-none" whileHover={reduce ? undefined : { y: -2 }} animate={{ y: on ? -3 : 0 }}>
                        <rect x={mx - CHIP_W / 2 + 2} y={CHIP_Y + 4} width={CHIP_W} height={CHIP_H} rx={6} fill="#000" opacity={0.1} />
                        <rect x={mx - CHIP_W / 2} y={CHIP_Y} width={CHIP_W} height={CHIP_H} rx={6} fill={t === "ok" ? "#4fb86a" : t === "verifying" ? "#e7a63a" : "#f06464"} stroke={on ? "#15181d" : "none"} strokeWidth={1.5} />
                        <rect x={mx - CHIP_W / 2 + 5} y={CHIP_Y + 5} width={CHIP_W - 10} height={CHIP_H - 10} rx={3} fill="#fff" opacity={0.22} />
                        <text aria-hidden="true" x={mx} y={CHIP_Y + 19} fontSize={10.5} fontWeight={700} fill="#fff" textAnchor="middle" fontFamily="ui-monospace, monospace">{m.id}</text>
                      </motion.g>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </motion.svg>

      {/* Floating glass detail card */}
      <AnimatePresence>
        {sel && (
          <motion.div
            key={sel.kind === "mis" ? sel.m.id : sel.c.concept}
            initial={reduce ? false : { opacity: 0, scale: 0.94, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, scale: 0.96, y: 6 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="glass-card absolute z-20 p-3.5"
            style={{ left: cardLeft, top: cardTop, width: CARD_W }}
            role="dialog" aria-label={sel.kind === "mis" ? sel.m.name[lang] : sel.c.name[lang]}
          >
            <button onClick={() => setSel(null)} className="absolute right-2 top-2 rounded-full p-1 text-muted hover:bg-black/5" aria-label={lang === "en" ? "Close" : "বন্ধ"}><X className="size-3.5" /></button>
            {sel.kind === "concept" ? (
              <>
                <p className="pr-5 text-[13.5px] font-medium">{sel.c.name[lang]}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted">
                  <span className={cn("size-1.5 rounded-full", sel.c.status === "open" ? "bg-error" : sel.c.status === "steady" ? "bg-success" : "bg-muted")} />
                  {sel.c.status === "open" ? (lang === "en" ? "Open mistakes" : "ভুল খোলা") : sel.c.status === "steady" ? (lang === "en" ? "No open mistakes" : "খোলা ভুল নেই") : (lang === "en" ? "Not started" : "শুরু হয়নি")}
                </p>
                <div className="mt-3"><MeterLine label={lang === "en" ? "Verified answers" : "যাচাই করা উত্তর"} right={`${num(lang, sel.c.verified)}/${num(lang, sel.c.attempts)}`} value={sel.c.attempts ? (sel.c.verified / sel.c.attempts) * 100 : 0} /></div>
                <p className="mt-2 text-[11.5px] text-muted">
                  {lang === "en" ? "Review box" : "রিভিউ বাক্স"} {num(lang, sel.c.box)}/5 · {sel.c.dueAt == null ? (lang === "en" ? "no review yet" : "রিভিউ নেই") : sel.c.dueAt <= now ? (lang === "en" ? "due now" : "এখনই") : `${lang === "en" ? "next" : "পরের"} ${new Date(sel.c.dueAt).toLocaleDateString(lang === "en" ? "en-IN" : "bn-IN", { day: "numeric", month: "short" })}`}
                </p>
              </>
            ) : (
              <>
                <p className="pr-5 font-mono text-[11px] text-muted">{sel.m.id} · {sel.c.name[lang]}</p>
                <p className="mt-0.5 text-[13.5px] font-medium">{sel.m.name[lang]}</p>
                <div className="mt-2 flex items-center gap-2">
                  <StatusPill tone={misTone(sel.m.status) === "ok" ? "success" : misTone(sel.m.status) === "verifying" ? "warning" : "error"}>
                    {sel.m.status === "MASTERED" ? (lang === "en" ? "Mastered" : "আয়ত্ত") : sel.m.status === "VERIFICATION_REQUIRED" ? (lang === "en" ? "Verifying" : "যাচাই") : (lang === "en" ? "Open" : "খোলা")}
                  </StatusPill>
                  <span className="text-[11.5px] text-muted">{lang === "en" ? `seen ${sel.m.occurrences}×` : `${num(lang, sel.m.occurrences)} বার`}</span>
                </div>
                <div className="mt-3"><MeterLine label={lang === "en" ? "Verifications" : "যাচাই"} right={`${num(lang, Math.min(sel.m.verified, 2))}/২`.replace("২", lang === "en" ? "2" : "২")} value={Math.min(sel.m.verified, 2) * 50} tone={sel.m.status === "MASTERED" ? "success" : "accent"} /></div>
              </>
            )}
            <Link href={href(sel.c.concept)} className="mt-3 flex h-9 items-center justify-center rounded-full border border-line bg-white/80 text-[12.5px] font-medium hover:bg-white">
              {lang === "en" ? "Practise this" : "এটা অনুশীলন করো"}
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
        </div>
      </div>

      {/* Zoom controls, like the reference's floating +/−/fit stack */}
      <div className="absolute bottom-3 right-3 z-10 flex flex-col gap-1.5">
        <button className="icon-tile size-8" onClick={() => setZoom((z) => Math.min(1.8, z + 0.2))} aria-label={lang === "en" ? "Zoom in" : "বড় করো"}><Plus className="size-3.5" /></button>
        <button className="icon-tile size-8" onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))} aria-label={lang === "en" ? "Zoom out" : "ছোট করো"}><Minus className="size-3.5" /></button>
        <button className="icon-tile size-8" onClick={() => setZoom(1)} aria-label={lang === "en" ? "Reset zoom" : "আগের মাপে"}><Maximize2 className="size-3.5" /></button>
      </div>
      <div className="pointer-events-none flex flex-wrap gap-x-3 gap-y-1 px-4 pb-3 pt-1 text-[10.5px] text-muted sm:absolute sm:bottom-3 sm:left-4 sm:p-0 sm:pr-14">
        {[["#1fa64c", lang === "en" ? "verified" : "যাচাই"], ["#2f6bff", lang === "en" ? "right, method not shown" : "ঠিক, পদ্ধতি ছাড়া"], ["#ec3f3f", lang === "en" ? "wrong / open" : "ভুল / খোলা"]].map(([c, l]) => (
          <span key={l} className="flex items-center gap-1"><span className="size-2 rounded-[2px]" style={{ background: c }} />{l}</span>
        ))}
      </div>
    </div>
  );
}
