# AI use

Gemini is optional and advisory. **It never decides whether an answer is right, never marks mastery and never writes a
student fact to memory.** Every call goes through [lib/ai/gemini.ts](lib/ai/gemini.ts). Default model:
`gemini-3.5-flash-lite`, changed with `GEMINI_MODEL`.

| Job | Output check | If it fails or there is no key |
|---|---|---|
| Reword feedback ([explanation.ts](lib/ai/explanation.ts)) | Zod schema | Fixed wording |
| Advisory reading of reasoning ([reasoning.ts](lib/ai/reasoning.ts)) | Zod schema; never changes the result | Skipped |
| Transcribe a photo or scan ([material.ts](lib/services/material.ts)) | Zod schema, then the student checks and edits it | Read on the device, or type it |
| Questions from uploaded material ([material.ts](lib/services/material.ts)) | Zod schema, then kept only if the answer appears word for word in the text ([quiz.ts](lib/engine/quiz.ts)) | Printed and fill-the-gap questions made by rules |

Student text and memory are sent inside delimiters as untrusted data, with length limits. Tests mock Gemini's replies,
including invented answers, which are rejected ([quiz.test.ts](tests/unit/quiz.test.ts),
[material.test.ts](tests/integration/material.test.ts)).
