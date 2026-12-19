import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * ReThink's mark: an R whose leg turns back upward, "go back over the mistake and think again".
 * Original artwork; the same drawing is app/icon.svg (browser tab).
 */
export function LogoMark({ size = 32, className, title }: { size?: number; className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={cn("shrink-0 drop-shadow-[0_4px_8px_rgba(47,107,255,0.35)]", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5b8fff" /><stop offset="1" stopColor="#1f50e0" /></linearGradient>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".6" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${id}g)`} />
      <rect x="7" y="3" width="50" height="22" rx="11" fill={`url(#${id}h)`} opacity=".5" />
      <g fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 49V15h12a8.5 8.5 0 0 1 0 17H16" />
        <path d="M27 32l9 12.5a6 6 0 0 0 10.5-4V31" />
      </g>
      <path d="M46.5 21.5l6.6 10.3H39.9z" fill="#fff" />
    </svg>
  );
}

/** Mark plus wordmark. */
export function Logo({ sub, size = 32 }: { sub?: string; size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="leading-tight">
        <span className="block text-[15px] font-semibold tracking-tight">ReThink</span>
        {sub && <span className="block text-[11px] text-muted">{sub}</span>}
      </span>
    </span>
  );
}
