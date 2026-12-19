// Role-based preparation tracks. These describe general skills commonly listed for each role; they are NOT any
// company's recruitment criteria. Company-specific requirements come only from a job description the student
// pastes from an official source, and are matched deterministically by keyword.
import type { Bilingual, ConceptId } from "../engine/types";

export const COMPANIES = ["Google", "Microsoft", "Amazon", "Adobe", "Deloitte", "JPMorgan Chase", "Accenture", "TCS", "Infosys", "Wipro", "Cognizant", "Capgemini", "Other"];

export const ROLES = [
  "Software Development Engineer", "Data Analyst", "Data Scientist", "Machine Learning Engineer", "AI Engineer",
  "Backend Developer", "Frontend Developer", "Full Stack Developer", "Business Analyst",
] as const;
export type Role = (typeof ROLES)[number];

export type TrackItem = { id: string; name: Bilingual; concepts: ConceptId[]; keywords: RegExp[] };

const I = {
  sql_joins: { id: "sql_joins", name: { en: "SQL joins", bn: "SQL জয়েন" }, concepts: ["sql_join"], keywords: [/\bsql\b/i, /\bjoins?\b/i, /relational/i, /database/i] },
  sql_agg: { id: "sql_agg", name: { en: "SQL aggregation (GROUP BY)", bn: "SQL অ্যাগ্রিগেশন" }, concepts: ["sql_groupby"], keywords: [/\bsql\b/i, /aggregat/i, /group by/i, /reporting/i] },
  stats: { id: "stats", name: { en: "Statistics and probability", bn: "পরিসংখ্যান ও সম্ভাবনা" }, concepts: ["probability_basic"], keywords: [/statistic/i, /probabilit/i, /quantitative/i, /hypothesis/i] },
  quant: { id: "quant", name: { en: "Quantitative aptitude", bn: "সংখ্যাগত দক্ষতা" }, concepts: ["fractions_add", "probability_basic"], keywords: [/aptitude/i, /numerical/i, /quantitative/i, /analytical/i] },
  dsa: { id: "dsa", name: { en: "Data structures (stacks)", bn: "ডেটা স্ট্রাকচার (স্ট্যাক)" }, concepts: ["stack_lifo"], keywords: [/data structure/i, /algorithm/i, /problem[- ]solving/i, /\bdsa\b/i] },
  python: { id: "python", name: { en: "Python fundamentals", bn: "পাইথনের মূল বিষয়" }, concepts: [], keywords: [/python/i, /pandas/i] },
  interpretation: { id: "interpretation", name: { en: "Data interpretation", bn: "ডেটা ব্যাখ্যা" }, concepts: [], keywords: [/visuali[sz]/i, /dashboard/i, /tableau/i, /power ?bi/i, /excel/i, /insight/i] },
  business: { id: "business", name: { en: "Business case exercises", bn: "ব্যবসায়িক কেস" }, concepts: [], keywords: [/business/i, /stakeholder/i, /requirement/i] },
  communication: { id: "communication", name: { en: "Interview communication", bn: "ইন্টারভিউয়ে যোগাযোগ" }, concepts: [], keywords: [/communicat/i, /present/i] },
  oop: { id: "oop", name: { en: "Object-oriented programming", bn: "অবজেক্ট-ওরিয়েন্টেড প্রোগ্রামিং" }, concepts: [], keywords: [/object[- ]oriented/i, /\boop\b/i, /java\b/i, /c\+\+/i] },
  systems: { id: "systems", name: { en: "Operating systems and networks", bn: "অপারেটিং সিস্টেম ও নেটওয়ার্ক" }, concepts: [], keywords: [/operating system/i, /network/i, /distributed/i] },
  ml: { id: "ml", name: { en: "Machine learning", bn: "মেশিন লার্নিং" }, concepts: [], keywords: [/machine learning/i, /\bml\b/i, /model/i, /deep learning/i] },
  web: { id: "web", name: { en: "Web development", bn: "ওয়েব ডেভেলপমেন্ট" }, concepts: [], keywords: [/javascript/i, /react/i, /html/i, /css/i, /\bapi\b/i] },
} satisfies Record<string, TrackItem>;

export const TRACKS: Record<Role, TrackItem[]> = {
  "Software Development Engineer": [I.dsa, I.sql_joins, I.quant, I.oop, I.systems, I.communication],
  "Data Analyst": [I.sql_joins, I.sql_agg, I.stats, I.quant, I.python, I.interpretation, I.business, I.communication],
  "Data Scientist": [I.stats, I.sql_joins, I.sql_agg, I.python, I.ml, I.communication],
  "Machine Learning Engineer": [I.stats, I.dsa, I.python, I.ml, I.sql_joins],
  "AI Engineer": [I.stats, I.dsa, I.python, I.ml, I.systems],
  "Backend Developer": [I.dsa, I.sql_joins, I.sql_agg, I.systems, I.oop],
  "Frontend Developer": [I.dsa, I.web, I.communication],
  "Full Stack Developer": [I.dsa, I.sql_joins, I.web, I.systems],
  "Business Analyst": [I.sql_agg, I.sql_joins, I.stats, I.quant, I.business, I.interpretation, I.communication],
};

/** Which track items an official job description mentions (keyword match, shown with the matching words). */
export function matchJobDescription(role: Role, jd: string) {
  return TRACKS[role].map((item) => {
    const hits = item.keywords.map((k) => jd.match(k)?.[0]).filter((x): x is string => !!x);
    return { id: item.id, mentioned: hits.length > 0, matched: [...new Set(hits.map((h) => h.toLowerCase()))] };
  });
}
