# Platform Appearance unsaved changes — 9 December 2026

## Scope and reproduction

On `fix/global-admin-qa`, after onboarding commit `003e8f7`, isolated headless Chrome reproduced the reported sequence before editing: change Platform display name, select System status, return to Appearance. The value returned to `Scalyn` with zero warnings.

Platform Appearance now compares all editable values with the saved baseline, including application name, colour, theme, audit reason, logo selection and custom-logo removal. Restoring original values or clearing a file selection clears the corresponding dirty state. The shared work guard accepts an opt-in asynchronous dialog; existing editors retain native confirmation. Internal links, settings tabs, same-document browser history and sign-out offer Keep editing / Discard changes. Refresh/close use the browser's native beforeunload warning. The explicit form Discard changes action resets fields/files to the saved state.

Failed saves retain fields, file selection and dirty state. Reload appearance also asks before discarding a dirty form. Successful saves clear dirty state and transient fields; editing stays disabled until the saved baseline is read. If that read fails after a successful mutation, the screen identifies the save as successful, keeps the submitted values visible and offers Reload appearance without pretending the save failed or allowing stale-version editing.

Backend authorization, client scoping, exact-version save semantics, logo validation, audit logging and pending-operation protection remain unchanged. Drafts are not persisted in browser storage. Client Appearance's existing workflow is unchanged.

## Validation

- `npm run typecheck`: server and web passed.
- Isolated production build passed: `NEXT_DIST_DIR=.next-appearance-dirty-build node node_modules/next/dist/bin/next build apps/.qa-web-2rOGP8`. Generated configuration stayed inside the QA snapshot.
- `npx --no-install vitest run tests/branding.test.ts`: 6 tests passed, using the existing disposable in-memory database.
- `node scripts/qa-appearance-dirty.mjs`: initial full run passed. Expanded rerun passed all assertion groups and exited 0, including pending-save navigation blocking and sign-out cancellation.
- Browser checks: pristine navigation; restored name/application/colour/theme/reason; logo selection, clearing and removal reversion; settings tabs, sidebar and browser history; Keep editing and Escape retain draft; explicit discard and confirmed navigation reset draft; failed save retains file/reason/values; cancelled reload retains draft; successful real save clears dirty state; successful mutation followed by failed baseline read recovers explicitly.
- Native refresh and close warnings were dismissed and retained the same page/draft; clean refresh proceeded without warning.
- Keyboard: Keep editing receives focus, Tab/Shift+Tab stay within the dialog, Escape cancels and focus returns to System status. Desktop/mobile dialog axe A/AA and overflow checks passed. Captures: `output/playwright/appearance-dirty/dialog-desktop.png` and `dialog-mobile.png`; both captures visually inspected.
- Existing Settings regression: first temporary runner configuration used the wrong working directory and failed before testing. After correction, the 180-second run timed out during final restricted-user navigation; the stack reported browser-context cleanup, while trace inspection showed an unfinished navigation. No complete pass is claimed for that run. A temporary copy with the same assertions and a 300-second allowance was then run alone: 1 passed, 2.1-minute test / 3.2-minute run, exit 0. This covers version conflicts, logo validation/removal, themes, status recovery, mobile layout and unauthorized-user denial.
- Targeted Prettier checks and `git diff --check` passed. Only the stale-reload dialog confirmation was changed in the committed-source Settings test; the longer timeout was confined to the ignored temporary runner copy.

## Repeatable isolated checks

Start `scripts/overview-browser-start.ts` with `OVERVIEW_QA_WEB_PORT=3124`, `OVERVIEW_QA_API_PORT=3125`, `OVERVIEW_QA_DB_PORT=55444`, then run `node scripts/qa-appearance-dirty.mjs`. The runner uses a disposable in-memory PGlite database, separate private storage and isolated web snapshot, excludes operator environment configuration, and disables email/live AI. Only fictional test identities and synthetic logos are used. Never target an operator or deployed runtime.

## Changed files

- `platform-settings.tsx`: complete dirty comparison, file/reset handling and dialog registration.
- `appearance.tsx`: preserve failed drafts, guarded reload and saved-baseline refresh handling.
- `work-guard.ts`, `use-work-guard.ts`: opt-in asynchronous confirmation, existing native fallback and unload handling.
- `use-discard-dialog.tsx`: shared accessible confirmation dialog.
- `app-shell-root.tsx`: await confirmation before sign-out.
- `scripts/qa-appearance-dirty.mjs`: repeatable browser checks.
- `tests/settings-ui-browser/settings.spec.ts`: explicit confirmation for its intentional stale-form reload.
- `DESIGN.md`, `FEATURE_CHECKLIST.md` and this evidence record.

## Limits

Browser qualification uses installed Chrome. Same-document history interception uses the Navigation API, as the existing shared guard does; equivalent history behavior in other browser engines was not qualified. Refresh/close wording is controlled by the browser. No real accounts, live email, paid AI, production deployment, PostgreSQL RLS/concurrency qualification or human acceptance is claimed. A subsequent read-only subagent review found no actionable defects, and the user authorized a local commit. No push was requested.
