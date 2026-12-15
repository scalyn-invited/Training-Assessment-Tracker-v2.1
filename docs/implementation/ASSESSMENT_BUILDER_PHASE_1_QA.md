# Assessment Builder Enhancement, Phase 1

## Scope and implementation

Coordinators can select a question or section in the Questions outline and edit it in the adjacent panel. At 800px and below, a disclosure shows and hides the outline above the full-width editor. The desktop columns use a 3 to 7 ratio. The outline uses native buttons, labelled section groups, ordered question lists and an explicit expanded state. Escape closes the mobile outline and restores focus to its trigger. Selecting an item moves focus into its editor.

The builder uses its existing question IDs, section membership arrays, rich-text editor and save payload. New drafts start with a direct question. Organising a sectionless draft places its questions in their existing order into the first section. Previous and Next follow assessment order across sections. The existing duplicate action remains available. Phase 1 adds no question types, dependencies, database migrations or API endpoints.

## Phase checklist

- [x] Inspected the project requirements, builder controller, markup, CSS, assessment model, validation, API and regression suites.
- [x] Reused the question editor, timers, section fields, reorder, move, undo and scoring controls.
- [x] Implemented the hierarchical outline, selected-item editor, counts, scoped creation, previous/next navigation and responsive disclosure.
- [x] Added browser regression assertions for direct authoring, unsaved edits on selection, organising existing questions, undo, destination-specific creation and focus.
- [x] Completed independent automated code and UX review. The reviewer followed up on undo across organisation changes, the last-section empty state, selection visibility and accessible names for section groups. All four findings were addressed.

## Qualification and limitations

The browser harness creates isolated synthetic data and private storage. Domain tests exercise assessment content, definitions, scoring and responses. PostgreSQL qualification uses the repository's dedicated local test database. Browser media tests use synthetic scanner responses. Topic generation uses synthetic proposals. Human technical review, human UX review and owner acceptance remain deferred under the project guide.

## Screenshots

| Workspace | Capture |
| --- | --- |
| Desktop outline and matrix editor | [1440px](screenshots/assessment-builder-phase-1/phase1-outline-1440.png) |
| Compact desktop | [1024px](screenshots/assessment-builder-phase-1/phase1-outline-1024.png) |
| Tablet outline expanded | [768px](screenshots/assessment-builder-phase-1/phase1-outline-768.png) |
| Mobile outline expanded | [390px](screenshots/assessment-builder-phase-1/phase1-outline-390.png) and [320px](screenshots/assessment-builder-phase-1/phase1-outline-320.png) |
| Mobile outline closed | [390px question editor](screenshots/assessment-builder-phase-1/editor-390.png) |
| Section selected | [Desktop section editor](screenshots/assessment-builder-phase-1/phase1-section-editor.png) |

## Verification results

| Check | Result |
| --- | --- |
| Server and web TypeScript | Passed |
| Assessment content, definitions, scoring and responses | 28 tests passed across four suites |
| Assignments, media, proposals, reviews, rich text and topic contracts | 61 tests passed across six suites |
| Dedicated PostgreSQL isolation and concurrency | Passed, including definition version races, immutable publication and tenant RLS |
| Builder Chrome workflow | Passed, including sectionless persistence, last-section removal and undo, scoped creation, cross-section moves, rich-text edits, matrix configuration, both timers, save failure, reload, publication and new revisions |
| Responsive layout and accessibility | Passed axe WCAG A/AA checks and document overflow assertions at 1440, 1024, 768, 390 and 320px. Verified Escape and focus return in the mobile disclosure |
| Proposal import, synthetic topic generation and prompt editor | All three browser scenarios passed |
| Responsive editor transitions | Passed at 1440, 820 and 390px, including entering Questions and editing the selected prompt |

## Changed files

| Area | Files |
| --- | --- |
| Builder | `apps/web/app/components/assessment-builder/builder.js`, `apps/web/app/components/assessment-builder/markup.ts`, `apps/web/app/components/ui/assessment-builder.module.css` |
| Browser regressions | `tests/assessment-builder-ui-browser/builder.spec.ts`, `tests/assessment-import-browser/import.spec.ts`, `tests/prompt-editor-browser/prompt.spec.ts`, `tests/expanded-appearance-browser/editor-temporal.spec.ts` |
| Evidence | This phase report, `docs/implementation/FEATURE_CHECKLIST.md` and the seven PNG files linked above |
