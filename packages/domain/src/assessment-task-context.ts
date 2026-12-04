// Shared by dashboard, learner roster and task-link validation. The SQL alias is t.
// An assignment action is satisfied once this exact revision has an assignment,
// regardless of its review status. Rejected work continues on the existing assignment.
export const outstandingCoordinatorTask = `t.completed_at IS NULL AND (
  t.kind <> 'assign_assessment' OR t.definition_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM assessment_assignments matched
    WHERE matched.organisation_id=t.organisation_id AND matched.environment=t.environment
      AND matched.enrolment_id=t.enrolment_id AND matched.definition_id=t.definition_id
  )
)`;
