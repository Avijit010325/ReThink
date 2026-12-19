"use client";
import { useCallback, useEffect, useState } from "react";

export type ApiError = { status: number; message: string; requestId?: string; geniffyRequestId?: string | null; memoryUnavailable?: boolean; issues?: { path: string; message: string }[] };

export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(rest.headers ?? {}) },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw { status: 0, message: "Network error. Check your connection and try again." } satisfies ApiError;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw {
      status: res.status, message: data.error ?? `Request failed (${res.status})`, requestId: res.headers.get("x-request-id") ?? undefined,
      geniffyRequestId: data.geniffyRequestId, memoryUnavailable: data.memoryUnavailable, issues: data.issues,
    } satisfies ApiError;
  }
  return data as T;
}

/** GET with real loading / error / retry states. State is only set when a request settles; cached data stays scoped to its URL. */
export function useApi<T>(url: string | null) {
  const [nonce, setNonce] = useState(0);
  const key = url ? `${url}#${nonce}` : null;
  const [settled, setSettled] = useState<{ key: string; url: string; data: T | null; error: ApiError | null } | null>(null);
  const [kept, setKept] = useState<{ url: string; data: T } | null>(null);
  useEffect(() => {
    if (!key || !url) return;
    let live = true;
    api<T>(url)
      .then((d) => { if (live) { setSettled({ key, url, data: d, error: null }); setKept({ url, data: d }); } })
      .catch((e: ApiError) => { if (live) setSettled({ key, url, data: null, error: e }); });
    return () => { live = false; };
  }, [key, url]);
  const current = settled && settled.key === key ? settled : null;
  const sameUrlKept = kept && url && kept.url === url ? kept.data : null;
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((d: T | null) => {
    setKept(d !== null && url ? { url, data: d } : null);
  }, [url]);
  return { data: current?.data ?? sameUrlKept, error: current?.error ?? null, loading: !!key && !current, reload, setData };
}
