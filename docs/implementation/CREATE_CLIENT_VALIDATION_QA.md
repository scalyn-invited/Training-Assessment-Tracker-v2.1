# Create client validation guidance — 10 December 2026

## Findings and implementation

Inspected root/scoped instructions, checklist, DESIGN.md, the existing Clients dialog, Platform Appearance guidance, and `Platform.client`/`Platform.reason` before editing. Isolated browser inspection confirmed that Directory name and Creation reason had required/length attributes but no visible required indicators, help text, or `aria-describedby`.

The dialog now marks required fields and explains the marker. Creation reason shows “At least 8 characters” beneath the input, with the existing maximum and trimmed-minimum semantics. Required-marker and help styles compose the same styles used by Platform Appearance. The shared dialog also displays this guidance when editing a client; existing edit/suspension confirmation behavior is retained.

Create client uses field-specific submit validation with `aria-invalid`, help/error IDs in `aria-describedby`, and focus on the first invalid field. Recognized server validation codes attach specific messages to their fields; other server failures remain form alerts. Input names remain unchanged for assistive technology and automation. Inputs are not reset on failure; successful creation closes the dialog and a new opening starts empty. No server, authorization, audit or confirmation logic changed.

## Existing rules retained

| Field | Existing server rule | UI behavior |
| --- | --- | --- |
| Directory name | Nonblank after trim; raw length at most 160 | Required, rejects spaces-only and over-limit values, retains native maxlength |
| Creation reason | Trimmed length at least 8; raw length at most 2000 | Required, explains minimum/maximum and whitespace handling, field-specific messages, retains native min/maxlength |

No additional restrictions or business rules were introduced. Raw values still go to the existing service, which performs its existing normalization.

## Validation

- Browser baseline inspected in a disposable local QA environment on ports 3124/3125/55444, with private test storage and email/live AI disabled.
- `node scripts/qa-create-client-guidance.mjs`: passed and exited 0. Checks empty, short, whitespace-only, padded-short, trimmed-valid, maximum and over-limit inputs; required/help/error associations; keyboard submit/focus/Escape; field errors for 422 responses; draft retention on 422/503; success reset; desktop/mobile axe and horizontal overflow. All browser saves are intercepted and the client count is unchanged.
- First browser run exposed required-marker text affecting exact label lookup; explicit accessible names matching Platform Appearance were added and the full check rerun successfully.
- Screenshots at 1440px and 390px in `output/playwright/create-client-guidance/` visually inspected: help/errors stay with their fields and the dialog remains usable.
- Server/web typechecks passed. Browser production code also compiled through the isolated Next dev snapshot.
- Added server boundary coverage to `tests/platform.test.ts`, including failed creations adding no rows, acceptance at both maxima, and trimmed minimum values. The first run timed out during test database setup, before assertions. Separate retry with `npx --no-install vitest run tests/platform.test.ts --hookTimeout=180000 --testTimeout=60000` passed all 12 tests in 18.98 seconds.

## Changed files and limits

- `apps/web/app/platform/clients/page.tsx`: guidance, field validation and error associations.
- `apps/web/app/platform/clients/clients.module.css`: reused guidance styles and field errors.
- `tests/platform.test.ts`: existing server boundary qualification.
- `scripts/qa-create-client-guidance.mjs`: repeatable isolated browser check.
- `DESIGN.md`, `FEATURE_CHECKLIST.md` and this evidence record.

No real client records, permissions, invitations, deployment or paid services changed. Server-test records exist only in disposable PGlite and are removed with test-database cleanup. PostgreSQL concurrency qualification and human acceptance are not implied. No commit or push requested.
