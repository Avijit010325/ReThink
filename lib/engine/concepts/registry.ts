// The catalogue: which subjects and concepts exist, which are available, and the themed-question pipeline.
import { correctAnswer } from "../misconceptions";
import type { Bilingual, ConceptId, Lang, MisconceptionId } from "../types";
import { fractions, fractionStories } from "./fractions";
import { probability } from "./probability";
import { sqlGroupBy, sqlJoin } from "./sql";
import { stack } from "./stack";
import type { Canonical, ConceptDef, Presentation, ThemeId } from "./types";

export const CONCEPTS: Record<ConceptId, ConceptDef> = {
  fractions_add: fractions,
  probability_basic: probability,
  sql_join: sqlJoin,
  sql_groupby: sqlGroupBy,
  stack_lifo: stack,
};

/** Subjects shown in onboarding. `concepts` empty = future subject (shown, not selectable). */
export const SUBJECTS: { id: string; name: Bilingual; audience: ("school" | "college")[]; concepts: ConceptId[] }[] = [
  { id: "mathematics", name: { en: "Mathematics", bn: "গণিত" }, audience: ["school"], concepts: ["fractions_add", "probability_basic"] },
  { id: "physics", name: { en: "Physics", bn: "পদার্থবিদ্যা" }, audience: ["school"], concepts: [] },
  { id: "chemistry", name: { en: "Chemistry", bn: "রসায়ন" }, audience: ["school"], concepts: [] },
  { id: "biology", name: { en: "Biology", bn: "জীববিদ্যা" }, audience: ["school"], concepts: [] },
  { id: "english", name: { en: "English", bn: "ইংরেজি" }, audience: ["school"], concepts: [] },
  { id: "computer_science", name: { en: "Computer Science", bn: "কম্পিউটার বিজ্ঞান" }, audience: ["school"], concepts: ["stack_lifo"] },
  { id: "dsa", name: { en: "Data Structures and Algorithms", bn: "ডেটা স্ট্রাকচার ও অ্যালগরিদম" }, audience: ["college"], concepts: ["stack_lifo"] },
  { id: "sql", name: { en: "SQL", bn: "SQL" }, audience: ["college"], concepts: ["sql_join", "sql_groupby"] },
  { id: "dbms", name: { en: "DBMS", bn: "DBMS" }, audience: ["college"], concepts: ["sql_join", "sql_groupby"] },
  { id: "statistics", name: { en: "Statistics", bn: "পরিসংখ্যান" }, audience: ["college"], concepts: ["probability_basic"] },
  { id: "quant", name: { en: "Quantitative Aptitude", bn: "সংখ্যাগত দক্ষতা" }, audience: ["college"], concepts: ["fractions_add", "probability_basic"] },
  { id: "os", name: { en: "Operating Systems", bn: "অপারেটিং সিস্টেম" }, audience: ["college"], concepts: [] },
  { id: "cn", name: { en: "Computer Networks", bn: "কম্পিউটার নেটওয়ার্ক" }, audience: ["college"], concepts: [] },
  { id: "oop", name: { en: "Object-Oriented Programming", bn: "অবজেক্ট-ওরিয়েন্টেড প্রোগ্রামিং" }, audience: ["college"], concepts: [] },
  { id: "python", name: { en: "Python", bn: "পাইথন" }, audience: ["college"], concepts: [] },
  { id: "ml", name: { en: "Machine Learning", bn: "মেশিন লার্নিং" }, audience: ["college"], concepts: [] },
  { id: "reasoning", name: { en: "Logical Reasoning", bn: "যুক্তিবিদ্যা" }, audience: ["college"], concepts: [] },
  { id: "verbal", name: { en: "Verbal Ability", bn: "ভাষাগত দক্ষতা" }, audience: ["college"], concepts: [] },
];

export const THEMES: Record<ThemeId, { name: Bilingual; interest: string | null }> = {
  exam: { name: { en: "Exam format", bn: "পরীক্ষার ধাঁচ" }, interest: null },
  real_world: { name: { en: "Real world", bn: "বাস্তব জীবন" }, interest: null },
  anime: { name: { en: "Anime", bn: "অ্যানিমে" }, interest: "anime" },
  cricket: { name: { en: "Cricket", bn: "ক্রিকেট" }, interest: "cricket" },
  football: { name: { en: "Football", bn: "ফুটবল" }, interest: "football" },
  gaming: { name: { en: "Gaming", bn: "গেমিং" }, interest: "gaming" },
  space: { name: { en: "Space", bn: "মহাকাশ" }, interest: "space" },
  music: { name: { en: "Music", bn: "সংগীত" }, interest: "music" },
  technology: { name: { en: "Technology", bn: "প্রযুক্তি" }, interest: "technology" },
  nature: { name: { en: "Nature", bn: "প্রকৃতি" }, interest: "nature" },
};

