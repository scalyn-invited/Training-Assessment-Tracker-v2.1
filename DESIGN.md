# Design system — Training Assessment Tracker V2.1

## Timed learner assessments — 12 December 2026

Start opens a viewport-filling assessment and requests browser fullscreen. Each section introduces its title and instructions. Each question shows a countdown and a single Next action. On desktop, a read-only question grid shows progress. On mobile, the question count and countdown sit above the prompt. Move focus to the heading on each transition. The results link on the completion screen opens the submitted attempt’s review status or approved result.

## Development user switcher — 11 December 2026

The filter bar also includes Client, defaulting to All clients. Options are active, unsuspended test clients and remain independent of the current search/results. Selecting a client matches active memberships; combined client-role filters must match the role in that same client. Client selection resets pagination and Reset filters clears search, role and client together. Preserve an unavailable selected client as an explicit option with empty results rather than silently broadening the filter.

An explicitly enabled development-only banner identifies the active name/email and offers Switch user; Personal settings includes the same action. The shared dialog pairs name/email search with a Role filter (All roles, Global Admin, Client Admin, Coordinator, Learner). A semantic table shows User, Platform role, Client roles and Action. At 700px and below, rows stack with visible cell labels; all information stays available. Search and role filtering combine server-side before pagination, resetting to page one when either changes. Use existing Inter typography, semantic surface/text/border tokens, shared buttons, 44px targets and a 1040px maximum dialog with viewport margins. Preserve keyboard focus, search/load/error/empty/pagination states and existing unsaved-work guards. Other tabs show a blocking session-change dialog with an explicit reload action. Production never exposes these controls.

## Global Admin directory search — 10 December 2026

Clients, People & access and the retained Client account access directory use the user-approved 300 ms live-search debounce. Search/Enter applies immediately; Clear search clears only the query, retains other filters and returns focus to the search input. Reset pagination only when the applied query changes. Preserve applied searches, filters, tabs and pages in the URL, cancel pending typing on history navigation, and ignore superseded responses. The retained account directory uses separate `account_search` and `account_page` parameters so it can coexist with Clients filters. Show accessible result counts for both People tabs, keep loading/error feedback distinct from empty results, and retain the existing controls, responsive styling and access-management safeguards.

## Audit log empty states — 10 December 2026

For an unfiltered zero-total audit log, show “No administrative activity recorded yet” and explain that client updates and Global Admin access changes appear with their actor and reason. For zero matching events with applied filters, show “No events match your filters” and a shared Clear filters button. Evaluate applied filters, not draft input or unrelated URL parameters; pagination alone is not a filter. An empty out-of-range page with a nonzero total offers Return to first page. Preserve separate loading/error states, filter-preserving retry, result announcements and keyboard focus after clearing. Evidence: `docs/implementation/AUDIT_EMPTY_STATES_QA.md`.

## People mobile account metadata — 10 December 2026

In the People account-card layout (up to 800px), use `--ui-text-body` (14px) and 20px line height for names, emails, membership information, client-role badges, platform-role labels and row actions. Keep client roles beside the name or associated with each client; keep platform roles in the separately labelled Platform role section. Let long values and badges wrap, with avatars aligned to the name. At widths up to 360px, stack metadata labels above their values to avoid long narrow text columns. Separate multiple memberships with existing spacing tokens; do not truncate account information or change desktop typography. Evidence: `docs/implementation/PEOPLE_MOBILE_METADATA_QA.md`.

## Global Admin mobile action targets — 10 December 2026

Use the shared `--ui-touch-target: 44px` token for action minimum heights at viewport widths up to 1024px or on coarse-pointer devices. Apply the existing responsive action rules consistently across People, Clients, Audit, Settings, overview/shell and shared controls; pagination also keeps 44px-wide targets and wrapping gaps. Grow actual layout boxes, not overlapping pseudo-element hit regions. Retain current focus rings, action colours and labels. Above 1024px with a fine pointer, keep existing desktop density. Evidence: `docs/implementation/GLOBAL_ADMIN_TOUCH_TARGETS_QA.md`.

## Create client guidance — 10 December 2026

The existing Clients dialog uses Platform Appearance's required markers and help styles. Explain required markers, show “At least 8 characters” below Creation reason, associate help and field errors with inputs, and focus the first invalid field on Create client submission. Preserve nonblank directory names (maximum 160 raw characters) and reasons (minimum 8 trimmed, maximum 2000 raw characters), failure drafts, server authority and existing edit/suspension confirmation. Evidence: `docs/implementation/CREATE_CLIENT_VALIDATION_QA.md`.

## Canonical Global Admin directory — 10 December 2026

People & access → Global admins (`/platform/people?view=admins`) owns platform access management; `/platform/admins` redirects there. This user-authorized consolidation supersedes the separate legacy-admin layout below. Preserve the existing People table/mobile entries, Manage access dialog and server safeguards. The Global admins tab shows the active count and a secondary Appoint Global Admin action leading to All accounts with search focus; explanatory copy identifies Manage access → Global Admin access. Tab/search/page follow the URL, including same-route links and browser history. Reuse shared controls and spacing tokens. Inventory and evidence: `docs/implementation/GLOBAL_ADMIN_DIRECTORY_CONSOLIDATION.md`.

## Platform Appearance unsaved changes — 9 December 2026

Platform Appearance compares editable text, colour, theme, reason, selected logo and logo removal with the saved baseline. Reverted values are clean. Use the shared Dialog and semantic buttons for navigation confirmation: Keep editing receives initial focus; Discard changes uses the danger variant. Escape cancels, focus stays within the dialog and returns to the initiating control. Native beforeunload warnings cover refresh/close. Drafts stay in page memory only. Keep existing pending-operation protection, versioned saves, logo checks and audit reasons; failed saves retain inputs. Successful saves establish a new baseline before editing resumes. Evidence: `docs/implementation/PLATFORM_APPEARANCE_DIRTY_QA.md`.

## Client People directory — 7 December 2026

`/people` follows Client Admin Figma `6973:619`: 1040px content region, title/privacy copy, Add account action, section links with real counts, name/email search, assigned-role filter, avatar/name, role, status and Manage columns. Reuse the shared shell, controls, semantic theme tokens and original local 18px add/search/filter, 16px arrow and 6px status-dot exports. Keep 56px desktop rows with 44px action targets. The shared directory switches to labelled cards below 1270px; below 640px the toolbar stacks and inputs use 16px text. No dedicated People mobile frame was supplied.

Add account and section links retain existing account/administration workflows. Manage opens the matching authorized membership in the existing assignment dialog, after the shared shell mounts. Roles are current assignments, not inferred permission to private content; accounts without an assignment say so. Search and role filtering happen before pagination. Empty, loading, error/retry and denied-access states remain explicit. Evidence: `docs/implementation/PEOPLE_DIRECTORY_FIGMA_QA.md`.

