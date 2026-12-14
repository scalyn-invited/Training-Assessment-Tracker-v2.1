# People programme and sensitive access screens

Based on origin/dev at `9f30def3741eb24a2f9a62bc2b1fe1d5575db5f4`. Figma file `eQejFiVgug5zmBTd9aVGHx` contains the Start Here guide at `7007:8702`, Programmes at `6973:913` and Sensitive access at `6973:1113`.

## Programmes

The People section links to `/people/programmes`. A Client Admin can create an internal team or review and confirm an enrolment from the side panel. The list uses the scoped enrolment overview with its 12-record page size. Appeal routing uses the existing eligible-reviewer list and confirmation. The promotion ledger retains its existing review and recovery workflows. Visible records, counts and actions depend on the current account and selected client.

## Sensitive access

At `/people/sensitive-access` the granted list shows effective grants on current allocations. Grant and revoke use the existing client-scoped endpoint, CSRF token, reason and explicit coordinator/member confirmation. The server checks grant authority. The existing Administration page still offers allocation creation and termination.

## Local verification

- Root TypeScript checks passed for the server and web application.
- The tenancy, people directory and enrolment Vitest suites passed 25 tests using isolated local fixtures. A further platform test passed for the explicit Client Admin requirement on sensitive access.
- The client People Playwright scenario passed. It exercises section navigation, opening and closing forms, small-screen overflow and automated accessibility. Its grant/review interaction uses synthetic allocation responses. The scenario also exercises the existing directory, filters, pagination and recovery against the isolated API.
- Browser screenshots use local fixture identities and the active theme. The supplied Figma frames show an explicit Client Admin in dark mode. The shared shell, actual grants and account permissions determine what appears in production.

Human technical review, UX review and owner acceptance remain deferred.

Grant and Review open a labelled native modal dialog. The browser regression checks initial focus, Escape dismissal, focus restoration and the grant submission.

The grant dialog lists active client coordinators first. The member selector filters current allocations by coordinator membership ID and existing grant. The browser regression covers a coordinator with no pending grants and submission for an allocated member.

## PR 25 review fixes - 14 December 2026

Sensitive access identifies both participants by email from the existing candidate list, falling back to the membership ID when unavailable. The grant summary repeats the selected pair. The server still authorizes changes by allocation ID. No API or permission changes were needed.

Switching or closing a populated creation form now asks before discarding edits. The panel registers with the existing navigation guard and disables switching and closing during saves.

Server and web type checks passed. All 26 isolated tenancy and platform tests passed, including grant and revoke for same-name members sharing a coordinator. The Client Admin People Playwright test passed locally with a clean exit, including cancelled close and switch, confirmed discard, same-name synthetic member selection, review identities, grant payload, mobile overflow and axe checks. The client-people CI job runs this scenario independently of the platform People directory.
