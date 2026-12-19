# PS-03 alignment

Problem statement: **Adaptive Tutoring from Past Mistakes** ([official brief](https://www.buildathon.studio1hq.com/problem-statements)).
Each row is a line of the brief, where it lives in the code, and the test that checks it. Tests use the in-process memory
adapter; `npm run test:live` runs the same round trip against real Geniffy.

## Must have

| Brief | In ReThink | Code | Test |
|---|---|---|---|
| One memory space per student; test data only | `student_<id>` space, id taken from the session. Synthetic students | [lib/memory.ts](lib/memory.ts), [lib/roster.ts](lib/roster.ts) | [learning-loop](tests/integration/learning-loop.test.ts) "keeps each student's memory separate" |
| Misconceptions saved, not only scores | 17 named misconceptions, confirmed only by the student's reasoning or working | [misconception-library.ts](lib/engine/misconception-library.ts), [misconceptions.ts](lib/engine/misconceptions.ts) | [engine](tests/unit/engine.test.ts) "Test 1", [concepts](tests/unit/concepts.test.ts) |
| A mastered mistake is corrected, so it stops coming back | Two verified answers to different questions, then `memories.correct()` | [mastery.ts](lib/engine/mastery.ts), [learner.ts](lib/services/learner.ts) | [learning-loop](tests/integration/learning-loop.test.ts) "runs the full cycle" |
| A teacher view of the most common mistakes across a batch | `/teacher`: class share per mistake, interventions, tomorrow's revision | [teacher.ts](lib/services/teacher.ts), [components/teacher](components/teacher) | [demo.spec](tests/e2e/demo.spec.ts) "teacher: dashboard" |
| Bengali or English | Both, including Bengali numerals in answers | [lib/i18n](lib/i18n) | [demo.spec](tests/e2e/demo.spec.ts) "Bengali interface" |

## Build it with Geniffy

| Brief | In ReThink | Code |
|---|---|---|
| Save each attempt with the student's own reasoning and the date | `memories.add` with labels, `saidAt` and an idempotent `externalId` | [lib/memory.ts](lib/memory.ts) |
| `briefing()` before the tutor asks or explains | Called at the start of every session and before model calls | [learner.ts](lib/services/learner.ts), [studio.ts](lib/services/studio.ts) |
| `correct()` on mastery; earlier note stays in its history | Retried in the background until Geniffy has learned the memory | [learner.ts](lib/services/learner.ts), [jobs.ts](lib/services/jobs.ts) |
| Syllabus or notes added once to a shared batch space | `memories.addFile`, looked up first so it is never duplicated | [teacher.ts](lib/services/teacher.ts) |

## The demo in the brief

Adding the denominators is saved, the next session opens on that mistake, and two right answers retire it:
[tests/e2e/demo.spec.ts](tests/e2e/demo.spec.ts) plays exactly this in a browser. ReThink is stricter in one way: a guessed
right answer does not count.

## How the next question is chosen

| What memory shows | What the student gets |
|---|---|
| Nothing yet | Diagnostic question |
| An open mistake | A question where that mistake gives a different answer; highest `frequency × 0.5^(days/7)` first |
| Right answer, understanding not shown | Verification question that asks for working |
| Verified only inside a story or picture | The same idea in exam format |
| Two verified answers | Mastered and corrected; returns only as spaced review |
| The mistake is confirmed again | Reopened |

## Not built

The stretch goal (spoken practice) is not implemented. Exact diagnosis covers five concepts; other subjects get revision
questions from the student's own material, which never change mastery.
