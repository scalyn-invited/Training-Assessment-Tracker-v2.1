# Client People directory

Reference: Figma `6973:619`, file `eQejFiVgug5zmBTd9aVGHx`. Bounded scope: `/people`, with links to existing account and administration workflows. Preserve the shared shell, client branding, permission checks and mutation confirmations. No dedicated mobile directory frame exists on the Client Admin page; use shared labelled cards below 1270px and stacked filters below 640px.

## Contract before implementation

`GET /clients/people` retains required `clientId`, optional `page` (1–100000, default 1), existing row fields and `total`. Add optional `search` (up to 120 characters, default empty) and `role` (`all`, `admin`, `coordinator`, `member`; default `all`). Search name/email and role filtering apply before 20-row pagination. Roles are current assigned client/team roles, not a grant of sensitive access. Return each row's `roles` array, unfiltered `directoryTotal` and current sensitive-allocation `sensitiveTotal`. No private assessment fields are returned. Authorization remains verified session, selected client, and existing administration authority. Unknown roles/invalid filters are rejected.

Add account opens `/accounts`. Programmes and Sensitive access link to anchored existing administration sections. Manage links identify a membership and open only the matching record returned by the existing authorized directory, preserving all existing dialog reason/version/confirmation checks.

## Verification

Local verification on 7 December 2026:

- `npx.cmd vitest run tests/tenancy.test.ts`: 12 passed. New coverage checks real search/role filtering, unfiltered totals, out-of-range pages, invalid filters, selected-client scope, inactive-account exclusion and absence of private row fields. Extra fixture sign-ins initially triggered a later login rate limit; reusing the existing admin session resolved test interference without changing authentication.
- `npm.cmd run typecheck`: server/web passed, including the final changes.
- `NEXT_DIST_DIR=.next-people-verification npm.cmd run build --workspace=@tracker/web`: passed. Subsequent corrections were field spacing, footer text and browser assertions. Generated config references were restored to pre-build values.
- `CLIENT_ADMIN_QA_SUITE=people npx.cmd playwright test --config playwright.client-admin-ui.config.ts`: final scenario reported passed (1.8 minutes). Isolated synthetic database/storage, no email/live AI. Real checks include search, role filters, Manage dialog, invalid-filter 422, Client Admin access and Coordinator/Member denial. Also covers themes and client branding, 320/390/800/1440px overflow and axe A/AA, loading, simulated 503/retry/empty states and simulated 21-person pagination. Windows teardown stalled after successful assertions and was interrupted; a clean runner exit is not claimed.
- Original local Figma assets: add/search/filter 18x18, arrow 16x16, dot 6x6. Each is non-empty; browser checks verify loading and effective geometry. Search padding and mobile 16px inputs are asserted. Final screenshots inspected: `output/playwright/client-admin/people-desktop.png` and `people-mobile.png`.

Browser verification caught and fixed dialog opening before shell mount, explicit filter naming, shared-field padding precedence and a malformed footer separator. The historical test's theme selector was updated for the current popover; the shared shell was not changed. Existing sidebar items, font availability, branding and signed-in user labels differ from prototype examples. Adjacent administration pages retain their layouts. Current assigned roles do not imply sensitive permission.

No push, deployment, live email, paid AI, human acceptance or PostgreSQL concurrency qualification. Postman CLI status produced no result and was interrupted; evidence is from repository tests, not a Postman run.
