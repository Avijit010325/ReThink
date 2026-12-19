// Zod schemas for every request body and the main responses. Types used by the UI are inferred from these.
import { z } from "zod";
import { MISCONCEPTION_IDS } from "./engine/types";

export const LangSchema = z.enum(["en", "bn"]);
export const MisconceptionIdSchema = z.enum(MISCONCEPTION_IDS);
const Bi = z.object({ en: z.string(), bn: z.string() });
const Status = z.enum(["NEW", "ACTIVE", "PRACTICING", "VERIFICATION_REQUIRED", "MASTERED", "REOPENED"]);
const int = (max = 10_000) => z.number().int().min(0).max(max);

// ---------- requests ----------
const Email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
const Password = z.string().min(8, "Use at least 8 characters.").max(200).refine((p) => /[A-Za-z]/.test(p) && /[0-9]/.test(p), "Use letters and at least one number.");

export const SessionCreate = z.discriminatedUnion("kind", [
  /** one-click synthetic demo student */
  z.object({ kind: z.literal("student"), id: z.string().max(10) }),
  /** synthetic demo teacher */
  z.object({ kind: z.literal("teacher"), password: z.string().min(1).max(200) }),
  z.object({ kind: z.literal("login"), email: Email, password: z.string().min(1).max(200) }),
]);

export const SignupRequest = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80),
  email: Email,
  password: Password,
  role: z.enum(["student", "teacher"]),
  classCode: z.string().trim().max(12).optional(),
});

export const ClassAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().trim().min(1).max(80), kind: z.enum(["school", "placement"]) }),
  z.object({ action: z.literal("join"), code: z.string().trim().min(4).max(12) }),
  z.object({ action: z.literal("leave"), classId: z.string().max(40) }),
  z.object({ action: z.literal("remove-member"), classId: z.string().max(40), userId: z.string().max(40) }),
  z.object({ action: z.literal("delete"), classId: z.string().max(40) }),
]);

export const AccountAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("change-password"), current: z.string().min(1).max(200), next: Password }),
  z.object({ action: z.literal("sign-out-everywhere") }),
  z.object({ action: z.literal("delete-account"), confirm: z.literal("DELETE") }),
]);

export const WorkingSchema = z.object({
  commonDenominator: int().optional(),
  firstNumerator: int().optional(),
  secondNumerator: int().optional(),
  final: z.string().max(20).optional(),
});

export const PracticeStartRequest = z.object({ lang: LangSchema.default("en") });

export const AttemptRequest = z.object({
  token: z.string().min(10).max(3000),
  attemptId: z.string().uuid(),
  answer: z.string().max(20),
  reasoning: z.string().max(600).default(""),
  working: WorkingSchema.optional(),
  lang: LangSchema.default("en"),
});

export const DisputeRequest = z.object({ misconception: MisconceptionIdSchema, reason: z.string().trim().min(5).max(400) });
export const ForgetRequest = z.object({ confirm: z.literal("DELETE") });

const Operands = z.object({ a: z.number().int().min(1).max(20), b: z.number().int().min(2).max(20), c: z.number().int().min(1).max(20), d: z.number().int().min(2).max(20) });
export const CompareRequest = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), operands: Operands.optional(), lang: LangSchema.default("en") }),
  z.object({ action: z.literal("attempt"), slot: z.enum(["A", "B"]) }).merge(AttemptRequest),
  z.object({ action: z.literal("reset") }),
]);

// ---------- shared response parts ----------
export const PublicQuestionSchema = z.object({
  id: z.string(), a: z.number(), b: z.number(), c: z.number(), d: z.number(),
  type: z.string(), difficulty: z.number(), target: MisconceptionIdSchema.nullable(), requireSimplest: z.boolean(),
  concept: Bi, expectedSteps: z.object({ en: z.array(z.string()), bn: z.array(z.string()) }),
});

export const MemoryEventSchema = z.object({ call: z.string(), detail: z.string() });

export const AttemptSummarySchema = z.object({
  attemptId: z.string(), question: z.string(), answer: z.string(), result: z.string(), confirmed: MisconceptionIdSchema.nullable(),
  candidates: z.array(MisconceptionIdSchema), verified: z.boolean(), guessed: z.boolean(), target: MisconceptionIdSchema.nullable(), at: z.number(),
  concept: z.string(), presentation: z.string(), theme: z.string().nullable(),
});

export const MisconceptionViewSchema = z.object({
  id: MisconceptionIdSchema, name: Bi, status: Status, occurrences: z.number(), cycle: z.number(),
  firstObserved: z.number(), lastObserved: z.number(), verificationsDone: z.number(), verificationsRequired: z.number(),
  progression: z.object({ identified: z.boolean(), practicing: z.boolean(), verified: z.boolean(), mastered: z.boolean() }),
  priority: z.number(), intervention: Bi, explanation: Bi, evidence: z.array(AttemptSummarySchema),
  correction: z.object({ done: z.boolean(), at: z.number().nullable(), pending: z.boolean() }), disputes: z.number(),
});

export const SelectionSchema = z.object({
  mode: z.enum(["diagnostic", "targeted", "verification", "review", "advance"]),
  target: MisconceptionIdSchema.nullable(),
  question: PublicQuestionSchema,
  token: z.string(),
  why: Bi,
  ranking: z.array(z.object({ id: MisconceptionIdSchema, priority: z.number(), status: z.string() })),
  requireWorking: z.boolean(),
});

