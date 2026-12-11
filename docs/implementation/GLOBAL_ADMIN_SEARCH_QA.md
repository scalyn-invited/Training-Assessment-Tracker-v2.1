# Global Admin directory search — 10 December 2026

## Scope and decision

The initial source inspection found mixed conventions: Clients and client-workspace People were debounced; Global Admin People and retained Client account access required submission. The user approved 300 ms live/debounced search with immediate Enter on 10 December 2026. This change is limited to the three Global Admin directories.

## Changed files

- `apps/web/app/components/use-directory-search.ts`: shared draft/debounce handling, immediate submit/clear, cancellation and restoration on history navigation.
- `apps/web/app/platform/clients/page.tsx`: debounce applied queries rather than requests/history separately; preserve status/sort, reset pagination on query changes, add Search and Clear search, distinguish loading/failure from empty count feedback.
- `apps/web/app/platform/people/page.tsx`: live search, history restoration, Clear search, preserve applied search between tabs and show result feedback in both tabs.
- `apps/web/app/components/platform-accounts.tsx`: live search and independent `account_search`/`account_page` URL state; retain the disclosure hash on search/navigation; accessible result counts and error-safe results.
- `scripts/qa-platform-search.mjs`: disposable browser response fixtures and regression checks.
- `DESIGN.md`, `FEATURE_CHECKLIST.md` and this evidence file: approved convention and validation record.

## Validation

Server and web TypeScript checks passed. Browser verification uses `scripts/overview-browser-start.ts` on web/API/database ports 3124/3125/55444 with disposable PGlite/private storage, test authentication, mail disabled and live AI disabled. After isolated setup/login, all non-GET API calls are blocked. Directory responses are fictional; no real account, client or permission changes are made.

The browser script checks rapid input coalescing, ordinary typing, Enter, Clear search and focus return, applied-query page reset, actual pagination controls, preserved tab/status/other-directory searches, back/forward, navigation during debounce, refresh, delayed stale responses, zero-result counts, axe and overflow at 320/390/768px. Screenshots are local ignored QA artifacts under `.runtime/search-*-390.png`.

All three directory assertion groups passed and the browser script exited with code 0, including desktop axe and overflow at 320/390/768px. The 390px screenshots were inspected. Type checks, touched-code Prettier checks and `git diff --check` passed. QA exposed and fixed fast Back draft restoration and edits being cancelled when pagination finished rendering. Rapid-input fixtures dispatch within one browser task to avoid slow runner calls exceeding the debounce. One preliminary run hit a transient local authentication-context connection reset; the API health check and subsequent run recovered.

## Limitations

Browser checks use Chromium and synthetic response fixtures. They do not qualify PostgreSQL RLS/concurrency, physical devices, assistive-technology announcements, human UX review or owner acceptance. No backend permission, confirmation, session or audit logic changed. No push or deployment performed.

## Review follow-up — 11 December 2026

Updated the existing foundation, People UI, account UI, retained-account and mock retained-account browser suites to use the current Search/Clear search labels and empty-state copy. The retained-account failure fixture now changes the query before submitting, because unchanged-query submission intentionally does not refetch. The People suite explicitly clears its query before asserting the full directory after tab navigation. Audit/status and client-workspace Clear filters assertions are unchanged.

Server/web type checks (including test TypeScript), formatting checks for the formatted suites and diff checks passed. The existing People, retained-account and mock retained-account browser suites each passed with exit code 0. Each used a fresh disposable QA database, disabled mail/live AI and fictional accounts. The broader foundation and account/MFA journeys were not rerun for these selector/copy-only edits. No application code changed in this review follow-up.

PR #23 CI additionally identified the Clients suite's obsolete `N of M clients` count assertion. It now asserts `N matching clients (M total)` against the same API totals. The full existing Clients browser suite passed locally with exit code 0 using disposable fixtures, including management, failure/retry, access safeguards and responsive checks. This correction changes test expectations only; CI is rerun on the updated PR head.
