# Client Admin workspace overview

The selected-client overview uses Figma page 05, desktop 7017:8959 and mobile 7017:11988, on dev baseline c235a6a. Existing shell navigation and branding are preserved. Client Admins see the role-specific view. Global Admin, Coordinator and learner dashboards keep their previous entry points.

The read-only summary checks the selected organisation and administration authority. Total members follows the People directory membership filter. Pending invitations count client invite links that are unconsumed, unrevoked and unexpired. The single-admin alert checks current client-scoped grants and eligible accounts. The activity panel uses the five most recent notices already visible to this recipient. No shared client audit feed is introduced.

Active coordinators, active learning plans, assessments waiting for action and unrouted appeals display a dash until the product team confirms their definitions. The quick links use existing routes for account administration, team management, enrolment creation, assessment appeal routing and client appearance. Training plans and background receipts remain available through the learning plans disclosure.

## Local checks

The isolated client-admin browser scenario covers real selected-client counts, cross-client and Coordinator denial, keyboard navigation, light and dark accessibility checks, desktop and mobile widths, failure recovery, learning plans navigation, and the Coordinator dashboard. The tenancy and account suites cover invitation issuance and acceptance, including the corresponding change in dashboard counts. The existing Learning overview browser regression also passed. Both browser scenarios reported success before their local Windows test servers were stopped during teardown. All 19 focused domain tests, TypeScript and the production build passed. Human acceptance is pending.

[Desktop](screenshots/client-admin-workspace/desktop.png) · [Mobile](screenshots/client-admin-workspace/mobile.png)