export const LearnerSummarySchema = z.object({
  misconceptions: z.array(MisconceptionViewSchema),
  totals: z.object({ attempts: z.number(), correct: z.number(), verified: z.number(), incorrect: z.number() }),
  recent: z.array(AttemptSummarySchema),
});

export const PracticeStartResponse = z.object({
  student: z.object({ id: z.string(), name: z.string() }),
  briefing: z.string(),
  briefingEmpty: z.boolean(),
  intro: z.object({ text: z.string(), source: z.enum(["gemini", "deterministic"]) }),
  selection: SelectionSchema,
  summary: LearnerSummarySchema,
  memoryLog: z.array(MemoryEventSchema),
  pendingCorrections: z.array(MisconceptionIdSchema),
});

export const AttemptResponse = z.object({
  duplicate: z.boolean(),
  attemptId: z.string(),
  diagnosis: z.object({
    result: z.enum(["correct", "correct_unsimplified", "incorrect", "invalid"]),
    answer: z.string(), correctAnswer: z.string().nullable(), candidates: z.array(MisconceptionIdSchema), confirmed: MisconceptionIdSchema.nullable(),
    evidence: z.array(z.string()), explanation: Bi, intervention: Bi.nullable(), clarificationRequired: z.boolean(), clarification: Bi.nullable(),
  }),
  understanding: z.object({ status: z.enum(["verified", "unverified", "not_applicable"]), method: z.enum(["working", "reasoning"]).nullable(), guessed: z.boolean(), checks: z.array(z.string()) }),
  aiReading: z.object({ describesValidMethod: z.boolean(), soundsLikeGuess: z.boolean(), summary: z.string() }).nullable(),
  transitions: z.array(z.object({ id: MisconceptionIdSchema, from: Status.nullable(), to: Status })),
  feedback: z.object({ text: z.string(), source: z.enum(["gemini", "deterministic"]) }),
  summary: LearnerSummarySchema,
  next: SelectionSchema.nullable(),
  memoryLog: z.array(MemoryEventSchema),
});

export type PracticeStartData = z.infer<typeof PracticeStartResponse>;
export type AttemptData = z.infer<typeof AttemptResponse>;
export type SelectionData = z.infer<typeof SelectionSchema>;
export type LearnerSummary = z.infer<typeof LearnerSummarySchema>;
export type MisconceptionView = z.infer<typeof MisconceptionViewSchema>;
export type AttemptSummary = z.infer<typeof AttemptSummarySchema>;
export type PublicQuestionData = z.infer<typeof PublicQuestionSchema>;

// ---------- personalisation ----------
export const EducationLevel = z.enum(["school", "college", "competitive", "placement", "independent"]);
export const ThemeIdSchema = z.enum(["exam", "real_world", "anime", "cricket", "football", "gaming", "space", "music", "technology", "nature"]);
export const ConceptIdSchema = z.enum(["fractions_add", "probability_basic", "sql_join", "sql_groupby", "stack_lifo"]);
export const PersonalisationMode = z.enum(["interests", "academic", "surprise", "exam"]);

const short = z.string().trim().max(80);
export const ProfileSchema = z.object({
  educationLevel: EducationLevel,
  goal: z.object({
    track: short.optional(), // class band, exam, discipline
    board: short.optional(),
    exam: short.optional(),
    discipline: short.optional(),
    company: short.optional(),
    role: short.optional(),
    graduationYear: short.optional(),
    timeline: short.optional(),
    skillLevel: short.optional(),
  }),
  subjects: z.array(z.string().max(40)).max(20),
  language: z.enum(["en", "bn"]),
  displayName: z.string().trim().max(40).optional(),
});
export const PreferencesSchema = z.object({
  interests: z.array(z.string().max(40)).max(20),
  customInterests: z.string().trim().max(200).default(""),
  formats: z.array(z.string().max(40)).max(10),
  disabledThemes: z.array(ThemeIdSchema).max(10).default([]),
  personalisation: PersonalisationMode.default("interests"),
});
export type Profile = z.infer<typeof ProfileSchema>;
export type Preferences = z.infer<typeof PreferencesSchema>;

export const ProfileUpdate = z.object({ profile: ProfileSchema.optional(), preferences: PreferencesSchema.optional() });
export const ProfileDelete = z.object({ part: z.enum(["profile", "preferences"]) });

export const NextQuestionRequest = z.object({
  concept: ConceptIdSchema,
  mode: z.enum(["learn", "practice", "exam"]).default("practice"),
  stage: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  presentation: z.enum(["visual"]).optional(),
  theme: ThemeIdSchema.optional(),
  lang: LangSchema.default("en"),
});
export const RethemeRequest = z.object({ token: z.string().min(10).max(4000), theme: ThemeIdSchema, lang: LangSchema.default("en") });
export const ConceptAnswerRequest = z.object({
  token: z.string().min(10).max(4000),
  attemptId: z.string().uuid(),
  answer: z.string().max(60),
  reasoning: z.string().max(600).default(""),
  working: z.record(z.string(), z.union([z.string().max(20), z.number()])).optional(),
  lang: LangSchema.default("en"),
  ms: z.number().int().min(0).max(3_600_000).optional(),
  deferFeedback: z.boolean().default(false),
});
export const ExamSummaryRequest = z.object({
  sessionId: z.string().uuid(),
  concept: ConceptIdSchema,
  attemptIds: z.array(z.string().uuid()).min(1).max(20),
  ms: z.number().int().min(0).max(7_200_000),
  lang: LangSchema.default("en"),
});
