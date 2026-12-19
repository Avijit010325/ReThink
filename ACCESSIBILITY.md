# Accessibility

Target: WCAG 2.2 AA. Automated checks find only part of the possible problems, so this is not a conformance claim.

## Checked automatically

[tests/e2e/accessibility.spec.ts](tests/e2e/accessibility.spec.ts) runs axe (WCAG 2.0 to 2.2, A and AA) on 17 screens: sign-in,
12 student screens and 4 teacher screens, with 4 repeated at phone width. Any violation fails CI. It currently finds none.

## Built in

- Skip link, one `<main>`, and labelled navigation ([app-shell.tsx](components/shared/app-shell.tsx)).
- Errors use `role="alert"`; loading and results use `role="status"`.
- Radix dialogs and tabs handle keyboard use and focus.
- Status is shown with words as well as colour.
- `prefers-reduced-motion` is respected ([globals.css](app/globals.css)).
- English and Bengali interface with Bengali numerals.

## Not checked

- No screen-reader test with real users, and no axe scan of the Bengali interface or of open dialogs.
- Some compact buttons are smaller than 44 px (the AA minimum is 24 px).
- `<html lang>` is set to English in the page the server sends.
