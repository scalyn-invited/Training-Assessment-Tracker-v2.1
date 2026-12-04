# Assessments directory — Figma implementation

Scope: `/assessments`, Coordinator frame `6973:506` in Figma file `eQejFiVgug5zmBTd9aVGHx`. Inspected Start Here `7044:3622`, the Coordinator assessment-builder prototype lane `7107:9887`, Coordinator page metadata and data-display patterns `6998:5317`. The Coordinator page has no dedicated mobile assessment-directory frame; mobile follows the shared labelled-card pattern.

## Implementation

- Shared page header with subtitle and author-only Build action; definitions card, status pills, native action links, assignment search/status toolbar and illustrated empty state.
- Real API records and revision count replace Figma example rows/label. Existing author, learner, sensitive-access and independent appeal permissions remain authoritative. Appeal routing and Workspace navigation remain available.
- Existing shared shell and theme tokens are reused. Shared shell differences from the frame are outside this change. Pagination is retained when there is more than one page (or when navigating a now-empty later page).
- Six Figma SVG assets are saved in `apps/web/public/images/assessments/`. Original dimensions: arrow 16px; search/filter 18px; checklist 24px; status dots 6px. CSS masks follow the existing theme-aware icon convention; no temporary asset URLs are used at runtime.
- Draft/Assigned use the info tone, Published/Approved success, and Rejected/Technical failure error. Visible text always accompanies status colour.

## Assignment-list contract

`GET /assessments/assignments?clientId=<uuid>&page=1&search=<title>&status=<status>`

Existing cookie session and selected-client authority are unchanged. `page` remains an integer from 1 to 100000, default 1; page size remains 20. New parameters are optional:

- `search`: trimmed, at most 200 characters, literal case-insensitive substring of the assessment title. `%` and `_` have no wildcard meaning.
- `status`: empty/omitted means all; otherwise one of assigned, draft, submitted, queued, review_pending, technical_failure, approved, rejected.

Invalid filters return 422. Response shape stays `{ author, assignments, total, page }`; both results and total are filtered **after existing record-access checks and before pagination**. No private answer content is added. Legacy calls with no filters retain their behavior. UI title search debounces 300ms, filters reset assignment pagination, and Clear filters restores all authorised assignments. Definitions are not filtered. Obsolete request responses are ignored; failures retain previous data and explicit Retry.

No database migrations, provider calls, live messages, publication or deployment are part of this work. Pre-existing migration files and other working-tree changes are outside this change.

## Verification

- `npx.cmd vitest run tests/assessment-assignments.test.ts tests/assessment-reviews.test.ts`: **20 passed**. Includes 21 matching fixtures across two pages, literal/case-insensitive/combined filters, hidden records excluded from totals, cross-client denial and invalid input.
- `npm.cmd run typecheck`: **passed**, including after the final visual refinement.
- Initial production build: **passed**. Final web build from an isolated source copy using `node node_modules/next/dist/bin/next build apps/.qa-assessment-build`: **passed** (artifact moved afterward to ignored `apps/.qa-web-assessment-build`). Build-generated root configuration additions were removed; development route-type imports remain in the already-modified `next-env.d.ts`.
- Browser suite: `npx.cmd playwright test --config playwright.assessment-directory-ui.config.ts --reporter=list`. Uses the existing isolated database/storage runner with synthetic accounts, live mail and AI disabled. Covers real API list filtering and invalid input, author/learner/appeal authority, existing action destinations and guards; mocked pagination/failure recovery; Light/Dark/client themes; 320/390/800/1440px overflow and axe checks. Additional Figma empty-state screenshots and effective icon geometry checks are included.
- Final browser scenario: **passed** (1 test, 1.5 minutes), including default-dark empty state, all six asset geometries and filtered-pagination reset. Both runs reported the scenario as `ok` but remained in Windows teardown; each runner was interrupted after success. This is a passing assertion result, **not a clean runner-exit claim**. One intervening start found the previous test server still occupying the port; the old test process was stopped before the final isolated rerun.

Screenshots under `output/playwright/assessment-directory-ui/`: `directory-desktop.png`, `directory-mobile.png`, `figma-empty-dark-desktop.png`, `figma-empty-dark-mobile.png`. Client-theme populated and final dark empty-state screenshots were visually inspected. Desktop content retains the 1040px design width; mobile cards preserve all fields/actions. Controls use existing accessible borders, and the header/sidebar retain the current application shell. No pixel-identical shell or all-browser claim is made.

These checks establish local implementation behavior, not new PostgreSQL RLS/concurrency qualification, remote CI or human technical/UX/owner acceptance. Human acceptance remains deferred.
