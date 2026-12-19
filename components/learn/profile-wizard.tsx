"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Briefcase, Check, GraduationCap, Lock, Medal, School, Sparkles, User } from "lucide-react";
import { api, type ApiError } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { COMPANIES, ROLES } from "@/lib/content/placement";
import { INTERESTS, SUBJECTS } from "@/lib/engine/concepts/registry";
import { cn } from "@/lib/utils";
import type { Preferences, Profile } from "@/lib/validation";

type Level = Profile["educationLevel"];
const LEVELS: { id: Level; Icon: typeof School; en: string; bn: string; sub: { en: string; bn: string } }[] = [
  { id: "school", Icon: School, en: "School student", bn: "স্কুলের ছাত্রছাত্রী", sub: { en: "Class 6–12, any board", bn: "ষষ্ঠ–দ্বাদশ শ্রেণি" } },
  { id: "college", Icon: GraduationCap, en: "College student", bn: "কলেজের ছাত্রছাত্রী", sub: { en: "B.Tech, BCA, B.Sc and more", bn: "বি.টেক, বিসিএ, বি.এসসি" } },
  { id: "competitive", Icon: Medal, en: "Competitive exam aspirant", bn: "প্রতিযোগিতামূলক পরীক্ষার্থী", sub: { en: "JEE, NEET, CAT, GATE…", bn: "জেইই, নিট, ক্যাট, গেট…" } },
  { id: "placement", Icon: Briefcase, en: "Placement preparation", bn: "প্লেসমেন্ট প্রস্তুতি", sub: { en: "Target a role and company", bn: "রোল ও কোম্পানি বেছে নাও" } },
  { id: "independent", Icon: User, en: "Independent learner", bn: "নিজে নিজে শিখছি", sub: { en: "Learning at my own pace", bn: "নিজের গতিতে" } },
];

type Field = { key: keyof Profile["goal"]; label: { en: string; bn: string }; options: string[] };
const GOALS: Record<Level, Field[]> = {
  school: [
    { key: "track", label: { en: "Class", bn: "শ্রেণি" }, options: ["Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12"] },
    { key: "board", label: { en: "Board", bn: "বোর্ড" }, options: ["CBSE", "ICSE", "WBBSE", "Other state board"] },
  ],
  college: [
    { key: "discipline", label: { en: "Programme", bn: "কোর্স" }, options: ["B.Tech CSE", "B.Tech (other branch)", "BCA", "B.Sc", "MCA", "Other"] },
    { key: "track", label: { en: "Goal", bn: "লক্ষ্য" }, options: ["Semester exams", "Placement preparation", "Skill building"] },
    { key: "graduationYear", label: { en: "Graduation year", bn: "স্নাতক বছর" }, options: ["2026", "2027", "2028", "2029"] },
  ],
  competitive: [
    { key: "exam", label: { en: "Exam", bn: "পরীক্ষা" }, options: ["JEE Main", "JEE Advanced", "NEET", "WBJEE", "CAT", "GATE", "SSC", "Banking", "Other"] },
    { key: "timeline", label: { en: "Exam in", bn: "পরীক্ষা কবে" }, options: ["Under 3 months", "3–6 months", "6–12 months", "Over a year"] },
  ],
  placement: [
    { key: "role", label: { en: "Target role", bn: "লক্ষ্য রোল" }, options: [...ROLES] },
    { key: "company", label: { en: "Target company (optional)", bn: "লক্ষ্য কোম্পানি (ঐচ্ছিক)" }, options: COMPANIES },
    { key: "graduationYear", label: { en: "Graduation year", bn: "স্নাতক বছর" }, options: ["2026", "2027", "2028"] },
    { key: "timeline", label: { en: "Preparation time", bn: "প্রস্তুতির সময়" }, options: ["1 month", "3 months", "6 months"] },
  ],
  independent: [
    { key: "skillLevel", label: { en: "Current level", bn: "বর্তমান স্তর" }, options: ["Beginner", "Intermediate", "Advanced"] },
    { key: "track", label: { en: "Focus", bn: "মনোযোগ" }, options: ["Mathematics basics", "SQL and data", "Programming foundations", "Aptitude"] },
  ],
};