## Assessments directory

`/assessments` uses Coordinator Figma frame `6973:506`: title/subtitle with author-only Build action, definitions card, assignment search/status toolbar and illustrated empty state. Use shared components and palette tokens, local 16px action arrows, 18px toolbar icons, 24px empty icon and 6px status dots. Real revision totals replace the example label. Preserve appeal routing and existing destinations. Tables become labelled mobile cards; filters stack below 640px. Show pagination only when needed. Evidence: `docs/implementation/ASSESSMENTS_FIGMA_QA.md`.

## Assessment proposal modals — Designer/Frontend handoff

The owner requested modal workflows on `feat/ai-import-assessment-generation`. Designer and Frontend agreed before implementation: replace the inline source panels with equal secondary **Import questions** / **Generate questions** entry buttons. Reuse `ui/dialog.tsx` through `assessment-builder/proposal-dialogs.tsx`; React owns only dialog chrome, while persistent imperative source controllers retain requests, previews and selections. Keep the island inside the builder authority/data lifetime, not a body portal. Host detachment closes dialogs without reopening on reattachment.

Each titled dialog has a visible Close button, title initial focus, existing native keyboard containment, guarded Escape routed to the same non-destructive close, and focus return to its visible connected trigger. Closing keeps page-memory work and explicitly does not cancel generation. Destructive clear, file replacement and revalidation warn before discarding/resetting review; dismiss preserves work. Source/actions, live feedback, question/answer selection and separately bordered assessment-wide rubric review remain ordered and independent. Existing native rubric overwrite confirmation remains mandatory. Open answers remain preview-only.

Use an 800px maximum width, viewport minus 32px and shared viewport-minus-48px height. Header/footer remain outside a single internally scrolling body; 24px desktop/16px mobile padding, wrapping actions and 44px coarse-pointer targets. Keep fixed five mixed English defaults and current difficulty controls; prominently label the only enabled path **Synthetic test only — not AI generation**, with no document-generation/Codex implication. No API, policy or saving/publishing changes. Local evidence and remaining limitations are recorded in `ASSESSMENT_JSON_IMPORT.md` and `ASSESSMENT_TOPIC_GENERATION.md`; implementation readiness is not overall acceptance.

## Topic proposal qualification — shared review

The Questions step adds an optional topic-generation panel using the existing semantic builder presentation and shared proposal actions. Label it explicitly as local deterministic synthetic qualification, not working AI: five mixed English questions, medium difficulty default, selectable difficulty recorded but not simulated. Only the fixed Cedar workshop safety topic is accepted. Expose action-specific Generate, explicit Refresh status and Cancel/clear; no automatic retries, append, rubric replacement, save or publication. Retain the same key/options after uncertain admission; definitive rejection allows correction. Preview-only open answers and separately confirmed assessment-wide rubric replacement remain unchanged. Shared work guards cover the new request/preview state. Policy and automated evidence: `docs/implementation/ASSESSMENT_TOPIC_GENERATION.md`; actual provider integration and human acceptance are not claimed.

## JSON question import — bounded proposal review

The approved first AI/import slice adds an optional JSON import panel within the builder's Questions step. It inherits the builder presentation adapter, semantic panels/fields/buttons, 16px group spacing, wrapping plain-text preview and 44px selection labels. Keep source selection, validation feedback, question selection and assessment-wide rubric review in that order. Loading is action-specific; validation failures retain the chosen file for explicit retry, and cancellation ignores late responses. Do not replace or auto-delete the initial blank question. Appending selected questions and confirmed rubric replacement are independent unsaved edits. Open-response suggested answers are explicitly preview-only, never learner content or stored model answers. No AI generation or document-source controls are exposed in this slice. See `docs/implementation/ASSESSMENT_JSON_IMPORT.md`; automated evidence is not human acceptance.

## Sign-in password visibility — 25 November 2026

Christian's updated sign-in frame `6984:3988` uses an eye/eye-off control inside the password field. `/login` opts into this shared PasswordField variant; other password forms retain their existing controls. Use the supplied local SVGs with semantic theme colors, accessible Show/Hide names, keyboard focus, reserved text clearance and 44px mobile targets. Authentication and recovery flow remain unchanged. Evidence: `docs/implementation/LOGIN_PASSWORD_ICON_QA.md`.

## Question prompt rich-text toolbar — 23 November 2026

Approved image-busy follow-up: while the prompt's image is uploading or processing, show the shared reduced-motion-aware spinner and phase label over its preserved content. Temporarily disable Tiptap editing, toolbar controls and open popovers. Keep this state per question across re-renders; other questions remain editable. Always unlock on completion/error and retain existing progress, scan authority and explicit retry. Do not replace this action state with an app-wide loading gate.

Approved direct-image follow-up: Insert image opens the native picker and selection immediately uploads/scans before cursor insertion. Default alt text is the filename without its final extension (bounded to the existing 500-character limit); select an image and use the compact Edit image alt text toolbar popover to change it later. Remove the entire former image disclosure and its separate upload action. Keep actual upload progress, scan status, errors and explicit retry immediately below the editor. Retain cancelled-picker state, mapped cursor position and per-question retry state across editor renders; never insert before scan readiness or steal another question's focus. Existing semantic control/popover styles and responsive targets apply unchanged. Local automated evidence is in `QUESTION_PROMPT_RICH_TEXT_QA.md`; this is not owner acceptance.

The owner approved the compact grouped-icon editor from local `proposed.jpg` and `support-flow.html#req-1047` for the assessment builder's Question prompt only, with a reusable component. Use `components/rich-text-editor/editor.js` and its CSS Module, shared semantic palettes, native top-layer popovers, keyboard focus/selected/disabled feedback and wrapping controls (44px coarse-pointer targets). Add image entry through the existing private upload/scan/alt workflow, code blocks, tables and text formatting; do not copy support-specific AI/saved replies/attachments. Existing author/save/publication and permission rules remain authoritative. Read-only preview and learner/history prompts share the content styles so newly authored tables/code remain readable; other editable rich-text fields are unchanged. The approved bounded server allowlist preserves formatting and canonical prompt limits without a schema change. See `docs/implementation/QUESTION_PROMPT_RICH_TEXT_QA.md` for local verification, authored-color contrast limits and pending human acceptance.

## Global design-system directive — 18 November 2026

The user supplied Bernie's instruction to use the Overview, Clients, People & access, Audit Log and Settings implementation on `ui/settings-figma` as the global visual system across every existing route. This directive supersedes the older restriction to a few platform routes and the requirement to preserve the old visual presentation. Preserve existing information order, actions, workflows, permissions, approval/scan/immutable-record/budget/N+2 rules, URLs, theme precedence and client branding. Ask before changing a workflow or inventing a different layout.

