# Assessment timer expiration QA

14 December 2026 · Training Assessment Tracker V2.1

## Mobile completion layout follow-up

The available [390px baseline](screenshots/assessment-completion/before-mixed-light-390.png) shows “unanswered.” on a line by itself. The reported missing word was not reproduced in that file. The outer card clips overflow to its rounded corners, but the outcome panel had no fixed height. The panel now uses content-sized grid rows, an 8px gap, 16px padding, balanced message wrapping and unitless line heights. The icon remains centered beside the heading.

The first geometry check flagged a heading line outside its box at 320px. After setting the heading line height, the isolated Playwright command below passed in 1.8 minutes with a clean exit. All 36 layouts passed across normal, mixed and all-expired automatic submission, light and dark theme selectors, and 320, 375, 390, 430, 768 and 1440 CSS pixels. The test waits for fonts, measures heading and message line rectangles against their blocks and padded panel, checks for overlap and overflow, and verifies icon dimensions. Axe ran at 390 and 1440px. Focused TypeScript, Prettier and diff checks passed. These are Chrome viewport simulations.

Updated screenshots show [390px light](screenshots/assessment-completion/after-mixed-light-390.png), [390px dark](screenshots/assessment-completion/after-mixed-dark-390.png) and [320px dark](screenshots/assessment-completion/after-mixed-dark-320.png).

## Behaviour

The server derives completion from each immutable attempt. Expiration of the last question in delivery order determines automatic submission. Earlier timeouts alone produce the manual submission warning. Each unique question counts once. Expiration takes precedence, then a saved nonblank response or a matrix with a rating or note. The remainder is other unanswered. Section introductions contribute nothing.

The learner sees server-confirmed expirations in a polite status region. The next deadline continues unchanged. The completion URL identifies an attempt in the signed-in learner’s authorized assignment. The result link still opens the existing release-controlled result page. No migration, submission rewrite, scoring change or new approval path was required.

## Automated evidence

- `npm test -- tests/assessment-responses.test.ts tests/assessment-reviews.test.ts tests/assessment-scoring.test.ts tests/assessment-assignments.test.ts tests/assessment-content.test.ts` passed 43 tests in five files. Coverage includes matrix counting, other unanswered responses, reordered sections, exact deadline equality, elapsed steps, immutable replay, scoring and review permissions.
- `npm run test:postgres:local -- tests/client-services-postgres.test.ts` passed one isolated PostgreSQL integration test. Concurrent final Next and expire at the deadline produced one version increment. Both submits returned the same receipt. The single stored attempt contained the confirmed matrix and omitted the unconfirmed written answer.
- `npm run typecheck`, targeted Prettier checks on the UI, domain and response test files, and `git diff --check` passed.
- `npx playwright test --config playwright.response-ui.config.ts --reporter=list` used disposable local accounts, ephemeral PGlite and isolated private storage on port 3110. Live mail and AI were disabled. The reference assignment on port 3100 was untouched.

## Browser observations

| Scenario | Observed result |
| --- | --- |
| Both choices confirmed | Congratulations, 2 confirmed and 0 timed out. Coordinator saw 100%. |
| Section introduction expired | Advanced to the written question without a timeout notice or added timeout count. |
| Final text entered without Next | Automatic submission, 4 total, 3 confirmed and 1 timed out. Retry after a lost acknowledgement and refresh retained one receipt. |
| First choice selected without Next | Notice explained that the selection was unanswered. Final Next produced Assessment submitted, 1 confirmed and 1 timed out. Coordinator saw 50%. |
| Neither question answered | Both timed out. Coordinator saw two unanswered labels and 0 of 2 correct. |
| Next crossed the final deadline in transit | Server recorded the final question as timed out. One receipt, 1 confirmed and 1 timed out. |
| Access and release | Coordinator saw human review on the learner completion URL. Pending results, rejection, resubmission, approval, appeal and independent review remained available to the expected roles. |

The browser used three-second expiration windows. Axe checks and horizontal overflow assertions ran at 390 and 1440 CSS pixels. The browser command regenerates the following local screenshots.

- [Automatic submission, dark mobile](../../output/playwright/response-ui/automatic-dark-390.png) and [dark desktop](../../output/playwright/response-ui/automatic-dark-1440.png)
- [Normal completion, light mobile](../../output/playwright/response-ui/normal-light-390.png) and [light desktop](../../output/playwright/response-ui/normal-light-1440.png)
- [Intermediate notice](../../output/playwright/response-ui/intermediate-timeout.png), [mixed completion](../../output/playwright/response-ui/mixed-light-390.png), [all expired](../../output/playwright/response-ui/all-light-1440.png) and [coordinator score](../../output/playwright/response-ui/coordinator-zero-credit.png)

Both browser runs passed their assertions and exited with code 0 after the isolated Windows web server tree was stopped during teardown. The final run reported one passing scenario in 5.4 minutes, including the final timeout message during lost-response recovery. Automated accessibility checks do not establish spoken output on physical assistive devices. Human technical review, UX review and owner acceptance remain deferred.
