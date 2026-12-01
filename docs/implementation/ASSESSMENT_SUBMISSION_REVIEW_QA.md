# Assessment submission review QA

The assessment assignment detail route uses the submission review layout Christian confirmed for authorised Coordinators. Desktop places rubric weights and grading status beside immutable submissions. Mobile stacks the same content. Access follows the existing client, assignment and independent appeal checks.

The reviewer must enter a learner-facing explanation before approving a reviewed result, allowing resubmission or upholding a decision. The message can include the next step. Migration 0036 stores the message encrypted and records the outcome when the decision transaction succeeds. Legacy resolved appeals have no recorded message. Private rationale is excluded from the learner response.

## Local verification

- The assessment review and response domain suites passed 18 tests on isolated PGlite. Appeal tests cover all three outcomes, whitespace rejection, private rationale exclusion, encrypted message storage and revocation of case-only access.
- The response browser scenario passed at desktop and mobile widths. It exercised a returned attempt, resubmission, independent review, validation before closure, the learner-visible upheld explanation, and denial of access to unrelated accounts. It also checked themes, horizontal overflow and automated accessibility rules.
- The assessment directory browser scenario passed, including independent routing and closure. Both Playwright scenarios reported success before the Windows runner stalled during server teardown. The test sessions were stopped after the results were reported.
- TypeScript and the production build passed. PostgreSQL qualification and human acceptance are outside this local evidence.

## Screenshots

- [Coordinator review on desktop](screenshots/assessment-submission-review/review-desktop.png)
- [Coordinator review on mobile](screenshots/assessment-submission-review/review-mobile.png)
- [Learner view after an upheld appeal](screenshots/assessment-submission-review/resolved-appeal.png)

## December 1 review follow-up

Migration 0037 links each appeal outcome to the decision it produced or upheld. The domain regression approves an appeal and then rejects the same attempt. It verifies that only the current return guidance reaches the learner. All 13 assessment review tests passed. The isolated response browser journey passed, including mobile checks for the scoring shortcut above history, keyboard focus at the scoring heading, and only the newest attempt expanded. Desktop and mobile screenshots were refreshed.
