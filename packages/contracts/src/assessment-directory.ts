/** Optional assignment-list filters. Applied to authorised rows before pagination. */
export const assignmentStatuses = [
  'assigned',
  'draft',
  'submitted',
  'queued',
  'review_pending',
  'technical_failure',
  'approved',
  'rejected',
] as const;
export type AssignmentFilters = { search?: string; status?: string };
export const assignmentStatusLabels: Record<string, string> = {
  assigned: 'Assigned',
  draft: 'Draft',
  submitted: 'Submitted',
  queued: 'Queued',
  review_pending: 'Review pending',
  technical_failure: 'Technical failure',
  approved: 'Approved',
  rejected: 'Rejected',
};