Use the current reference components and semantic tokens to establish reusable controls and a single authenticated shell, plus an appropriate guest layout. Migrate page contents, child dialogs and loading/empty/error states, not just navigation. Keep editor/assessment utilities until their consumers are replaced. Remove old presentation only after route coverage and consumer checks pass. UX Engine is available locally at `ux-engine-v2.4.0/agent-skills/`; use its design-system, visual-character, responsive and state-completeness instructions throughout. The earlier missing-package finding is resolved.

Implementation status: the global UI route and foundation checklist is locally complete. All 38 existing page routes and two shared recovery screens have bounded evidence; ApplicationShell is the sole authenticated shell, GuestShell covers guest/session flows, and RecoveryFrame covers error/not-found. Clients management now uses the shared Dialog and controls, completing the remaining native-dialog consolidation. The final audit checks 95 source files, 33 CSS Modules, 627 static references and eight compositions; no missing style references, unused-module candidates or missing route rows remain. Necessary editor/base utilities and all 55 referenced assets are retained. See `GLOBAL_UI_FINAL_QA.md`, `GLOBAL_UI_FINAL_AUDIT.json` and the route-by-route inventory. Earlier cleanup evidence remains in the shell-retirement, presentation-retirement and account-access QA records. Bernie's complete `codex/assessment-workflow-fixes` commit `e44b295` remains integrated through local merge `dffeacd`. This is local UI implementation/automated verification, not human acceptance, full V2.1 parity or production readiness. Bernie authorized the branch push and unmerged PR to `dev` on 20 November; dev reconciliation and fresh submission checks are recorded in `GLOBAL_UI_SUBMISSION_QA.md`. No deployment or merge is authorized. The earlier design sections below remain historical reference.

## Global character and world

People, evidence, accountable review. Preserve the existing Figma implementation's deliberately compact sans-serif hierarchy, cool navy surfaces, blue actions, tight control groups and bordered panels. Existing screen structure and copy remain authoritative; this is an extraction, not a new visual direction.

## Global typography

`--ui-font`: Inter, 'Segoe UI', sans-serif, using the existing locally installed/system fallback stack deliberately; no new network font dependency. `--ui-text-small` 12px, `--ui-text-label` 13px, `--ui-text-body` 14px, `--ui-text-control-mobile` 16px, `--ui-text-section` 20px, `--ui-text-title-mobile` 24px, `--ui-text-title` 32px. Preserve the reference's 24px mobile heading rather than changing it to a skill default. Weights 400/500/600; page titles use 40px line height (32px mobile), body 22px, labels 18px. Existing timestamp/code font treatments remain until their bounded migration.

## Global color tokens

The shared `components/ui/tokens.module.css` theme scope supplies reusable semantics. It inherits the existing theme resolver for light, neon, platform and client palettes; only the plain Dark theme applies the Figma navy override. Plain Dark base colors are defined at the root in `globals.css` so the initial canvas matches these scopes. Personal theme precedence and branding generation are unchanged. Legacy `--ov-*` names temporarily alias these semantics for reference screens.

- `--ui-background`, `--ui-surface`, `--ui-raised`, `--ui-text`, `--ui-muted`, `--ui-border`, `--ui-focus` alias the active `--bg`, `--surface`, `--raised`, `--ink`, `--muted`, `--line`, `--focus`. Light defaults remain #f4f8fb / #ffffff / text #203f59; dark values come directly from Overview: #070b16 / #0d1426 / #111a30 / #e9edf7 / #98a2bc / #1a2440 / #7baaff.
- `--ui-accent`: light #1d4668 via `--primary`, dark #2f6beb; primary actions only. `--ui-on-accent` inherits the theme's `--on-primary`, with #ffffff for plain Dark. `--ui-link` inherits `--primary`, dark #7baaff, to keep text links legible.
- `--ui-danger` / `--ui-danger-bg` inherit `--error` / `--error-bg`: light #991b1b / #fff1f1, dark #fca5a5 / #341b1b. Blue accent and red danger remain distinct.
- `--ui-warning` / `--ui-warning-bg`: light #855000 / #fff1cd, dark #fbbf4a / #2b2010, extracted from Overview notices.
- `--ui-success` / `--ui-success-bg`: light #146c45 / #e5f7ed, dark #4ade9a / #0f2a22, extracted from Clients badges.
- `--ui-sidebar`, `--ui-active`, `--ui-tertiary`, `--ui-glow` preserve the existing shell's sidebar, hover surface, supporting text and top gradient. `--ui-backdrop` #000a preserves native-dialog separation.

## Global radii and spacing

`--ui-radius-control` 8px; `--ui-radius-icon` 10px; `--ui-radius-panel` 14px; `--ui-radius-pill` 999px. These are the current reference values: compact controls, softer panel grouping, labeled status pills. One-pixel borders are the primary separator; shadows are reserved for existing floating menus.

`--ui-space-1` through `--ui-space-8`: 4px / 8px / 12px / 16px / 20px / 24px / 32px / 40px. This extracts the four-pixel rhythm: 8px within fields, 16px within sections, 24px between groups. Preserve existing 248px navigation and 800px shell breakpoint; table/form breakpoints remain feature-specific.

## Global states and status badges

Hover derives from `--hover`; primary hover uses the existing brightness treatment. Focus is 2px `--ui-focus` with a 3px offset, controls 2px. Disabled opacity remains 0.65 with a not-allowed cursor. Buttons retain explicit action-specific busy labels and native disabled behavior. Feedback uses alert for errors, status for completion; it does not discard values or invent automatic retries.

Status text always accompanies color. Measured reference contrast pairs: warning light #855000 on #fff1cd is 5.95:1; warning dark #fbbf4a on #2b2010 is 9.61:1; success light #146c45 on #e5f7ed is 5.78:1; success dark #4ade9a on #0f2a22 is 8.88:1. Dark primary #ffffff on #2f6beb is 4.75:1. Existing error ratios remain 7.56:1 light and 8.39:1 dark. Generated palettes require browser contrast checks; hardcoded dark overrides never apply to platform/client theme names.

## Global components and responsive rules

Shared controls live in `components/ui/`: Button (primary, secondary, ghost, danger), PageHeader, Panel, Badge, Input/Select/Textarea, Feedback, RouteTabs, native Dialog, DirectoryTable and Pagination. Preserve form attributes, refs, events, ARIA and existing workflows. RouteTabs uses navigation links and `aria-current`, not tab-panel keyboard semantics. Dialog retains native Escape/focus return and includes form fields in focus containment. DirectoryTable extracts the Clients base table and optional stacked rows at the existing 1270px breakpoint; all cells and their labels remain present. Feature CSS owns column widths, mobile sort controls and row actions. Pagination supplies wrapping navigation; callers retain page conditions, numbers, disabled state and URL behavior. This extraction is not evidence that every route uses these components yet.

