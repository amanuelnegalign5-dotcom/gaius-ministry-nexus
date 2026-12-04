# Gaius Nexus v13 — implementation status

Status: **Draft implementation — not production approved or deployed**

This branch is an additive institutional-upgrade slice. It preserves existing center/member modules and stores safeguarding reports outside the ordinary governance record collection.

## Included

### Center readiness
- Five gates: safeguarding, leadership capacity, financial controls, program quality, and facility/legal safety.
- Assessments are linked to a registered center.
- Center Senior Leaders can create/update assessments only for their own center.
- Directors approve only when all five gates are marked ready.
- Reviewer identity and timestamp are recorded.

### Safeguarding intake and case workflow
Based on GAI-POL-01 / GAI-SOP-006 and GAI-FRM-SAF-001:
- Any authenticated active user can submit a confidential report with incident date, concern category, immediate-safety flag, optional center, and a minimum-facts narrative.
- The report is stored in the separate `safeguarding_cases` bucket, not `governance_records`; ordinary governance listings do not return it.
- Only Directors and the specifically assigned Safeguarding Focal Person / independent investigator can read case details.
- Reporter identity is hidden from assigned case viewers; directors retain oversight visibility.
- Director triage records severity (Critical, High, Moderate, Low) and assigns a focal person.
- Protection/support and independent investigation have separate assignments; the same person cannot hold both assignments.
- Workflow supports triage, protection/support, independent investigation, action/referral, and closure with a substantive closure summary.
- Case history is recorded; audit events store case references without copying the narrative into the general audit log.
- The UI warns that urgent safety and medical action must happen immediately and the online form does not replace emergency response.

## Important controls and limitations

- This is application-level access isolation, **not an independent encryption/key-management certification**. The records use the existing Durable Object SQLite storage. A security review must verify provider encryption, backups, access to operational logs, retention and recovery controls before real Tier 4 information is entered.
- The current user directory has no dedicated Safeguarding Focal Person role. Directors assign an active account explicitly. Leadership must designate trained, independent personnel and document conflicts of interest before operational use.
- No evidence/file upload is enabled for safeguarding cases in this slice. Do not upload evidence to ordinary documents or shared center storage.
- The workflow does not itself make external statutory referrals or emergency calls. Staff must follow GAI-SOP-006 and applicable law.
- Counseling notes and counseling records remain outside this module and must remain governed by GAI-SOP-008.
- No automated email/SMS alerts, case SLA reminders, external referral integrations, retention schedule automation, or anonymized Board dashboard are included.
- Do not enter full names or unnecessary identifying details into the report narrative. Keep sensitive details to the minimum necessary and follow approved case-record procedures.

## Release gates

1. Run the full Node test suite and browser tests; fix every failure.
2. Have the Executive Board and Safeguarding Department validate role assignment, independent investigation, referrals, and closure workflow against GAI-SOP-006.
3. Verify access isolation, backups/restore, operational logging, data retention and encryption controls with an independent security reviewer.
4. Confirm a trained SFP and alternate are appointed for each applicable center/region.
5. Test online submission on iOS/Android and low-connectivity conditions. Safeguarding intake is online-only; it must not be cached in the offline vault.
6. Verify Cloudflare Worker deployment and production configuration before release.
7. Do not merge/deploy until checks and leadership review are complete.

## Still outstanding in the broader v13 plan

- Full finance ledger, budget/expense approvals, restricted funds, donor/grant management, reconciliation and audit reports.
- Board agenda, minutes, resolutions and compliance register.
- Full 42-month membership/disciple lifecycle and alumni consent.
- Complete MEAL outcome model and executive dashboard.
- HR/volunteer onboarding and safeguarding training verification.
- Center Leaders app synchronization and end-to-end integration.

## Review links

- [Repository](https://github.com/amanuelnegalign5-dotcom/gaius-ministry-nexus)
- [Implementation branch](https://github.com/amanuelnegalign5-dotcom/gaius-ministry-nexus/tree/v13/center-readiness-gates)
- [Draft pull request](https://github.com/amanuelnegalign5-dotcom/gaius-ministry-nexus/pull/32)

This branch has not been deployed to production. Do not use it for live safeguarding cases until the release gates above are satisfied.
