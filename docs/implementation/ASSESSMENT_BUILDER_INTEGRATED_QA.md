# Assessment Builder integrated QA — 14 December 2026

## Executive summary

The review baseline is `7689939..ad8c431` on `ux/p1-enhance-assessment-builder`, plus the working-tree fixes listed below. The five commits change the coordinator editor, definition and proposal contracts, and the learner step shared with preview. The review used source, real UI actions, persisted readbacks and fresh automated runs. All ten requested functional scenarios passed. Four product defects were corrected and retested. Previous phase reports supplied scope only.

## Phase matrix and functional scenarios

| Phase | Review scope | Scenarios | Result |
|---|---|---|---|
| 1 · Hierarchical outline | Sectionless persistence, three-section navigation, selected editor, backward compatibility | 1, 2, 3 | PASS |
| 2 · Outline actions | Reorder, move, duplicate, independent IDs and undo up to the 30-question limit | 2, 10 | PASS |
| 3 · Readiness | Field errors, keyboard Fix actions, corrected state and publication eligibility | 4, 7 | PASS |
| 4 · Generation and import | Synthetic proposals, JSON contract, explicit destination, ordering and cancellation | 5 | PASS |
| 5 · Learner preview | Whole or single section, original question numbers, simulated timeouts, zero learner writes | 6 | PASS |

| Scenario | Result | Evidence examined |
|---|---|---|
| 1 · Simple assessment | PASS | Sectionless question creation, save, reload, readiness and learner preview. The phone fixture exercises the ordinary controls with touch input. |
| 2 · Structured assessment | PASS | Three sections with open response, multiple choice and self-assessment. The builder test checks section membership, order, copied IDs, choice keys and matrix IDs against the saved record. |
| 3 · Existing assessment | PASS | An isolated saved fixture submitted with legacy omissions for sections, type, duration and choices, plus an existing question reference, rubric and threshold. After a title edit and reload the test compares questions, sections, rubric and answer key with the original readback. |
| 4 · Validation | PASS | Empty prompts, choices, rating areas, section fields, timing and rubric errors. Browser assertions follow Fix to the field, check focus, correct the issue and re-evaluate readiness. |
| 5 · AI and JSON | PASS | Separate isolated browser runs for generation enabled with synthetic proposals and import with generation disabled. Tests cover scoped application, cancelled work, ordering, capacity, closing and reopening review dialogs. |
| 6 · Preview | PASS | Chrome completed whole and scoped previews. The test compared assignment, assessment attempt, submission, evidence, grade and review counts before and after. It also observed zero non-GET assessment API requests. |
| 7 · Publication and revision | PASS | Tests verified rejection of incomplete definitions, immutable publication, stale version rejection, a distinct draft on edit and the assignment remaining pinned to the published revision. |
| 8 · Learner delivery | PASS | Compared published order and section IDs with the actual member projection. The response suite exercises normal completion, expired steps, rejection, retake, resubmission and historical attempts. |
| 9 · Permissions | PASS | Authenticated coordinator, client and platform administrators, learner, signed-out user and foreign-client restrictions in browser and domain checks. |
| 10 · Large assessment | PASS | Three sections of ten long prompts. Chrome scrolled to the final question, edited, validated, followed Fix, reordered and persisted it. Deleting two sections and undoing both restored the entire saved question and section arrays. |

## UX audit

The primary user is a coordinator creating and publishing an assessment. The highest-impact errors are losing authored questions or publishing a structure different from what the learner receives.

| Severity | Finding | Fix and retest |
|---|---|---|
| P0 | Deleting a second section overwrote the first section’s Undo snapshot, despite the promise that removal could be undone until saving. | Keep snapshots in removal order and pop only after a successful restore. PASS for two removals at full capacity, including a persisted readback. |
| P1 | After deleting the last section, the readiness Fix action could focus Undo, the last outline control, instead of Add section. | Give Add section a stable ID and target it explicitly. PASS for focus at 320px. |
| P2 | In section preview the progress grid restarted at 1 while the same question’s heading retained its assessment number. | Use the draft’s original references for the current number, total, grid labels and accessible names. PASS for question 2 of 3 as the first question in the second section. |

The outline and editor sit side by side above 800px and stack below that breakpoint. The active row uses a pressed state and readiness uses text as well as colour. The editor keeps Details, Questions, Rubric and Review available. Scoped add menus, explicit deletion, Escape to return focus, a saved-draft indicator and retry controls support recovery. The 390px touch-emulated journey tapped through adding a question, saving, readiness, both preview questions and Exit. The desktop and mobile layouts use the existing shared styles. Automated checks exercised empty, incomplete, saving, failed-save, retry and successful states.

Responsive Chrome coverage used 1440, 1024, 768, 390 and 320px. The browser suites check page or dialog overflow and run axe against the covered screens. Physical-device interaction, screen readers, Safari, Firefox and observed first-time-author usability are NOT TESTED.

## Engineering findings