At 800px and below, use 16px form controls and the reference 24px headings. On coarse pointers controls have a 44px minimum hit target. Headers, tabs and actions wrap; flex/grid children use min-width: 0; long labels wrap. Existing mobile navigation clearance and safe-area padding remain. Components are opt-in during migration so unverified routes do not receive accidental restyling.

## Shared application shell and account pages

Shared shell links and buttons use a 44px minimum hit area on every pointer type, derived from the 40px and 4px spacing tokens. Icons retain their visual sizes. Sidebar sections do not shrink on short screens; vertical scrolling and focus-outline clearance remain available. Shell target sizing does not apply to route content controls. Only the workspace-menu and personal-settings dialogs carry the explicit shellDialog ownership class; route dialogs retain their own control sizing and scroll padding.

`ApplicationShell` generalizes the reference shell for platform and learning workspaces. Preserve the existing navigation destinations, role predicates, client selection and account controls. Platform navigation keeps its five-item mobile bar; the longer existing learning navigation uses a labeled native menu dialog. The active page comes from the existing URL. The legacy authenticated branch stays only for routes awaiting bounded migration.

For `/platform/admins`, `/accounts` and `/account/security`, retain the current information order, form stages and confirmation actions. Use the shared PageHeader, Panel, native fields, buttons, password show/hide controls, feedback, dialog and stacked directory table. Panels use 24px padding (16px mobile), 24px between sections, 16px within forms and 8px inside password controls. No new account or assessment workflow is introduced. Account routes in the Learning workspace (`/accounts` and `/account/security`) follow the selected client's appearance and personal theme through `useBrand`, matching Overview and the other Learning pages (owner consistency correction `t_71fbc8b1`). Without a selected client they retain shared/platform appearance and remain accessible. `/account/link`, client selection and platform routes retain shared scope. The server snapshot, pre-body preference script and hydrated resolver use the same scope decision; no route-specific style overrides are introduced.

The visual change is deliberate: legacy generic panels and the second navigation treatment give way to the reference navy surfaces, blue primary actions, 14px body/32px desktop titles, 14px panels and compact labeled fields. Existing light/neon/generated palettes remain inherited. Private setup links, MFA keys and recovery codes must not enter screenshot evidence. Source: local UX Engine design-system, visual-character, responsive, state-completeness, restyle and form-ux instructions; evidence in `GLOBAL_UI_ACCOUNT_QA.md`.

Client selection at `/clients` reuses the same shared shell and panel/header/feedback/buttons while retaining the existing single-column list of client actions, loading/empty/retry copy and Back to workspace link. No new chooser layout, automatic selection rule or permission behavior is introduced. Long client names wrap within the existing shared button; coarse-pointer controls retain the shared 44px minimum. Selection remains a shared/platform branding surface.

## Client directory and administration

`/people` and `/administration` use the shared learning shell with the existing client-required loading/selection boundary. Client-scoped branding and personal theme precedence remain owned by the existing resolver. The People API remains restricted to client administration authority; the directory does not grant broader member access.

Keep administration's existing section order: team creation, people/assignments, coordinator allocations, training-record creation and promotion ledger. Replace presentation with shared panels, native fields/buttons, labeled stacked tables, pagination and dialogs while preserving all reason/version inputs, review stages, membership/sensitive-access confirmations and promotion request keys. Existing mock-only local-person choices stay mock-only. No new management workflow is introduced.

The shared form layout leaves hidden forms hidden, including enrolment review. Its low-specificity form rules let desktop search rows remain horizontal. Dialog sections use 16px gaps; actions/radio groups wrap with 8px gaps. Before: these surfaces used legacy global panels/tables/dialogs. After: the reference type scale, semantic palettes, 14px panels, 8px controls and compact responsive spacing apply to their contents and states. Evidence: `GLOBAL_UI_CLIENT_ADMIN_QA.md`.

## Client AI settings and Appearance

Figma Client Settings frames `6973:1324`, `6973:1539` and `6973:1805` supersede the earlier settings presentation below for client routes only. Share the Settings heading and Appearance / AI providers / Password route tabs. At desktop, Appearance has a flexible form column plus a 360px preview column, compact 48px theme tiles and paired fields. Stack columns below 1150px and fields below 640px. AI uses a provider registry and grouped task routes, retaining independent versioned saves and all current tasks instead of obsolete prototype status labels. Password uses a 560px maximum card, existing password controls and explicit session-revocation notice. Preserve real data, permission gates, theme inheritance, logo qualification and budget rules. Use existing semantic tokens, 14px panel/8px control radii and 24/20/16/12/8px spacing; mobile labels/help are at least 14px and inputs 16px. Platform appearance and authenticator management retain their existing surfaces. Evidence: `CLIENT_SETTINGS_FIGMA_QA.md`.

`/settings/ai` and `/settings/appearance` retain their existing section order and workflows inside the shared learning shell. AI settings use shared panels and native fields for the registry, task routes and uncertain-charge reconciliation. Keep exact routing versions, budget units, reload/charge confirmations, pending and disabled actions. No new provider or billing flow is introduced.

Client Appearance uses the same shared form layout and a scoped theme gallery and generated-preview component stylesheet. Before: legacy 16px workspace typography, generic panel/control radii and global gallery/preview selectors. After: the reference 14px body/32px desktop title, semantic navy/light/generated surfaces, 14px panels, 8px controls and 24/16/8px section/form/control spacing. Preserve the existing gallery's 135px minimum tracks and 72px swatches; at 800px use two gallery columns and one preview column. Preview colours still come from the existing palette generator, never the surrounding theme. Personal themes, inherited platform branding, client modes, native logo selection/removal and versioned saves are unchanged. Shared feedback and reload controls also apply to the existing platform Appearance consumer and require its regression suite. Evidence: `GLOBAL_UI_CLIENT_SETTINGS_QA.md`.

## Learning workspace Overview

`/dashboard` keeps the welcome, baseline message, account/journey pair, scoped plan cards and background receipts in their existing order. Replace the legacy hero/type treatment with shared navy/light/generated panels and the reference sans-serif hierarchy. Retain the two-column account/journey and plan grids on desktop; collapse them at the existing 800px breakpoint. Use shared PageHeader, Panel, Badge, Button and Pagination, 24px panel gaps/padding (16px mobile), 14px panels and 8px controls. Plan cards retain every status, team, member, duration and destination. Counts are still server-scoped; Global Admin does not gain learning access.

Background receipts uses shared presentation on Overview and training-record details. Its five-second polling, local-only receipt copy, error details and recovery remain unchanged. The previously hidden Overview hero illustration is removed. Retain legacy journey utilities while setup consumers remain; unused receipt selectors are now retired.

## Training-record directory

