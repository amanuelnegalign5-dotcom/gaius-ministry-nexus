# Gaius Nexus v13 — first implementation slice

Status: **Draft implementation — not production approved**

This branch starts the institutional upgrade with a bounded, additive workflow that does not alter existing center or member records.

## Included

- A new Center Readiness workspace in the existing Governance interface.
- Five explicit readiness gates: safeguarding, leadership capacity, financial controls, program quality, and facility/legal safety.
- Readiness assessments are tied to an existing registered center.
- Center Senior Leaders can create and maintain assessments only for their own center.
- Directors can review and approve assessments only when all five gates are marked `ready`.
- Approval records reviewer identity and timestamp; edits to an approved assessment are director-only.
- Assessment notes are limited to evidence summaries; do not enter safeguarding case details, counseling notes, donor personal data, or other restricted information.
- A service-level test covers incomplete gates, director-only approval, center isolation, and required center linkage.

## Deliberately not included in this slice

This is not the complete v13 blueprint. It does not yet implement a safeguarding case-management system, double-entry finance/accounting, donor CRM, board minutes/decision workflow, membership 42-month lifecycle, full MEAL outcome model, or Center App synchronization. Those need separate data models, privacy boundaries, approvals, and end-to-end tests.

## Safety and rollout requirements

1. Keep safeguarding incidents and counseling records out of this readiness register.
2. Validate permissions at the Worker/service layer; hiding a tab is not authorization.
3. Run the complete Node test suite and browser tests before merge.
4. Verify the Cloudflare Worker deployment, Durable Object migrations, and production backup/restore.
5. Review the assessment labels and approval authority with the Executive Board before using them as formal institutional certification.
6. Do not promote a center based only on attendance or participant counts.

## Review links

- [Gaius Nexus repository](https://github.com/amanuelnegalign5-dotcom/gaius-ministry-nexus)
- [v13 implementation branch](https://github.com/amanuelnegalign5-dotcom/gaius-ministry-nexus/tree/v13/center-readiness-gates)

Existing application records and modules are preserved. This branch has not been deployed to production.
