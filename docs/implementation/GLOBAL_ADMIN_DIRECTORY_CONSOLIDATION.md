# Global Admin directory consolidation — 10 December 2026

## Inventory before consolidation

Read root/scoped instructions and DESIGN.md, inspected both route implementations and their shared domain services, then inspected both interfaces in isolated Chrome before editing. Overview Review access pointed to `/platform/admins`. The legacy page exposed 20 appointment buttons in the first eligible-account page; People → Global admins had no appointment entry point. Both APIs reported one current/active Global Admin in the synthetic fixture.

| Capability | Legacy `/platform/admins` | Canonical People & access |
| --- | --- | --- |
| Current grants, including inactive holders | Current administrators table; active/inactive status | Global admins tab; Global Admin / Inactive Global Admin labels |
| Active count and last-active protection | Count, explanation and disabled last-admin action | Active count in appointment guidance; explanation and no revocation form for the last active admin |
| Existing-account appointment | Searchable eligible-account table with direct appointment buttons | Discoverable Appoint Global Admin action selects All accounts and focuses search; guidance points to Manage access → Global Admin access |
| Search and pagination | Separate 20-row administrators and account lists; account name/email search | Existing 20-row tab directories and name/email search; tab, applied search and page in URL |
| Confirmation | Named action dialog, reason of 8–2000 characters, explicit confirm button | Named account dialog, same reason bounds and explicit confirm button, plus existing required confirmation checkbox |
| Current account/version eligibility | `expectedVersion`, stale refusal/reload; unavailable accounts excluded | Same service/version check; stale accounts are ineligible; stale refusal/reload retained |
| Pending action | Confirm/Cancel disabled and Escape blocked | Confirm/Close disabled, Escape blocked and shared pending-work guard registered |
| Session invalidation and audit | Existing appoint/revoke services | Exact same endpoints and payloads, CSRF, invalidation and audit services |
| Workspace/client/audit navigation | Extra inline links | Existing shared workspace menu and Clients/Audit sidebar entries |
| Error, retry, empty and responsive states | Legacy directory states | Existing People states and desktop table/mobile entries retained |

The People all-accounts directory can also show accounts with stale imported permissions; its Global Admin form explicitly refuses appointment until eligible. This does not relax the service checks. No backend, migration or permission rule changed. The legacy directory API remains available for compatibility; only the duplicate UI was removed.

## Implementation

`/platform/people?view=admins` is the canonical URL. `/platform/admins` is a server redirect to it. Overview's summary and Review access links, plus Personal settings → Global admins, share the canonical constant. The Personal settings dialog closes when that link navigates.

People reads its tab/search/page from Next's reactive search parameters, including same-path query navigation, direct visits, reload, and browser history. The existing URL serializer and tab defaults remain. This also preserves the earlier onboarding return-state behavior. The People sidebar entry remains active for the directory and its child routes.

Appointment guidance reuses the existing account search and Manage access form; no second appointment flow or implicit grant was introduced. Pending Global Admin mutations retain the legacy close/Escape protection in the shared dialog. Existing last-active protection, required reason/checkbox, stale-version handling, session invalidation and audit logging stay authoritative.

## Validation

- Server/web `npm run typecheck`: passed.
- Isolated production Next build: passed, including TypeScript and all 32 static pages. Build-generated configuration stayed in the disposable snapshot.
- `npx --no-install vitest run tests/platform.test.ts tests/platform-client-accounts.test.ts`: 16 tests passed in isolated in-memory PGlite. Covers authorization, last-active protection, stale versions, directory scope and audit behavior.
- Browser reproduction and verification use `scripts/overview-browser-start.ts` with dedicated ports 3124/3125/55444. Operator environment is excluded; database, storage and web snapshot are disposable; email and live AI are disabled.
- Repeatable focused check: `node scripts/qa-global-admin-directory.mjs`. It refuses permission mutation unless the authenticated fixture is in the test environment. All mutations target the fictional seeded member only.
- Focused browser check passed and exited successfully: legacy redirect; overview/settings links; same-route tab selection; reload/history/pagination; active sidebar; discoverable appointment and keyboard focus; desktop/mobile axe and overflow; reason/confirmation/version checks; pending close/Escape protection; last-admin denial; synthetic appointment/revocation; session invalidation; audit reasons; non-admin denial. The first run used an incorrect summary-link accessible name; the selector was corrected to the existing `Review Global Admin access` label and the complete check rerun.
- Desktop (1440px) and mobile (390px) screenshots visually inspected in `output/playwright/global-admin-directory/`; shared layout, selected navigation and appointment action remain usable.
- Existing overview, account UI, stale-admin-version and foundation test selectors were updated to the canonical directory and its existing required checkbox, preserving their assertions rather than retaining the removed UI.
- Additional existing stale-admin-version regression attempted with an isolated temporary Playwright configuration: blocked before test execution by API readiness (`ECONNREFUSED` on port 3111, 180-second web-server timeout). It is not claimed as passed. Other full browser suites were not rerun; focused browser and domain checks above provide this feature's executed coverage.
- Changed source/test formatting checked with Prettier; the focused script was formatted and rechecked successfully. `git diff --check` passed.

## Review follow-up: unchanged-URL search reset

The review identified that Clear filters left an unsubmitted search draft visible when the destination URL was unchanged. The new browser regression reproduced the failure before the fix (`all: Clear filters resets the draft`, actual `Unsubmitted search draft`). Directory actions now set the local search draft immediately; the existing reactive URL effect still handles history and external navigation. The full focused browser check passed after the fix, including Clear filters and current-tab reselection on both All accounts and Global admins, plus unchanged navigation/access safeguards. Only fictional isolated test fixtures were used.

Follow-up validation: server/web typechecks and `git diff --check` passed; the updated focused script was formatted with Prettier. The browser script reported all assertions passed and returned exit code 0 after slow Windows browser teardown; the isolated QA server was stopped.

## PR #23 follow-up: live-search regression — 11 December 2026

The approved live-search interaction supersedes the unchanged-URL draft/tab reset expectations above. The focused script now targets Clear search, verifies typing applies without submission, checks that reselecting or switching directory tabs preserves the applied query, and verifies clearing both applied queries and pending drafts, including focus return. It no longer assumes tab reselection discards a search. Cold development-route navigation is allowed 60 seconds; assertion timeouts remain unchanged.

The complete script passed all assertions and exited with code 0 against fresh disposable fixtures, including the later last-active-admin denial, reason/confirmation/version checks, pending-close protection, appointment/revocation, session invalidation, audit records and non-admin denial. Formatting, JavaScript syntax and diff checks passed; the isolated QA server was stopped. No application code or real permissions changed.

## Changed files

- `apps/web/app/platform/admins/page.tsx`: compatibility redirect.
- `apps/web/app/platform/page.tsx`, `components/application-shell.tsx`, `components/people-directory-navigation.ts`: canonical link constant and references.
- `apps/web/app/platform/people/page.tsx` and `people.module.css`: reactive URL state, appointment discovery and pending-dialog protection.
- `apps/web/app/components/app-shell-root.tsx`: canonical sidebar matching.
- `scripts/qa-global-admin-directory.mjs` and four affected browser regression files.
- `DESIGN.md`, `FEATURE_CHECKLIST.md` and this inventory/evidence record.

## Limits

No real permissions, real accounts, live invitations, paid AI, deployment, or human acceptance were changed or claimed. PostgreSQL concurrency qualification is not implied by local PGlite checks. No commit or push was requested for this change.