const FORMATS = [
  { id: "real_world", en: "Short story-based questions", bn: "ছোট গল্পের প্রশ্ন" },
  { id: "visual", en: "Pictures and diagrams", bn: "ছবি ও ডায়াগ্রাম" },
  { id: "step_by_step", en: "Step-by-step worked examples", bn: "ধাপে ধাপে উদাহরণ" },
  { id: "quizzes", en: "Quick quizzes", bn: "দ্রুত কুইজ" },
  { id: "exam_style", en: "Exam-style questions", bn: "পরীক্ষার ধাঁচের প্রশ্ন" },
];

const STEPS = [
  { en: "Education level", bn: "শিক্ষার স্তর" },
  { en: "Your goal", bn: "তোমার লক্ষ্য" },
  { en: "Subjects", bn: "বিষয়" },
  { en: "Interests", bn: "আগ্রহ" },
  { en: "How you like to practise", bn: "কীভাবে অনুশীলন পছন্দ" },
  { en: "Language", bn: "ভাষা" },
];

export const EMPTY_PREFS: Preferences = { interests: [], customInterests: "", formats: [], disabledThemes: [], personalisation: "interests" };

function Choice({ on, onClick, children, disabled, className }: { on: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean; className?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={on}
      className={cn("relative rounded-2xl border p-3 text-left text-[14px] transition", on ? "border-accent bg-accent-soft shadow-[0_6px_20px_-10px_rgba(47,107,255,0.45)]" : "border-line bg-white hover:border-accent/40", disabled && "cursor-not-allowed opacity-55", className)}>
      {on && <Check className="absolute right-2.5 top-2.5 size-4 text-accent" />}
      {children}
    </button>
  );
}