`/enrolments` retains its existing single-column search and record list, twenty-record pagination and permission-dependent destinations. Shared header, native search/buttons, panel, feedback and pagination use the global theme tokens. Record sections keep their title/member, raw status and current record/onboarding/learning links; unavailable private inputs retain the existing explanation. Use 16px record spacing, 8px within each record and 44px link targets for coarse pointers. Do not add a status filter or redesign the list into a new table. Correct repeated search loading with an explicit refresh trigger and use the existing sign-in destination for signed-out visitors; backend search and access decisions remain authoritative.

## Training-record details

`/enrolments/[id]` retains the existing action navigation, heading/status, two-column foundation/evidence panels and full-width background receipts. Panels stack at 800px. Use the shared title hierarchy, semantic palettes, 14px panels, 24/16px panel padding and 20px grid gap. File metadata/actions wrap within their panel; file controls use the shared borders, focus and 16px mobile type, with 44px coarse-pointer chooser/link targets. Summary-only access keeps its existing explanatory panel; detail/upload/manage flags remain server-owned. Preserve upload quarantine, error retention, refresh, local checks and receipt polling. No new confirmation, file deletion, offline flow or changed workflow is introduced. Both BackgroundReceipts consumers now use shared presentation; the temporary legacy branch is removed. Generic file-list styles still serve other routes; unused receipt and detail-grid selectors are retired.

## Onboarding

`/enrolments/[id]/onboarding` retains six input steps and the seventh review/create step, existing field order, schedule/KPI groups, review disclosures and native assessment/calendar confirmations. Use shared fields, buttons, panels, badges and feedback. Step buttons wrap with an explicit current-step state; schedule/KPI grids stack at 800px. Preserve the existing three KPI groups rather than introducing a new layout. Assessment uploads reuse the record file-control styling. Drafts remain page-memory only, with the same 800ms autosave and version checks. Register pending saves, changed inputs and calendar/curriculum reasons with the existing shared work guard so navigation, client switching and sign-out preserve work; the parent owns the curriculum reason guard. Signed-out visits use the existing login destination. Native field constraints, permissions, assessment confirmation, calendar versions, curriculum budget and approved history remain authoritative.

## Curriculum editor

`/enrolments/[id]/plan` retains block navigation, reference disclosures, lesson/rubric fields, version history, comparisons, full-baseline review and approval receipt in their existing order. Its generation request disclosure shares the same controls; generation progress remains a separate migration. Use shared headers, badges, panels, fields and buttons, wrapping block controls, 16px group spacing and two-column rubric/time/comparison groups that stack at 800px. Preserve all field constraints, version requests, permissions, confirmation text and immutable approved history. Register block edits, rationale, revision notes and pending saves/queues with the shared work guard. Signed-out visits reach login. Retire unused global step-nav, lesson, receipts and comparison selectors after checking consumers; retain review-section, file-list, preserve-lines and unrelated assessment/editor utilities.

## Generation progress

`/enrolments/[id]/generation/[runId]` retains its progress/budget panel followed by configuration/provenance, provider attempts and manual refresh. Use the shared header, panels, feedback and button with 24px section spacing and 16px panel spacing; keep ordered block entries and all provenance details. Wrap long provider/request identifiers without hiding data. Keep currency amounts together with tabular figures. The existing three-second queued/running polling, terminal-state notices, retained details on refresh failure and exact generated-version link remain. Signed-out visitors use the existing login destination. No new generation, retry, reconciliation or approval action is introduced.

## Document review

`/enrolments/[id]/documents/[fileId]` retains file/scan information, the untrusted-text notice, download/request actions, extraction status and read-only text, five review fields, save/confirm actions and attempt history in their existing order. Apply shared headers, panels, feedback and native controls with 24px section spacing, 16px field spacing, wrapping actions and 16px mobile inputs. Extracted text preserves whitespace and wraps long lines within the panel. Keep the original confirmation and reload prompts, scan/editability gates, polling, exact run/onboarding versions and source-bound receipt. Register dirty and pending work with the shared navigation guard; downloads in a new tab remain available. Signed-out direct visits reach login. Do not add automatic confirmation or AI actions.

## Learning delivery

`/enrolments/[id]/delivery` retains the member/title/status header, curriculum/progress links, activation/lifecycle controls, ordered block/lesson lists and submissions. Use shared headers, badges, panels, reason fields, buttons and feedback with 24px section gaps and 16px internal spacing. Lesson metadata stays below its link and wraps on mobile. Resume previews retain their existing nested articles and exact dates. ReasonAction opts into shared styling here while other consumers retain legacy presentation. Register reasons, changed preview weeks and pending decisions with the shared work guard; retain native activation, early-start, pause, completion and resume confirmations. Existing version, approval, capacity and completion rules remain server-owned. Signed-out visits reach login; session/data loading has scoped recovery.

## Learning lesson

`/enrolments/[id]/delivery/[blockId]/[index]` retains the lesson context, objective/content/rubric/resource panel, member response and quiz, supporting evidence, attempt history and coordinator quiz disclosure in their existing order. Use the shared shell, header, panels, fields, buttons and feedback with 24px sections, 16px internal spacing, 14px panels and wrapping prose/file names. Labels and controls retain native keyboard semantics and 44px coarse-pointer targets. Evidence presentation opts in here; the assessment response consumer remains unchanged until its own migration.

Preserve the 800ms autosave, newer edits during a save, exact draft versions, idempotent immutable submission, scan gates, five-file limit, answer indexes, final quiz publication and all API permissions. Register changed response/quiz inputs, a chosen upload and pending mutations with the shared work guard. Successful submission uses the existing confirmed-mutation receipt handoff. Signed-out visitors reach login. Do not introduce a new lesson layout or alter scheduling, attempt, approval or assessment rules.

## Submission receipt and review

`/enrolments/[id]/submissions/[submissionId]` preserves the submitted snapshot, evidence and quiz answers, integrity/rubric disclosure, feedback, grading history, human assessment, appeals and withdrawal in their current order. Use shared headers, panels, fields, buttons and feedback; 24px sections, 16px form spacing, wrapping integrity hashes and filenames, preserved response whitespace and native grouped radio/checkbox controls. Retain the existing rubric fieldsets and review disclosure rather than introducing a new layout. Mobile uses 16px controls and 44px coarse-pointer targets.

Keep every exact-version decision, pinned rubric, insufficient-evidence gate, provisional versus official result, native confirmation, immutable history, appeal authority and case-closure handoff. Shared work protection covers human assessment inputs and every reason/pending action. Polling continues only while a grade is queued and retains the current receipt on refresh failure. Signed-out visits reach login. Guest and other learning pages remain separate migrations.

## Progress and evidence

`/enrolments/[id]/progress` retains KPI cards followed by learning support, with evidence lineage, workplace observations, future definitions, adaptation review and support suggestions in their existing order. Use shared headers, panels, feedback, fields and buttons, 24px sections and 16px internal/form spacing. Preserve the existing three definition fieldsets and disclosures, including their full field set; do not invent a wizard or dashboard. Wrap lineage identifiers and long teaching content. Mobile fields use 16px type; coarse-pointer disclosures/controls retain 44px targets.

