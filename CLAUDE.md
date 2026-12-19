# ReThink — notes for Claude Code

ReThink is an adaptive tutor for Studio1 Buildathon 2026 (problem statement PS-03, "Adaptive Tutoring from Past
Mistakes"). It names the exact misconception behind a wrong answer, stores it in the student's own **Geniffy** memory
space, opens the next session with a question aimed at that mistake, and marks a mistake mastered only after two
verified answers to different questions (at least one in exam format, without a story or picture).

Also read `AGENTS.md`: this is Next.js 16 with breaking changes; check `node_modules/next/dist/docs/` before using a
Next API you're unsure of.

## Commands

```bash
npm install
npm run dev:local        # no keys needed: in-process memory + in-process Postgres (PGlite); never in production
npm run dev              # live: needs GENIFFY_API_KEY, DATABASE_URL, SESSION_SECRET in .env.local
npm run clean            # delete .next (fixes stale Turbopack errors)
npm run dev:local:webpack  # if Turbopack can't open local ports (sandboxes)

npm run typecheck && npm run lint && npm test     # 121 unit + integration tests (vitest)
npm run build && npm run test:e2e                 # 16 Playwright tests (port 3100, local-test env)
npm run test:live        # real Geniffy round trip; needs GENIFFY_API_KEY
npm run db:migrate       # apply Postgres migrations (also run automatically on first request)
npm run seed             # synthetic class + placement cohort
npm run worker           # background job worker (Postgres queue)
```

Run the full gate (typecheck, lint, test, build, e2e) before calling work done. In local test mode the demo teacher
password defaults to `teacher-demo`.

## Layout

- `lib/engine/` — pure, deterministic, unit-tested logic. No I/O.
  - `fractions.ts`, `misconceptions.ts` (M01–M06 bug library), `verification.ts`, `mastery.ts` (replay → state;
    mastery rule), `plan.ts` (next question + "why"), `review.ts` (Leitner spaced review, streaks),
    `material.ts` (problem/chapter detection in uploaded text),
    `quiz.ts` (questions from any uploaded material: printed, fill-the-gap, grounded AI), `records.ts` (Geniffy label codec, externalIds)
  - `concepts/` — one `ConceptDef` per concept: fractions_add, probability_basic, sql_join, sql_groupby, stack_lifo
    (generate, solve, diagnose, understand, present per theme). `registry.ts` holds CONCEPTS, SUBJECTS, THEMES,
    INTERESTS and `presentValidated` (theme validation with fallback to exam format).
- `lib/memory.ts` — **the only module that talks to Geniffy** (`recall`, `remember`, `forget`, `space_for`).
  `lib/memory-local.ts` is the explicit local-test adapter.
- `lib/db/` — Postgres (`pg` in production, PGlite locally): `client.ts`, `migrations.ts` (versioned, advisory-locked),
  `accounts.ts` (users, scrypt passwords, hashed sessions, classes, audit), `features.ts` (assignments, consent,
  viewer log, job queue).
- `lib/services/` — use cases called by routes: learner (v1 fractions loop), studio (question engine, retheme,
  answers, exams, transfer), material (uploads/OCR), home, teacher, placement, insights, challenge, profile, jobs.
- `lib/http.ts` — `route()` wrapper: auth, rate limit, Zod body, timeout, error → status mapping.
- `app/api/**/route.ts` — thin routes. `app/**/page.tsx` — client pages. `components/learn/*` — QuestionPlayer,
  LearningMap, HomeDashboard, ProfileWizard, ExamRunner. `components/shared/*` — app shell, glass nav, widgets.
- Root `*.md` — evidence docs (ARCHITECTURE, SECURITY, TESTING…); keep their numbers true. `docs/` — deploy-railway, demo-script, evaluation, troubleshooting, screens.

## Rules (from the project brief; keep them)

- `GENIFFY_API_KEY` (and every secret) is read only on the server via `lib/env.ts`. Never send it to the browser,
  log it, or hard-code it. `.env*` stays out of git.
- Never trust a student ID from the browser; the session cookie decides who the user is.
- Live mode must fail clearly when Geniffy is unavailable. Never silently fall back to simulated memory.
  `MEMORY_MODE=local-test` is refused in production.
- An LLM never decides correctness or mastery. Gemini only rewords feedback and transcribes uploaded pages; the
  deterministic engine decides. Never store model guesses or generated explanations as student facts.
- Never fabricate Geniffy responses, learning analytics, placement readiness percentages, hiring probabilities,
  company hiring criteria or interview questions. Company skills come only from a pasted official job description.
- Questions from a student's own material (`lib/engine/quiz.ts`) are revision only: never written to Geniffy, never counted
  towards mastery. Gemini may propose them, but `groundedItem()` keeps one only if its answer is word for word in the text.
- Insights never draw conclusions from fewer than 5 attempts and never claim causes.
- Teachers/coordinators never see a student's interests unless the student opted in (`consents` table).
- Synthetic student data only. No copyrighted characters, logos or third-party artwork (the logo in
  `components/shared/logo.tsx` is original).
- Retries are idempotent (`externalId = attempt-<uuid>`); "Change the theme" never writes to memory or counts as an
  attempt.
- No decorative buttons or hard-coded success responses.

## Environment (see `.env.example`, `docs/deploy-railway.md`)

Required live: `GENIFFY_API_KEY`, `DATABASE_URL`, `SESSION_SECRET` (16+ chars). Needed for the demo teacher:
`TEACHER_DEMO_PASSWORD`. Optional: `GEMINI_API_KEY` (feedback wording + reading photos in My material),
`DEMO_ACCOUNTS`, `CRON_SECRET`, `DATABASE_SSL=no-verify` (Railway public URL from a laptop).

## Deploy

Railway: `Dockerfile` + `railway.json` (web, healthcheck `/api/health/ready`), Postgres plugin with
`DATABASE_URL=${{Postgres.DATABASE_URL}}`, optional worker via `Dockerfile.worker` / `railway.worker.json`.

## Known gaps

- Deployed on Vercel (see README). Live Geniffy and live Gemini paths are verified by tests and contracts, not against the real
  services from the build environment. Run `npm run test:live` with a real key.
- Docker images were not test-built (no Docker daemon where they were written).
- On-device OCR: `next.config.ts` copies Tesseract's worker/WASM from node_modules to `public/tesseract/` (git-ignored) so
  the CSP allows no CDN scripts; only its language data is fetched from jsDelivr.
- My material asks questions on any subject, but only fraction sums and coloured-ball probability reach the exact verifier
  and mistake memory.