export function ProfileWizard({ initialProfile, initialPrefs, startStep = 0, onDone }: { initialProfile?: Profile | null; initialPrefs?: Preferences | null; startStep?: number; onDone: () => void }) {
  const { lang, setLang, user } = useApp();
  const reduce = useReducedMotion();
  const [step, setStep] = useState(startStep);
  const [profile, setProfile] = useState<Profile>(initialProfile ?? { educationLevel: "school", goal: {}, subjects: [], language: lang, displayName: user?.name.split(" ")[0] });
  const [prefs, setPrefs] = useState<Preferences>(initialPrefs ?? EMPTY_PREFS);
  const [levelChosen, setLevelChosen] = useState(!!initialProfile);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const audience = profile.educationLevel === "school" ? "school" : profile.educationLevel === "competitive" ? "school" : "college";
  const subjects = SUBJECTS.filter((s) => s.audience.includes(audience) || (profile.educationLevel === "independent"));
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const canNext = [levelChosen, true, profile.subjects.length > 0, true, true, true][step];

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await api("/api/profile", { method: "PUT", json: { profile, preferences: prefs } });
      setLang(profile.language);
      onDone();
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex items-center gap-1.5" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((s, i) => (
          <button key={s.en} type="button" onClick={() => i <= step || initialProfile ? setStep(i) : undefined} className="flex-1" aria-label={s[lang]} aria-current={i === step ? "step" : undefined}>
            <span className={cn("block h-1.5 rounded-full transition", i <= step ? "bg-accent" : "bg-accent/15")} />
          </button>
        ))}
      </div>
      <p className="text-[13px] font-medium text-accent">{lang === "en" ? `Step ${step + 1} of 6` : `ধাপ ${step + 1} / ৬`}</p>
      <h1 className="mt-1 text-[26px] font-semibold tracking-tight">{STEPS[step][lang]}</h1>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={reduce ? false : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -16 }} transition={{ duration: 0.2 }} className="mt-5">
          {step === 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {LEVELS.map((l) => (
                <Choice key={l.id} on={levelChosen && profile.educationLevel === l.id} onClick={() => { setLevelChosen(true); setProfile({ ...profile, educationLevel: l.id, goal: {}, subjects: [] }); }}>
                  <l.Icon className="size-6 text-accent" />
                  <p className="mt-2 font-semibold">{l[lang]}</p>
                  <p className="text-[12.5px] text-muted">{l.sub[lang]}</p>
                </Choice>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div className="max-w-xs space-y-1.5">
                <Label htmlFor="dn">{lang === "en" ? "What should we call you?" : "তোমাকে কী নামে ডাকব?"}</Label>
                <Input id="dn" value={profile.displayName ?? ""} maxLength={40} onChange={(e) => setProfile({ ...profile, displayName: e.target.value })} />
              </div>
              {GOALS[profile.educationLevel].map((f) => (
                <fieldset key={f.key}>
                  <legend className="mb-2 text-[13px] font-medium">{f.label[lang]}</legend>
                  <div className="flex flex-wrap gap-2">
                    {f.options.map((o) => (
                      <button key={o} type="button" aria-pressed={profile.goal[f.key] === o}
                        onClick={() => setProfile({ ...profile, goal: { ...profile.goal, [f.key]: profile.goal[f.key] === o ? undefined : o } })}
                        className={cn("rounded-full border px-3.5 py-1.5 text-[13px] transition", profile.goal[f.key] === o ? "border-accent bg-accent text-white" : "border-line bg-white hover:border-accent/50")}>
                        {o}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
              {profile.educationLevel === "placement" && (
                <p className="rounded-xl bg-accent-soft/60 p-3 text-[12.5px] text-ink/80">
                  {lang === "en" ? "Choosing a company only labels your practice. ReThink does not know any company's hiring criteria; company-specific skills come only from a job description you paste." : "কোম্পানি বাছলে শুধু অনুশীলনে লেবেল পড়ে। কোনো কোম্পানির নিয়োগের মানদণ্ড ReThink জানে না; তুমি যে জব ডেসক্রিপশন দেবে শুধু সেখান থেকেই দক্ষতা মেলানো হয়।"}
                </p>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {subjects.map((s) => {
                const available = s.concepts.length > 0;
                return (
                  <Choice key={s.id} on={profile.subjects.includes(s.id)} disabled={!available} onClick={() => setProfile({ ...profile, subjects: toggle(profile.subjects, s.id) })}>
                    <p className="pr-5 font-medium">{s.name[lang]}</p>
                    {available ? <p className="mt-1 text-[12px] text-muted">{lang === "en" ? `${s.concepts.length} topic${s.concepts.length > 1 ? "s" : ""} ready` : `${s.concepts.length}টি বিষয় তৈরি`}</p>
                      : <p className="mt-1 flex items-center gap-1 text-[12px] text-muted"><Lock className="size-3" /> {lang === "en" ? "Coming soon" : "শীঘ্রই আসছে"}</p>}
                  </Choice>
                );
              })}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-[14px] text-muted">{lang === "en" ? "Pick any. Questions can use these as a backdrop; the maths stays exactly the same, and you can switch it off any time." : "যত খুশি বাছো। প্রশ্নের পটভূমি হিসেবে এগুলো আসতে পারে; অঙ্ক একই থাকে, আর যে কোনো সময় বন্ধ করা যায়।"}</p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
                {INTERESTS.map((it) => (
                  <Choice key={it.id} on={prefs.interests.includes(it.id)} onClick={() => setPrefs({ ...prefs, interests: toggle(prefs.interests, it.id) })} className="min-h-[74px]">
                    <p className="pr-4 font-medium">{it.name[lang]}</p>
                    {!it.theme && <p className="mt-1 text-[11px] text-muted">{lang === "en" ? "themes coming" : "থিম আসছে"}</p>}
                  </Choice>
                ))}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ci">{lang === "en" ? "Anything else? (optional)" : "আর কিছু? (ঐচ্ছিক)"}</Label>
                <Textarea id="ci" maxLength={200} value={prefs.customInterests} onChange={(e) => setPrefs({ ...prefs, customInterests: e.target.value })} placeholder={lang === "en" ? "e.g. chess, baking, Kolkata trams" : "যেমন দাবা, রান্না"} />
                <p className="text-[12px] text-muted">{lang === "en" ? "Saved as you wrote it. Only interests with a checked question template are used in questions." : "যেমন লিখেছ তেমনই রাখা হয়। শুধু যাচাই-করা টেমপ্লেট থাকা আগ্রহই প্রশ্নে আসে।"}</p>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <p className="text-[14px] text-muted">{lang === "en" ? "These are starting preferences, not a fixed \"learning style\". ReThink keeps checking what actually works for you, and you can change them any time." : "এগুলো শুরুর পছন্দ, কোনো স্থায়ী \"শেখার ধরন\" নয়। কী আসলে কাজ করছে ReThink দেখতে থাকে, আর তুমি যে কোনো সময় বদলাতে পারো।"}</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {FORMATS.map((f) => (
                  <Choice key={f.id} on={prefs.formats.includes(f.id)} onClick={() => setPrefs({ ...prefs, formats: toggle(prefs.formats, f.id) })}>
                    <p className="pr-5 font-medium">{f[lang]}</p>
                  </Choice>
                ))}
              </div>
              <fieldset>
                <legend className="mb-2 text-[13px] font-medium">{lang === "en" ? "Default question style" : "প্রশ্নের ধরন"}</legend>
                <div className="flex flex-wrap gap-2">
                  {([["interests", "Use my interests", "আমার আগ্রহ"], ["academic", "Standard academic", "সাধারণ পড়া"], ["surprise", "Surprise me", "চমক দাও"], ["exam", "Examination mode", "পরীক্ষা মোড"]] as const).map(([id, en, bn]) => (
                    <button key={id} type="button" aria-pressed={prefs.personalisation === id} onClick={() => setPrefs({ ...prefs, personalisation: id })}
                      className={cn("rounded-full border px-3.5 py-1.5 text-[13px]", prefs.personalisation === id ? "border-accent bg-accent text-white" : "border-line bg-white")}>
                      {lang === "en" ? en : bn}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          )}

          {step === 5 && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Choice on={profile.language === "en"} onClick={() => setProfile({ ...profile, language: "en" })}><p className="text-[18px] font-semibold">English</p></Choice>
              <Choice on={profile.language === "bn"} onClick={() => setProfile({ ...profile, language: "bn" })}><p className="text-[18px] font-semibold">বাংলা</p><p className="text-[12px] text-muted">Bengali</p></Choice>
              <Choice on={false} disabled onClick={() => undefined}><p className="text-[18px] font-semibold">हिन्दी</p><p className="flex items-center gap-1 text-[12px] text-muted"><Lock className="size-3" /> {lang === "en" ? "Not available yet" : "এখনও নেই"}</p></Choice>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {error && <p role="alert" className="mt-4 text-[14px] text-error">{error}</p>}
      <div className="mt-8 flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0 || saving}><ArrowLeft /> {lang === "en" ? "Back" : "পিছনে"}</Button>
        <div className="flex items-center gap-2">
          {step === 5 && <Badge tone="neutral"><Sparkles className="size-3" /> {lang === "en" ? "Saved to your memory space" : "তোমার মেমরিতে রাখা হবে"}</Badge>}
          {step < 5
            ? <Button size="lg" onClick={() => setStep((s) => s + 1)} disabled={!canNext}>{lang === "en" ? "Continue" : "এগোও"} <ArrowRight /></Button>
            : <Button size="lg" onClick={save} disabled={saving}>{saving ? (lang === "en" ? "Saving…" : "রাখা হচ্ছে…") : (lang === "en" ? "Finish" : "শেষ করো")}</Button>}
        </div>
      </div>
    </div>
  );
}
