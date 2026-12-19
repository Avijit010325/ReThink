# Evaluation

This is an engineering evaluation of behaviour, not a study of learning outcomes. No figure here is a claim about
student improvement.

## Automated checks (`npm test`, `npm run test:e2e`)

| PS-03 scenario | Where | Result checked |
|---|---|---|
| 1. 1/2 + 1/3 = 2/5 | `tests/unit/engine.test.ts` | M01 is a candidate; confirmed only with reasoning or working; ambiguity (2/3 + 2/5 = 4/15 → M02 or M06) asks for working |
| 2. 1/2 + 1/4 = 6/8 | unit | Correct; M05 only when simplest form is required |
| 3. False mastery | unit + integration + e2e | "I guessed" → unverified, VERIFICATION_REQUIRED, no mastery |
| 4. Genuine mastery | integration + e2e | Two different questions with valid working → MASTERED, `memories.correct` called, old assessment in history, original attempt text readable |
| 5. Recurrence | unit + integration | Confirmed recurrence → REOPENED, new assessment cycle |
| Retries | unit + integration | Same attempt id → one record, `duplicate: true` |
| Isolation | integration | Second student retrieves nothing of the first |
| Forget me | integration + e2e | Fresh read returns 0 events, empty briefing |
| Teacher partial failure | integration | `boundedAll` keeps results and reports failures |
| Live mode without key | integration | Fails with "not configured", no simulated memory |
| Async learning | integration | Correction shows *pending*, then completes on the next load |
| Bengali | unit + e2e | Bengali digits in answers and reasoning; Bengali UI |
| Generator safety | unit | 900 generated questions: targeted mistake never yields the correct answer |

`npm run test:live` runs the same round trip against real Geniffy (save → wait for learning → events + briefing →
`correct()` → forget).

## Recency function

`priority = frequency × recency_weight`, `recency_weight = 0.5^(days since last confirmed / 7)`.
A mistake confirmed twice last week (≈ 2 × 0.5 = 1.0) ranks with one confirmed today (1 × 1.0). The half-life is a
documented starting value, chosen so last week's repeated mistake still competes with today's single slip.

## Memory impact page

`/impact` runs `selectNext` twice with the same random seed: once on a freshly created empty space, once on a
returning student's space. Differences in the chosen question, mode and reason come only from what `recall()`
retrieved. It is labelled as an engineering comparison.

## Known limits

* Five concepts are modelled (fraction addition, basic probability, SQL INNER/LEFT JOIN, SQL GROUP BY, stack LIFO).
  Other subjects and track skills appear in the UI as *Coming soon* and cannot be selected.
* Theme templates are hand-written per concept; interests without a template (e.g. movies, art) are stored but use
  the real-world or exam format until one exists.
* SQL and stack questions use difficulty as a label only; fractions and probability get larger numbers when the
  student advances.
* Job-description matching is keyword-based and shows the matched words; it does not interpret the description.
* Text-reasoning verification needs the converted fractions written out; a correct description without numbers asks
  for structured working instead (strict by design).
* Rate limits are per server instance.
* Local test mode keeps memory in process memory; it resets when the server restarts.
