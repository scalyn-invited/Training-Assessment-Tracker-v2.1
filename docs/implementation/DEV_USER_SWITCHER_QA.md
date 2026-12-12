# Development-only user switching

Branch: `feat/user-switcher-dev`.

## PR #24 P2: inactive-team coordinator roles — 12 December 2026

Both the role filter and returned membership roles now require team-scoped assignments to reference an active team of kind `team` in the same organisation and environment, matching session coordinator authority. Client-wide and platform assignments remain unaffected. No permission grants or session rules changed.

The new isolated regression reproduced three failures before the fix: Coordinator results with and without a client filter, and an incorrect displayed Coordinator role while session `canCoordinate` was false. After the fix it passes, retains the account in unfiltered results without that role, preserves client-wide Coordinator assignments and restores team roles when the team is reactivated. Focused switcher/auth/mock/API-contract suites: 25 tests passed. Server/web typechecks and diff checks passed. CI will verify the updated PR head; no live data, migration, deployment or owner acceptance changes.

## Client filter follow-up — 11 December 2026

Added Client alongside search and Role, defaulting to All clients. Options list active, unsuspended test clients independently of the current results. Filters combine before pagination; choosing a client resets the page and Reset filters clears all three controls. Client-role combinations match within the chosen client, not a different membership. Selecting a filter does not select a workspace or change identity.

Verification: 23 authentication/switcher/mock tests passed, including multi-client role isolation, ended memberships, unavailable clients and client choices. Expanded browser assertions passed (45.5 seconds) for client selection, client+role+search results, empty results, reset/page behavior, malformed client rejection and existing switching/recovery flows. Axe, overflow and 44px controls checked at 320/390/768/1440px; desktop/mobile screenshots inspected. Server/web typechecks, focused formatting and diff checks passed. No owner app restart, migration, production build, commit or push for this follow-up. Restart `npm run dev` to load the API update.

## Table and role filter follow-up — 11 December 2026

Replaced the account list with a four-column semantic table (User, Platform role, Client roles, Action) and widened the dialog to 1040px. At 700px and below, table rows stack with cell labels. Added All roles / Global Admin / Client Admin / Coordinator / Learner filtering alongside name/email search. Filtering runs server-side before pagination; search and filter changes reset the page and stale responses are ignored. Current platform assignments and active memberships in available clients determine matches; expired assignments and suspended clients do not match.

Validation: 22 authentication/switcher/mock tests passed, including all role options, combined search, filtering before pagination, expired assignments and suspended-client exclusion. The expanded real-API browser scenario passed assertions in 50.4 seconds: table semantics, filter counts, page reset, combined empty results, invalid-role rejection, switching/recovery regressions and axe/overflow/44px controls at 320, 390, 768 and 1440px. Desktop/mobile screenshots inspected. Server/web typechecks, focused formatting and diff checks passed. No new migration or production build was required for this follow-up; the earlier build result below belongs to the initial implementation.

The owner enabled the switcher locally after the initial implementation. This follow-up leaves that setting and the owner's running app unchanged. Restart `npm run dev` to load the new API role-filter parameter; the isolated browser tests used separate synthetic data and storage.

## Configuration and use

Apply migration `0042_dev_user_switch.sql` with the normal migration command before starting the updated API. Set `TRAINING_DEV_USER_SWITCH_ENABLED=true` and `NODE_ENV=development` (or `test`) for the API, then restart it. The flag defaults to off. Hosted production, local-production, unknown runtime modes and an explicit production training environment cannot enable it. Existing normal login and MFA behavior is unchanged.

Sign in once, then use **Switch user** in Personal settings or the visible development banner. Search by name/email; each result shows its platform role and available client memberships. Any signed-in eligible test account can switch, including back to an administrator. Switching does not create users or grant roles. The target's normal permissions apply. A new session has no selected client and follows normal platform/client selection routing.

