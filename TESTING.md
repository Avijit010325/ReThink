# Testing

| Command | What runs | Last result |
|---|---|---|
| `npm run typecheck` | TypeScript strict, no unused code | pass |
| `npm run lint` | ESLint, zero warnings allowed | pass |
| `npm test` | Unit and integration tests (Vitest) | 121 passed, 3 skipped (need a real Postgres; CI provides one) |
| `npm run build` | Production build | pass |
| `npm run test:e2e` | Playwright against the production build | 17 passed |
| `npm audit --audit-level=high` | Dependency audit | 0 vulnerabilities |

Results are from 19 December 2026. [CI](.github/workflows/ci.yml) runs all of them on each push to `main`.

## What is covered

- **Unit** ([tests/unit](tests/unit)): fraction arithmetic, diagnosis, mastery rules, question generation, spaced review,
  problem and question detection in uploaded text.
- **Integration** ([tests/integration](tests/integration)): the learning loop, memory separation, retries, forget me, teacher
  partial failure, accounts, classes, rate limits, job queue, uploads, Gemini replies (mocked).
- **End to end** ([tests/e2e](tests/e2e)): the PS-03 demo, teacher views, Bengali, accounts, assignments, uploads, transfer
  test, placement, header layout, and an axe accessibility scan.

## What is not covered

- Real Geniffy: run `npm run test:live` with a key. Automated tests use the in-process adapter.
- Real Gemini: replies are mocked, so transcription quality is not measured.
- Docker images are not built in CI.
- Learning outcomes: see [docs/evaluation.md](docs/evaluation.md).
