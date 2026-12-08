# People Manage target resolution

PR 21 follow-up: resolve a requested membership independently of directory search and pagination.

Contract: `GET /clients/administration` accepts optional UUID `memberId`. Existing search, page, total and people results remain unchanged. The additive `selectedPerson` response is the exact active membership/account in the selected authorized client and environment, or null if absent/unavailable. Roles and teams include that person as well as the current page. The lookup uses the same verified session and administration authority as the directory; it grants no mutation authority or sensitive-content access. Missing, ended, future, inactive and other-client targets return the same null result.

The UI sends the linked membership ID and opens the returned person after the page mounts. Transient request failures retain the target for Retry directory. An unavailable target shows an explicit message and leaves the directory usable. Existing version, reason and confirmation guards on changes remain authoritative.

## Verification - 8 December 2026

- Tenancy: 13 tests passed, including 25 duplicate-name records before the target, unchanged page/count results, a nonmatching search and out-of-range page, target roles/teams, missing membership, inactive account, ended membership, other-client targets and non-admin denial.
- Server and web typechecks passed.
- Isolated shell browser scenario: 1 passed (1.1 minutes), including a real page-two Manage click, a simulated 503 lookup followed by Retry directory, exact target email/dialog, and malformed UUID rejection. Existing cross-client/mobile navigation checks also passed. Windows command exit remained nonzero despite passing assertions; GitHub CI supplies independent clean-exit evidence.
- The local browser used synthetic PGlite/storage with live email and AI disabled. A temporary Turbopack root accommodated the local dependency junction and was restored. No operator database or uncommitted Settings code was used.
- Postman status did not return and was interrupted; verification uses repository domain/API/browser tests, not a Postman run.

Final remote checks are verified against the updated PR head. No human acceptance, merge or deployment is claimed.
