ALTER TABLE sessions ADD COLUMN dev_user_switch boolean NOT NULL DEFAULT false;
ALTER TABLE account_audit ADD COLUMN target_user_id uuid REFERENCES users(id);
