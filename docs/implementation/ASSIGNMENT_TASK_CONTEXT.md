# Learner assignment task context

## Retry recovery follow-up

Task validation now distinguishes dashboard visibility from request eligibility. An uncompleted task whose pinned revision is already assigned remains available to an authorized caller for replay and options refresh, although it stays absent from dashboard attention. POST with the same task, learner and revision returns the existing assignment without another assignment, audit event or notification. Mismatched revision/member/team submissions remain rejected; selected-client, CSRF, publication and current primary/sensitive authority are rechecked. Explicitly completed tasks, unknown tasks and ineligible enrolments remain unavailable. GET returns the existing assignment metadata without writing. No new request or response fields or migrations are introduced.

Coordinator work items store an enrolment, kind and completion state, not an assessment definition. The dashboard therefore opens `/assessments/assign?task=<id>&clientId=<id>` to choose a published revision while retaining the server-resolved learner. No assessment requirement is inferred from a title or from unrelated assignments.

Contract: `GET /api/assessments/assignment-options` keeps `clientId`, accepts optional `definition` and `task`, and requires at least one. With `task`, resolve an open assign-assessment work item in the authenticated selected client/environment and require current assignment eligibility. Return only that learner; without `definition`, return published definition summaries for the chooser. With `definition`, return the existing assignment options and selected published revision. Invalid or inaccessible tasks return a recoverable 404; invalid parameters return 422. GET never mutates assignments.

`POST /api/assessments/assignments` accepts optional `task`, revalidates it, and requires member mode and the task's exact enrolment. Existing CSRF, selected-client, publication and sensitive/primary-coordinator checks remain authoritative. URL values are identifiers, never permissions. Task completion is not automatically changed.

Task IDs use canonical GUID validation rather than version-restricted UUID validation because existing synthetic work-item IDs are deterministic MD5 values cast to PostgreSQL UUIDs. Client and assessment identifiers retain their existing validators.

## Local verification - 4 December 2026

- `npx.cmd vitest run tests/assessment-assignments.test.ts tests/enrolments.test.ts`: **17 passed**, including chooser/confirmation context, no writes on GET, revoked sensitive authority, learner-role and client denial, unknown/wrong-kind/completed tasks, ineligible enrolments, and mismatched member/team submission. Existing assignment permissions, idempotency and team-rule tests remain passing.
- `npm.cmd run typecheck`: **passed**, including after final error-message deduplication. `git diff --check`: **passed**.
- Web production build with `NEXT_DIST_DIR=.next-assignment-context-build`: **passed**. Build-generated config additions were restored. Final error-message deduplication was typechecked afterward.
- `npx.cmd playwright test --config playwright.coordinator-overview.config.ts --reporter=list`: **1 scenario passed**, explicitly using Demo Member 1.3. Covers dashboard link, empty chooser, published selection, retained learner, no automatic assignment even when submitting without confirmation, successful explicit assignment, stale/malformed/wrong-client recovery, 320/1440px overflow and axe checks, plus the existing coordinator journey. Initial run reproduced rejection of seeded task GUIDs; fixed and rerun successfully.
- `npx.cmd playwright test --config playwright.assignment-ui.config.ts --reporter=list --output=output/playwright/assignment-context-regression`: **1 scenario passed**. Existing individual/team flow, pending/dirty guards, retry, stale team rules, role boundaries, themes, responsive layouts and axe. Initial run reached theme checks and failed on a stale `summary` selector; updated the test to the current Theme button and reran successfully.
- Browser runners stalled in Windows teardown after reporting passing scenarios and were interrupted. Passing assertions are recorded; clean runner exits are not claimed.
- Visually inspected screenshots under `output/playwright/coordinator-overview/`: `assignment-chooser.png`, `assignment-320.png`, `assignment-1440.png`.

Tests use isolated synthetic database/storage with live email and paid AI disabled. No new PostgreSQL RLS/concurrency qualification, remote CI, human review or owner acceptance is claimed. Postman `status` is unsupported by the installed CLI; the local contract and repository tests above are the reusable evidence. The installed Next package did not contain the documented `dist/docs` guide; existing async page conventions were retained and compilation checked.

Pre-existing assessment-directory changes and migrations remain outside this task. No task-completion automation, schema changes, commit, push, deployment or owner-server restart was performed.
