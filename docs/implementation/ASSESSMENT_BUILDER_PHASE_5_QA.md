# Assessment Builder Enhancement, Phase 5

## Implementation checklist

- [x] Whole-assessment preview opens from the builder. Section preview opens from the section menu and preserves the editor selection. Both take a snapshot of the authorised draft, including unsaved prompts, choices, matrices, order and instructions.
- [x] Preview uses the learner step component, progress grid, countdown layout, question references and answer renderer. The current timed learner contract allows forward movement only. Section preview retains the original question references and limits navigation and review to that section.
- [x] Preview owns its timer, responses, simulated evidence, review and completion in page memory. It receives no assignment ID, enrolment ID, mutation callback or CSRF token. Supporting evidence uses a sample attachment. Preview opens no file chooser and never invokes the upload component.
- [x] Escape, Exit preview and browser Back return to the editor. Closing discards the simulation. A confirmed refresh uses the existing builder discard behaviour and returns to the authorised builder. Unsaved authoring content survives ordinary preview exit. Refreshing the page discards it.
- [x] Chrome exercised the sectionless and sectioned journeys, incomplete draft, written response, multiple choice and required self-assessment matrix, repeated sessions and simulated submission. It checked denial for a signed-out user and a signed-in administrator without coordinator membership.
- [x] Browser assertions recorded no assessment mutation requests and compared database counts for assignments, assessment attempts, submission attempts, evidence files, grade attempts and assessment reviews before and after the preview journeys.
- [x] The real learner Chrome regression passed, including timer expiration, rejected-assessment retakes, immutable prior attempts, evidence preparation, submission recovery and review.
- [x] Six real PostgreSQL qualification tests passed across five suites, including RLS and concurrency. Server and web TypeScript checks passed.
- [x] Independent automated code and UX review covered history traversal, required matrix responses, question numbering, incomplete draft feedback and simulated context retention. The fixes were applied. Browser QA also exposed and corrected a hidden mobile preview entry point.

## Test results

- All 117 assessment Vitest regressions passed across 13 suites. All seven builder-readiness tests passed.
- The final Chrome preview run passed and exited cleanly. It verified simulated timeout, zero record-count changes, no horizontal overflow, and zero axe WCAG A/AA violations on the question screen at each of the five widths.
- The real learner Chrome journey passed and exited cleanly. The PostgreSQL run passed six tests across five suites.

## Responsive evidence

| Viewport | Learner preview |
| --- | --- |
| 1440 px | [Desktop](screenshots/assessment-builder-phase-5/preview-1440.png) |
| 1024 px | [Small desktop](screenshots/assessment-builder-phase-5/preview-1024.png) |
| 768 px | [Tablet](screenshots/assessment-builder-phase-5/preview-768.png) |
| 390 px | [Mobile](screenshots/assessment-builder-phase-5/preview-390.png) |
| 320 px | [Narrow mobile](screenshots/assessment-builder-phase-5/preview-320.png) |

## Changed files

| Area | Files |
| --- | --- |
| Authoring entry points | `apps/web/app/components/assessment-builder/builder.js`, `apps/web/app/components/assessment-builder/markup.ts` |
| In-memory preview | `apps/web/app/components/assessment-builder/learner-preview.tsx` |
| Shared learner presentation | `apps/web/app/components/timed-assessment.tsx`, `apps/web/app/components/response-questions.tsx`, `apps/web/app/components/ui/timed-assessment.module.css` |
| Same-document navigation | `apps/web/app/components/work-guard.ts` |
| Browser qualification | `playwright.assessment-preview.config.ts`, `tests/assessment-preview-browser/preview.spec.ts` |
| Evidence | This report, `FEATURE_CHECKLIST.md` and the five linked screenshots |

## Scope and limits

Browser verification used Chrome with isolated synthetic accounts, ephemeral test databases and private storage. Other browser engines and assistive technology sessions remain untested. Human technical review, UX review and owner acceptance remain deferred until full parity. Resume with the next approved parity checklist item.