Missing samples remain nonnumeric; snapshots and observations retain their original definition and history. Future effective dates, comparability, human approval, exact proposal/base versions, N+2/freeze/started-block rules and member projections stay server-owned. Shared work protection covers observation/definition inputs, changed adaptation block selection, reasons and pending mutations. Queued background work remains safe to leave after the request completes. Preserve polling/retry and retained content on refresh failure; use separate support loading feedback. Signed-out visits reach login.


## Learning review queue

The 25 November 2026 bounded Figma update supersedes the earlier list-only presentation for `/learning-reviews`. Use desktop frame `7054:11807` and mobile frame `7054:14089` in Training Assessment Tracker (`eQejFiVgug5zmBTd9aVGHx`). Keep the existing shared application shell, role navigation, active client selection, account controls and theme precedence.

The page uses a client-aware Review Queue heading, an oldest-first guidance callout, Refresh, and a five-column shared DirectoryTable (Member, Learning plan, Attempt, Status, Open). At 1100px and below the same semantic table becomes cards with a full-width 44px Open link. Keep each record's member, plan, attempt and text status. No example records or "Example data" badge belong in the live page. Use the established 32px desktop heading, 26px mobile frame heading, 15px panel heading, 14px member names and 13px metadata; preserve shared semantic themes, borders, radii and 24px sections/16px card spacing. Seven downloaded Figma SVG masks retain their original 20px information, 16px desktop arrow, 18px mobile arrow and 6px status-dot dimensions while inheriting semantic colors.

Retain twenty-item pagination, fetched page/total information, Back to workspace and the separate native case-routing disclosures even though the sample mobile frame omits these controls. Preserve independent reviewer eligibility, case-only authority, reasons and confirmations. Shared work protection covers changed reviewer selections and pending/reason actions; routing reload failures retain forms. The displayed page remains tied to the fetched records during refresh or failure. This is a presentation change only: completed regrades, dashboard metrics and member-safe resolved-appeal explanations remain separate pending requirements. Historical evidence remains in `GLOBAL_UI_LEARNING_QUEUE_QA.md`; new evidence is in `REVIEW_QUEUE_FIGMA_QA.md`.

## Notifications and preferences

`/notifications` retains the client heading, Workspace link, account-wide email preference and scoped event list with twenty-item pagination. Use shared panels, header, radio fields, buttons, feedback and pagination. Preserve the existing notice link/date/status information, 24px sections, 16px records and 8px metadata spacing. Timestamp values remain together with tabular figures; long event text wraps. Coarse-pointer radio labels and notice links have 44px targets. Keep the synthetic sink and relay-acceptance explanation, exact preference payload and no new read/acknowledgment action. Shared work protection covers changed preferences and pending saves. Refresh errors retain current events and unsaved preference state; page controls operate on the displayed page.

## Assessment directory and appeal routing

Both tables place a horizontal ellipsis in the trailing Actions column. Draft definitions offer Edit draft. Published definitions offer Revise assessment and Assign assessment. Assigned rows offer Open assessment and link the title to the same destination. Use the design system's 24px icon, 40px table header, 56px baseline row height and 44px touch targets. The disclosure closes on Escape, outside interaction or scrolling its trigger offscreen.

`/assessments` retains the definition library, assigned-assessment list and independent appeal routing in that order. Shared directory tables retain every column and row action in labeled stacked rows below 1270px, matching the global directory rules. Keep separate twenty-item pagination and permission-dependent build/edit/revise/assign/open destinations. Use shared panels, header, buttons, select/textarea, feedback and pagination with 24px sections, 16px form gaps and wrapping titles/identifiers. Coarse-pointer links/disclosures have 44px targets; mobile fields use 16px type. Keep the native reviewer confirmation, required reason and case-only authority. Shared dirty/pending guards cover selections and reasons; paging and routing-refresh errors retain mounted forms. Keep entered reasons after successful assignment while marking that submitted value saved. Definition/assignment editors and response/review pages remain separate bounded migrations.

## Assessment response and review

`/assessments/assignments/[id]` uses the shared shell and visual system for sectioned answers, evidence, immutable submission history, results, file verification, human decisions and appeals. Preserve the existing information order, question references from the full pinned definition, section progression, autosave/retry semantics and native submission/decision confirmations. Shared panels use 24px padding (16px mobile), wrapping actions, 16px mobile fields and 44px touch targets. Keep the matrix container rules and native radio semantics; specific matrix-label rules retain alignment inside shared form styles. ResponseEvidence opts into its existing shared implementation. Review reason inputs join the existing dirty/pending guards; a confirmed appeal decision uses the shared committed-navigation helper. No scoring, release, scan, approval, N+2 or reviewer-independence rule changes.

## Assessment assignment form

`/assessments/definitions/[id]/assign` uses the shared application shell, PageHeader, fields, buttons, status badges and feedback. Preserve published-revision context, recipient mode/search/selection/confirmation, eligibility explanation and team rules in their existing order. Reuse 24px panel padding (16px mobile), 16px field spacing, wrapping rule actions and the native required confirmation checkbox. Status remains readable without color. Selections and pending mutations participate in the shared work guard; successful assignment acknowledges the submitted selection without removing it. Refresh failures keep the form and rules visible, with a separate retry. Stop/resume/retry preserve current API versions, eligibility and pinned assignments. No new assignment workflow or authority is introduced.

## Assessment definition builder

`/assessments/definitions/[id]`, including `new`, keeps the four authoring steps, sticky save/provenance header, section manager, question list/editor, rubric, readiness checklist, learner preview and private recovery comparison. The imperative editor applies the same native-control and panel classes as the shared React primitives through a small presentation adapter; generated matrix/preview fields use that adapter too. Feature CSS owns editor layout and rich-text/matrix behavior. Use shared 32px/24px titles, 20px section headings, 24px/16px panels, 16px internal groups, 8px controls and semantic palettes/focus/error states. Preserve the existing 1000px question-grid and 639px question-list/action breakpoints. Mobile editor/fields use 16px text, coarse-pointer controls use 44px targets and scroll clearance follows the measured sticky header. Do not flatten the editor into generic form layouts. Preserve existing saves, exact publication/recovery, answer-key privacy, scan gates, undo and shared work guards. Remove builder-only legacy styles after consumer checks; shared assessment matrix/response utilities remain until their consumers migrate.

## Guest sign-in and private account links

