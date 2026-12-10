# Platform Accounts summary destination — 10 December 2026

The Accounts summary on `/platform` now links to `/platform/people?view=all`, explicitly selecting All accounts without retaining a prior Global admins tab or applied search/page. The existing accessible name remains `Accounts — active accounts with active sign-in identities`. The client-specific section at `/platform/clients#client-account-access` remains unchanged.

## Count semantics

Inspected `Platform.clientAccounts` in `packages/domain/src/platform.ts`: the overview requests `/platform/client-accounts` with the default all view, empty search and first page. The destination requests the same endpoint with `view=all` and the same empty search. Both totals count users, not identities or memberships, in the actor's environment where the account is active and has at least one active identity. Synthetic accounts are excluded in production. Neither total requires a current client membership or a fresh imported permission snapshot; freshness remains a separate eligibility check for access mutations. The total is independent of the 20-row pagination limit. No business rules, APIs or authorization changed.

## Verification

- Reproduced the old destination in disposable browser QA before editing: the link was `/platform/clients#client-account-access`, and the new destination assertion failed as expected. The preceding attempt timed out loading login during local startup; retry reached the card.
- Server/web `npm run typecheck`: passed.
- Focused browser assertions passed for destination, selected tab after Global admins, Enter activation, refresh, matching counts and the retained client-access section. A first post-fix run exceeded Playwright's default five-second assertion wait while Overview still showed loading; bounded 20-second assertions passed on rerun. Formatting and `git diff --check` passed.
- Focused repeatable browser check: `scripts/qa-platform-accounts-card.mjs`, using `scripts/overview-browser-start.ts` on ports 3124/3125/55444 with a disposable database, storage and source snapshot. It compares the overview count, explicit all-view total and directory count; checks the accessible name; selects Global admins before returning to Overview and activating Accounts with Enter; checks All accounts selection and refresh; and visits the retained client-account section. No permission mutations, real accounts, emails or external services are used.

## Changed files and limits

- `apps/web/app/platform/page.tsx`: one-line destination change.
- `scripts/qa-platform-accounts-card.mjs`: targeted browser regression.
- This evidence record and `FEATURE_CHECKLIST.md`.

No deployment, push or commit requested for this change. Local fixture verification does not imply PostgreSQL concurrency qualification or human acceptance.
