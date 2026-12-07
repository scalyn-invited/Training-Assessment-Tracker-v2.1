# Local startup migration recovery — 2026-12-04

On `dev` at `7a804f2`, `npm.cmd run dev` failed with `Applied migration missing: 0038_coordinator_creation.sql`. The earlier cleanup had removed uncommitted migrations 0038/0039 while preserving the local database where they were already applied.

Restored the original SQL from the 2026-12-03 session's file-change records. No feature code or migration validation rules were changed, and no migration receipts or user records were removed.

Recovered file SHA-256 values:

- `0038_coordinator_creation.sql`: `541ae15796ef6303b44b7a322c03f2ada4bda202d69cef45c3fe526d18524e90`
- `0039_creation_choices_indexes.sql`: `45e39b81d59ecc2a06c402dbebf4b68370cceb78b0f1fdc1a4983d309e524aef`

Verification: the normal migration runner accepted the files against the existing database receipts, then started the web, API and worker processes. `http://localhost:3100` returned HTTP 200 after redirects. `/api/health/ready` returned `{"status":"ok","service":"api","database":"pglite"}`.

Next.js regenerated `apps/web/next-env.d.ts` to reference its development type output. The restored migration files remain uncommitted. No push, deployment, signed-in workflow QA, PostgreSQL qualification or human acceptance is claimed.
