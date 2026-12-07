CREATE INDEX coordinator_creation_primary_lookup
  ON coordinator_allocations(organisation_id, environment, coordinator_membership_id, member_membership_id, starts_at, ends_at)
  WHERE kind='primary';

CREATE INDEX coordinator_creation_recent_records
  ON enrolments(organisation_id, environment, member_membership_id, created_at DESC, id DESC);
