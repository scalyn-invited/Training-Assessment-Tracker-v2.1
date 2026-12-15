# Assessment Builder Enhancement, Phase 2

## Implementation checklist

- [x] Inspected the Phase 1 outline, authoring controls, assessment content contract, normalisation, learner delivery and regression fixtures.
- [x] Added per-question and per-section action disclosures, including boundary-aware moves, scoped creation, duplication and explicit removal actions.
- [x] Added native drag handles, before/after insertion lines and a section-header drop destination for appending questions. Keyboard and touch users can use the same row actions. Items move only on drop or an explicit menu action.
- [x] Reused the authoring copy operation for independent question, choice, matrix area and rating IDs, including the remapped answer key. Section copies retain the title, instructions, introduction duration and question order.
- [x] Kept the existing save, revision, publication, scan and learner-delivery paths. Copies use the authoring draft and its existing media references. No dependency or schema change was required.
- [x] Reused the section-removal choices and question undo stack. Restoring a section clears superseded question undo entries to prevent duplicate IDs.

## Verification

| Check | Result |
| --- | --- |
| Assessment domain regressions | 116 tests passed across 13 suites |
| Dedicated local PostgreSQL qualification | All 6 tests passed across 5 suites, including RLS and concurrent writes |
| Server and web TypeScript, controller syntax and diff whitespace | Passed |
| Isolated Chrome authoring and assignment workflow | Passed in 1.3 minutes, with clean runner exit. Covered native drag, Escape cancellation, insertion feedback, invalid destinations, keyboard menu movement, sectionless and grouped reordering, duplication, deletion, overlapping undo, persistence and save recovery. |
| Authoring identity and learner sequence | Saved draft verified independent section, question, choice and matrix IDs, remapped answer key, rich content and timings. Compared published draft order to the assigned learner's question IDs and flattened section membership after a new draft revision was created. |
| Responsive and accessibility checks | Menu focus, Escape, document overflow and automated WCAG A/AA checks passed at 1440, 1024, 768, 390 and 320px. Mobile qualification used desktop Chrome at mobile viewport sizes. |
| Independent automated code and UX review | Fixed hidden focus after a move into a collapsed section, selection changes during contextual moves, collisions between question and section control IDs, and overlapping section/question undo. The reviewer rechecked all four fixes and verified that the revised 1024px layout keeps titles readable. |

The Chrome fixture uses isolated PGlite, synthetic accounts, private temporary storage and mocked scanner responses. The PostgreSQL suite runs separately on the dedicated local test database. Human technical review, human UX review and owner acceptance remain deferred.

## Files

- `apps/web/app/components/assessment-builder/builder.js` implements the outline controls and draft operations.
- `apps/web/app/components/ui/assessment-builder.module.css` styles the handles, insertion indicators, menus and compact desktop layout.
- `tests/assessment-builder-ui-browser/builder.spec.ts` exercises management actions in the existing author-to-learner workflow.
- This report, the project feature checklist and the screenshots below record qualification.

## Screenshot evidence

[1440px](screenshots/assessment-builder-phase-2/phase2-actions-1440.png) · [1024px](screenshots/assessment-builder-phase-2/phase2-actions-1024.png) · [768px](screenshots/assessment-builder-phase-2/phase2-actions-768.png) · [390px](screenshots/assessment-builder-phase-2/phase2-actions-390.png) · [320px](screenshots/assessment-builder-phase-2/phase2-actions-320.png)
