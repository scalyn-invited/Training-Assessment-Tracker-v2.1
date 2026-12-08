ALTER TABLE enrolments ADD COLUMN creation_actor_id uuid REFERENCES users(id);
ALTER TABLE enrolments ADD COLUMN creation_key uuid;
ALTER TABLE enrolments ADD COLUMN creation_payload text;
CREATE UNIQUE INDEX enrolments_creation_receipt ON enrolments(organisation_id, environment, creation_actor_id, creation_key) WHERE creation_key IS NOT NULL;