Switching bypasses the target's password/MFA prompt only in this opt-in development workflow. The server rechecks account, identity, environment and permission freshness. Mock mode accepts only eligible synthetic identities for the configured mock issuer. Switching marks the new session; disabling the flag invalidates marked sessions on their next request. Audit records contain source `user_id`, `target_user_id` and `dev.user_switch` action.

All same-origin tabs share the session cookie. BroadcastChannel and storage notifications block other loaded tabs before the switch request; those tabs require an explicit reload. Pending/unsaved work uses the existing work guard. Failed or uncertain identity mutations require context reconciliation; no automatic switch retry is performed.

## API contract

Client filter addition: `GET /auth/dev-users` accepts optional UUID `clientId` (omit for all clients), and returns a `clients: [{ id, name }]` option list independent of filters/pagination. Client filtering requires an active membership in an active, unsuspended test client. Client-role matches must belong to that same client; Global Admin matches additionally require membership when a client is selected. Unknown/unavailable valid IDs return empty results; malformed IDs return 422. Client selection does not change the active workspace or session.

- `GET /auth/context`: additive `devUserSwitchEnabled` boolean, true only for signed-in users when the server gate is enabled.
- `GET /auth/dev-users?search=&page=1&role=all`: requires an authenticated session and the development gate. Search is a literal case-insensitive name/email substring (maximum 200 characters). Optional `role` accepts `all` (default), `global_admin`, `client_admin`, `coordinator` or `member` (labelled Learner). It combines with search before pagination and matches current assignments; client roles require an active membership and an available client. Invalid roles return 422. Pages are one-based, 20 accounts each. Returns `{ users: [{ id, name, email, globalAdmin, memberships: [{ name, roles }] }], total, page, pageSize }`. Passwords, MFA data and tokens are never included.
- `POST /auth/dev-switch-user`: JSON `{ csrf, userId }`; requires allowed Origin, a valid signed-in session, CSRF and an eligible target. Returns `{ user }` and rotates the HttpOnly session cookie. No session token is returned in JSON. Old session deletion, new session creation and source/target audit are atomic.
- Gate disabled: 404. Missing/expired authentication: 401. CSRF or Origin mismatch: 403. Invalid inputs: 422. Ineligible/current target: 409. Rate limits: directory 120 requests/minute/IP, switching 30/minute/IP.

## Verification

Checks on 11 December 2026:

- `npx vitest run tests/dev-user-switch.test.ts tests/auth.test.ts tests/mock-identity.test.ts`: 21 tests passed. Includes default-off/production gates, authentication/CSRF, eligibility, directory pagination, MFA bypass only through switching, session/CSRF rotation, selected-client clearing, old-token rejection, reverse switching, source/target audit, flag-disable revocation, permission-version invalidation, successful mock switching and stale imported permission rejection.
- `npx playwright test --config playwright.dev-user-switch.config.ts`: expanded browser scenario passed (53.8 seconds for assertions, 2.1 minutes total, clean exit). Real API switches admin → learner → coordinator → admin; account-menu and banner access, search/empty/pagination, directory error retry, cross-tab reload, keyboard focus, Escape, 44px controls and axe/overflow at 320/390/1440px. Real Appearance draft cancellation preserves input; injected 503 switch failure requires explicit reconciliation and sends exactly one switch request.
- Initial browser axe finding (visible button text absent from its accessible name) was corrected and the full scenario rerun. Desktop/mobile screenshots were inspected. A specificity correction ensures 44px buttons on desktop too.
- `npm run typecheck`, focused Prettier checks and `git diff --check`: passed. Isolated Next production build passed. The final guard-mount race hardening (show a session-change dialog when a notification arrived before its effect mounted) was typechecked after that build/browser snapshot; this precise timing race was not reproduced in a browser test.

Tests use disposable synthetic accounts and isolated databases/storage. Production data and the owner's running database are not migrated by these tests. PostgreSQL concurrency/RLS qualification, deployment and deferred human/owner acceptance are not claimed. The feature is not enabled in the owner's `.env`; no commit or push was performed.
