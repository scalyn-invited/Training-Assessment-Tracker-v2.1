# Client Admin workspace overview

The selected-client overview uses Figma page 05, desktop 7017:8959 and mobile 7017:11988, on dev baseline c235a6a. Existing shell navigation and branding are preserved. Client Admins see the role-specific view. Global Admin, Coordinator and learner dashboards keep their previous entry points.

The read-only summary checks the selected organisation and administration authority. Total members follows the People directory membership filter. Pending invitations count client invite links that are unconsumed, unrevoked and unexpired. The single-admin alert checks current client-scoped grants and eligible accounts. The activity panel uses the five most recent notices already visible to this recipient. No shared client audit feed is introduced.

The first implementation showed a dash for the four metrics pending confirmation. The follow-up below implements the confirmed rules. The quick links use existing routes for account administration, team management, enrolment creation, assessment appeal routing and client appearance. Training plans and background receipts remain available through the learning plans disclosure.

## Local checks

The isolated client-admin browser scenario covers real selected-client counts, cross-client and Coordinator denial, keyboard navigation, light and dark accessibility checks, desktop and mobile widths, failure recovery, learning plans navigation, and the Coordinator dashboard. The tenancy and account suites cover invitation issuance and acceptance, including the corresponding change in dashboard counts. The existing Learning overview browser regression also passed. Both browser scenarios reported success before their local Windows test servers were stopped during teardown. All 19 focused domain tests, TypeScript and the production build passed. Human acceptance is pending.

## Confirmed counts follow-up

Counts use the selected client and environment. Active Coordinators count once across active team and client grants. Each active enrolment counts once. Assessments awaiting Coordinator review count undecided submitted, review-pending or manually reviewable failed assignments with a latest attempt and no queued analysis. Open learning and assessment appeals count until reviewer assignment. Successful empty results show zero. Unavailable counts show a dash. Recent activity displays the recipient-authorised enrolment title, event and time.

The isolated assessment and learning workflow tests cover submission, approval, queued and failed analysis, and assignment of each appeal type. The notices suite checks the visible enrolment title and access restrictions. Across the assessment review, learning grading, account and notice suites, 33 tests passed. The real-API desktop/mobile browser scenario passed, including duplicate coordinator grants, zero values, access denial and outage recovery. TypeScript and the production build passed. The isolated Windows browser server was stopped manually after the test completed.

[Updated desktop](screenshots/client-admin-workspace/desktop-counts.png) and [updated mobile](screenshots/client-admin-workspace/mobile-counts.png).

Original evidence: [Desktop](screenshots/client-admin-workspace/desktop.png) · [Mobile](screenshots/client-admin-workspace/mobile.png)

## Client sidebar follow-up

Fetched dev at c235a6a. The shared learning shell now shows the selected client under Client in the sidebar or mobile header. Its Choose your client link opens the existing authorised list. The chooser reloads the dashboard after successful selection. The shell still resolves a sole client automatically on routes requiring client context.

The isolated desktop/mobile shell journey exercised switching between two clients, including the selected client's People directory, role-scoped navigation and single-client sign-in. The Client Admin browser scenario checked the sidebar, absence of the old header form, keyboard and automated accessibility checks, and dashboard recovery. The account-access and MFA journey passed for mobile Client Admin, Coordinator and member navigation. Eight workflow guard scenarios passed. TypeScript and production build passed. Windows browser test servers were stopped manually during teardown. These are focused checks rather than a full CI run.

[Desktop](screenshots/client-admin-workspace/desktop-sidebar.png) and [mobile](screenshots/client-admin-workspace/mobile-sidebar.png).

## PR #17 integration with the Coordinator workspace

The isolated Client Admin workspace test switches between two authorised clients at 1440 and 390 px as both a Client Admin and a Coordinator. It verifies the active client in the shell and authenticated session and checks the role dashboard after each switch. This scenario and the PR #16 Coordinator Overview and My Learners browser suite passed locally. The platform UI workflow now runs both suites.

## Learning appeal routing

From the Client Admin overview, Assessment appeals and Learning appeals open their respective reviewer-assignment sections. In the isolated browser journey, the only unassigned appeal was a learning appeal. The dashboard showed 1, the admin opened the case using Learning appeals and assigned an eligible alternate reviewer, and the dashboard then showed 0. The Client Admin workspace suite checked both destinations and verified that the learning routing heading came into view on mobile. Both browser suites, TypeScript and the production build passed locally.
