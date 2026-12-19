# Efficiency

## AI calls

| Action | Gemini calls |
|---|---|
| Upload a digital PDF | 0: its own text layer is read |
| Upload a photo or scan | 1, or 0 with on-device reading |
| Questions from saved material | 1 the first time; kept ones are stored with the material and reused |
| Practice feedback | Optional short rewording with a 12 s limit; fixed wording is used if it fails |
| Deciding correctness or mastery | 0, always plain code |

## Memory and database

- A student's state is rebuilt from one labelled event list, so there is no second copy to keep in step.
- Teacher views read at most 3 student spaces at once and report the ones that failed.
- Retries reuse the same `externalId`, so a repeated request never writes twice.
- Corrections that must wait for Geniffy run in a Postgres job queue with backoff.

## Page weight

JavaScript loaded per page in the production build, compressed: sign-in 244 KB, home 368 KB, practice 367 KB,
My material 360 KB. The Tesseract OCR engine is loaded only when a student asks to read a photo on their device. Charts are
hand-written SVG, with no chart library.

## Known limits

- State is replayed on every request, so cost grows with a student's history.
- Uploads are limited to 4 MB because serverless hosts refuse larger requests.
