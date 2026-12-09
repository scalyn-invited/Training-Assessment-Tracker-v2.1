# Client Settings Figma implementation

Reference file `eQejFiVgug5zmBTd9aVGHx`: Appearance `6973:1324`, AI providers `6973:1539`, Password `6973:1805`. Shared shell and existing permissions remain authoritative. Use the shared Settings heading and route tabs; responsive forms stack on narrow screens. Prototype provider statuses must not override implemented capabilities.

## Appearance - 7 December 2026

Compact theme gallery, client branding form and side-by-side generated previews. Existing versioned saves, personal preference precedence, backend logo qualification, selected-client authority and separate platform appearance remain intact.

Server/web typechecks passed. Final isolated Appearance browser scenario passed (1.9 minutes), covering real saves, client switching, role denial, stale versions, invalid/oversize logo rejection, failed saves/retry, theme precedence, 320/390/800/1440px overflow and axe, check/upload/status-dot geometry, chevron usage and save-button height. Desktop/mobile screenshots inspected. Windows teardown required interruption after reported success. Initial run caught missing client theme options; restored the existing choices before successful rerun. A final one-line hex-input width correction was copied to the still-running isolated QA snapshot and checked in Chrome against the same synthetic database: width 160px at 1440px and 390px. This focused geometry check followed the production build and complete browser scenario; no owner server or database was used.

Assets downloaded from Figma: check 16x16, upload 20x20, chevron 18x18, info 18x18, status dots 6x6. No temporary URLs used at runtime. Shared shell artwork remains out of scope.

No push, deployment, live mail, paid AI, human acceptance or fresh PostgreSQL concurrency qualification.

## AI providers - 7 December 2026

Registry table, grouped routing rows and uncertain-charge card use real provider metadata and all six current tasks. Save remains per task because the existing API applies independent versioned writes. Prototype-only Live/Reserved claims and the obsolete PHP configuration path are not carried into the product. Existing exact-version checks, disabled provider choices, reload confirmation, budget units and reconciliation confirmation remain intact.

Final isolated AI browser scenario passed (1.4 minutes): real route saves, stale versions, failed saves/retry, unavailable providers, synthetic billing reconciliation with no generated attempts, admin authority and Coordinator/Member denial, themes, 320/390/800/1440px overflow and axe. Desktop/mobile screenshots inspected. Windows teardown interrupted after reported success. An earlier run failed due to an incorrect theme-picker test selector; restored the current button selector. Another intermediate run was interrupted without a final result and is not counted as passed.

Authentication and branding domain regression: 17 tests passed across two files. No backend changes.

## Password - 7 December 2026

New `/settings/password` route reuses the existing password endpoint, native required/minimum-length constraints, 72-byte policy help and shared show/hide fields. The existing Account security page retains authenticator management. Simulated sign-in shows an unavailable explanation. Password drafts participate in the shared navigation guard; duplicate submission is blocked and successful saves use the confirmed-mutation sign-in handoff.

Isolated Password scenario passed (1.2 minutes): route-tab navigation, 320/390/800/1440px overflow/axe, light/dark screenshots, original 18px info asset geometry, short/mismatched/current-password errors, show/hide, cancelled dirty navigation, failed request/retry, disabled pending submit, real password change, second-session revocation and successful sign-in with the new password. Windows teardown interrupted after success. Earlier test failures were selector ambiguity with Next's route-announcement alert and required-marker label text; scoped the alert to main and inputs to their stable names before the successful run.

Final server/web typechecks and isolated production web build passed. Build-generated TypeScript configuration references were restored to their pre-build contents. Human technical/UX and owner acceptance remain deferred.