`/login` and `/account/link` opt into `GuestShell`, sharing semantic tokens, platform branding and the existing guest theme preference. Christian's Pre-login v2 frames supply the desktop split sign-in layout (560px brand panel, 380px form), centered 440px account card with 36px padding, 40px brand headline, 28px sign-in/mobile title, and 20px mobile page inset. These are explicit guest geometry extensions; the 800px breakpoint, shared navy/light/generated palettes, 14px panels and 8px controls remain. At mobile sizes the brand introduction and card border disappear; forms use 48px controls, 16px input text and bottom actions in normal flow, with safe-area padding. Long forms scroll without fixed controls covering fields.

Source frames: `6984:3988`, `7007:8148`, `7001:7171`, `7007:8206`, `7001:7574`, `7007:7854`, `7007:8356` in the supplied Figma file. Preserve the current combined MFA/recovery field, single-step password/confirmation form, recipient/client/expiry information, required invitation acceptance, show/hide controls and administrator-issued links. Forgot password expands the existing administrator guidance. Do not introduce email recovery, multi-step authentication or a fabricated strength/common-password result. Existing dynamic branding and accessible theme controls take precedence over static sample branding. The public context does not expose an environment value, so do not infer a sandbox badge from password authentication alone.

The account-link form registers dirty/pending work in page memory and retains inputs when rechecking the same credential. Fragment changes still clear the previous recipient and form; successful redemption removes the fragment. No passwords, tokens or MFA secrets are persisted in browser storage or screenshot evidence. Setup and shared error pages retain their separate migrations; login-specific legacy CSS still has setup consumers. Evidence: `GLOBAL_UI_GUEST_AUTH_QA.md`.

## Setup and installers

`/setup`, `/setup/local` and `/setup/hosted` use the shared GuestShell with SetupFrame, semantic panels, fields, passwords, buttons, badges and feedback. Christian's setup frames `7001:6540`, `7001:6636`, `7001:6749`, `7001:6860`, `7001:6962` and `6984:3323` supply the 810px stepper region, 640px card/32px padding, 24px title, 14px radius and 560px completion card/36px padding. Keep actual dynamic branding and guest theme precedence. Below 800px the stepper wraps into three columns, paired fields stack, card padding is 20px and fields/buttons retain 48px height and 16px input text. This is a responsive adaptation of desktop setup frames, not a claim of supplied mobile setup frames.

Preserve the legacy initializer's existing stages and the installers' token, requirements, database, administrator, review, progress and completion behavior. Requirements and progress are actual API values: four saved installation stages and, locally, 25 fixture steps. Do not invent the prototype's optional checks, percentage, separate connection-testing flow or edit shortcuts. Local PGlite remains local-only; hosted setup uses PostgreSQL. Preserve private review summaries, empty-database protection, retry, pause/resume, automatic local runtime handoff and hosted restart guidance. Dirty/pending forms use the existing work guard; same-step reload preserves mounted entries and the selected database engine. Retire obsolete login-grid, login-panel, intro-heading, steps and journey-steps rules only after their last consumers move; shared mobile-grid rules remain.

Bernie's response forwarded by the user confirms preserving the current authentication flow; Christian's additional authentication workflows are future work. This resolves the earlier guest-auth clarification, without implying human acceptance of the implemented UI. Setup evidence: `docs/implementation/GLOBAL_UI_SETUP_QA.md`.

## Shared recovery and root redirect

`error.tsx` and `not-found.tsx` use the standalone RecoveryFrame with shared semantic tokens, PageHeader and button/link styles. Retain the existing single-column title, explanation and one recovery action; do not add navigation, account information or inferred permissions. The frame has no session or branding fetch dependency. It inherits the document's resolved theme and palette without overwriting preferences; a fresh document before appearance resolves retains the existing root default. Keep 32px/24px headings, 14px text, 24px section gaps, existing 1260px content maximum and 20px mobile inset. Mobile/coarse-pointer actions have 48px targets. Focus the main landmark when the fallback mounts; keep the root skip link functional.

The error action uses the installed Next.js `retry` callback to refresh and reset the boundary; `reset` is still supported but does not itself refresh. Preserve the existing error copy and never render exception details. Not-found keeps its `/` return link, framework 404 and noindex behavior. `/` remains the unchanged redirect to `/dashboard`; session/client/role destinations are not redesigned. Evidence: `docs/implementation/GLOBAL_UI_RECOVERY_QA.md`.

## First-paint appearance initialization

FOUC-QA-04: SPA destination content is gated on current route/account/client appearance authority. While unresolved, use the existing RecoveryFrame and tokens with an explicit nonblank “Opening workspace” state and retry on failure; do not show destination branding or children. Commit resolved palette, theme and branding together before paint. Discard obsolete authority on scope changes, including A -> B -> A, and reject late/out-of-order responses. Keep same-authority refresh inputs mounted and preserve the existing fresh-document first-paint/503 policy. See `docs/implementation/SCOPED_APPEARANCE_TRANSITION_FIX.md` for RED/GREEN evidence and limits.

Appearance is resolved per document through the existing API before rendering; server palettes and the configured theme are delivered with the root. A parser-blocking, allowlisted local-storage override applies the existing guest/shared account preference before body paint. Client personal preferences remain server-owned. The request snapshot is not a navigation cache and is invalidated after navigation or appearance changes. Session loading is not treated as an anonymous identity.

Plain Dark's existing navy base tokens now live on the document root, covering canvas, gutters and recovery as well as shells. Shared accent/status tokens and all existing light/neon/generated palettes retain their values. No OS-following System mode is added. If authoritative appearance is unavailable, a bounded request deadline falls back to the existing visible retry path rather than an indefinite blank screen; unavailable generated/default appearance is explicitly not guaranteed to match its eventual successful retry. See `docs/implementation/FIRST_PAINT_FIX.md` for evidence and qualification limits.

## First-paint geometry rework (t_9ea2df68)

The sign-in main region reserves a 500px minimum desktop footprint, verified against the existing password form, from the first document paint. This is a minimum, not a fixed height: MFA, errors and expanded help grow naturally; at 800px and below the existing fluid mobile layout is unchanged. The guest theme label reserves 14ch for existing labels during hydration, preventing Loading-to-Dark control movement. These are bounded loading-geometry corrections, not new layouts. At short desktop heights the footer remains below the fold, as in the previous settled layout. Generated appearance outage disposition is now explicitly approved only for fresh branding-503 documents with known scoped platform-dark intent: use built-in navy Dark, preserve preference, show unavailable/Retry UI, and restore authoritative appearance on recovery. Recovery palette/branding change is permitted; never label fallback tokens authoritative or cache identities/palettes. Other outage cases are not covered by this exception. See `docs/implementation/FIRST_PAINT_REWORK.md`.

## Theme picker popover

