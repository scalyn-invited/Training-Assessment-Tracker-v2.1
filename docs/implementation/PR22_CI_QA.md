# PR 22 CI selector corrections

9 December 2026. Initial head: `b2eec75`.

Both main verification runs passed typechecks, domain tests, PostgreSQL qualification and build, then failed in `tests/browser/foundation.spec.ts` because the client Appearance dropdown was still located by the previous `Default theme` label. The test now uses `Client default theme`; the platform Appearance assertion remains unchanged. The later AI settings assertion now checks the current `Provider registry` heading instead of the previous page heading.

These changes preserve real branding saves, personal/default theme precedence, route saves and the rest of the integrated journey. No application behavior, assertions about persisted state, permission checks, timeouts or retry counts are weakened.

The local core journey uses a temporary runner pointing at `overview-browser-start.ts` for isolated synthetic database/storage and disabled live integrations. Its first startup attempt used the temporary configuration directory as cwd; setting the repository cwd corrected that harness issue. Final local and remote results are recorded in PR 22 against its final head. Existing generated TypeScript files and separate worktrees are excluded.

No merge, deployment or human acceptance is claimed.

## Routing accessible-name review correction

The routing button now has the accessible name `Save routing for [task]`, starting with its visible `Save routing` label while retaining task context. Updated both the core journey and dedicated AI Settings selectors. Routing behavior and permission/version checks are unchanged.

Server/web typechecks passed. The dedicated AI Settings browser scenario reported 1 passed (2.8 minutes total, 1.7 minutes scenario), exercising real saves, stale versions, unavailable providers, billing holds, role boundaries and failure recovery. Local synthetic database/storage were isolated and live integrations disabled. PowerShell reports native warning output separately; remote CI verifies clean workflow completion on the final head.

Follow-up: the current CI Settings job does not include the dedicated Client Settings Appearance, AI and Password suites. Add those suites to CI separately; this local AI pass does not establish that they run in CI.
