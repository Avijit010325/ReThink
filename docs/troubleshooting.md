# Troubleshooting local setup

| Symptom | Cause | Fix |
|---|---|---|
| `npm warn EBADENGINE ... eslint-visitor-keys ... current: v22.12.0` | Node 22.12 is just below what ESLint 9 asks for | Use Node 22.13+ (or 24): `nvm install 22 && nvm use` (the repo has `.nvmrc`). Only a warning; nothing breaks. |
| `npm warn deprecated eslint@9.39.5` | Upstream notice | Harmless; no action needed. |
| `npm error Exit handler never called!` | A bug in npm itself, usually when it runs inside a restricted sandbox | Run `npm install` again in a normal terminal. Delete `node_modules` first if it was half-installed. |
| `Node.js worker processes could not connect to Turbopack` / `connect EPERM 127.0.0.1:<port>` and every page returns 500 | The environment blocks local TCP connections, which Turbopack's CSS workers need | Run outside the sandbox, **or** use webpack: `npm run clean && npm run dev:local:webpack` (or `dev:webpack`). |
| The same EPERM errors come back after restarting | Turbopack's cache in `.next/` still holds the failed results | `npm run clean`, then start again. |
| `Route / is rendering with server caches disabled` | Dev-only notice after a hard reload | Harmless. |
| `memory.local_test_mode` warning | You ran `npm run dev:local` (no Geniffy) | Expected. Use `npm run dev` with `GENIFFY_API_KEY` for real memory. |
| `Could not find DevToolsActivePort` (browser automation) | Chrome remote debugging is off | Enable it at `chrome://inspect/#remote-debugging`. Not needed to use the app. |
| My material: "AI reading isn't set up" for a photo | No `GEMINI_API_KEY` on the server | Add the key, or press **Read on this device** (Tesseract in the browser; downloads its language files from a CDN the first time), or type the text. Digital PDFs never need AI. |
| Demo teacher sign-in returns 503 | `TEACHER_DEMO_PASSWORD` isn't set (live mode) | Set it in `.env.local` or Railway Variables. In local test mode the password defaults to `teacher-demo` and the Demo tab says so. |

## Expected 4xx responses (not bugs)

These are the server correctly refusing bad requests. The UI shows a clear message for each.

| Response | When |
|---|---|
| `POST /api/session 401` | Wrong email or password, or signing in to a deleted account |
| `POST /api/auth/signup 400` | Weak password or invalid email (the form now checks these before sending) |
| `POST /api/classes 404` | A class code that doesn't exist |
| `POST /api/account 400` | A new password that doesn't meet the rules |
| `POST /api/compare 403` | A non-demo teacher opening the demo comparison |
| `POST /api/attempts 422`, `POST /api/questions/answer 422` | An unreadable answer such as `abc`: nothing is saved and the same question stays open |
| `429` | Rate limit; wait a moment |