The theme picker keeps its existing labels, palette dots, typography and selected treatment, but opens a native top-layer popover rather than expanding the sidebar. Reuse the current bordered/shadowed floating-options styling; keep token inheritance inside the owning shell/dialog. Clamp the panel to the viewport with 8px clearance, use the larger available vertical side of the trigger, and scroll options internally. The minimum preferred width is 224px (existing sidebar control scale), shrinking on constrained viewports. Preserve legitimate sidebar scrolling, native button/pressed semantics, Escape and outside-click dismissal, trigger focus restoration and focus on deliberately clicked outside controls. Saving and recovery feedback belongs inside the overlay. See `docs/implementation/THEME_POPOVER.md`; independent QA and human acceptance are not implied.

## Historical design record

The sections below retain the earlier scoped design decisions. The global contract above governs new UI work.

## World
Employee learning, assessment evidence and accountable human review. Apply the supplied Figma visual character while preserving existing workflows and information architecture.

## Overview UI exception — 17 November 2026

The user authorized the supplied Figma desktop frame `6939:1670` and mobile frame `6939:4740` in file `eQejFiVgug5zmBTd9aVGHx` for the `/platform` Overview, following Bernie's approval to proceed with UI work. Its scoped layout uses a 248px desktop sidebar, a workspace menu and mobile bottom navigation. The dark palette follows the frames; existing light, branded and personal theme behavior remains available. Existing workflows and permissions remain authoritative, and other pages retain the V2 layout. Interim destination/count/activity decisions are recorded in `docs/implementation/OVERVIEW_UI_QA.md`; these are implementation assumptions, not completed team acceptance.

## Clients UI exception — 17 November 2026

The user authorized continuing with the Clients desktop frame `6939:1831` and mobile frame `6939:4866` in the same Figma file while userflow work continues. `/platform/clients` shares the Overview shell with Clients selected. The directory uses a desktop table and stacked mobile entries, original exported icons, real counts, native search/status controls and existing guarded dialogs. Sorting, pagination and account-access management remain available; the latter is expandable and opens through the People & access link. Interim choices and intentional accessibility differences are recorded in `docs/implementation/CLIENTS_UI_QA.md`. Other routes keep their current layouts. This does not imply acceptance of the pending userflow.

## People & access UI exception — 17 November 2026

The user authorized building Figma desktop frames `6939:2013`/`6939:2352` and mobile frames `6939:5012`/`6939:5326` in file `eQejFiVgug5zmBTd9aVGHx`. `/platform/people` shares the Overview/Clients shell and presents All accounts and Global admins directories. Existing account creation/invitation and guarded client/platform role mutations remain authoritative. The existing directory GET adds an optional admin view, current grant/eligibility fields and unfiltered tab totals; mutation rules are unchanged. Interim userflow choices and automated evidence are recorded in `docs/implementation/PEOPLE_ACCESS_UI_QA.md`. This does not imply team acceptance of pending userflows.

## Audit Log UI exception — 17 November 2026

The user authorized Figma desktop `6939:2491` and mobile `6939:5430` in file `eQejFiVgug5zmBTd9aVGHx`. `/platform/audit` shares the platform shell with Audit selected and presents UTC date groups, responsive event rows, filters and a read-only details dialog. Existing audit GET semantics, approved change-field projection, permissions and 25-event pagination remain authoritative. No audit records, API or mutation behavior changed. Details and evidence are in `docs/implementation/AUDIT_LOG_UI_QA.md`.

## Settings UI exception — 17 November 2026

The user authorized Figma desktop frames `6939:2692`/`6939:2861` and mobile frames `6939:5599`/`6939:5741` in file `eQejFiVgug5zmBTd9aVGHx`. `/platform/settings` and `/platform/settings/status` present Appearance and System status in the shared platform shell; `/platform/appearance` remains a working alias. Existing versioned branding saves, logo rules, audit reasons, personal theme precedence and status APIs remain authoritative. The profile button opens personal settings so mobile themes and account security remain reachable. Evidence and interim placements are recorded in `docs/implementation/SETTINGS_UI_QA.md`; this does not imply acceptance of the pending userflow.

## Typography
Use the existing Inter, "Segoe UI", sans-serif stack (Inter only where installed; no external font request), with Georgia for the existing learning hero. Current workspace override: body 16px, mobile inputs 16px, headings 32px (27px below 800px), hero 36px desktop and 30px mobile. Preserve source hierarchy rather than introducing a new brand.

## Color
Light: --bg #f4f8fb, --surface #ffffff, --ink #203f59, --muted #586e80, --primary #1d4668, --on-primary #ffffff, --error #991b1b, --error-bg #fff1f1.
Dark: --bg #0a0a0a, --surface #171717, --ink #fafafa, --muted #a3a3a3, --primary #e5e5e5, --on-primary #171717, --error #fca5a5, --error-bg #341b1b.
Neon cyan/emerald/amber and per-client branding retain the source stylesheet tokens. Blue action color is distinct from red destructive/error state.

## Radii
Source buttons 6px, navigation 8px, panels 12px, hero 15px. Retain existing shapes.

## Spacing
Base 4px. Scale 4/8/12/16/24/32/40/48/64px. Compact controls within groups, generous separation between task sections. Existing 240px sidebar and responsive collapse remain authoritative.

## States
Hover uses --hover; focus is 2px --focus with 4px offset; disabled controls use 0.65 opacity and not-allowed cursor. Pending buttons show operation-specific text and aria-busy. Errors preserve entered values and offer retry.

## Status and badges
Light error #991b1b on #fff1f1: 7.56:1. Dark error #fca5a5 on #341b1b: 8.39:1. Neutral status uses --ink on --surface (light 10.96:1; dark 17.18:1). Status always has a text label. Ratios must be recalculated for dynamic client palettes.

## Components and voice
Retain source panel, button, field, table and navigation classes. Action labels use sentence case and concrete verbs. Each screen retains its existing primary action. New optional MFA controls follow the same settings patterns.

## Responsive behavior
Under 640px: single-column forms, 16px inputs, controls at least 44px for coarse pointers, no page-level horizontal overflow. Wide matrices may scroll in a named region. Preserve readable labels and reachable recovery controls.

## Assessment submission review

On the assessment assignment detail page, authorised Coordinators see the submitted attempt alongside rubric weights and grading status. On small screens the panels stack in reading order. The scoring link precedes submission history and leads to human review. Only the latest attempt opens by default for reviewers. While its decision is current, learners see the resolved outcome and its learner-facing message under **Explanation from your Coordinator**. The reviewer enters the private decision rationale in a separate field.

## Client Admin learning workspace

The selected-client dashboard uses three columns of counts on desktop and two on mobile. Mobile reading order is the privacy notice, counts, attention items, quick links, then activity. Unavailable counts show a dash. The activity list uses the signed-in recipient’s authorised notices. Scoped training plans and receipts open on demand.

Client-scoped routes show the active client in the shared navigation under Client. The control opens a menu with Choose your client, which leads to the authorised client list. On small screens the client control sits beside Menu. Platform administration keeps its workspace label.
