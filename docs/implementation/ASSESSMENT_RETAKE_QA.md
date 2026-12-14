# Timed assessment retakes

14 December 2026

## PR 26 review follow-up

Start and Retake wait for active uploads and explain that learners must select clean files. An upload finishing does not automatically attach a file. The browser fixture holds a POST open and verifies that Start is disabled until release.

Assigned and rejected learner views provide question IDs for numbering. Active timed reads, transitions and matching retries return content only for the current unexpired step. Earlier submissions remain readable in history. The domain test checks preparation, section introduction, current matrix, replay and deadline equality.

## RET-10 recovery after cancelling confirmation

Chrome reproduced the stuck loading state with a selected, unuploaded file. The original click set Resuming before requesting reload. Cancelling the browser prompt left the component mounted in that state.

In `timed-assessment.tsx` Resume now acquires a local lock and calls `requestWorkLeave`. A declined or blocked request releases the lock and focuses Resume. Confirmation invokes the assignment refresh in `assessment-response.tsx`. Its existing loading and error states handle the read. The refresh replaces the stale component without a document reload or a second unload prompt. The evidence picker and global work guard retain their existing behavior. The action sends no upload, timer mutation or new start.

PASS in the Chrome response suite. Six keyboard cancellations across 320, 390 and 1440 CSS pixels in light and dark themes each produced one confirmation. The file name, context, disabled start button, visible conflict and Resume focus persisted. Confirming with a double-click produced one assignment read and identical draft timing. Without dirty work an interrupted read offered Try again and required no prompt. A second tab saw submitted status after completion elsewhere. Holding confirmation past both deadlines reconciled the elapsed questions, with one new receipt and unchanged earlier history.

RET-10 checks passed including TypeScript, targeted Prettier, git diff --check, 45 domain tests and isolated PostgreSQL. Response (3.6 minutes) and directory (1.2 minutes) exited automatically with code 0. Ports 3110, 3111 and 55432 were free afterward.

[Before cancellation recovery](screenshots/assessment-retake/ret10-before.png) and [after cancelling](screenshots/assessment-retake/ret10-after.png) show the same synthetic file selection.

## Final conflict UX corrections

The independent reviewer approved with comments. RET-08 and RET-09 cover what a learner sees while a different tab owns the latest progress.

- RET-08. In `timed-assessment.tsx`, a conflict clears the local interval and removes the old countdown, label and warning region. The disabled answer remains readable. The alert explains that the assessment timer continues. Resume reloads the authorized assignment.
- RET-09. A start conflict propagates through `assessment-response.tsx` to `assessment-review.tsx`, which hides the alternate review form. The context remains visible and disabled. `response-evidence.tsx` applies the disabled state to refresh as well as upload and selection.
- `tests/response-ui-browser/response.spec.ts` checks both states in real tabs, focus on one Resume button, keyboard recovery, hidden or disabled controls, unchanged persisted progress and overflow at 320, 390 and 1440 CSS pixels in both themes.

| Conflict | Before | After |
| --- | --- | --- |
| Answer | [Stale countdown](screenshots/assessment-retake/ret08-before.png) | [Recovery](screenshots/assessment-retake/ret08-after.png) |
| Preparation | [Stale appeal form](screenshots/assessment-retake/ret09-before.png) | [Recovery](screenshots/assessment-retake/ret09-after.png) |

PASS for both conflict scenarios, 45 domain tests, isolated PostgreSQL, TypeScript, targeted Prettier and diff checks. The first response run could not locate the populated context field. After adding its explicit accessible name, the response suite passed in 3.2 minutes. The directory suite passed in 1.3 minutes. Both exited automatically with code 0. No listeners remained on 3110, 3111 or 55432. The accepted draft including its deadline matched after recovery. Eligible appeals remained available before conflict. Physical screen reader testing remains outstanding.

## Independent review corrections

The following checks cover the seven findings on the uncommitted fullscreen branch. See the original workflow description and reproduction commands below.

