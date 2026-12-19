"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { api, type ApiError, useApi } from "@/components/shared/api";
import { AnswerText, Sum } from "@/components/shared/math";
import { HomeDashboard, type HomeData } from "@/components/learn/home-dashboard";
import { GlassNav } from "@/components/shared/glass-nav";
import { useApp } from "@/components/shared/providers";
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { CLASS, COHORT } from "@/lib/roster";

export default function Home() {
  const { user, sessionReady } = useApp();
  const router = useRouter();
  useEffect(() => {
    if (user?.role === "teacher") router.replace("/teacher");
  }, [user, router]);
  if (!sessionReady) return <PageSkeleton />;
  if (!user) return <SignIn />;
  if (user.role === "teacher") return <PageSkeleton />;
  return <StudentOverview />;
}

type AuthTab = "signin" | "signup" | "demo";

function SignIn() {
  const { t, refreshSession, lang, setNotice } = useApp();
  const router = useRouter();
  const [tab, setTab] = useState<AuthTab>("signin");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({ name: "", email: "", password: "", role: "student" as "student" | "teacher", code: "", teacherPw: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const { data: server } = useApi<{ teacherDemo: "enabled" | "local-default" | "disabled" }>("/api/session");
  // Same rules as the server (lib/validation.ts), checked first so a typo never costs a round trip.
  const signupProblem = (): string | null => {
    if (!f.name.trim()) return "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return "Enter a valid email address.";
    if (f.password.length < 8) return "Use at least 8 characters.";
    if (!/[A-Za-z]/.test(f.password) || !/[0-9]/.test(f.password)) return "Use letters and at least one number.";
    return null;
  };

  async function go(url: string, body: unknown, key: string) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const r = await api<{ user: { role: string }; joinCodeInvalid?: boolean }>(url, { method: "POST", json: body });
      if (r.joinCodeInvalid) setNotice("Account created, but that class code didn't match. You can join from My profile.");
      await refreshSession();
      router.replace(r.user.role === "teacher" ? "/teacher" : "/");
    } catch (e) {
      const err = e as ApiError & { issues?: { message: string }[] };
      setError(err.issues?.[0]?.message ?? err.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto grid max-w-[1100px] gap-6 py-2 md:grid-cols-[1.1fr_1fr] md:py-8">
      <section className="hero relative flex flex-col justify-between overflow-hidden rounded-[24px] p-7 md:p-9">
        <div>
          <p className="text-[12.5px] font-medium text-accent">Studio1 Buildathon 2026 · PS-03 · memory by Geniffy</p>
          <h1 className="mt-3 text-[38px] font-normal leading-[1.05] tracking-tight md:text-[48px]">Same marks.<br />Different mistakes.<br /><span className="text-muted">Different learning paths.</span></h1>
        </div>
        <div className="mt-8 rounded-2xl border border-white/80 bg-white/80 p-4 text-[14px] shadow-[var(--shadow-card)] backdrop-blur">
          <div className="flex flex-wrap items-center gap-3">
            <Sum a={1} b={2} c={1} d={3} answer={<span className="text-error line-through decoration-2"><AnswerText value="2/5" /></span>} />
            <span className="text-muted">“I added the tops and the bottoms”</span>
          </div>
          <p className="mt-3 text-[13.5px]">ReThink remembers <b>why</b>, plans the next question around it, and retires the mistake only after verified understanding.</p>
        </div>
      </section>

      <section className="rounded-[24px] border border-white/80 bg-white/80 p-6 shadow-[var(--shadow-card)] backdrop-blur md:p-8">
        <GlassNav ariaLabel="Account" active={tab} onSelect={(v) => { setTab(v as AuthTab); setError(null); }}
          items={[{ value: "signin", label: "Sign in" }, { value: "signup", label: "Create account" }, { value: "demo", label: "Demo" }]} />

        {tab === "signin" && (
          <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); void go("/api/session", { kind: "login", email: f.email, password: f.password }, "login"); }}>
            <h2 className="text-[20px] font-normal tracking-tight">Welcome back</h2>
            <div className="space-y-1.5"><Label htmlFor="em">Email</Label><Input id="em" type="email" autoComplete="email" value={f.email} onChange={set("email")} required /></div>
            <div className="space-y-1.5"><Label htmlFor="pw">Password</Label><Input id="pw" type="password" autoComplete="current-password" value={f.password} onChange={set("password")} required /></div>
            <Button type="submit" size="lg" className="w-full" disabled={!!busy}>{busy === "login" ? t("loading") : t("signInButton")}</Button>
            <p className="text-center text-[12.5px] text-muted">New here? <button type="button" className="font-medium text-accent" onClick={() => setTab("signup")}>Create an account</button></p>
          </form>
        )}

        {tab === "signup" && (
          <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); const p = signupProblem(); if (p) { setError(p); return; } void go("/api/auth/signup", { name: f.name, email: f.email, password: f.password, role: f.role, classCode: f.role === "student" && f.code ? f.code : undefined }, "signup"); }}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[20px] font-normal tracking-tight">Create your account</h2>
              <GlassNav size="sm" ariaLabel="I am a" active={f.role} onSelect={(v) => setF({ ...f, role: v as "student" | "teacher" })} items={[{ value: "student", label: "Student" }, { value: "teacher", label: "Teacher" }]} />
            </div>
            <div className="space-y-1.5"><Label htmlFor="nm">Name</Label><Input id="nm" autoComplete="name" maxLength={80} value={f.name} onChange={set("name")} required /></div>
            <div className="space-y-1.5"><Label htmlFor="em2">Email</Label><Input id="em2" type="email" autoComplete="email" value={f.email} onChange={set("email")} required /></div>
            <div className="space-y-1.5">
              <Label htmlFor="pw2">Password</Label>
              <Input id="pw2" type="password" autoComplete="new-password" value={f.password} onChange={set("password")} required />
              <p className={f.password && (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/[0-9]/.test(f.password)) ? "text-[11.5px] text-warning" : "text-[11.5px] text-muted"}>
                At least 8 characters, with letters and a number.{f.password && f.password.length >= 8 && /[A-Za-z]/.test(f.password) && /[0-9]/.test(f.password) ? " ✓" : ""}
              </p>
            </div>
            {f.role === "student" && <div className="space-y-1.5"><Label htmlFor="cc">Class code (optional)</Label><Input id="cc" value={f.code} onChange={set("code")} maxLength={12} placeholder="e.g. RT7AFR" className="uppercase tracking-widest" /></div>}
            <Button type="submit" size="lg" className="w-full" disabled={!!busy}>{busy === "signup" ? t("loading") : "Create account"}</Button>
            <p className="text-[11.5px] text-muted">Passwords are hashed with scrypt; we never store or log them. Your learning memory lives in your own Geniffy space.</p>
          </form>
        )}

        {tab === "demo" && (
          <div className="mt-6 space-y-5">
            <div>
              <h2 className="text-[20px] font-normal tracking-tight">{t("signInStudent")}</h2>
              <p className="text-[12.5px] text-muted">{t("syntheticNote")}</p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {[...CLASS.slice(0, 4), ...COHORT].map((s, i) => (
                  <button key={s.id} onClick={() => go("/api/session", { kind: "student", id: s.id }, s.id)} disabled={!!busy}
                    className="flex items-center gap-3 rounded-2xl border border-line bg-white px-3 py-2.5 text-left transition hover:shadow-[0_6px_16px_-10px_rgba(16,24,40,0.4)] disabled:opacity-60">
                    <span className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-[11.5px] font-semibold text-accent">{s.initials}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium">{s.name}</span>
                      <span className="block text-[11.5px] text-muted">{i === 0 ? "Live demo (starts empty)" : i < 4 ? "Class 7 · school" : "B.Tech · placement"}</span>
                    </span>
                    <ArrowRight className="size-4 text-muted" />
                  </button>
                ))}
              </div>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); void go("/api/session", { kind: "teacher", password: f.teacherPw }, "teacher"); }} className="space-y-2 rounded-2xl border border-line bg-white p-4">
              <input type="text" name="username" value="Ms. Sen" autoComplete="username" readOnly className="sr-only" tabIndex={-1} aria-hidden="true" />
              <Label htmlFor="tpw">{t("signInTeacher")} · Ms. Sen ({t("teacherPassword")})</Label>
              <div className="flex gap-2">
                <Input id="tpw" type="password" autoComplete="current-password" value={f.teacherPw} onChange={set("teacherPw")} required disabled={server?.teacherDemo === "disabled"} />
                <Button type="submit" disabled={!!busy || !f.teacherPw || server?.teacherDemo === "disabled"}>{busy === "teacher" ? t("loading") : t("signInButton")}</Button>
              </div>
              {server?.teacherDemo === "local-default" && <p className="text-[11.5px] text-muted">Local test mode: the password is <code className="rounded bg-black/[0.05] px-1">teacher-demo</code>. Set TEACHER_DEMO_PASSWORD to change it.</p>}
              {server?.teacherDemo === "disabled" && <p className="text-[11.5px] text-warning">Demo teacher sign-in is off: set TEACHER_DEMO_PASSWORD in the server&apos;s environment (.env.local or Railway Variables).</p>}
            </form>
          </div>
        )}
        {error && <p role="alert" className="mt-4 rounded-xl bg-error-soft px-3 py-2 text-[13.5px] text-error">{error}</p>}
        <p className="mt-6 flex items-center gap-2 text-[11.5px] text-muted"><ShieldCheck className="size-4" /> {lang === "en" ? "Accounts and sessions in Postgres; learning memory per student in Geniffy, read on the server only." : "অ্যাকাউন্ট Postgres-এ; শেখার মেমরি Geniffy-তে, শুধু সার্ভারে পড়া হয়।"}</p>
      </section>
    </div>
  );
}

function StudentOverview() {
  const { user, sessionReady } = useApp();
  const router = useRouter();
  const { data, error, loading, reload } = useApi<HomeData>("/api/home");
  const stale = data?.needsOnboarding;
  useEffect(() => {
    if (!stale) return;
    // Re-check before redirecting: Next keeps this route mounted while hidden, so `data` may predate onboarding.
    let live = true;
    api<HomeData>("/api/home").then((d) => {
      if (!live) return;
      if (d.needsOnboarding) router.replace("/onboarding");
      else reload();
    }, () => undefined);
    return () => { live = false; };
  }, [stale, router, reload]);
  if (!sessionReady || (loading && !data)) return <PageSkeleton />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data || data.needsOnboarding || !user) return <PageSkeleton />;
  return <HomeDashboard data={data} />;
}
