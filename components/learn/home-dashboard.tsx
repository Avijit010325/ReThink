"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, Briefcase, CalendarClock, ChevronDown, ClipboardList, Flame, Repeat, ShieldCheck, Sparkles, Target } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { LearningMap } from "./learning-map";
import { FilterChips, Kpi, MeterLine, PageHeader, Panel, StatusPill } from "@/components/shared/dash";
import { useApp } from "@/components/shared/providers";
import { Button } from "@/components/ui/button";
import { MISCONCEPTIONS } from "@/lib/engine/misconceptions";
import { date, num } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { homeView } from "@/lib/services/home";
import { PersonalisationControl } from "./personalisation-control";

export type HomeData = Awaited<ReturnType<typeof homeView>>;
type Filter = "all" | "open" | "verifying" | "mastered";

function greeting(lang: "en" | "bn") {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  if (h < 12) return lang === "en" ? "Good morning" : "সুপ্রভাত";
  if (h < 17) return lang === "en" ? "Good afternoon" : "শুভ অপরাহ্ন";
  return lang === "en" ? "Good evening" : "শুভ সন্ধ্যা";
}

/** Full-width thin bar chart of daily counts, coloured where the student verified their method. */
function DailyBars({ data, lang }: { data: HomeData["activity"]; lang: "en" | "bn" }) {
  const max = Math.max(1, ...data.map((d) => d.attempts));
  const ticks = [...new Set([max, Math.round(max / 2), 0])];
  return (
    <div className="grid grid-cols-[22px_1fr] gap-2">
      <div className="flex h-28 flex-col justify-between text-right text-[10px] text-muted tabular">{ticks.map((t, i) => <span key={i}>{num(lang, t)}</span>)}</div>
      <div className="flex h-28 items-end justify-between gap-1" role="img" aria-label={data.map((d) => `${d.day}: ${d.attempts} attempts, ${d.verified} verified`).join("; ")}>
        {data.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.day} · ${d.attempts} attempts · ${d.verified} verified`}>
            <div className="mx-auto flex w-[3px] flex-col justify-end overflow-hidden rounded-full bg-[#d3d8de]" style={{ height: `${d.attempts ? Math.max(6, (d.attempts / max) * 100) : 2}%` }}>
              <div className="w-full rounded-full bg-success" style={{ height: d.attempts ? `${(d.verified / d.attempts) * 100}%` : 0 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HomeDashboard({ data }: { data: HomeData }) {
  const { lang } = useApp();
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(data.summary.misconceptions[0]?.id ?? null);
  const tot = data.summary.totals;
  const ms = data.summary.misconceptions;
  const groups = {
    open: ms.filter((m) => m.status === "ACTIVE" || m.status === "REOPENED" || m.status === "PRACTICING" || m.status === "NEW"),
    verifying: ms.filter((m) => m.status === "VERIFICATION_REQUIRED"),
    mastered: ms.filter((m) => m.status === "MASTERED"),
  };
  const shown = filter === "all" ? ms : groups[filter];
  const week = data.activity.slice(-7);
  const weekAttempts = week.reduce((a, d) => a + d.attempts, 0);
  const weekVerified = week.reduce((a, d) => a + d.verified, 0);
  const recHref = data.recommendation ? (data.placement ? `/placement?concept=${data.recommendation.concept}` : `/study?concept=${data.recommendation.concept}&mode=practice`) : data.placement ? "/placement" : "/study";

  const sections = [
    ...(data.placement ? [{ href: "/placement", Icon: Briefcase, title: { en: "Placement Studio", bn: "প্লেসমেন্ট স্টুডিও" }, sub: { en: "Role track · mock assessment", bn: "রোল ট্র্যাক · মক পরীক্ষা" } }] : []),
    { href: "/study", Icon: BookOpen, title: { en: "Study Studio", bn: "স্টাডি স্টুডিও" }, sub: { en: "Learn · practise · exam", bn: "শেখা · অনুশীলন · পরীক্ষা" } },
    { href: "/transfer", Icon: Repeat, title: { en: "Transfer Test", bn: "ট্রান্সফার টেস্ট" }, sub: { en: "Theme → new context → exam", bn: "থিম → নতুন প্রসঙ্গ → পরীক্ষা" } },
    { href: "/challenge", Icon: Sparkles, title: { en: "Visual Challenge", bn: "ভিজ্যুয়াল চ্যালেঞ্জ" }, sub: { en: "Spot · order · predict", bn: "খোঁজো · সাজাও · অনুমান" } },
    ...(!data.placement ? [{ href: "/practice", Icon: Target, title: { en: "Fractions practice", bn: "ভগ্নাংশ অনুশীলন" }, sub: { en: "The original adaptive loop", bn: "মূল অভিযোজিত অনুশীলন" } }] : []),
  ];

  const statusOf = (s: string) =>
    s === "MASTERED" ? { tone: "success" as const, dot: "#1fa64c", en: "Mastered", bn: "আয়ত্ত" }
      : s === "VERIFICATION_REQUIRED" ? { tone: "warning" as const, dot: "#d08712", en: "Verifying", bn: "যাচাই চলছে" }
        : s === "REOPENED" ? { tone: "error" as const, dot: "#ec3f3f", en: "Reopened", bn: "আবার খোলা" }
          : { tone: "error" as const, dot: "#ec3f3f", en: "To revise", bn: "আবার দেখো" };

  return (
    <div>
      <PageHeader
        title={<>{greeting(lang)}, {data.name}</>}
        subtitle={data.goal ? <span className="flex items-center gap-1.5"><Target className="size-3.5" /> {lang === "en" ? "Today's goal" : "আজকের লক্ষ্য"}: {data.goal}</span> : undefined}
        kpis={<>
          <Kpi value={num(lang, tot.attempts)} label={lang === "en" ? "Attempts" : "চেষ্টা"} series={data.activity.map((d) => d.attempts)} />
          <Kpi value={num(lang, tot.verified)} label={lang === "en" ? "Verified right" : "যাচাই করে ঠিক"} series={data.activity.map((d) => d.verified)} />
          <Kpi value={num(lang, groups.open.length + groups.verifying.length)} label={lang === "en" ? "To revise" : "আবার দেখতে হবে"} />
          <Kpi value={num(lang, groups.mastered.length)} label={lang === "en" ? "Mastered" : "আয়ত্ত"} />
          <Kpi value={<span className="inline-flex items-center gap-1.5">{num(lang, data.streak.current)}<Flame className={cn("size-6", data.streak.current ? "text-[#f76b15]" : "text-muted/50")} /></span>} label={lang === "en" ? (data.streak.atRisk ? "Day streak · practise today" : "Day streak") : "দিনের ধারা"} />
        </>}
      />

      <div className="grid gap-4 lg:grid-cols-[340px_1fr] [&>*]:min-w-0">
        <Panel title={lang === "en" ? "Mistakes on record" : "জমা থাকা ভুল"} tools={<Link href="/memory" className="icon-tile" aria-label={lang === "en" ? "Open Learning Memory" : "মেমরি দেখো"}><ArrowUpRight className="size-4" /></Link>} className="self-start">
          <FilterChips label="Filter" value={filter} onChange={setFilter} options={[
            { id: "all", label: lang === "en" ? "All" : "সব" },
            { id: "open", label: lang === "en" ? "To revise" : "আবার দেখো", dot: "#ec3f3f", count: groups.open.length },
            { id: "verifying", label: lang === "en" ? "Verifying" : "যাচাই", dot: "#d08712", count: groups.verifying.length },
            { id: "mastered", label: lang === "en" ? "Mastered" : "আয়ত্ত", dot: "#1fa64c", count: groups.mastered.length },
          ]} />
          <div className="mt-4 space-y-2.5">
            {shown.length === 0 && <p className="rounded-2xl bg-black/[0.03] p-4 text-[13px] text-muted">{ms.length === 0 ? (lang === "en" ? "No mistakes recorded yet. Your first session shows where to focus." : "এখনও কোনো ভুল জমা নেই।") : (lang === "en" ? "Nothing in this group." : "এই দলে কিছু নেই।")}</p>}
            {shown.map((m) => {
              const st = statusOf(m.status);
              const open = openId === m.id;
              return (
                <div key={m.id} className="rounded-2xl border border-line bg-white">
                  <button className="flex w-full items-start gap-3 p-3 text-left" onClick={() => setOpenId(open ? null : m.id)} aria-expanded={open}>
                    <span className="mt-0.5 flex h-6 min-w-9 items-center justify-center rounded-md bg-black/[0.05] font-mono text-[10.5px] font-semibold text-ink/70">{m.id}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px]">{m.name[lang]}</span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted"><span className="size-1.5 rounded-full" style={{ background: st.dot }} />{st[lang]} · {num(lang, m.occurrences)}×</span>
                    </span>
                    <span className="icon-tile size-7 rounded-[9px]"><ChevronDown className={cn("size-3.5 transition", open && "rotate-180")} /></span>
                  </button>
                  <div className="px-3 pb-3">
                    <MeterLine label={lang === "en" ? "Verification" : "যাচাই"} right={`${num(lang, m.verificationsDone)}/${num(lang, m.verificationsRequired)}`} value={(m.verificationsDone / m.verificationsRequired) * 100} tone={m.status === "MASTERED" ? "success" : "accent"} />
                  </div>
                  {open && m.evidence.length > 0 && (
                    <div className="mx-2 mb-2 overflow-hidden rounded-xl bg-black/[0.025] p-2">
                      <table className="w-full text-[11.5px]">
                        <thead><tr className="text-left text-[10.5px] text-muted"><th className="px-1.5 py-1 font-normal">{lang === "en" ? "Question" : "প্রশ্ন"}</th><th className="px-1.5 py-1 font-normal">{lang === "en" ? "Answer" : "উত্তর"}</th><th className="px-1.5 py-1 font-normal">{lang === "en" ? "Date" : "তারিখ"}</th><th className="px-1.5 py-1 font-normal">{lang === "en" ? "Status" : "অবস্থা"}</th></tr></thead>
                        <tbody>
                          {m.evidence.slice(-4).map((a) => (
                            <tr key={a.attemptId}>
                              <td className="max-w-[92px] truncate px-1.5 py-1" title={a.question}><span className="mr-1 inline-block size-1.5 rounded-full" style={{ background: a.result === "correct" ? "#1fa64c" : "#ec3f3f" }} />{a.question}</td>
                              <td className="tabular px-1.5 py-1">{a.answer}</td>
                              <td className="px-1.5 py-1 text-muted">{date(lang, a.at)}</td>
                              <td className="px-1.5 py-1">{a.result === "correct" ? <StatusPill tone={a.verified ? "success" : "neutral"}>{a.verified ? (lang === "en" ? "Verified" : "যাচাই") : (lang === "en" ? "Right" : "ঠিক")}</StatusPill> : <StatusPill tone="error">{lang === "en" ? "Wrong" : "ভুল"}</StatusPill>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {open && <p className="px-3 pb-3 text-[12px] text-muted">{MISCONCEPTIONS[m.id].intervention[lang]}</p>}
                </div>
              );
            })}
          </div>
        </Panel>

        <div className="min-w-0 space-y-4">
        <section className="hero relative overflow-hidden rounded-[20px] p-5 md:p-6">
          <p className="text-[12px] font-medium uppercase tracking-wide text-accent">{lang === "en" ? "Recommended next" : "এরপর যা করবে"}</p>
          <p className="mt-2 max-w-2xl text-[17px] leading-relaxed text-ink">{data.recommendation ? data.recommendation.text[lang] : tot.attempts > 0 ? (lang === "en" ? "All recorded mistakes are mastered for now. Practise a new question or try a transfer check to stay sharp." : "এখন পর্যন্ত জমা থাকা সব ভুল আয়ত্ত হয়েছে। নতুন প্রশ্ন বা ট্রান্সফার টেস্ট করে ঝালাই রাখো।") : (lang === "en" ? "No mistakes on record yet. A first session will show where to focus." : "এখনও কোনো ভুল জমা নেই। প্রথম সেশন দেখাবে কোথায় মন দিতে হবে।")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button asChild size="lg"><Link href={recHref}>{data.recommendation ? (lang === "en" ? "Start this session" : "এই সেশন শুরু করো") : (lang === "en" ? "Start" : "শুরু করো")} <ArrowRight /></Link></Button>
            {data.upcomingVerification.length > 0 && <span className="text-[12.5px] text-muted">{lang === "en" ? `${data.upcomingVerification.length} waiting for verification` : `${num(lang, data.upcomingVerification.length)}টি যাচাইয়ের অপেক্ষায়`}</span>}
          </div>
          <div className="mt-5 border-t border-line pt-4">
            <p className="mb-2 text-[12px] text-muted">{lang === "en" ? "How should questions look?" : "প্রশ্ন কেমন হবে?"}</p>
            <PersonalisationControl value={data.personalisation} />
          </div>
        </section>

        <Panel title={lang === "en" ? "Learning map" : "শেখার ম্যাপ"} tools={<span className="text-[11.5px] text-muted">{lang === "en" ? "Select a rack or a mistake" : "একটা বাছো"}</span>}>
          <LearningMap nodes={data.map} placement={data.placement} />
        </Panel>

        <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <ReviewWidget data={data} />
          <AssignmentsWidget data={data} />
        </div>

        <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <Panel title={lang === "en" ? "Practice this week" : "এই সপ্তাহের অনুশীলন"} tools={<Link href="/insights" className="icon-tile" aria-label="Insights"><ArrowUpRight className="size-4" /></Link>}>
            <div className="mb-4 flex items-end justify-between gap-4">
              <p className="flex items-baseline gap-1.5"><span className="tabular text-[30px] leading-none">{num(lang, weekAttempts)}</span><span className="text-[12px] text-muted">/ {lang === "en" ? "attempts" : "চেষ্টা"}</span></p>
              <div className="w-36"><MeterLine label={lang === "en" ? "Verified" : "যাচাই"} right={`${weekAttempts ? Math.round((weekVerified / weekAttempts) * 100) : 0}%`} value={weekAttempts ? (weekVerified / weekAttempts) * 100 : 0} /></div>
            </div>
            <DailyBars data={data.activity} lang={lang} />
            <p className="mt-2 text-[11px] text-muted">{lang === "en" ? "Last 14 days · green = method shown and checked" : "গত ১৪ দিন · সবুজ = পদ্ধতি যাচাই হয়েছে"}</p>
          </Panel>
          <Panel title={lang === "en" ? "Upcoming verification" : "আসন্ন যাচাই"}>
            {data.upcomingVerification.length === 0 ? (
              <p className="text-[13px] text-muted">{lang === "en" ? "Nothing waiting. Verification questions appear after a correct answer that hasn't shown the method yet." : "কিছু অপেক্ষায় নেই।"}</p>
            ) : (
              <ul className="space-y-2">
                {data.upcomingVerification.map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-white p-3 text-[13px]">
                    <span className="min-w-0">
                      <span className="block truncate">{v.name[lang]}</span>
                      {v.independent && <span className="text-[11.5px] text-warning">{lang === "en" ? "needs an exam-format answer" : "পরীক্ষার ধাঁচে উত্তর দরকার"}</span>}
                    </span>
                    <Button asChild size="sm" variant="secondary"><Link href={`/study?concept=${v.concept}&mode=practice`}>{lang === "en" ? "Verify" : "যাচাই"}</Link></Button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {sections.slice(0, 4).map((s) => (
          <Link key={s.href} href={s.href} className="group flex items-center gap-3 rounded-[18px] border border-white/80 bg-white/75 p-4 shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:bg-white">
            <span className="icon-tile shrink-0"><s.Icon className="size-4 text-accent" /></span>
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-medium">{s.title[lang]}</span>
              <span className="block truncate text-[12px] text-muted">{s.sub[lang]}</span>
            </span>
          </Link>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-muted">
        <span className="flex items-center gap-2"><ShieldCheck className="size-4" /> {lang === "en" ? "Your profile and interests live in your own memory space. Edit or delete them any time." : "তোমার প্রোফাইল ও আগ্রহ তোমার নিজের মেমরিতে থাকে।"}</span>
        <Link href="/settings" className="font-medium text-accent">{lang === "en" ? "My profile" : "আমার প্রোফাইল"} →</Link>
      </div>
    </div>
  );
}

const rise = { hidden: { opacity: 0, y: 8 }, show: (i: number) => ({ opacity: 1, y: 0, transition: { delay: i * 0.05, type: "spring" as const, stiffness: 380, damping: 30 } }) };

function dueText(lang: "en" | "bn", dueAt: number, now: number) {
  const d = Math.round((dueAt - now) / 86_400_000);
  if (dueAt <= now) return lang === "en" ? "due now" : "এখনই";
  if (d <= 1) return lang === "en" ? "tomorrow" : "কাল";
  return lang === "en" ? `in ${d} days` : `${num(lang, d)} দিন পরে`;
}

/** Spaced review (Leitner boxes) computed from the stored attempts. */
function ReviewWidget({ data }: { data: HomeData }) {
  const { lang } = useApp();
  const reduce = useReducedMotion();
  const [now] = useState(() => Date.now());
  const items = data.review.slice(0, 4);
  const due = data.review.filter((r) => r.due).length;
  return (
    <Panel title={<span className="flex items-center gap-2"><CalendarClock className="size-4 text-accent" />{lang === "en" ? "Due for review" : "রিভিউ বাকি"}</span>} tools={<span className="tabular text-[12px] text-muted">{num(lang, due)} {lang === "en" ? "due" : "বাকি"}</span>}>
      {items.length === 0 ? <p className="text-[13px] text-muted">{lang === "en" ? "Reviews are scheduled after your first answers." : "প্রথম উত্তরের পরে রিভিউ ঠিক হবে।"}</p> : (
        <ul className="space-y-2">
          {items.map((r, i) => (
            <motion.li key={r.concept} custom={i} variants={rise} initial={reduce ? false : "hidden"} animate="show" className="flex items-center gap-3 rounded-xl border border-line bg-white p-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px]">{r.name[lang]}</span>
                <span role="img" className="mt-1 flex gap-1" aria-label={`Box ${r.box} of 5`}>{[1, 2, 3, 4, 5].map((b) => <span key={b} className={cn("pip", b <= r.box && "on")} />)}</span>
              </span>
              <span className={cn("text-[11.5px]", r.due ? "font-medium text-error" : "text-muted")}>{r.reason === "open_mistake" && r.due ? (lang === "en" ? "open mistake" : "খোলা ভুল") : dueText(lang, r.dueAt, now)}</span>
              {r.due && <Button asChild size="sm" variant="secondary"><Link href={data.placement ? `/placement?concept=${r.concept}` : `/study?concept=${r.concept}&mode=practice`}>{lang === "en" ? "Review" : "রিভিউ"}</Link></Button>}
            </motion.li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[11px] text-muted">{lang === "en" ? "Each verified answer moves a topic up a box (1, 3, 7, 16, 35 days). A wrong answer sends it back to box 0." : "প্রতিটি যাচাই করা উত্তরে বাক্স বাড়ে; ভুলে ০-তে ফেরে।"}</p>
    </Panel>
  );
}

/** Work set by a teacher (Postgres); completion is judged from Geniffy evidence, not ticked by hand. */
function AssignmentsWidget({ data }: { data: HomeData }) {
  const { lang } = useApp();
  const reduce = useReducedMotion();
  const [now] = useState(() => Date.now());
  return (
    <Panel title={<span className="flex items-center gap-2"><ClipboardList className="size-4 text-accent" />{lang === "en" ? "Assigned to you" : "তোমার কাজ"}</span>}>
      {data.assignments.length === 0 ? <p className="text-[13px] text-muted">{lang === "en" ? "No work assigned yet. Teacher assignments appear here once set (join a class from My profile if you haven't yet)." : "এখনও কোনো কাজ দেওয়া হয়নি।"}</p> : (
        <ul className="space-y-2">
          {data.assignments.slice(0, 4).map((a, i) => (
            <motion.li key={a.id} custom={i} variants={rise} initial={reduce ? false : "hidden"} animate="show" className="rounded-xl border border-line bg-white p-2.5">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px]">{a.misconception ? a.misconception.name[lang] : a.conceptName[lang]}</span>
                  <span className="block truncate text-[11px] text-muted">{a.teacher} · {a.className} · {a.done ? (lang === "en" ? "done" : "শেষ") : dueText(lang, a.dueAt, now)}</span>
                </span>
                <StatusPill tone={a.done ? "success" : a.progress === "started" ? "warning" : a.dueAt < now ? "error" : "neutral"}>
                  {a.done ? (lang === "en" ? "Done" : "শেষ") : a.progress === "started" ? (lang === "en" ? "Started" : "শুরু") : a.dueAt < now ? (lang === "en" ? "Overdue" : "দেরি") : (lang === "en" ? "To do" : "বাকি")}
                </StatusPill>
                {!a.done && <Button asChild size="sm" variant="secondary"><Link href={data.placement ? `/placement?concept=${a.concept}` : `/study?concept=${a.concept}&mode=practice`}>{lang === "en" ? "Start" : "শুরু"}</Link></Button>}
              </div>
              {a.note && <p className="mt-1.5 text-[12px] text-ink/75">“{a.note}”</p>}
            </motion.li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