| Finding | Cause and correction | Verification |
| --- | --- | --- |
| RET-01 | The response service acknowledged any stale version. The encrypted draft now records the source index, operation, expiry outcome and a digest of its payload keyed by expected assignment version. | PASS. Different matrix answers produced one accepted answer and one HTTP 409. Identical answers returned the same timing. |
| RET-02 | The stale start path ignored context and files. A start receipt binds both to the accepted attempt. | PASS. Two competing contexts, changed file selection, invalid evidence, matching retries, a single audit event and unchanged deadline. |
| RET-03 | Preparation rendered independently above the asynchronously loaded review. The review now places permitted feedback and collapsible history before preparation. A failed load offers retry and withholds start. | PASS. Browser exercised failed fetch, retry, order, long feedback and private rationale exclusion. |
| RET-04 | The client cleared local input on apparent success. A conflict retains local input, disables obsolete controls, stops automatic advancement and offers Resume assessment. Resume reloads the authorized assignment, including the latest deadline or result. | PASS. Separate browser tabs exercised lost start and answer acknowledgements, matching retries and rejected changes. |
| RET-05 | The visual timer gave no advance announcement. A polite atomic live region updates on crossing 30 and 10 seconds. The existing expiration status remains separate. | PASS. Desktop and mobile viewport checks observed both thresholds and verified heading focus. Physical screen reader listening remains outstanding. |
| RET-06 | Windows process-tree termination can bypass signal cleanup. The original reviewer hang was intermittent. The two assessment configs now launch Node directly and request shutdown via a marker in the run-specific snapshot. The server stops its own children, socket and in-memory PGlite. Teardown waits for snapshot and lock removal and removes only the run's UUID storage. | See the run results below. |
| RET-07 | The timed PostgreSQL test had adopted compressed legacy formatting. Prettier formatted the timed concurrency block only. | PASS for the changed range. Unrelated baseline formatting remains. |

### Retry rules

The digest includes assignment ID, submission key, expected version, step index and normalized command. Object keys are sorted for equivalent matrix answers. The pinned revision and index identify the question or introduction. A retry returns current progress without writing or extending time. A different stale payload, another attempt's version or a missing receipt returns a conflict. When the server already expired that step, Next and expiry can report the same timeout. Neither saves a late answer. The current submit receipt mechanism remains separate. Draft receipts are excluded from read projections and immutable snapshots. Pre-existing timed drafts can continue, but unknown stale requests require resuming.

### Browser evidence

The baseline used the same isolated rejected assignment scenario before the corrections. Each capture uses synthetic data. In the two old conflict captures the second tab advanced without warning.

| Scenario | Before correction | After correction |
| --- | --- | --- |
| Mobile preparation | [Action first](screenshots/assessment-retake/before-prep-390.png) | [Feedback first](screenshots/assessment-retake/after-rejected-390.png) |
| Desktop preparation | [Action first](screenshots/assessment-retake/before-prep-1440.png) | [Feedback first](screenshots/assessment-retake/after-rejected-1440.png) |
| Different context | [Silent start](screenshots/assessment-retake/before-start-conflict.png) | [Context conflict](screenshots/assessment-retake/after-start-conflict.png) |
| Different answer | [Silent advance](screenshots/assessment-retake/before-answer-conflict.png) | [Answer conflict](screenshots/assessment-retake/after-answer-conflict.png) |

Additional files changed for review include both assessment Playwright configurations, `scripts/assessment-browser-teardown.ts`, `scripts/overview-browser-start.ts` and `scripts/dev.ts`. The orderly shutdown flag is limited to the two suites.

## Cause and changes

The learner page selected the section editor for rejected assignments. The service allowed those saves even when an old timer existed, while timed start accepted only fresh assignments. This allowed a new untimed draft.

- `apps/web/app/components/assessment-response.tsx` routes eligible rejections to preparation and keeps prior submissions in read-only disclosures. Only an existing untimed draft uses the editor. Result and completion links remain receipt-specific.
- `apps/web/app/components/timed-assessment.tsx` labels the next attempt and explains what resets. The same dialog, keyboard focus, countdown, timeout announcements and retry logic serve starts and retakes.
- `apps/web/app/components/assessment-review.tsx` clarifies resubmission and wraps long learner feedback.
- `packages/domain/src/assessment-responses.ts` hides the old draft on rejection, blocks legacy saves and extends timed start. Inside the existing transaction it checks ownership, enrolment access, open appeals, version and the latest attempt's last decision. It records assessment.retake_started, validates newly selected files and replaces only the encrypted assignment draft. The assigned definition ID still selects the revision. No schema or API changes were needed.
- `tests/assessment-reviews.test.ts` covers repeat attempts, old keys and versions, access, rejection feedback and appeal outcomes.
- `tests/client-services-postgres.test.ts` races two retake starts and compares prior submission data.
- `tests/response-ui-browser/response.spec.ts` replaces the old editor steps with fullscreen retakes and recovery checks.

