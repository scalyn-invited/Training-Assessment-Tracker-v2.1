-- Preserve existing timed deadlines. Date-only intent must be stored explicitly.
ALTER TABLE coordinator_work_items ADD COLUMN due_date date;
ALTER TABLE coordinator_work_items ALTER COLUMN due_at DROP NOT NULL;
ALTER TABLE coordinator_work_items ADD CONSTRAINT work_item_one_deadline
  CHECK ((due_at IS NULL) <> (due_date IS NULL));