| Severity | Finding | Result |
|---|---|---|
| High | Consecutive section deletion lost undo history before persistence. | PASS after the fix above. |
| Medium | Browser readiness could mark an overlength plain-text input complete even though the draft schema rejects it. | PASS after applying the existing plain-text limit and testing its UTF-16 boundary. Rich HTML remains subject to canonical server-side length validation. |
| Medium | The stale-save test could write the competing version before the browser finished loading its original version. | Wait for the original persisted title in the editor before issuing the competing write. PASS for the browser regression. |
| Low | The browser and server maintain separate readiness implementations. Boundary drift remains possible, especially for nested fields. | Covered boundaries PASS. A shared contract test comparing field paths would reduce future drift. |
| Low | The imperative builder combines persistence, undo, routing, DOM rendering and focus. The long end-to-end suite makes late failures costly to repeat. | Source finding. Preserve the existing save and ID rules in any future extraction. |

Budget and tenant checks cover disabled allowance, separate monetary caps, reserved ambiguous calls, selected-client authority and cancellation. Evidence coverage includes inaccessible, foreign, pending and unavailable files plus enforcement of clean evidence for the same enrolment. Tests use synthetic providers and scanner fixtures. No live provider or scanner qualification was performed.

## Checks and evidence

| Check | Result | Evidence |
|---|---|---|
| Server and web TypeScript | PASS | `npm run typecheck` |
| Production build | PASS | `npm run build`, server compilation and all 34 Next static pages |
| Assessment regressions | PASS | 117 tests, 13 Vitest suites |
| Builder readiness | PASS | 8 Node tests, including the new boundary regression |
| Real PostgreSQL qualification | PASS | 6 tests, 5 suites from `npm run test:postgres:local`, including database RLS, concurrent claims and authority rechecks after lock waits. A separate real PostgreSQL run passed all 9 assessment-topic tests, including concurrent admission, tenant isolation and budget enforcement. |
| Rich prompt and editor transitions | PASS | Two additional Chrome suites passed. Rich formatting, scan-response fixtures, persisted prompt HTML, theme loading, keyboard focus and responsive editor transitions were exercised. |
| Dedicated lint command | BLOCKED | Neither the root nor web workspace declares a lint script or lint configuration. |
| Full production data migration, live scan and provider integration | NOT TESTED | Only isolated synthetic fixtures were used. |
| Formal human technical, UX and owner acceptance | NOT TESTED | Deferred under the project guide. |

[Five-width outline comparison](screenshots/assessment-builder-integrated/outline-widths.png) · [1440px outline](screenshots/assessment-builder-integrated/phase3-outline-1440.png) · [1024px readiness](screenshots/assessment-builder-integrated/phase3-readiness-1024.png) · [768px generation](screenshots/assessment-builder-integrated/generation-768.png) · [390px JSON review](screenshots/assessment-builder-integrated/import-390.png) · [320px preview](screenshots/assessment-builder-integrated/preview-320.png)

## Retests and measurement limits

- PASS for six separate Chrome journeys covering the builder, capacity and legacy fixtures, real learner response, learner preview, synthetic topic generation and JSON import. Each final run exited successfully.
- FAIL on the initial builder timeout and the later race in the stale-save fixture. PASS after synchronising on the original title and rerunning the complete suite.
- FAIL on two learner runs at different navigation waits. PASS on the complete rerun with less concurrent fixture load. The earlier failures remain evidence of timing sensitivity.
- FAIL for the first preview trace teardown when two suites shared an output directory. PASS on an isolated output directory and again with the corrected section progress assertions.
- FAIL on the first import configuration with generation enabled and the first capacity setup with matching administrator and demo passwords. PASS with the correct test prerequisites.
- PASS for JavaScript syntax and Git whitespace checks. The 30-question fixture recorded 243 ms to select and verify the final question, and 862 ms to clear its prompt, open readiness and return focus with Fix. These are single end-to-end Chrome observations including Playwright overhead. No performance SLA was specified.

## Files changed by this review

- `apps/web/app/components/assessment-builder/{builder.js,readiness.js,learner-preview.tsx}` and `apps/web/app/components/timed-assessment.tsx` implement the four fixes.
- `tests/assessment-builder-readiness.test.mjs` and the builder, preview, import and topic browser specs add assertions or remove hard-coded fixture origins.
- `tests/assessment-capacity-browser/capacity.spec.ts` and `playwright.assessment-capacity.config.ts` cover legacy and maximum-size assessments.
- The builder, topic and import Playwright configurations reuse the isolated server and orderly teardown used by preview.
- This report, `FEATURE_CHECKLIST.md` and `screenshots/assessment-builder-integrated/` record the review.

The local production build regenerated the pre-modified Next declaration file. Its imports were returned to the existing development type directory. The exact pre-build working copy was not captured.

## Human review recommendation

At the project’s full-parity review, ask a first-time coordinator to organise a sectionless draft, recover two deleted sections, fix an incomplete question on a phone, and compare the section preview with the published learner view. Include a screen-reader user and a physical phone. Owner acceptance remains deferred.
