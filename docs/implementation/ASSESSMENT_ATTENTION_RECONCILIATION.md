# Assessment attention reconciliation

## Investigation

Read-only inspection of the running local database on 4 December 2026 confirmed Demo Member 1.3 has an open assignment work item for `AUDIT-SYNTHETIC Workflow Training 01` and an approved revision 1 of `AUDIT-SYNTHETIC Workflow Review 01` on that same enrolment. The work item has no assessment identity. It cannot be classified as either fulfilled or a separate requirement from these records. The task producer (`seedCoordinatorTasks`) alternates synthetic task kinds; it does not derive tasks from assessment requirements. Existing overview counts use open work items without assignment reconciliation.

Definitions have family and revision identities; assignments uniquely pin `(definition_id,enrolment_id)`. A new published revision does not replace an existing assignment. Rejected work is edited/resubmitted on that assignment, with existing attempt limits and appeal rules. Assignment tasks mean assignment is needed, not that approval is pending.

## Bounded contract

Add nullable, tenant-scoped `coordinator_work_items.definition_id` to identify an exact required revision. No heuristic backfill. Known assignment tasks are outstanding only when no assignment exists for the same client, environment, enrolment and definition. Any existing assignment status satisfies the assignment action; it does not certify learning completion. Other revisions, families or enrolments do not fulfil it. Evidence tasks remain independent.

Use one shared reconciliation predicate for overview, learner roster and task-link validation. Server options/submission enforce a known task's definition and cannot substitute an arbitrary revision. Counts derive from reconciled items. Legacy unspecified tasks are exposed as `review_requirement`, shown with the member-record title and an explicit assessment-not-specified reason; they are excluded from `waiting` and counted separately as `unresolved`. No response to the optional presentation preference had arrived; this conservative default was stated before implementing it.

The overview includes `assessment_title`, `revision`, `plan_title`, and `reason` for each row. The four-row truncation was removed so underlying attention/upcoming tasks are all represented. `needing` remains distinct overdue learners; `due` remains the existing next-seven-days task interval. The learner roster uses the same reconciliation rule rather than retaining fulfilled tasks.

Options resolve a pinned requirement's definition when the caller omits one, reject a conflicting definition, and return `requirementPinned` plus an optional `existingAssignment` summary. An unspecified task remains unlinked on GET. On explicit, CSRF-protected confirmation, the server uses the existing idempotent assignment flow, binds the task to the chosen definition in the same transaction, and records `assessment.requirement_identified`. An already-assigned revision is shown with its current status and a **Confirm requirement** action; confirmation does not create another assignment or alter its review status. Known fulfilled tasks reject stale assignment links with the existing recoverable message. No automatic migration/backfill matches historical tasks to results.

## Verification

- Affected domain regression: 39 tests passed across assessment attention, assignments, enrolments, responses and reviews. After adding cross-client FK and roster coverage, the final focused attention file passed all 5 tests (40 tests across the final five-file set; the other four files were unchanged after their successful run).
- Focused cases cover all eight assignment statuses; same learner/different definition; same family/different revision; same definition/different enrolment; stale task links; substitution rejection; unknown-context preservation; explicit identification against an approved assignment with no duplicate; count/list consistency beyond four rows; learner-roster reconciliation; and cross-client FK rejection.
- An initial fixture-cleanup attempt tried deleting published definitions and correctly hit the immutable-record trigger. The new tests were moved to their own disposable database instead of weakening the trigger. Existing assignment tests then passed unchanged.
- Server/web typechecks, production web build in `.next-attention-reconciliation-build`, and `git diff --check` passed. Build-generated config changes were restored.
- Isolated Coordinator browser scenario passed the specified-vs-fulfilled requirement flow, pinned assignment, return-to-dashboard reconciliation, existing role/workspace journey, 320/1440px overflow and axe checks. The final expanded scenario also passed confirming an unknown requirement against an approved existing assignment with no duplicate (1 scenario, 59.1 seconds). Command: `npx.cmd playwright test --config playwright.coordinator-overview.config.ts --reporter=list --output=output/playwright/attention-reconciliation`.
- Screenshots `output/playwright/coordinator-overview/requirements-320.png` and `requirements-1440.png` were visually inspected. The Windows runner stalls during teardown after assertion results and is interrupted; a clean runner exit is not claimed.

The database inspection was read-only. Migration `0040_assessment_task_requirement.sql` has been applied only to isolated QA databases; the owner database/API needs the normal migration/restart before using the change. No owner data were rebound, no owner process was restarted, and no push/deployment, fresh PostgreSQL RLS/concurrency qualification or human acceptance is claimed.