The directory points to the shared assignment page. Assessment notices route through the directory. Source inspection found no additional learner editor in dashboard, learning plan, task or curriculum routes. A rejected decision stays read-only until start. An open appeal takes precedence. Upholding an approval keeps it closed. Upholding a rejection permits a timed start. A repeated start with an old version during a timed draft returns current timing without updating it. The existing submit guard requires the final step and the current key. Exact receipt replays remain idempotent.

## Automated evidence

Disposable local accounts, isolated storage and PGlite for browser and domain fixtures. PostgreSQL for concurrency. No activity on the reference assignment.

| Scenario | Result |
| --- | --- |
| Five domain suites for responses, reviews, scoring, assignments and content | PASS 45 tests |
| Legacy draft recovery, required matrix, clean evidence, immutable snapshots, expiry and elapsed steps | PASS |
| Rejected save and direct submit blocked, stale start and save, prior key, non-owner coordinator and wrong client denied | PASS |
| Attempt 2, superseded review denied, Attempt 3 times out, another fresh start, earlier snapshots compared | PASS |
| Open appeal, alternate approval and rejection, uphold approval and uphold rejection | PASS |
| Concurrent starts, same deadline and key, one version increment, unchanged previous submission, duplicate submission receipt | PASS isolated PostgreSQL |
| Directory links, author permissions and independent appeal routing | PASS |
| Mixed sectioned start, required validation, partial automatic submission, lost submit response, rejection, private rationale hidden, reload before start, keyboard start, lost start response, retry, refresh and manual retake completion | PASS |
| Mobile 390 and desktop 1440 CSS pixels, Axe on active questions, light and dark completion panels at six widths, timeout announcement and coordinator zero credit | PASS |
| Unsectioned multiple choice after normal completion and all-timeout submission, long feedback on mobile, double-click start, leave until all steps expire, automatic submission on return and unchanged original attempt | PASS |
| TypeScript server and web, targeted Prettier checks and git diff --check | PASS |
| Browser Back and refresh, three real tabs, published successor revision, another learner denied, replay after expiry and preserved clean evidence | PASS |
| Separate physical devices, assistive technology listening, every navigation origin, full platform RLS matrix, unrelated suites | NOT TESTED |
| Standalone lint | NOT TESTED. No lint script is defined. |

## Reproduction

- `npm test -- tests/assessment-responses.test.ts tests/assessment-reviews.test.ts tests/assessment-scoring.test.ts tests/assessment-assignments.test.ts tests/assessment-content.test.ts`
- `npm run test:postgres:local -- tests/client-services-postgres.test.ts`
- `npx playwright test --config playwright.assessment-directory-ui.config.ts --reporter=list` passed in 1.7 minutes.
- `npx playwright test --config playwright.response-ui.config.ts --reporter=list` passed in 3.9 minutes and again in 3.0 minutes after the final conflict styling. All three runs exited with code 0. Ports 3110, 3111 and 55432 were free after each suite. The web snapshot and private test storage for each run were removed. Two earlier baseline captures used the old launcher, which left isolated runtime folders. Automatic approval review blocked a separate recursive cleanup command for those two folders. They do not serve traffic.
- `npm run typecheck`

The expiration test leaves the page and returns after both deadlines. The browser reconciles elapsed steps on reopening. No background submission service was added.

## Screenshots

| State | Before | After desktop | After mobile |
| --- | --- | --- | --- |
| Rejected | [Legacy editor](screenshots/assessment-retake/before-rejected.png) | [Preparation](screenshots/assessment-retake/after-rejected-1440.png) | [Preparation](screenshots/assessment-retake/after-rejected-390.png) |
| Continuing | [Legacy editing](screenshots/assessment-retake/before-active.png) | [Timed question](screenshots/assessment-retake/after-active-1440.png) | [Timed question](screenshots/assessment-retake/after-active-390.png) |

The old flow had no timed start. Its second screenshot shows the editable section before entering the revision. Human technical and UX review and owner acceptance remain deferred.
