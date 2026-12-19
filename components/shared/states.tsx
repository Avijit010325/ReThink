"use client";
import { AlertTriangle, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ApiError } from "./api";
import { useApp } from "./providers";

export function PageSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <Skeleton className="h-72" />
        <div className="space-y-3">{Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      </div>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  const { t } = useApp();
  // 422: the answer couldn't be read. Nothing was saved; show a gentle hint, not a server error.
  if (error.status === 422) {
    return <p role="alert" className="rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-[13.5px] text-ink">{error.message}</p>;
  }
  return (
    <Card className="border-error/30 p-5" role="alert">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-error" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{error.memoryUnavailable ? t("memoryUnavailable") : error.message}</p>
          {error.memoryUnavailable && <p className="mt-1 text-[13px] text-muted">{error.message}</p>}
          <p className="mt-1 font-mono text-[11px] text-muted">
            {error.status ? `HTTP ${error.status}` : "offline"}
            {error.requestId ? ` · request ${error.requestId}` : ""}
            {error.geniffyRequestId ? ` · Geniffy ${error.geniffyRequestId}` : ""}
          </p>
          {onRetry && <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>{t("retry")}</Button>}
        </div>
      </div>
    </Card>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white/60 px-6 py-10 text-center">
      <Inbox className="size-6 text-muted" />
      <p className="mt-3 font-medium">{title}</p>
      {body && <p className="mt-1 max-w-sm text-[13px] text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
