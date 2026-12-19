# Deploying ReThink on Railway

One Railway project, three services: the **ReThink app** (Next.js server: pages and the whole backend API, built
from the `Dockerfile`), **PostgreSQL**, and an optional **worker** (`Dockerfile.worker`) that drains the job queue.
Geniffy stays the learning-memory layer; Postgres holds accounts, sessions, classes, assignments, consent, rate
limits, the audit log and the job queue.

```
Browser ──HTTPS──▶ ReThink app (Railway, Docker) ──private network──▶ Postgres (Railway) ◀── worker (Railway)
                         │                                                                   │
                         └──HTTPS──▶ Geniffy (student memory spaces) ◀──────────────────────────┘
                         └──HTTPS──▶ Gemini (optional)
```

## With the dashboard (about 5 minutes)

1. Push this repository to GitHub.
2. railway.com → **New Project → Deploy from GitHub repo** → pick the repo. `railway.json` tells Railway to build the
   `Dockerfile` and to health-check `/api/health/ready`.
3. In the project: **+ New → Database → Add PostgreSQL**.
4. Open the app service → **Variables** and add:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (reference variable; uses the private network) |
   | `GENIFFY_API_KEY` | your Geniffy key |
   | `SESSION_SECRET` | 32+ random characters (`openssl rand -base64 32`) |
   | `TEACHER_DEMO_PASSWORD` | password for the synthetic demo teacher |
   | `DEMO_ACCOUNTS` | `on` for the hackathon demo, `off` for real use |
   | `GEMINI_API_KEY` | optional |

5. **Settings → Networking → Generate Domain**.
6. Open `https://<your-domain>/api/health`. Expect `"status": "ok"`, `database.ok: true`, `schemaVersion: 2`,
   `database.jobs` counts and `memory.ok: true`. Migrations ran by themselves on the first request.
7. Optional worker: **+ New → GitHub repo** (same repo) → **Settings → Build → Dockerfile path** `Dockerfile.worker`
   (or Config-as-code file `railway.worker.json`). Give it the same `DATABASE_URL`, `GENIFFY_API_KEY` and
   `SESSION_SECRET`. No domain needed. It applies Geniffy corrections that were still pending when a student mastered
   a mistake, and does hourly housekeeping.
   Prefer no extra service? Set `CRON_SECRET` on the app and add a Railway **Cron** service (schedule `*/10 * * * *`)
   that runs `curl -fsS -X POST -H "authorization: Bearer $CRON_SECRET" https://<your-domain>/api/jobs/run`.
8. Sign in with the **Demo** tab as the teacher and press **Seed synthetic class** (or keep `DEMO_ACCOUNTS=off` and
   use real sign-ups only).

## With the CLI

```bash
npm i -g @railway/cli
railway login
railway init                      # new project
railway add --database postgres   # Postgres service
railway up                        # build the Dockerfile and deploy this folder
railway variables --set 'DATABASE_URL=${{Postgres.DATABASE_URL}}' \
  --set GENIFFY_API_KEY=... --set SESSION_SECRET=$(openssl rand -base64 32) \
  --set TEACHER_DEMO_PASSWORD=... --set DEMO_ACCOUNTS=on
railway domain                    # public URL
```

## How the backend behaves in production

* **Migrations**: versioned SQL in `lib/db/migrations.ts`, applied on the first database call inside one transaction
  holding `pg_advisory_xact_lock`, so several replicas starting together apply each version once. `npm run db:migrate`
  does the same from a terminal (use `DATABASE_PUBLIC_URL` from outside Railway, with `DATABASE_SSL=no-verify`).
* **Sessions**: 256-bit random tokens in an `HttpOnly; SameSite=Lax; Secure` cookie; Postgres stores only the
  SHA-256. 7-day sliding expiry, sign out everywhere, all sessions revoked on password change.
* **Passwords**: scrypt (N=32768, r=8, p=1, 16-byte salt, parameters stored with the hash), constant-time compare,
  a dummy hash for unknown emails so timing doesn't reveal which accounts exist.
* **Rate limiting**: sliding-window counter in Postgres (`previous × (1 − elapsed/window) + current`), one atomic
  upsert per request, shared by every replica; an extra per-account limit on sign-in.
* **Authorisation**: the user always comes from the session, never the request. Teachers see only students who joined
  one of their classes; demo tools (seed, comparison) are limited to the demo teacher.
* **Failure**: no database → clear 503 and a failing readiness check; Geniffy down → `/api/health` degraded and
  explicit errors in the app, never simulated memory. Dropped Postgres connections are replaced; reads retry once,
  writes never retry.
* **Local development** needs no Postgres: with `MEMORY_MODE=local-test` and no `DATABASE_URL`, the same SQL runs
  on PGlite (Postgres compiled to WebAssembly) in process. That mode is refused when
  `RAILWAY_ENVIRONMENT_NAME=production`.
* **Job queue**: a `jobs` table with at-least-once delivery. Workers claim one ready row with
  `FOR UPDATE SKIP LOCKED` and a 60-second lease (a crashed worker's job is picked up again when the lease expires),
  retry failures with capped exponential backoff and full jitter (`random(0, min(3600, 5·2^attempt))` seconds, at most
  8 attempts), and use a partial unique index on `dedupe_key` so a student never has two pending reconcile jobs.
  `/api/health` reports ready, scheduled and failed counts.
* **Privacy controls**: interests reach a teacher only when the student switches on sharing (`consents` table,
  default off). Every teacher dashboard read writes an audit row listing the students covered; students see this
  under *Who viewed my data* (a GIN index on the audit detail keeps that lookup fast).
