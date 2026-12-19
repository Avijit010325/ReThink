"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { BarChart3, BookOpen, Brain, Briefcase, FileText, FlaskConical, GitCompare, Home, LogOut, School, Sparkles, Users } from "lucide-react";
import type { MessageKey } from "@/lib/i18n";
import { api } from "./api";
import { LogoMark } from "./logo";
import { GlassNav } from "./glass-nav";
import { useApp } from "./providers";

type NavItem = { href: string; key: MessageKey; Icon: typeof Home };
const SCHOOL_NAV: NavItem[] = [
  { href: "/", key: "navHome", Icon: Home },
  { href: "/study", key: "navStudy", Icon: BookOpen },
  { href: "/material", key: "navMaterial", Icon: FileText },
  { href: "/challenge", key: "navChallenge", Icon: Sparkles },
  { href: "/memory", key: "navMemory", Icon: Brain },
  { href: "/insights", key: "navInsights", Icon: BarChart3 },
];
const PLACEMENT_NAV: NavItem[] = [
  { href: "/", key: "navHome", Icon: Home },
  { href: "/placement", key: "navPlacement", Icon: Briefcase },
  { href: "/study", key: "navStudy", Icon: BookOpen },
  { href: "/material", key: "navMaterial", Icon: FileText },
  { href: "/memory", key: "navMemory", Icon: Brain },
  { href: "/insights", key: "navInsights", Icon: BarChart3 },
];
const STUDENT_NAV = SCHOOL_NAV;
/** Short labels for the mobile tab bar. */
const SHORT: Record<string, { en: string; bn: string }> = {
  "/": { en: "Home", bn: "হোম" }, "/study": { en: "Study", bn: "পড়া" }, "/placement": { en: "Placement", bn: "প্লেসমেন্ট" },
  "/challenge": { en: "Challenge", bn: "চ্যালেঞ্জ" }, "/material": { en: "Notes", bn: "নোট" }, "/memory": { en: "Memory", bn: "মেমরি" }, "/insights": { en: "Insights", bn: "অন্তর্দৃষ্টি" },
  "/teacher": { en: "Dashboard", bn: "ড্যাশবোর্ড" }, "/teacher/classes": { en: "Classes", bn: "ক্লাস" }, "/compare": { en: "Compare", bn: "তুলনা" }, "/impact": { en: "Impact", bn: "প্রভাব" },
};
const TEACHER_NAV: NavItem[] = [
  { href: "/teacher", key: "navTeacher", Icon: Users },
  { href: "/teacher/classes", key: "navClasses", Icon: School },
  { href: "/compare", key: "navCompare", Icon: GitCompare },
  { href: "/impact", key: "navImpact", Icon: FlaskConical },
];

