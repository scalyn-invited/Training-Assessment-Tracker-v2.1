# Audit log empty states — 10 December 2026

## Baseline and implementation

Read root/scoped project instructions, checklist and DESIGN.md, then inspected the current Audit log implementation and audited action types. Applied UX Engine audit/state guidance. Browser reproduction with an empty unfiltered response showed “No administrative events match these filters” and “0 matching events”.

The page now distinguishes applied filters (action, query, actor, target and date bounds) from unfiltered results. Unapplied draft text does not affect the result message. Unfiltered zero totals show “No administrative activity recorded yet” and a brief explanation of the administrative activity recorded here. Filtered zero totals show “No events match your filters” and an inline shared Clear filters action. Clearing resets the applied/draft filters and page, closes advanced filters, retains unrelated URL parameters/hash, and focuses the search input.

An empty out-of-range page with a nonzero total says “No events on this page” and offers Return to first page instead of incorrectly claiming the log has no history. Result announcements distinguish administrative versus matching events and use singular/plural correctly. Existing loading and error branches, filter retention, cancellation of superseded requests and retry remain intact. No backend, authorization, audit write or event projection rules changed.

## Verification

The focused browser check passed and exited 0 with zero mutations. Server/web `npm run typecheck`, changed-file Prettier checks and `git diff --check` passed. Desktop and mobile empty-state screenshots were visually inspected.

`scripts/qa-audit-empty-states.mjs` uses the disposable QA app on ports 3124/3125/55444 and response-only audit fixtures. Post-login mutations are blocked. Coverage includes:

- Unfiltered empty, all six filter types individually, and draft text not yet applied.
- Keyboard Clear filters, search focus, URL state and retained unrelated query/hash.
- Populated results and consistent singular counts.
- Delayed loading with no empty message, table or stale count.
- Failed request with no empty result/count, all filter values retained, and Retry audit issuing exactly the same filters and recovering to populated data.
- Out-of-range page recovery without a false never-used-log message.
- Empty-state desktop/mobile screenshots, axe accessibility and horizontal overflow checks.

Existing audit and foundation browser expectations were updated for the new wording, scoped Clear filters action and singular count. They are not represented as rerun in full; the focused state checks execute this change's scenarios. Screenshots: `output/playwright/audit-empty/`.

## Changed files and limits

- `apps/web/app/platform/audit/page.tsx`: empty-state selection, clear action and count wording.
- `apps/web/app/platform/audit/audit.module.css`: token-based empty-state spacing.
- `tests/audit-ui-browser/audit.spec.ts` and `tests/browser/foundation.spec.ts`: updated UI expectations.
- `scripts/qa-audit-empty-states.mjs`, DESIGN.md, FEATURE_CHECKLIST.md and this evidence record.

Only local synthetic responses were used; no real audit events or permissions changed. No live services, production readiness, physical-device testing or human acceptance claimed. No commit or push requested.
