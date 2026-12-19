# Security

| Concern | What the code does | Where |
|---|---|---|
| Identity | The user comes only from the session cookie, never from a request body | [lib/auth.ts](lib/auth.ts) |
| Sessions | Random token in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` over HTTPS), 7 days; only its SHA-256 is stored | [lib/db/accounts.ts](lib/db/accounts.ts) |
| Passwords | scrypt (N=32768, r=8, p=1), per-password salt, constant-time compare | [lib/db/accounts.ts](lib/db/accounts.ts) |
| Authorisation | Each route declares who may call it; services check class and material ownership | [lib/http.ts](lib/http.ts) |
| Input | JSON and query input is parsed with Zod in one wrapper, `route()`; uploads are checked for type and size | [lib/http.ts](lib/http.ts), [lib/services/material.ts](lib/services/material.ts) |
| Question tampering | Questions travel as HMAC-signed tokens that contain no answer | [lib/question-token.ts](lib/question-token.ts) |
| Abuse | Sliding-window rate limits in Postgres, shared by every instance, on all wrapped routes | [lib/db/accounts.ts](lib/db/accounts.ts) |
| Errors | Unexpected errors return a generic message and a request id; details go to the server log | [lib/http.ts](lib/http.ts) |
| Browser | CSP, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy | [next.config.ts](next.config.ts) |
| Secrets | Read on the server only; `server-only` makes a client import fail the build | [lib/env.ts](lib/env.ts) |
| AI input | Student text and memory are passed as delimited, untrusted data; replies must match a Zod schema | [lib/ai/gemini.ts](lib/ai/gemini.ts) |
| Audit | Account, class and data-access events are recorded; students see who viewed their data | [lib/db/accounts.ts](lib/db/accounts.ts) |

CI runs `npm audit --audit-level=high`.

## Privacy

Each student has a separate Geniffy space. Interests reach a teacher only after the student opts in. **Forget me** deletes the
space and reads it again to confirm. Uploaded files are not stored, only the text the student confirms.

## Known limits

- The CSP allows inline scripts and styles, which the framework's inline bootstrap needs without per-request nonces.
- Email addresses are not verified and there is no password reset, so use it with test accounts only.
- Anyone can create a teacher account; a teacher sees only students who join their class with its code.
