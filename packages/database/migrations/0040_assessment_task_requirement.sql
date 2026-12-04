-- An assignment requirement is pinned to an exact assessment definition/revision.
-- Legacy unlinked tasks remain unknown; never infer identity from a learner's results.
ALTER TABLE coordinator_work_items ADD COLUMN definition_id uuid;
ALTER TABLE coordinator_work_items ADD CONSTRAINT work_item_definition_scope
  FOREIGN KEY (organisation_id,environment,definition_id)
  REFERENCES assessment_definitions(organisation_id,environment,id);
ALTER TABLE coordinator_work_items ADD CONSTRAINT work_item_definition_kind
  CHECK (definition_id IS NULL OR kind='assign_assessment');
