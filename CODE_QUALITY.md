# Code quality

## Where things live

| Folder | Responsibility | Start at |
|---|---|---|
| `app/api` | Thin routes: declare access, schema and limit, then call a service | [app/api/attempts/route.ts](app/api/attempts/route.ts) |
| `lib/services` | Use cases | [lib/services/learner.ts](lib/services/learner.ts) |
| `lib/engine` | Pure, deterministic rules with no I/O | [lib/engine/mastery.ts](lib/engine/mastery.ts) |
| `lib/memory.ts` | The only module that talks to Geniffy | [lib/memory.ts](lib/memory.ts) |
| `lib/db` | Postgres client, migrations, accounts, jobs | [lib/db/client.ts](lib/db/client.ts) |
| `lib/ai` | The only module that talks to Gemini | [lib/ai/gemini.ts](lib/ai/gemini.ts) |
| `components`, `app/**/page.tsx` | Interface | [components/shared/app-shell.tsx](components/shared/app-shell.tsx) |

## Enforced rules

| Rule | Enforced by |
|---|---|
| Strict types, no unused locals or parameters | `npm run typecheck` ([tsconfig.json](tsconfig.json)) |
| No `any`, no file over 300 lines, no stray `console.log`, zero warnings | `npm run lint` ([eslint.config.mjs](eslint.config.mjs)) |
| Server code never reaches the browser | `server-only` imports, checked by `npm run build` |

## Measured

161 source files, median 58 lines, longest 297. Zero `any`. Three lint suppressions, each with its reason beside it.

Known debt: 34 functions are over 60 lines. Most are page components whose length is markup; six are in `lib`, the longest
being the mastery replay (98 lines).
