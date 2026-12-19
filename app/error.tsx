"use client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card className="mx-auto mt-10 max-w-lg p-6" role="alert">
      <h1 className="text-lg font-semibold">This page hit a problem</h1>
      <p className="mt-1 text-[14px] text-muted">Nothing was saved from this screen. You can try again.</p>
      {error.digest && <p className="mt-2 font-mono text-[11px] text-muted">ref {error.digest}</p>}
      <Button className="mt-4" onClick={reset}>Try again</Button>
    </Card>
  );
}
