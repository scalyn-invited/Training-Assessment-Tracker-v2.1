# Assessment builder Figma 4c–4f

Date: 4 December 2026
Branch: `ui/assessmen-builder`
Base: fetched `origin/dev` at `3ceb486` (PR #20 merge)
Workspace: `.worktrees/assessment-builder-4c-4f`

## Scope and design

Implemented the existing definition builder's Details, Questions, Rubric and Review presentation from Figma file `eQejFiVgug5zmBTd9aVGHx`. Desktop frames: `7107:6756`, `7107:6989`, `7107:7281`, `7107:7571`. Mobile references: `7107:8260`, `7107:8479`, `7107:8730`. Consulted Start Here, overall prototype, design system, Coordinator page and developer notes `7107:9972`.

The four freely selectable tabs retain explicit draft saving. Details shows the actual draft question list and action explanations. Questions uses structure/editor columns with derived scoring counts, per-question scoring badges and explanations. Rubric uses expanded criterion cards with rules and a real question-to-scoring summary. Review separates readiness, publication context, learner preview and the author rubric. Mobile stacks these sections with publication immediately after readiness and the same Save draft control after the content.

Existing shared tokens, native controls, rich-text editor and presentation adapter are reused. New local Figma assets are the neutral, success and information dots (6×6) and readiness check icon (20×20). No temporary asset URLs are used at runtime.

## Preserved behavior and deliberate adaptations

No backend, database, scoring, permission, scan-state, immutable-record, budget or N+2 changes. Draft/revision/source values come from current state; example content and design-review annotations are not application data. The informational panels marked proposed in Figma explain existing rules and introduce no scoring settings.

Retained the full rich-text toolbar, section title/instructions/removal/undo, editable choices and their ordering controls, matrix editor, JSON import, synthetic generation disclosure, private recovery comparison, original single-page definitions, saved-revision publication and assignment pinning. These controls make some screens taller than the abbreviated design examples. The complete draft list and preview remain available on mobile. The existing application shell, role navigation, client branding and theme precedence remain authoritative; the Figma sidebar/bottom navigation is not a new shell implementation.

The header follows the supplied normal-flow layout; mobile saving appears below the content. Existing revision/source information is available in a disclosure after the builder. No sticky header measurement is needed. Rubric cards remain individually collapsible and start expanded. Status labels use semantic foreground/background pairs to support generated client palettes.

## Verification

- Server and web TypeScript checks pass.
- Production web build with `NEXT_DIST_DIR=.next-builder-4c-4f` and `--webpack` passes, including route generation. The final icon-only correction restores the supplied 20×20 geometry.
- `npm test -- tests/assessment-content.test.ts tests/assessment-definitions.test.ts tests/assessment-scoring.test.ts`: 19 passed across three files, 15.51 seconds.
- Expanded `playwright.assessment-builder-ui.config.ts` exercises real isolated authoring, matrix edits, undo, save failure/retry, save pending guard, publication cancellation and lost-response reconciliation, immutable assignments, revision forking, conflict comparison, image processing failure/retry and role denial.
- Final browser scenario: passed in 1.1 minutes on 4 December 2026; captured in local .runtime/builder-final-browser.log. Windows server teardown required interruption after the passing result.
- Added checks cover real draft summaries, scoring counts, revision context, no save on tab changes, invalid rubric weights blocking publication, all four tabs at 390/1440 px, WCAG A/AA checks and local SVG rendered geometry. Existing review checks cover 320/390/800/1440 px, and touch input/target sizing remains covered.
- Initial accessibility run found insufficient contrast for plain Ready text under generated client-dark. Using the semantic success background fixed it; subsequent full scenarios passed.

Screenshots: `screenshots/assessment-builder-4c-4f/figma-{details,questions,rubric,review}-{390,1440}.png`.

## Environment and limits

Browser QA uses fresh PGlite and private storage with email and live AI disabled. The original checkout's dirty files and branch are untouched. Dependencies are reused through a local node_modules junction; Turbopack required a temporary root pointing at the containing repository for isolated QA. That configuration and Next's generated build-path edits are restored before handoff. The production build uses the unchanged Next config and webpack.

Successful Windows browser runs report passing assertions but stall during server teardown and require interruption; a clean runner exit is not claimed. No PostgreSQL RLS/concurrency qualification, live provider integration, remote CI, human technical/UX acceptance or owner acceptance is claimed. No push, deployment, live email or paid AI call was made. V2 remains untouched.
