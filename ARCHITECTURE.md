# Architecture

## Shape

```
Browser (Next.js client components, no secrets)
   │  JSON over /api/*  (httpOnly session cookie; signed question tokens)
   ▼
Route handlers  app/api/**/route.ts
   │  lib/http.ts: request id, auth/role, rate limit, Zod validation, timeout, error mapping
   ▼
Services  lib/services/*        learning loop, inspector, teacher, demos, seed
   │                  │
   ▼                  ▼
Engine  lib/engine/*  Memory  lib/memory.ts ──► Geniffy (live)        ← the only Geniffy client
(pure, deterministic) │                   └─► memory-local.ts (MEMORY_MODE=local-test only)
                      ▼
AI  lib/ai/*  Gemini: wording + advisory reading only, Zod-validated, deterministic fallback
```

Domain logic never imports UI; UI imports engine types and pure helpers only. `server-only` guards every
module that can touch a key.

## Geniffy is the learning record (Postgres holds accounts & ops)

Postgres (`lib/db/*`: Railway Postgres in production, in-process PGlite in `local-test` when `DATABASE_URL` is unset) holds accounts, sessions, classes, assignments, consents, rate limits, the audit log, and the background job queue. Each student's learning state is **rebuilt on every request** by replaying the labelled events in
their own Geniffy space:

| Event (source) | How it is written | Labels (all `app=rethink`, `topic=fractions`) |
|---|---|---|
| Attempt | `memories.add({ text, externalId: "attempt-<uuid>", labels, saidAt })` | `event=attempt`, `attempt`, `qid`, `ops=1-2-1-3`, `simplest`, `target`, `answer`, `result`, `candidates`, `misconception`, `verified`, `guessed`, `clarify`, `at` |
| Assessment | `memories.add({ externalId: "assessment-m01-<cycle>" })`; updated in place on recurrence | `event=assessment`, `misconception`, `cycle`, `at` |
| Mastery correction | `memories.list({ labels })` → `memories.correct(id, text)`, then a `mastery` event | `event=mastery`, `misconception`, `cycle`, `corrected`, `replacements` |
| Student dispute | `memories.add({ messages: [{ role: "user" }] })` + `correct()` on the assessment | `event=dispute`, `misconception`, `at` |
| Syllabus (batch space) | `memories.addFile(bytes, { externalId: "syllabus-fractions-v1" })`, looked up first so it is never duplicated | `event=syllabus` |

`recall(subject, { op: "events" })` pages through `sources.list({ labels })`; `engine/records.ts` decodes labels;
`engine/mastery.ts` folds them into a `LearnerState`. Because the record of truth is the event list, there is no
second copy of misconception state that could drift.

**Idempotency.** The attempt id is generated in the browser when a question loads and reused on retries. It is the
source's `externalId`, so a retried POST updates the same source. The service also detects an existing attempt id and
returns `duplicate: true` without writing.

**Asynchronous learning.** A `correct()` needs the assessment *memory*, which Geniffy learns a few seconds after
the source is added. If it isn't there yet, the misconception shows "Verified · memory correction pending" and
`reconcileCorrections` retries on the next load. Nothing is reported as corrected until Geniffy says it was.

## Spaces

| Space | Contents |
|---|---|
| `student_<id>` | One per synthetic student; id from the signed session, never from the request body |
| `batch_class7a_fractions_demo` | The syllabus file only. Teacher views read each student space at request time (bounded concurrency 3, partial failures reported) and aggregate counts in memory |
| `probe_<random>` | Memory impact demo: a guaranteed-empty space, read and then deleted |

## Engine (deterministic)

* `fractions.ts`: exact rationals (BigInt cross-multiplication), parsing incl. Bengali digits, mixed numbers.
* `misconception-library.ts`: the bug library (M01–M06 and the other concepts' mistakes). `misconceptions.ts`: candidates by exact value; confirmed only with reasoning or working
  evidence; ambiguity or no match asks for working instead of guessing.
* `verification.ts`: understanding verified only by checked working (any common multiple) or reasoning that
  contains both converted fractions; guesses and buggy reasoning never verify.
* `mastery.ts`: NEW → ACTIVE → PRACTICING / VERIFICATION_REQUIRED → MASTERED → REOPENED, plus a skill-level track
  for right-but-unverified answers.
* `adaptive.ts`: `priority = frequency × 0.5^(days/7)`, modes diagnostic / targeted / verification / advance / review,
  and "Why this question?" built from the evidence attempts.
* `questions.ts`: typed generator; rejects any question where the targeted mistake yields the right answer and
  prefers questions where every mistake gives a different answer.

## AI boundaries

The model may reword a deterministic draft (`ai/explanation.ts`) and give an advisory reading of reasoning
(`ai/reasoning.ts`). It never scores, confirms, verifies, masters or writes memory. Memory (briefing) is recalled
before every model call and passed inside `<memory>` tags as untrusted data; student text goes in `<student_input>`.
Outputs are Zod-validated; on any failure the deterministic text is used.

## Security and operations

* Keys only in server env; `/api/health` reports configuration without secrets.
* Random session token in an httpOnly cookie (7 days, stored only as a hash); server-side role checks on every route. See [SECURITY.md](SECURITY.md).
* Questions travel as HMAC-signed tokens (operands + target, no answer); submissions can't alter them.
* Sliding-window rate limits per user/IP, kept in Postgres; 45 s route timeout; SDK timeout 20 s with its own safe retries.
* JSON logs with request id and Geniffy `X-Request-ID`; no student free text or secrets in logs.
* `MEMORY_MODE=local-test` is refused when `VERCEL_ENV=production`; live mode with no key returns 503.

## Personalisation (extension)

* **Profile and preferences** are two documents in the student's own space (`externalId` `profile-v1`,
  `preferences-v1`), written as the student's own statements plus a JSON block that is schema-validated on read.
  Re-saving updates the same source. Deleting uses `sources.delete` and is verified by a fresh read. Teacher and
  coordinator views read only education level and target role.
* **Question pipeline** (`lib/services/studio.ts`): `planNext` (deterministic) picks the mode, target mistake and
  canonical problem → `chooseTheme` applies the personalisation control, stage and exam rules → `presentValidated`
  renders the curated template and checks numbers, quantities and story sense; a rejected theme triggers a new
  canonical problem with the same mode and target, or falls back to exam format with the reason logged. The browser
  gets a signed token (no answer) plus the question schema (`questionId`, `conceptId`, `interestTheme`,
  `canonicalProblem`, `contextualProblem`, `validatedParameters`, `answerKind`, `workingFields`,
  `misconceptionRules`, `visualSpecification`, `answerVerifier`, `availableThemes`, …). The verified solution is
  returned only after an answer is submitted.
* **Change the theme** re-renders from the signed token: no Geniffy call, no state change, same `attemptId`.
* **Independent evidence**: `standard` and `formal` presentations are independent; `themed`, `transfer` and
  `visual` are not. A misconception verified only through non-independent presentations stays
  `VERIFICATION_REQUIRED` with `needsIndependent`, and the planner serves an exam-format question next.
* **Sessions**: exam and mock summaries are stored as labelled session events so the coordinator view can count them.
