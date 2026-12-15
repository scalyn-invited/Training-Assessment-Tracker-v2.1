# Assessment Builder Enhancement, Phase 3

## Implementation and review checklist

- [x] Inspected the draft schema, canonical rich-text processing, publication service, assessment API, builder and existing author-to-learner fixture. The builder has open response, multiple choice and self assessment.
- [x] Added question status and section counts to the existing outline. New questions have a separate New badge. The existing pressed state identifies selection, and the save status identifies unsaved work.
- [x] Added a complete/total question count and grouped issues to Review. An open-response question with a prompt may be complete while the assessment still needs its shared rubric.
- [x] Added field feedback on blur and Fix navigation. Blank new questions initially show their outline status without a list of inline errors.
- [x] Returned existing publication and canonical prompt errors with field paths. Retained the submitted field identity and value for server errors across local edits.
- [x] Reused the existing permission, revision, save and publication paths. Media ownership is checked on save and referenced media must be ready on publish. The browser can display a scan rejection and retry through the existing publication control. There is no separate required evidence setting or advisory warning list on this definition contract.
- [x] Independent automated code and UX review examined field routing, pending edits, rubric bounds, failed publication, wording, focus and all five responsive readiness screenshots. Corrected the stale server-error and lost-response findings and the single-question wording.

## Qualification

| Check | Evidence |
| --- | --- |
| Field rules | Seven focused tests cover complete mixed drafts, empty and sectionless drafts, missing sections/questions, durations, prompt, choice text and answer key, required rubric, weights and threshold, empty matrix rows/columns and duplicate rating headings. |
| Assessment regressions | 116 tests passed across 13 assessment suites. The authoritative incomplete-publication regression asserts the returned field paths. |
| Browser workflow | One isolated Chrome journey passed in 1.7 minutes, with clean exit in 2.0 minutes. Covered new drafts, exact-field Fix navigation, real oversized prompt rejection, preserving that rejection across an unrelated title edit, correction, incomplete save/reload, immutable publication, assignment, concurrent saves, mocked media rejection and lost publication response recovery. |
| Responsive access | Readiness and outline passed document overflow and automated WCAG A/AA checks at 1440, 1024, 768, 390 and 320 px. Added checks for section progress, duration/choice/matrix Fix targets and retained prompt focus. Independent review inspected narrow and wide outline images. A Next development indicator appears in the screenshots. |
| Database | Six dedicated PostgreSQL tests across five suites passed, including RLS and concurrency. The browser fixture uses its own PGlite database, private storage and synthetic accounts. |
| Typing | The Chrome fixture checks that the outline question button survives sequential typing. A separate Node timing sample of 1,000 runs after warmup with 30 questions, each with 30 matrix areas and 10 ratings, measured 0.076 ms median and 0.302 ms p95 for validation plus status classification. These figures measure calculation time, not end-to-end rendering. |
| Static | Web and server TypeScript, controller syntax and diff whitespace checks passed. |

## Files

- `apps/web/app/components/assessment-builder/builder.js` implements outline feedback, navigation, the summary and server-error recovery.
- `apps/web/app/components/assessment-builder/readiness.js` contains the client-side rules and question status calculation.
- `apps/web/app/components/ui/assessment-builder.module.css` styles statuses and the responsive issue list.
- `packages/domain/src/assessment-content.ts` and `assessment-definitions.ts` associate existing failures with affected fields.
- `tests/assessment-builder-readiness.test.mjs`, `tests/assessment-definitions.test.ts` and `tests/assessment-builder-ui-browser/builder.spec.ts` cover model, service and browser behavior.
- `playwright.assessment-builder-ui.config.ts` allows the isolated browser fixture to use alternate ports.
- This report, the feature checklist and the Phase 3 screenshots record the evidence.

## Limits

Responsive qualification uses Chrome at desktop, tablet and mobile viewport sizes. No physical-device or assistive-technology session was conducted. External scanner behavior uses the project's fixture. Human technical review, human UX review and owner acceptance remain deferred.

## Screenshot evidence

| Viewport | Readiness | Outline |
| --- | --- | --- |
| 1440 px | [Readiness](screenshots/assessment-builder-phase-3/phase3-readiness-1440.png) | [Outline](screenshots/assessment-builder-phase-3/phase3-outline-1440.png) |
| 1024 px | [Readiness](screenshots/assessment-builder-phase-3/phase3-readiness-1024.png) | [Outline](screenshots/assessment-builder-phase-3/phase3-outline-1024.png) |
| 768 px | [Readiness](screenshots/assessment-builder-phase-3/phase3-readiness-768.png) | [Outline](screenshots/assessment-builder-phase-3/phase3-outline-768.png) |
| 390 px | [Readiness](screenshots/assessment-builder-phase-3/phase3-readiness-390.png) | [Outline](screenshots/assessment-builder-phase-3/phase3-outline-390.png) |
| 320 px | [Readiness](screenshots/assessment-builder-phase-3/phase3-readiness-320.png) | [Outline](screenshots/assessment-builder-phase-3/phase3-outline-320.png) |
