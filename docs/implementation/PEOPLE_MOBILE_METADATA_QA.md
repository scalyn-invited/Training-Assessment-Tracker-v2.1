# People mobile account metadata — 10 December 2026

## Baseline and changes

Read project/scoped instructions, checklist and DESIGN.md; applied UX Engine audit/responsive guidance. Isolated browser measurements at 320px and 390px confirmed 12px email/client-role/badge text and 13px membership/platform-role/action text, with names already 14px.

The existing card breakpoint (800px) now uses the shared 14px body token and 20px line height for meaningful account metadata and row actions. Names retain their stronger weight and colour. Badges may wrap inside their available width. Avatars align with the beginning of the name. Separate membership entries use the existing 8px spacing token. Below 361px, membership and platform-role labels sit above their values so long information can use the full card width.

Client-role and platform-role rendering is untouched: single-client roles remain beside the account name, multiple-client roles remain under the corresponding client, and Global Admin / Inactive Global Admin / Standard account remain in the separately labelled Platform role section. No fields are hidden, truncated or reclassified. Above 800px, existing desktop typography remains unchanged. No API or permission logic changed.

## Verification

Repeatable script: `scripts/qa-people-metadata.mjs`, against disposable QA ports 3124/3125/55444. `QA_BASELINE=1` records the before state. The script supplies response-only fictional directory fixtures and blocks post-login mutations; no real names, email addresses, accounts or memberships are changed.

Fixtures include a long multiword name, a long unbroken name, long valid-format emails, three memberships with long and unbroken client names, multiple client roles, Member fallback, active and inactive Global Admin labels, Standard account and no-membership text. Checks cover both All accounts and Global admins tabs.

At both 320px and 390px, all measured card text is 14px; text stays inside cards and the page has no horizontal overflow. Role locations and labels are asserted, as are badge clipping, axe accessibility, Manage access activation with Enter and Escape dismissal. Desktop email typography remains 12px at 1440px. Existing 44px mobile actions are retained.

The final full check passed and exited 0 with zero mutations. Before/after screenshots were visually inspected; final cards were positioned clear of the fixed mobile navigation for capture. Changed-file formatting and `git diff --check` passed. The CSS compiled through the isolated Next app; no TypeScript or domain implementation changed.

The 320px long multi-membership fixture decreased from 568px to 544px tall despite larger text, because stacked labels give values more width. At 390px that stress fixture grows from 424px to 496px as larger text wraps; ordinary account cards grow from 189px to 203px. No fixed card heights or clipping are used. Screenshots and measurements are under `output/playwright/people-metadata/`.

## Changed files and limits

- `apps/web/app/platform/people/people.module.css`: scoped mobile typography, wrapping, spacing and alignment.
- `scripts/qa-people-metadata.mjs`: isolated fixture/browser verification.
- DESIGN.md, FEATURE_CHECKLIST.md and this evidence record.

This is browser-emulated viewport QA, not physical-device or human acceptance. No real records, permissions, mail, deployment, commit or push changed.
