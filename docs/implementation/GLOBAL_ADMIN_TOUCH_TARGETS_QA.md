# Global Admin mobile touch targets — 10 December 2026

## Baseline and implementation

Read root/scoped instructions, checklist and DESIGN.md, then applied UX Engine audit/responsive guidance. Browser measurements before editing confirmed People Manage access at 32px and Add account at 36px at widths 320, 390, 768, 1024 and 1440px. No baseline horizontal page overflow was detected. The existing 44px rules were gated only on `pointer: coarse`, leaving narrow fine-pointer/responsive-browser viewports compact.

Added the shared `--ui-touch-target: 44px` size token and extended the existing touch rules to `(max-width: 1024px), (pointer: coarse)`. Shared primary/secondary/ghost/danger buttons, route tabs and form controls use the token. People row actions, Add account and pagination use their existing variant rules, with pagination gaps using shared spacing. The same existing responsive rules in Clients, Audit, Settings and overview/shell use the token and breakpoint. No per-row overrides, overlay hit regions, component markup, permission logic or data mutations were introduced.

Existing colours, borders and labels preserve action hierarchy. Focus outlines remain unchanged. Fine-pointer desktop widths above 1024px retain their compact styling; coarse-pointer devices retain large targets at any width. Shared control improvements also apply to other workspaces using those components at these responsive sizes.

## Verification

The full browser matrix passed: all four requested phone/tablet sizes, dialogs and pagination, no visible action overlap or horizontal overflow, focus/axe checks, unchanged fine-pointer desktop sizes, and coarse-pointer targets at 1440px. Zero mutation requests were made. The 320px and 1024px access-dialog screenshots were visually inspected for readable layout and visible focus indicators.

`scripts/qa-global-admin-touch.mjs` runs against the disposable local QA app on ports 3124/3125/55444. It blocks post-login browser mutations and checks:

- 320, 390, 768 and 1024px: People actions, account cards/table, pagination navigation, access dialog, Clients actions and create/manage dialogs, Audit actions, Settings actions and Overview actions.
- All measured action heights at least 44px; no overlapping action rectangles or horizontal page overflow.
- Visible keyboard focus rings, Escape dialog dismissal, and desktop/mobile axe checks on access dialogs.
- 1440px fine-pointer desktop: Manage access remains 32px and Add account 36px; coarse-pointer at the same width receives 44px targets.
- Zero account/client/access mutations. Database, storage and web build snapshot are isolated; email and live AI are disabled.

Measurements and screenshots are saved under `output/playwright/global-admin-touch/`. The initial baseline attempt ran before API readiness and was retried after startup; the successful baseline measurements above are from the running app.

The first verification run reported a false overlap involving controls inside collapsed `<details>` sections. The measurement harness was corrected to exclude those nonvisible controls before rerunning; no product layout change was made for that report. Styles compiled through the isolated Next app, changed-file Prettier checks passed, and `git diff --check` passed. This CSS-only change does not alter TypeScript or domain behavior.

## Changed files and limits

- Shared UI `tokens.module.css` and `controls.module.css`.
- Platform `people`, `clients`, `audit`, `settings` CSS modules and `overview.module.css`.
- `scripts/qa-global-admin-touch.mjs`, DESIGN.md, FEATURE_CHECKLIST.md and this evidence record.

This is browser-emulated viewport/pointer verification, not a physical-device or human acceptance sign-off. No real records, permissions, live mail, deployment, commit or push changed.
