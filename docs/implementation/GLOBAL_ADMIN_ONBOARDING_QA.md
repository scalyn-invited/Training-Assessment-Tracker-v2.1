# Global Admin onboarding navigation — 9 December 2026

Branch: `fix/global-admin-qa`, based on fetched `origin/dev` `f2f80221b4af5b459ac915aea14cb63d2581ed24`. Prior tracked work remains in the named pre-branch stash; existing untracked worktrees were not changed.

## Reproduction and change

Before editing, headless Chrome against the isolated QA server reproduced People & access → Add account → `/accounts`, `data-application-shell="learning"`, and Back to workspace → `/dashboard`.

People now opens `/platform/people/add-account`. Both that route and `/accounts` render the extracted `AccountManagement` component. Platform onboarding retains Platform chrome, People navigation selection, and Back to People & access. The originating applied directory `view`, `search`, and `page` travel in the URL and survive reload and browser Back/Forward. Shared parsing preserves the existing valid-value bounds; only these three parameters are accepted, and the return path is fixed locally. Direct entry returns to the default People directory.

The Platform route requires current Global Admin context before fetching or rendering the form. `/accounts` retains its Learning layout, dashboard return, selected-client handling and existing service authorization. Account create/invitation/recovery/cancellation handlers, request payloads, password verification, explicit review, audit logging and backend client isolation are unchanged. No API or database changes.

## Validation

- `npm run typecheck`: server and web passed.
- `npx --no-install vitest run tests/accounts.test.ts tests/platform-client-accounts.test.ts`: 13 tests passed. Initial sandbox run could not connect to disposable localhost database port 55439; the permitted rerun passed. Tests use isolated in-memory fixtures, including password, cross-client and role protections.
- `node scripts/qa-onboarding-navigation.mjs`: both Platform and client browser assertion groups passed, exit 0. The first client check needed an explicit navigation wait; the corrected rerun passed without further product changes.
- Browser coverage: both directory tabs with search/page two, explicit return, reload, browser history, active People navigation, bounded/default return parameters, original `/accounts` for Global Admin, Client People → `/accounts`, selected-client-only choices, required current-password field, new-account and invitation review without final submission, dashboard return, and non-Global-Admin denial.
- At 1440×1000 and 390×844, both routes passed horizontal-overflow checks and axe WCAG A/AA checks. Blank-form screenshots are in `output/playwright/global-admin-onboarding/`; Platform mobile and client desktop captures were visually inspected.
- The browser blocks every non-GET `/api/accounts/**` request and asserts none occurred. No real accounts or invitations were created/sent by the browser checks. Existing domain tests exercise synthetic account records only; no delivery is configured.
- Isolated web snapshot production build: `NEXT_DIST_DIR=.next-onboarding-build node node_modules/next/dist/bin/next build apps/.qa-web-TxgdCQ` passed, including TypeScript and the new route. Generated configuration remains inside the disposable snapshot.
- `git diff --check`: passed.

## Reproduction environment

Start `scripts/overview-browser-start.ts` with `OVERVIEW_QA_WEB_PORT=3124`, `OVERVIEW_QA_API_PORT=3125`, `OVERVIEW_QA_DB_PORT=55444`. It excludes the operator environment, creates an isolated web snapshot, disposable in-memory PGlite and dedicated private storage, and disables SMTP, account email and live AI. Then run `node scripts/qa-onboarding-navigation.mjs`; it initializes fictional fixtures when the QA database is empty. Do not point this check at an operator or deployed runtime.

## Changed files

- `apps/web/app/accounts/page.tsx`: thin wrapper preserving the original entry.
- `apps/web/app/components/account-management.tsx`: shared existing form with Platform-only guard and return link.
- `apps/web/app/components/people-directory-navigation.ts`: bounded directory query parsing/serialization.
- `apps/web/app/platform/people/add-account/page.tsx`: Platform entry and fixed local return destination.
- `apps/web/app/platform/people/page.tsx`: Add account target and originating directory state.
- `apps/web/app/components/app-shell-root.tsx`: People active state for descendant routes.
- `tests/people-ui-browser/people.spec.ts`: updated expected Add account destination.
- `scripts/qa-onboarding-navigation.mjs`: repeatable non-mutating browser regression.
- This evidence file and `FEATURE_CHECKLIST.md`.

## Limits

No real invitation delivery, successful browser account mutation, production deployment, PostgreSQL RLS/concurrency qualification, or human acceptance is claimed. Service mutation safeguards are covered by the existing isolated domain tests. This fix covers the reported People & access Add account entry; unrelated account-management links retain their existing destinations. The user subsequently authorized a local commit. No push was requested or performed.
