// What /api/teacher returns, shared by the teacher dashboard components.
import type { classOverview, placementOverview } from "@/lib/services/teacher";

export type School = Awaited<ReturnType<typeof classOverview>>;
export type Placement = Awaited<ReturnType<typeof placementOverview>>;
export type ClassInfo = { id: string; name: string; kind: "school" | "placement"; joinCode: string; members?: number };
export type Assignment = { id: string; concept: string; misconception: string | null; note: string; dueAt: number; createdAt: number };
export type Extra = { sharedInterests: Record<string, string[]>; assignments: Assignment[] };
export type Resp =
  | { noClass: true; view: string; classes: ClassInfo[] }
  | { noClass: false; empty: true; cls: ClassInfo; classes: ClassInfo[] }
  | ({ noClass: false; empty: false; cls: ClassInfo; classes: ClassInfo[]; kind: "school"; overview: School } & Extra)
  | ({ noClass: false; empty: false; cls: ClassInfo; classes: ClassInfo[]; kind: "placement"; overview: Placement } & Extra);
