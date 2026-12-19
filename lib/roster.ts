// Synthetic demo identities (seeded into the users table with is_demo = true). Real accounts live in Postgres.
export type Person = { id: string; name: string; role: "student" | "teacher"; initials: string; isDemo?: boolean; email?: string | null };

export const BATCH = { id: "class7a_fractions_demo", name: "Class 7A · Fractions (synthetic batch)" } as const;

export const CLASS: Person[] = [
  { id: "s01", name: "Debu Mondal", role: "student", initials: "DM" },
  { id: "s02", name: "Riya Saha", role: "student", initials: "RS" },
  { id: "s03", name: "Arjun Das", role: "student", initials: "AD" },
  { id: "s04", name: "Pooja Ghosh", role: "student", initials: "PG" },
  { id: "s05", name: "Sayan Paul", role: "student", initials: "SP" },
  { id: "s06", name: "Mitali Roy", role: "student", initials: "MR" },
  { id: "s07", name: "Imran Sheikh", role: "student", initials: "IS" },
  { id: "s08", name: "Tania Bose", role: "student", initials: "TB" },
];

/** Two separate accounts for "Same Answer, Different Thinking", each with its own Geniffy space. */
export const COMPARE: Record<"A" | "B", Person> = {
  A: { id: "s09", name: "Asha Pal", role: "student", initials: "AP" },
  B: { id: "s10", name: "Bikram Sen", role: "student", initials: "BS" },
};

/** Synthetic college cohort for Placement Studio and the coordinator view. */
export const COHORT: Person[] = [
  { id: "s11", name: "Vinit Chourasia", role: "student", initials: "VC" },
  { id: "s12", name: "Ananya Kar", role: "student", initials: "AK" },
  { id: "s13", name: "Rohan Mitra", role: "student", initials: "RM" },
  { id: "s14", name: "Sneha Dutta", role: "student", initials: "SD" },
];

export const TEACHER: Person = { id: "t01", name: "Ms. Sen", role: "teacher", initials: "MS" };

export const ALL_STUDENTS: Person[] = [...CLASS, COMPARE.A, COMPARE.B, ...COHORT];

export function findPerson(id: string): Person | undefined {
  return id === TEACHER.id ? TEACHER : ALL_STUDENTS.find((s) => s.id === id);
}
