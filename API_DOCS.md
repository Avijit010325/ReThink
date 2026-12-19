# API

Every endpoint below uses the same wrapper, [lib/http.ts](lib/http.ts), for sign-in, rate limit, Zod input checks, a timeout and
errors. "Input" means a schema is checked; it is declared in the route file or in [lib/validation.ts](lib/validation.ts).

| Endpoint | Method | Who | Input | Rate limit |
|---|---|---|---|---|
| [/api/account](app/api/account/route.ts) | GET | signed in | — | 120 / min |
| [/api/account](app/api/account/route.ts) | POST | signed in | yes | 5 / min |
| [/api/assignments](app/api/assignments/route.ts) | POST | teacher | yes | 30 / min |
| [/api/attempts](app/api/attempts/route.ts) | POST | student | yes | 30 / min |
| [/api/auth/signup](app/api/auth/signup/route.ts) | POST | anyone | yes | 10 / min |
| [/api/challenge/order](app/api/challenge/order/route.ts) | POST | student | yes | 40 / min |
| [/api/challenge/spot](app/api/challenge/spot/route.ts) | POST | student | yes | 40 / min |
| [/api/classes](app/api/classes/route.ts) | GET | signed in | — | 120 / min |
| [/api/classes](app/api/classes/route.ts) | POST | signed in | yes | 30 / min |
| [/api/compare](app/api/compare/route.ts) | POST | teacher | yes | 40 / min |
| [/api/exam/summary](app/api/exam/summary/route.ts) | POST | student | yes | 10 / min |
| [/api/health](app/api/health/route.ts) | GET | anyone | — | 120 / min |
| [/api/home](app/api/home/route.ts) | GET | student | — | 120 / min |
| [/api/impact](app/api/impact/route.ts) | GET | teacher | yes | 120 / min |
| [/api/insights](app/api/insights/route.ts) | GET | student | — | 120 / min |
| [/api/jobs/run](app/api/jobs/run/route.ts) | POST | anyone | — | 30 / min |
| [/api/material/analyse](app/api/material/analyse/route.ts) | POST | student | yes | 120 / min |
| [/api/material/extract](app/api/material/extract/route.ts) | POST | student | — | 20 / hour |
| [/api/material/question](app/api/material/question/route.ts) | POST | student | yes | 60 / min |
| [/api/material/quiz/answer](app/api/material/quiz/answer/route.ts) | POST | student | yes | 120 / min |
| [/api/material/quiz](app/api/material/quiz/route.ts) | POST | student | yes | 60 / hour |
| [/api/material](app/api/material/route.ts) | GET | student | — | 120 / min |
| [/api/material](app/api/material/route.ts) | POST | student | yes | 30 / hour |
| [/api/material](app/api/material/route.ts) | DELETE | student | yes | 120 / min |
| [/api/memory/attempt](app/api/memory/attempt/route.ts) | GET | student | yes | 120 / min |
| [/api/memory/dispute](app/api/memory/dispute/route.ts) | POST | student | yes | 10 / min |
| [/api/memory/forget](app/api/memory/forget/route.ts) | POST | student | yes | 5 / min |
| [/api/memory/history](app/api/memory/history/route.ts) | GET | student | yes | 120 / min |
| [/api/memory](app/api/memory/route.ts) | GET | student | — | 120 / min |
| [/api/placement/jd](app/api/placement/jd/route.ts) | POST | student | yes | 5 / min |
| [/api/placement](app/api/placement/route.ts) | GET | student | — | 120 / min |
| [/api/practice](app/api/practice/route.ts) | POST | student | yes | 40 / min |
| [/api/privacy](app/api/privacy/route.ts) | GET | student | — | 120 / min |
| [/api/privacy](app/api/privacy/route.ts) | PUT | student | yes | 20 / min |
| [/api/profile](app/api/profile/route.ts) | GET | student | — | 120 / min |
| [/api/profile](app/api/profile/route.ts) | PUT | student | yes | 20 / min |
| [/api/profile](app/api/profile/route.ts) | DELETE | student | yes | 10 / min |
| [/api/progress](app/api/progress/route.ts) | GET | student | — | 120 / min |
| [/api/questions/answer](app/api/questions/answer/route.ts) | POST | student | yes | 40 / min |
| [/api/questions/next](app/api/questions/next/route.ts) | POST | student | yes | 60 / min |
| [/api/questions/retheme](app/api/questions/retheme/route.ts) | POST | student | yes | 120 / min |
| [/api/session](app/api/session/route.ts) | GET | anyone | — | 120 / min |
| [/api/session](app/api/session/route.ts) | POST | anyone | yes | 40 / min |
| [/api/session](app/api/session/route.ts) | DELETE | anyone | — | 120 / min |
| [/api/teacher](app/api/teacher/route.ts) | GET | teacher | yes | 120 / min |
| [/api/teacher/seed](app/api/teacher/seed/route.ts) | POST | teacher | — | 3 / min |
| [/api/teacher/syllabus](app/api/teacher/syllabus/route.ts) | POST | teacher | — | 5 / min |
| [/api/transfer](app/api/transfer/route.ts) | GET | student | yes | 120 / min |

Notes:

- [/api/health/ready](app/api/health/ready/route.ts) is the one route outside the wrapper: an open readiness probe for the host.
- `/api/jobs/run` also needs `Authorization: Bearer <CRON_SECRET>`.
- `/api/material/extract` takes a multipart file, checked for type and size in the service.

## Errors

JSON `{ "error": "…" }` with an `x-request-id` header.

| Status | Meaning |
|---|---|
| 400 | Invalid input, with `issues` |
| 401 / 403 | Not signed in / wrong role |
| 413 | Upload over 4 MB |
| 422 | The answer could not be read; nothing was saved |
| 429 | Too many requests, with `retry-after` |
| 502 / 503 | Geniffy or the database failed; memory is never simulated in its place |
| 504 | Took too long |
