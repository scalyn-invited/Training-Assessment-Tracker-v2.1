# Assessment Builder Enhancement, Phase 4

## Scope and contract

Section Add question offers manual creation and JSON import. A configured test coordinator also sees the synthetic generation option. Each proposal workflow retains its own local destination. Selecting a different section entry while work is pending or retained asks for confirmation. A removed destination requires explicit reselection. The assessment-wide rubric has its own replacement confirmation. Saving and publishing remain separate actions.

The existing assessment-proposals-v1 interchange supports a flat collection of multiple-choice and open-response questions. It has no section hierarchy. A structured file is rejected before application with a validation explanation. Adding a hierarchy would require a separately approved schema. Existing builder question types remain supported.

## Changed files

| Area | Files |
| --- | --- |
| Configuration visibility and API contract | `apps/api/src/main.ts`, `docs/openapi.json` |
| Editor and proposal review | `apps/web/app/components/assessment-builder.tsx`, `assessment-builder/builder.d.ts`, `assessment-builder/builder.js`, `assessment-builder/proposal-dialogs.tsx`, `assessment-builder/proposal-preview.js`, `ui/assessment-builder.module.css` (last five relative to the components directory) |
| Validation | `packages/domain/src/assessment-proposals.ts` |
| Tests | `tests/assessment-builder-ui-browser/builder.spec.ts`, `tests/assessment-import-browser/import.spec.ts`, `tests/assessment-topic-browser/topic.spec.ts`, `tests/assessment-proposals.test.ts` |
| Evidence | This report, `FEATURE_CHECKLIST.md`, and `screenshots/assessment-builder-phase-4/` |

## Review

The independent automated code and UX review identified retained proposals being redirected without confirmation, incorrect focus restoration, exposure of unavailable generation, and a regression-test expectation for unsectioned authoring. All four were corrected and rechecked. The reviewer inspected the import dialog at all five widths. Browser QA used isolated synthetic accounts, databases and private storage. Human technical review, UX review and owner acceptance remain deferred.

## Responsive evidence

| Width | Creation methods | Import review | Synthetic generation |
| --- | --- | --- | --- |
| 1440 px | [Outline](screenshots/assessment-builder-phase-4/outline-1440.png) | [Import](screenshots/assessment-builder-phase-4/import-1440.png) | [Generation](screenshots/assessment-builder-phase-4/generation-1440.png) |
| 1024 px | [Outline](screenshots/assessment-builder-phase-4/outline-1024.png) | [Import](screenshots/assessment-builder-phase-4/import-1024.png) | [Generation](screenshots/assessment-builder-phase-4/generation-1024.png) |
| 768 px | [Outline](screenshots/assessment-builder-phase-4/outline-768.png) | [Import](screenshots/assessment-builder-phase-4/import-768.png) | [Generation](screenshots/assessment-builder-phase-4/generation-768.png) |
| 390 px | [Outline](screenshots/assessment-builder-phase-4/outline-390.png) | [Import](screenshots/assessment-builder-phase-4/import-390.png) | [Generation](screenshots/assessment-builder-phase-4/generation-390.png) |
| 320 px | [Outline](screenshots/assessment-builder-phase-4/outline-320.png) | [Import](screenshots/assessment-builder-phase-4/import-320.png) | [Generation](screenshots/assessment-builder-phase-4/generation-320.png) |

## Automated qualification

- [x] Server and web TypeScript passed with `npm run typecheck`.
- [x] The focused proposal validation, topic contract, topic service and definition suites passed all 41 tests.
- [x] The isolated Chrome topic-generation journey passed, including missing API and lost receipt recovery, retained selection, duplicate prevention, saved section membership, private prompt exclusion and five viewport widths.
- [x] The isolated Chrome builder regression passed, including manual creation, publication, assignment and recovery.
- [x] Six isolated PostgreSQL qualification tests passed across five suites, including RLS and concurrency.
- [x] The isolated Chrome import journey passed after narrowing an ambiguous test locator. Verified section reassignment confirmation, stale destination rejection and recovery, disabled generation, cancellation, duplicate prevention, cross-client and role denial, save conflicts, ordering and answer-key readback. Modal geometry, page overflow and axe WCAG A/AA checks passed at all five requested widths.
- [x] All nine topic-service tests passed again on isolated PostgreSQL, including concurrent admission, tenant RLS, idempotency and authority rechecks.
- [x] All 117 assessment Vitest regressions passed across 13 suites. The separate Node builder-readiness suite also passed.

Recommended next phase: if hierarchical JSON exchange is wanted, agree on a versioned format and destination/merge rules before implementation.
