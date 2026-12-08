# PR 21 CI integration corrections

8 December 2026. PR base: `dev`; original head: `5f7a752`.

The initial GitHub assessment workflow rejected the four new builder SVG assets because its synthetic transport permits only explicit requests. The fixture now serves those exact same-origin GET paths from checked-in assets; all other unexpected requests still fail. The shell journey also expected the previous People page heading and now checks the current exact heading, preserving its client-switching and record-isolation assertions.

Local isolated workflow rerun reported 22 passed (37.1 seconds), including lost-publication reconciliation, stale saves, navigation guards and pinned content. The first sandbox run failed with esbuild filesystem access denial. The rerun outside that sandbox completed all assertions; PowerShell reported a nonzero command exit with native warning output, so remote CI remains the clean-exit authority. The local shell attempt could not render Next.js because the worktree dependency junction resolves outside its Turbopack root; this attempt is not passing evidence.

Changes are confined to tests and this evidence note. The original checkout's uncommitted Client Settings work is excluded. No human acceptance, merge or deployment is claimed. Final CI results are recorded on PR 21 for its exact head.

Both GitHub assessment workflow runs passed at `1ab1e90`. The next shell assertion exposed a second stale selector: the suffix match for a person's name also matched the new `Manage <name>` action cell. Both desktop/mobile assertions now use the exact person-cell accessible name, retaining the positive and negative client-scope checks.