export function LangToggle() {
  const { lang, setLang } = useApp();
  return (
    <GlassNav size="sm" ariaLabel="Language" active={lang} onSelect={(v) => setLang(v as "en" | "bn")}
      items={[{ value: "en", label: "English" }, { value: "bn", label: "বাংলা" }]} />
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, mode, t, refreshSession, level, lang, notice, setNotice } = useApp();
  const path = usePathname();
  const router = useRouter();
  const nav = user?.role === "teacher" ? TEACHER_NAV : user ? (level === "college" || level === "placement" ? PLACEMENT_NAV : STUDENT_NAV) : [];
  const activeHref = [...nav].sort((a, b) => b.href.length - a.href.length).find(({ href }) => (href === "/" ? path === "/" : path.startsWith(href)))?.href ?? null;

  async function signOut() {
    setNotice(null);
    await api("/api/session", { method: "DELETE" }).catch(() => undefined);
    await refreshSession();
    router.replace("/");
  }

  return (
    <div className="min-h-dvh pb-[calc(6.5rem+env(safe-area-inset-bottom))] xl:pb-0">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:text-[13.5px] focus:font-medium focus:text-ink focus:shadow-[var(--shadow-card)]">
        {lang === "en" ? "Skip to main content" : "মূল অংশে যান"}
      </a>
      {/* Banner and header stick together, so a banner that wraps on a narrow phone can never slide under the header. */}
      <div className="sticky top-0 z-40">
        {mode === "local-test" && (
          <div role="status" className="truncate bg-warning px-4 py-1.5 text-center text-[12px] font-medium text-white" title={t("localMode")}>
            {t("localMode")}
          </div>
        )}
        <header className="glass-header border-b border-black/[0.06]">
          <div className="mx-auto flex h-[60px] max-w-[1240px] items-center gap-3 px-4 md:h-[68px] md:gap-4 md:px-8">
            <Link href={user?.role === "teacher" ? "/teacher" : "/"} className="flex shrink-0 items-center gap-2.5 whitespace-nowrap" title="ReThink home">
              <LogoMark size={32} />
              <span className="hidden leading-tight sm:block">
                <span className="block text-[15px] font-semibold tracking-tight">ReThink</span>
                <span className="block text-[11px] text-muted">{user?.role === "teacher" ? "Teacher workspace" : "Learning memory"}</span>
              </span>
              <span className="sr-only sm:hidden">ReThink</span>
            </Link>
            {nav.length > 0 ? (
              <nav aria-label="Main" className="hidden flex-1 justify-center xl:flex">
                <GlassNav ariaLabel="Main" active={activeHref} items={nav.map(({ href, key }) => ({ href, label: t(key) }))} />
              </nav>
            ) : (
              <div className="hidden flex-1 xl:block" />
            )}
            <div className="ml-auto flex shrink-0 items-center gap-1.5 md:gap-2">
              <LangToggle />
              {user && (
                <>
                  <Link href={user.role === "teacher" ? "/teacher/classes" : "/settings"} className="icon-tile w-auto gap-2 px-1.5 text-[13px] sm:px-2.5" title={user.name}>
                    <span className="flex size-6 items-center justify-center rounded-full bg-accent-soft text-[10.5px] font-semibold text-accent" aria-hidden="true">{user.initials}</span>
                    {/* From xl the header menu needs this space, so the initials stand in for the full name. */}
                    <span className="hidden max-w-32 truncate lg:inline xl:hidden">{user.name}</span>
                    <span className="sr-only lg:hidden xl:inline">{user.name}</span>
                  </Link>
                  <button onClick={signOut} className="icon-tile" aria-label={t("signOut")} title={t("signOut")}>
                    <LogOut className="size-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </header>
      </div>
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1240px] px-4 py-6 outline-none md:px-8 md:py-8">
        {notice && (
          <div role="status" aria-live="polite" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning-soft px-4 py-2.5 text-[13.5px] text-ink">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="shrink-0 text-[12.5px] font-medium text-accent hover:underline" aria-label={lang === "en" ? "Dismiss notice" : "বন্ধ করো"}>
              {lang === "en" ? "Dismiss" : "বন্ধ"}
            </button>
          </div>
        )}
        {children}
      </main>
      {/* Six student items need a wide screen, so the tab bar stays until the header menu fits. */}
      {nav.length > 0 && (
        <nav className="fixed inset-x-0 bottom-0 z-30 px-2 pb-[max(env(safe-area-inset-bottom),10px)] xl:hidden" aria-label="Main">
          <div className="glass mx-auto max-w-md rounded-full border border-white/70 shadow-[0_12px_30px_-12px_rgba(16,24,40,0.35)]">
            <GlassNav ariaLabel="Main" active={activeHref} className="flex w-full justify-between gap-0.5 bg-transparent shadow-none" itemClassName="flex-1 min-w-0 px-1 py-1.5" size="sm"
              items={nav.map(({ href, key, Icon }) => ({ href, label: <span className="flex max-w-full flex-col items-center gap-0.5"><Icon className="size-[17px]" /><span className="max-w-full truncate text-[10px] leading-tight">{SHORT[href]?.[lang] ?? t(key)}</span></span> }))} />
          </div>
        </nav>
      )}
    </div>
  );
}

/** Client-side gate: send people to sign-in or their own home. The server enforces the same rules on every API call. */
export function useRequireRole(role: "student" | "teacher") {
  const { user, sessionReady } = useApp();
  const router = useRouter();
  const ok = sessionReady && user?.role === role;
  useEffect(() => {
    if (sessionReady && !ok) router.replace(user ? (user.role === "teacher" ? "/teacher" : "/") : "/");
  }, [sessionReady, ok, user, router]);
  return { ok, ready: sessionReady };
}
