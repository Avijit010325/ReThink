"use client";
import Link from "next/link";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { useId } from "react";
import { cn } from "@/lib/utils";

export type GlassItem = { href?: string; value?: string; label: React.ReactNode; icon?: React.ReactNode; title?: string };

/**
 * A pill menu whose selection is a liquid-glass capsule. The capsule is one shared element (layoutId) that springs to
 * the selected item; on arrival it squashes and settles like a drop of liquid. Works as navigation (href) or as a
 * segmented control (value + onSelect). Keyboard: links/buttons are native, arrows move within a segmented control.
 */
export function GlassNav({
  items, active, onSelect, size = "md", ariaLabel, vertical = false, wrap = false, className, itemClassName,
}: {
  items: GlassItem[];
  active: string | null;
  onSelect?: (value: string) => void;
  size?: "sm" | "md";
  ariaLabel: string;
  vertical?: boolean;
  wrap?: boolean;
  className?: string;
  itemClassName?: string;
}) {
  const id = useId();
  const reduce = useReducedMotion();
  const keyOf = (it: GlassItem) => it.href ?? it.value ?? "";
  const pad = size === "sm" ? "px-3 py-1.5 text-[12.5px]" : "px-4 py-2 text-[13.5px]";

  function onKey(e: React.KeyboardEvent) {
    if (!onSelect) return;
    const i = items.findIndex((it) => keyOf(it) === active);
    const next = e.key === "ArrowRight" || e.key === "ArrowDown" ? i + 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? i - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const it = items[(next + items.length) % items.length];
    onSelect(keyOf(it));
    (e.currentTarget.querySelectorAll<HTMLElement>("[data-glass-item]")[(next + items.length) % items.length])?.focus();
  }

  return (
    <LayoutGroup id={id}>
      <div
        role={onSelect ? "radiogroup" : undefined}
        aria-label={ariaLabel}
        onKeyDown={onKey}
        className={cn("glass-track relative inline-flex gap-1 rounded-full p-1", vertical && "flex-col rounded-[22px]", wrap && "flex-wrap rounded-[20px]", className)}
      >
        {items.map((it) => {
          const k = keyOf(it);
          const on = k === active;
          const inner = (
            <>
              <span className="glass-hover absolute inset-0 rounded-full" aria-hidden />
              {on && (
                <motion.span
                  layoutId="glass"
                  className="absolute inset-0"
                  transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 460, damping: 34, mass: 0.9 }}
                  aria-hidden
                >
                  {/* Arrival wobble: squash, overshoot, settle. Keyed so it plays each time the capsule lands. */}
                  <motion.span
                    key={k}
                    className="liquid-glass"
                    initial={reduce ? false : { scaleX: 1.14, scaleY: 0.84 }}
                    animate={{ scaleX: [1.14, 0.96, 1.02, 1], scaleY: [0.84, 1.06, 0.99, 1] }}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  />
                </motion.span>
              )}
              <span className={cn("relative z-10 flex items-center gap-1.5 whitespace-nowrap font-medium transition-colors duration-200", on ? "text-ink" : "text-muted group-hover:text-ink")}>
                {it.icon}
                {it.label}
              </span>
            </>
          );
          const cls = cn("glass-item group relative flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent/60", pad, itemClassName);
          return it.href ? (
            <Link key={k} href={it.href} data-glass-item aria-current={on ? "page" : undefined} title={it.title} className={cls}>{inner}</Link>
          ) : (
            <button key={k} type="button" data-glass-item role="radio" aria-checked={on} tabIndex={on || (!active && k === keyOf(items[0])) ? 0 : -1} title={it.title} onClick={() => onSelect?.(k)} className={cls}>
              {inner}
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
