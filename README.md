<p align="center">
  <img src="https://www.buildathon.studio1hq.com/brand-kit/readme-banner.jpg" alt="Buildathon 2026 by Studio1" width="100%" />
</p>

<h1 align="center">ReThink</h1>

<p align="center">Same marks. Different mistakes. Different learning paths. An adaptive tutor that remembers <em>why</em> each student got something wrong.</p>

<p align="center">
  <img src="https://img.shields.io/badge/Buildathon-2026-2f8cff?style=flat-square" alt="Buildathon 2026" />
  <img src="https://img.shields.io/badge/Problem%20statement-PS--03-f26a1b?style=flat-square" alt="Problem statement PS-03" />
  <img src="https://img.shields.io/badge/Memory-Geniffy-17b26a?style=flat-square" alt="Built with Geniffy" />
</p>

<p align="center">
  <a href="#demo">Demo</a> ·
  <a href="#the-problem">Problem</a> ·
  <a href="#how-geniffy-is-used">Geniffy</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#run-it-locally">Run it</a> ·
  <a href="#team">Team</a>
</p>

---

## Demo

| | |
| --- | --- |
| Video (3 minutes) | _Pending upload_ — follow [docs/demo-script.md](docs/demo-script.md) |
| Live app | [https://re-think-lake.vercel.app](https://re-think-lake.vercel.app) (Vercel + Supabase Postgres + Geniffy; Railway guide in [docs/deploy-railway.md](docs/deploy-railway.md)) |
| Slides (PDF) | _Pending upload_ — add `docs/slides.pdf` before final submission |
| Problem statement | PS-03 · Adaptive Tutoring from Past Mistakes ([all statements](https://www.buildathon.studio1hq.com/problem-statements)) |

![ReThink home dashboard](docs/screens/home.jpg)

## The problem

Students preparing for Class 7 maths, Madhyamik, HS, WBJEE, or campus placements repeat the same conceptual mistakes for months. Mock tests only record marks, generic AI chats start from zero every session, and a teacher with 60 students cannot track each learner's exact misconception or verify whether a right answer was genuinely understood.

## What we built

ReThink is a bilingual (**English | বাংলা**) adaptive tutor that tracks *why* a student got something wrong, opens the next session with a question aimed at that exact mistake, refuses to count a lucky or guessed answer as mastery, and retires a misconception only after **two different questions are solved with verified working** (at least one without a story or picture). When that happens, it corrects the stored memory using Geniffy's `correct()`, preserving the earlier assessment in history.

- **For students:** personalised **Learning map** and home dashboard, **Study Studio** (Learn / Practice / Exam), **Placement Studio** (SQL joins, `GROUP BY`, stacks, probability, plus official JD keyword matching), **Visual Challenge** (Spot the mistake, Order the fractions, probability wheel, stack prediction), **Interest Transfer Test**, **My material** (`/material`, upload a photo or PDF of your own notes and practise the problems in it), **Learning Insights**, **My progress**, and **Learning Memory** (`/memory`, with original evidence, correction history, disputes, and **Forget me**).
- **My material (upload and OCR):** a digital PDF is read from its own text layer with no AI; a photo or scanned PDF (up to 4 MB) is transcribed by Gemini; with no key, the browser can read a photo on the device with open-source Tesseract. The student checks and edits the text before saving, and the file itself is never stored. ReThink then asks **questions from the material itself, on any subject**: the questions printed in it, fill-in-the-gap questions built from its own sentences (no key needed), and, with a Gemini key, multiple-choice questions kept only when the answer appears word for word in the text. These are revision and never change mastery. Separately, deterministic rules (not the model) find the problems ReThink can mark exactly (fraction sums, coloured-ball probability) and the chapters covered. **Practise my problems** runs them through the same verifier and mistake memory. A short summary goes to the student's Geniffy space; delete removes both.
- **For teachers & coordinators:** real accounts with class join codes, **Teacher dashboard** reading each member's separate memory space, **Same Answer, Different Thinking** (`/compare`), **Memory impact** (`/impact`), targeted **Assignments** (marked done only from verified memory evidence), consent-gated student interests, and a student-visible *"Who viewed my data"* log.
- **Safety & determinism:** a pure, deterministic engine diagnoses mistakes (M01–M06, P01–P03, J01–J03, G01–G03, S01–S02) with exact rational arithmetic and Bengali digits. Questions travel as HMAC-signed tokens without answers, and Gemini (optional) only rewords explanations, gives advisory readings and transcribes uploaded pages—it never scores, verifies, masters, or writes memory.

| | |
| --- | --- |
| ![Sign in](docs/screens/signin.jpg) | ![Teacher dashboard](docs/screens/teacher.jpg) |
| ![Study Studio theme switcher](docs/screens/study-theme.jpg) | ![Placement practice](docs/screens/placement-practice.jpg) |
| ![Onboarding](docs/screens/onboarding.jpg) | ![Memory inspector](docs/screens/memory.jpg) |
| ![Same Answer Different Thinking](docs/screens/compare.jpg) | ![Mobile home](docs/screens/mobile-home.jpg) |
| ![My material](docs/screens/material.jpg) | |

## How Geniffy is used

**[`lib/memory.ts`](lib/memory.ts) is the only module that talks to Geniffy.** It exposes four public functions (`space_for`, `recall`, `remember`, `forget`), and `remember()` has no operation that stores model output—generated explanations can never become student facts.

| Step | What happens | Code |
| --- | --- | --- |
| Save | Stores each attempt (`memories.add` with `externalId` for idempotency), misconception assessment per cycle, mastery event, student dispute, exam summary, onboarding profile/preferences, pasted JD, and one-time syllabus upload (`memories.addFile`) | [`remember()`](lib/memory.ts#L198) |
| Return | Every new session or teacher dashboard load identifies the student from the verified session cookie (never the request body) and replays their labelled event history | [`loadLearner()`](lib/services/learner.ts#L29) |
| Retrieve | Calls `briefing({ cue })` before each session and model call, `sources.list({ labels })` to rebuild state, `context(question)` in the Memory inspector, `memories.get(id)` for history, and `sources.text()` for word-for-word attempts | [`recall()`](lib/memory.ts#L128), [`startPractice()`](lib/services/learner.ts#L137), [`memoryInspector()`](lib/services/inspector.ts#L22) |
| Continue | Selects the next question where the highest-priority open mistake gives a different answer (`frequency × 0.5^(days/7)`), forces verification on guesses, and calls `memories.correct(id, text)` on mastery (retried asynchronously via the job queue if Geniffy is still learning) | [`reconcileCorrections()`](lib/services/learner.ts#L106), [`ingestSyllabus()`](lib/services/teacher.ts#L149) |

- **Spaces:** one isolated space per student (`student_<id>` via [`space_for()`](lib/memory.ts#L103)), one shared batch space (`batch_<id>`) for uploaded class notes only, and throwaway `probe_<random>` spaces for the Memory impact comparison.
- **Data:** synthetic test identities only—no real student data. Each student's memory is strictly separated, interests are hidden from teachers unless opted in via `consents`, and **Forget me** ([`forgetStudent()`](lib/services/inspector.ts#L103)) calls `forgetSpace()` (or `sources.delete()` for profile parts) followed by a fresh read to confirm erasure.

## Impact

Behavioral comparison between a stateless quiz/chat and ReThink (see [docs/evaluation.md](docs/evaluation.md) for automated test coverage and evaluation limits; no fabricated student-outcome claims):

| Before | With ReThink |
| --- | --- |
| "2/5, wrong. The answer is 5/6." | "2/5 is exactly what adding the denominators gives, and your reasoning says so." Saved as a confirmed misconception with the student's words and date |
| Next session starts from zero | `briefing()` + labelled history selects a targeted question with **Why this question?** quoting the dated evidence |
| A guess and real understanding get the same mark | Structured working and reasoning are verified in code; guesses trigger a verification question instead of counting toward mastery |
| Mistakes are never formally closed or revisited | Two verified answers with different operands mark it **Mastered**, correct the Geniffy memory, and reopen automatically if the mistake returns |
| Teachers only see class averages | Teachers see per-student open mistakes, class share, and tomorrow's recommended revision—with an audit trail shown to students |

## How it works

```mermaid
flowchart LR
  B["Browser (Next.js UI, no secrets)"] -->|"JSON over /api/* (httpOnly session, signed question tokens)"| R["Route handlers (app/api/**/route.ts)"]
  R -->|"Auth, role, rate limit, Zod, timeouts (lib/http.ts)"| S["Services (lib/services/*)"]
  S --> E["Pure deterministic engine (lib/engine/*)"]
  S --> M["Memory adapter (lib/memory.ts)"]
  S --> DB["PostgreSQL (lib/db/*, PGlite in local-test)"]
  S --> AI["Gemini (optional advisory wording, lib/ai/*)"]
  M --> G["Geniffy (isolated student spaces)"]
  W["Optional worker / cron (scripts/worker.ts)"] --> DB
  W --> M
```

- **Geniffy** stores the learning record (attempts, assessments, corrections, disputes, sessions, profile/preferences, syllabus).
- **PostgreSQL** (`lib/db/*`; in-process PGlite when `DATABASE_URL` is empty in `local-test`) stores accounts (scrypt hashes), hashed sessions, classes & join codes, assignments, consent flags, sliding-window rate limits, the audit log, and the durable background job queue.
- **Gemini** (`lib/ai/*`) is optional and strictly advisory: every response is Zod-validated with untrusted `<memory>` / `<student_input>` delimiters, and deterministic wording is used automatically when no key is set or a call fails.

More detail: [ARCHITECTURE.md](ARCHITECTURE.md) · [docs/deploy-railway.md](docs/deploy-railway.md) · [docs/troubleshooting.md](docs/troubleshooting.md).

## Project structure

```text
.
├── README.md                  # this file
├── *.md                       # evidence docs, listed under "Evidence"
├── .env.example               # every env var the app needs, no values
├── .gitignore                 # ignores .env*, node_modules, .next, test artifacts
├── Dockerfile                 # web service image for Railway
├── Dockerfile.worker          # optional background worker image
├── railway.json               # Railway web config (healthcheck: /api/health/ready)
├── railway.worker.json        # Railway worker config
├── app/
│   ├── api/                   # Next.js route handlers (auth, practice, memory, teacher, health, jobs)
│   └── ...                    # App Router pages (/, /study, /practice, /transfer, /challenge, /material, /placement, /memory, /insights, /progress, /settings, /onboarding, /teacher, /compare, /impact)
├── components/                # UI primitives, learn studio, practice, material, teacher, shared shell/nav
├── lib/
│   ├── memory.ts              # the only module that talks to Geniffy
│   ├── memory-local.ts        # dev-only local-test adapter (refused in production)
│   ├── engine/                # pure deterministic diagnosis, verification, mastery, concepts, spaced review
│   ├── services/              # learning loop, inspector, teacher, placement, home, jobs, seed
│   ├── db/                    # Postgres client, migrations, accounts, assignments, consents, job queue
│   ├── ai/                    # optional Gemini client (advisory only, Zod-validated)
│   └── i18n/                  # English & বাংলা copy and numeral formatting
├── scripts/                   # live-check.ts, migrate.ts, seed.ts, worker.ts
├── tests/                     # unit, integration (PGlite + pg wire + real Postgres), Playwright E2E
└── docs/
    ├── demo-script.md         # 3-minute walkthrough script
    ├── deploy-railway.md      # Railway deployment guide
    ├── evaluation.md          # test & recency evaluation notes
    ├── troubleshooting.md     # local setup troubleshooting
    └── screens/               # UI screenshots
```

## Run it locally

Requires Node `20.19+`, `22.13+`, or `24+` (see `.nvmrc`; `22.12` works with a harmless ESLint `EBADENGINE` warning).

```bash
git clone https://github.com/Avijit010325/ReThink.git
cd ReThink
npm install
cp .env.example .env.local
```

Fill in `.env.local` (never paste keys into code or commit `.env.local`):

- `GENIFFY_API_KEY` — required in live mode (server-only)
- `DATABASE_URL` — PostgreSQL URL (on Railway: `DATABASE_PUBLIC_URL` locally with `DATABASE_SSL=no-verify`, or `${{Postgres.DATABASE_URL}}` in Railway)
- `SESSION_SECRET` — 16+ random chars (`openssl rand -base64 32`)
- `TEACHER_DEMO_PASSWORD` — password for the synthetic demo teacher (Ms. Sen)
- `GEMINI_API_KEY` — optional (falls back to deterministic wording when omitted; also reads photos and scanned PDFs in My material)

```bash
npm run test:live     # real Geniffy round trip: save, learn, briefing, correct(), forget
npm run db:migrate    # applies schema migrations (prints schema version 4)
npm run seed          # optional: seeds synthetic class history & syllabus (idempotent)
npm run dev           # http://localhost:3000 (check /api/health)
```

**No keys yet? Try local test mode:**

```bash
npm run dev:local     # in-process PGlite + local-test memory adapter (password: teacher-demo)
```

Local test mode shows a permanent `"Local test mode"` banner and is refused on production deployments (Railway or Vercel).

**Quality checks:**

```bash
npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e
```

CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs install, typecheck, lint, tests (including real `postgres:17`), build, and Playwright E2E.

## Evidence

| Question | Answer | Headline |
| --- | --- | --- |
| Does it solve PS-03? | [PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md) | All 5 "must have" lines traced to code and tests |
| Does it work? | [TESTING.md](TESTING.md) | 121 unit and integration tests, 16 browser tests |
| Is it safe? | [SECURITY.md](SECURITY.md) · [API_DOCS.md](API_DOCS.md) | One wrapper checks sign-in, input and limits |
| Can everyone use it? | [ACCESSIBILITY.md](ACCESSIBILITY.md) | 0 axe violations on 17 screens |
| Is it efficient? | [EFFICIENCY.md](EFFICIENCY.md) | No AI call to mark an answer |
| Is it maintainable? | [CODE_QUALITY.md](CODE_QUALITY.md) · [ARCHITECTURE.md](ARCHITECTURE.md) | No file over 300 lines, no `any` |
| What does the AI do? | [AI.md](AI.md) | Advisory only |

**Assumptions:** students are synthetic test identities, a teacher shares a join code with their class, and an internet
connection is available.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS 4, Radix UI, Framer Motion, Lucide, custom SVG charts, Tesseract.js (on-device OCR) |
| Backend | Next.js route handlers (`standalone` Docker build), PostgreSQL via `pg` (in-process PGlite for local/tests), Zod, `unpdf` (PDF text), optional worker (`scripts/worker.ts`) |
| AI model | Gemini (`gemini-3.5-flash-lite` default, optional & advisory only, Zod-validated) |
| Memory | [Geniffy](https://geniffy.com) (`geniffy` TypeScript SDK `^0.8.0`) |

## Team

| Name | Role | GitHub |
| --- | --- | --- |
| Avijit | Creator & Developer | [@Avijit010325](https://github.com/Avijit010325) |

## Submission checklist

- [x] The demo shows save, return, retrieve and continue ([docs/demo-script.md](docs/demo-script.md), `tests/e2e/demo.spec.ts`)
- [x] Geniffy is used in the core flow, with links to the files above ([`lib/memory.ts`](lib/memory.ts))
- [ ] The 3-minute video and the slides (PDF) are linked
- [x] `.env.example` is included and no keys are committed
- [ ] The developer feedback form is submitted

---

<p align="center">Built at <a href="https://www.buildathon.studio1hq.com">Buildathon 2026</a> by Studio1 · Memory by <a href="https://geniffy.com">Geniffy</a></p>
