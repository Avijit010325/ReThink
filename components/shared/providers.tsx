"use client";
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { t as translate, type Lang, type MessageKey } from "@/lib/i18n";
import { api } from "./api";

type User = { id: string; name: string; role: "student" | "teacher"; initials: string; isDemo?: boolean; email?: string | null };
type Ctx = {
  lang: Lang; setLang: (l: Lang) => void; t: (k: MessageKey) => string; langReady: boolean;
  user: User | null; level: string | null; mode: "live" | "local-test" | null; sessionReady: boolean; refreshSession: () => Promise<void>;
  notice: string | null; setNotice: (msg: string | null) => void;
};
const AppCtx = createContext<Ctx | null>(null);

function readLang(): Lang {
  try {
    const v = localStorage.getItem("rethink.lang");
    return v === "bn" ? "bn" : "en";
  } catch {
    return "en";
  }
}
function subscribeLang(cb: () => void) {
  window.addEventListener("rethink-lang", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("rethink-lang", cb);
    window.removeEventListener("storage", cb);
  };
}
const noopSubscribe = () => () => {};

export function Providers({ children }: { children: React.ReactNode }) {
  const lang = useSyncExternalStore(subscribeLang, readLang, () => "en" as Lang);
  const langReady = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<"live" | "local-test" | null>(null);
  const [level, setLevel] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.lang = lang === "bn" ? "bn" : "en";
  }, [lang]);

  const fetchSession = useCallback(
    () =>
      api<{ user: User | null; mode: "live" | "local-test"; level: string | null }>("/api/session").then(
        (s) => { setUser(s.user); setMode(s.mode); setLevel(s.level); setSessionReady(true); },
        () => { setUser(null); setSessionReady(true); },
      ),
    [],
  );
  useEffect(() => {
    void fetchSession();
  }, [fetchSession]);
  const refreshSession = fetchSession;

  const setLang = (l: Lang) => {
    try {
      localStorage.setItem("rethink.lang", l); // a UI preference only
    } catch {}
    window.dispatchEvent(new Event("rethink-lang"));
  };
  return (
    <AppCtx.Provider value={{ lang, setLang, t: (k) => translate(lang, k), langReady, user, level, mode, sessionReady, refreshSession, notice, setNotice }}>
      {children}
    </AppCtx.Provider>
  );
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside Providers");
  return c;
}
