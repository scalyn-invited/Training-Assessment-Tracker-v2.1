# Assessment Builder section workspace

15 December 2026 · local development · based on d964a47

The nested outline split attention between a cramped question list and one editor. The Questions step now starts on All questions. The left navigation filters by section. The main area keeps summaries and editing fields together, with independent controls for section visibility and question expansion. The existing Details, Rubric and Review steps remain available.

## Visual evidence

The [baseline](screenshots/assessment-builder-integrated/phase3-outline-1440.png) shows the original builder. The new captures use isolated synthetic drafts, including different content and question counts.

- [All questions](screenshots/assessment-workspace/overview.png), [section view](screenshots/assessment-workspace/section.png), [empty section](screenshots/assessment-workspace/empty.png) and [collapsed section](screenshots/assessment-workspace/collapsed-section.png)
- [Two expanded editors](screenshots/assessment-workspace/multiple.png), [editing fields](screenshots/assessment-workspace/expanded.png) and [validation focus](screenshots/assessment-workspace/validation.png)
- [Section menu](screenshots/assessment-workspace/section-menu.png), [question menu](screenshots/assessment-workspace/question-menu.png) and [utility tooltip](screenshots/assessment-workspace/tooltip.png)
- [Light](screenshots/assessment-workspace/light.png) and [dark](screenshots/assessment-workspace/dark.png) with all editors collapsed
- Long prompts and wrapped section names at [1920px](screenshots/assessment-workspace/all-1920.png), [1440px](screenshots/assessment-workspace/all-1440.png), [1280px](screenshots/assessment-workspace/all-1280.png), [1024px](screenshots/assessment-workspace/all-1024.png), [390px](screenshots/assessment-workspace/all-390.png), [320px](screenshots/assessment-workspace/all-320.png)

## Design review

Inspected the [design system](https://www.figma.com/design/eQejFiVgug5zmBTd9aVGHx/Training-Assessment-Tracker?node-id=6998-4414) with Figma MCP. The reference supplies foundations and patterns. The grouped workspace follows the supplied wireframe. Inter styles use 15/20 semibold group headings, 14/20 medium summaries, 13/18 medium menu actions and 12/16 captions. The layout keeps the section rail between 240 and 280px on desktop and uses Show sections at 800px and below.

The builder presentation adapter supplies shared buttons, panels and form fields. The palette comes from the existing UI surface, raised, active, text, muted, link, focus, danger and border variables. The strong popover border blends border and muted tokens. Inline SVG follows the workspace icon convention with Material-style checklist, unfold, fold, expand, drag, more, add, move, copy, edit, preview and delete shapes. These are local paths, without a new icon font or dependency.

Native auto popovers use the positioning helper extracted from WorkspacePopover. They sit above scrolling containers. The grouped button list uses native activation and adds arrow keys, Home, End, Escape and Tab. Section numbers double as reorder handles. Moving questions is also available through the action list. Question numbers are global to match the learner and preview references.

## Implementation scope

- apps/web/app/components/assessment-builder/markup.ts defines the section rail, toolbar and workspace hosts.
- apps/web/app/components/assessment-builder/builder.js owns the view, expansion sets, editor registry, scoped fields, validation and the existing draft actions.
- apps/web/app/components/assessment-builder/workspace.js supplies icons, tooltips and action popovers.
- apps/web/app/components/ui/assessment-builder.module.css styles the workspace.
- apps/web/app/components/position-popover.ts and workspace-popover.tsx share viewport positioning.
- Browser scenarios cover authoring, capacity, preview, import and generated proposals. Prompt-editor and appearance test selectors now expand the initial card before typing.

The original workspace run used the former 30-question limit. The current maximum is 150 questions. There is no per-question points field. Multiple choice keeps equal weighting, open responses use the rubric and self assessments remain ungraded. The existing matrix requirement, manual saving, publication, media scanning and authorization rules remain in place. The capacity update changed application validation without a database migration.

## Verification

Local Chrome tests use separate snapshots, ephemeral PGlite databases and private storage. Live providers and outbound mail remain disabled. The 10, 50 and 100 question stress fixtures intercept reads. The 150-question test uses real draft saves and readback.

- 117 assessment tests across 13 Vitest files passed, covering definitions, permissions, assignments, responses, timing, review, scoring, media and proposals.
- Eight readiness checks passed. Server and web type checking passed.

All five Playwright suites exited successfully using the assessment-builder-ui, assessment-capacity, assessment-import, assessment-topic and assessment-preview configurations. JSON import, synthetic generation and unsaved learner preview passed, including section preview and timers. The builder suite exercised validation, question types, section and question creation, duplication, delete and undo, drag cancellation, cross-section moves, section reordering, answer keys, save conflicts, immutable publication and pinned learner order. It also checked simulated media-processing failures and retry. This does not qualify a live scanner. Axe checks covered the authoring flow, including open action popovers, at desktop and mobile widths. The additional prompt-editor and temporal appearance scenarios were updated but were not run independently.

### Capacity and interaction timings

The 150-question rerun opened and checked the last question in 202 ms. Clearing its prompt and returning through Review took 1,292 ms. Save, reorder, section removal and undo passed.

The original 30-question run opened the last card and checked its content in 212 ms. Clearing the prompt and following the Review fix back to the editor took 751 ms. The scenario verified two successive section removals and undo operations against persisted data.

| UI-only question count | Expand all | Collapse all |
| --- | ---: | ---: |
| 10 | 654 ms | 254 ms |
| 50 | 2,331 ms | 786 ms |
| 100 | 8,973 ms | 3,615 ms |

These elapsed times include Chrome automation and assertions, with another browser test running locally. They are observations from one run. The 100-editor stress case has a noticeable delay. Each expanded card mounts a full rich-text editor. Collapsed cards mount none. Saved 50- and 100-question assessments remain unsupported.

### Visual observations

Reviewed the running app captures against the Figma typography, palette and navigation patterns. Corrected a wrapped group heading that left the chevron on its own line, moved navigation and rearrangement fields below the prompt, and removed duplicate validation feedback. Confirmed the fixes in updated captures. The capacity test checks document width and popover bounds at 1920, 1440, 1280, 1024, 390 and 320px. The 390px touch context checks access to actions without hover.

## Acceptance checklist

- [x] Section-only navigation, default All questions and individual section views
- [x] Grouped summaries, separate section and question disclosure, multiple open editors
- [x] Expand all and Collapse all scoped to the visible questions, with disabled states and keyboard tooltips
- [x] Section and question popovers, viewport containment, outside dismissal, Escape and keyboard navigation
- [x] New question expansion, destination choice, unsaved edits across filters and draft readback
- [x] Automatic error reveal and focus, responsive navigation, light and dark inspection
- [x] UI performance exercised at 10, 50 and 100 questions
- [x] Import, synthetic generation and isolated learner preview
- [x] Drag-and-drop, keyboard reordering, duplication, editing, delete and undo
- [x] Layout and typography compared to the Figma foundations, with local SVG adaptation described above
- [x] Running-app screenshot review, Chrome accessibility automation and authoring regression
- [ ] Physical device, screen reader, human UX and owner acceptance remain deferred
