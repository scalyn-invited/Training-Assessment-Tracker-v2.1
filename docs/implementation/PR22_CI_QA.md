# PR 22 CI selector corrections

9 December 2026. Initial head: `b2eec75`.

Both main verification runs passed typechecks, domain tests, PostgreSQL qualification and build, then failed in `tests/browser/foundation.spec.ts` because the client Appearance dropdown was still located by the previous `Default theme` label. The test now uses `Client default theme`; the platform Appearance assertion remains unchanged. The later AI settings assertion now checks the current `Provider registry` heading instead of the previous page heading.

These changes preserve real branding saves, personal/default theme precedence, route saves and the rest of the integrated journey. No application behavior, assertions about persisted state, permission checks, timeouts or retry counts are weakened.

The local core journey uses a temporary runner pointing at `overview-browser-start.ts` for isolated synthetic database/storage and disabled live integrations. Its first startup attempt used the temporary configuration directory as cwd; setting the repository cwd corrected that harness issue. Final local and remote results are recorded in PR 22 against its final head. Existing generated TypeScript files and separate worktrees are excluded.

No merge, deployment or human acceptance is claimed.