/** Interests offered in onboarding, and the theme each maps to (null = no curated template yet, uses Real world). */
export const INTERESTS: { id: string; name: Bilingual; theme: ThemeId | null }[] = [
  { id: "anime", name: { en: "Anime", bn: "অ্যানিমে" }, theme: "anime" },
  { id: "cricket", name: { en: "Cricket", bn: "ক্রিকেট" }, theme: "cricket" },
  { id: "football", name: { en: "Football", bn: "ফুটবল" }, theme: "football" },
  { id: "gaming", name: { en: "Gaming", bn: "গেমিং" }, theme: "gaming" },
  { id: "space", name: { en: "Space and Astronomy", bn: "মহাকাশ ও জ্যোতির্বিদ্যা" }, theme: "space" },
  { id: "cars", name: { en: "Cars and Motorsport", bn: "গাড়ি ও মোটরস্পোর্ট" }, theme: null },
  { id: "music", name: { en: "Music", bn: "সংগীত" }, theme: "music" },
  { id: "movies", name: { en: "Movies", bn: "সিনেমা" }, theme: null },
  { id: "technology", name: { en: "Technology", bn: "প্রযুক্তি" }, theme: "technology" },
  { id: "entrepreneurship", name: { en: "Entrepreneurship", bn: "উদ্যোক্তা" }, theme: null },
  { id: "nature", name: { en: "Nature", bn: "প্রকৃতি" }, theme: "nature" },
  { id: "travelling", name: { en: "Travelling", bn: "ভ্রমণ" }, theme: null },
  { id: "art", name: { en: "Art", bn: "শিল্প" }, theme: null },
  { id: "photography", name: { en: "Photography", bn: "ফটোগ্রাফি" }, theme: null },
  { id: "superheroes", name: { en: "Superheroes", bn: "সুপারহিরো" }, theme: null },
];

export type ValidatedPresentation = Presentation & { requested: ThemeId; fallback: boolean; reason: string | null };

/**
 * The validation pipeline: the canonical problem exists first; a theme is applied; then the rendered numbers are
 * re-derived and compared with the canonical parameters, and the story's meaning constraints are checked. Any
 * failure falls back to the exam presentation. The answer is never part of this step and can't change.
 */
export function presentValidated(q: Canonical, requested: ThemeId, lang: Lang): ValidatedPresentation {
  const def = CONCEPTS[q.concept];
  const fallback = (reason: string): ValidatedPresentation => ({ ...def.present(q, "exam", lang), requested, fallback: true, reason });
  if (requested !== "exam" && !def.themes.includes(requested)) return fallback(`No curated ${requested} template for this concept yet.`);
  let p: Presentation;
  try {
    p = def.present(q, requested, lang);
  } catch {
    return fallback("The theme template failed to render.");
  }
  const expected = q.concept === "fractions_add" ? q.params.slice(0, 4) : q.params.slice(0, p.renderedParams.length);
  if (p.renderedParams.length !== expected.length || p.renderedParams.some((v, i) => v !== expected[i])) return fallback("The themed numbers did not match the canonical problem.");
  if (q.concept === "fractions_add") {
    const [a, b, c, d] = q.params;
    if (!p.prompt.includes(`${a}/${b}`) || !p.prompt.includes(`${c}/${d}`)) return fallback("A fraction is missing from the themed text.");
    const story = requested === "exam" ? null : (fractionsStoriesWhole as Partial<Record<ThemeId, boolean>>)[requested];
    const sum = correctAnswer({ a, b, c, d });
    if (story && sum.n > sum.d) return fallback("This story is about parts of one whole, but the answer is more than 1, so it would not make sense.");
  }
  if (q.concept === "probability_basic" && (!p.prompt.includes(String(q.params[0])) || !p.prompt.includes(String(q.params[1])))) {
    return fallback("A count is missing from the themed text.");
  }
  return { ...p, requested, fallback: false, reason: null };
}

const fractionsStoriesWhole = Object.fromEntries(Object.entries(fractionStories).map(([k, v]) => [k, v!.whole]));

/** Themes the student can use for this concept, from their interests (only curated, validated ones). */
export function themesFor(concept: ConceptId, interests: string[]): ThemeId[] {
  const def = CONCEPTS[concept];
  const fromInterests = interests.map((i) => INTERESTS.find((x) => x.id === i)?.theme).filter((t): t is ThemeId => !!t && def.themes.includes(t));
  return [...new Set(fromInterests)];
}

export function conceptOf(m: MisconceptionId): ConceptDef {
  return Object.values(CONCEPTS).find((c) => c.misconceptions.includes(m))!;
}
