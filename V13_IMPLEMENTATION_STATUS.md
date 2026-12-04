# Gaius Nexus v13 — implementation status

Status: **Draft implementation — not production approved or deployed**

This branch is an additive institutional-upgrade slice. It preserves existing modules and keeps safeguarding cases separate from ordinary governance records.

## Included

### Center readiness
- Five gates: safeguarding, leadership capacity, financial controls, program quality, and facility/legal safety.
- Assessments are linked to a registered center.
- Center Senior Leaders can create/update assessments only for their own center.
- Directors approve only when all five gates are marked ready.
- Reviewer identity and timestamp are recorded.

### Safeguarding intake and case workflow
Based on GAI-POL-01 / GAI-SOP-006 and GAI-FRM-SAF-001:
- Any authenticated active user can submit a confidential report with incident date, concern category, immediate-safety flag, optional center, and minimum-facts narrative.
- Reports are stored in the separate `safeguarding_cases` bucket, not `governance_records`.
- Only Directors and specifically assigned Safeguarding Focal Person / independent investigator can read case details.
- Reporter identity is hidden from assigned case viewers; directors retain oversight visibility.
- Director triage records Critical/High/Moderate/Low severity and assigns a focal person.
- Protection/support and independent investigation have separate assignments; the same person cannot hold both.
- Workflow supports triage, protection/support, independent investigation, action/referral, and closure with a substantive closure summary.
- Case history is recorded; general audit events do not copy case narratives.
- UI warns that urgent safety and medical action must happen immediately and the online form does not replace emergency response.

### Finance requisition and payment-control workflow
Based on GAI-POL-02 / GAI-SOP-007, GAI-DOA-001 and the GAI-FRM-FIN-001 requisition form:
- Finance staff / Directors can record donor gifts only with donor identity, source details, ETB amount, official bank transaction reference and received date. Restricted gifts require a stated purpose and written donor restriction reference.
- Donor source vetting and official receipt issuance are separate actions and must be performed by people other than the original recorder; the receipt number is unique. A cleared restricted gift creates a restricted-fund code.
- Restricted expenses must reference an active restricted fund and an approved budget line; Finance review requires an explicit confirmation that the expense matches the donor restriction.
- Directors can create annual budget lines and record Board approval against a resolution reference. Budgeted requisitions must select an approved line; the service checks center, category, fund type/code and remaining budget before accepting the request. Pending non-rejected requests reserve budget capacity.
- Active users can submit ETB requisitions with vendor, purpose, center (where available), approved budget line (when budgeted), and restricted/unrestricted fund designation.
- `admin_finance` (or a Director) records finance review and an invoice/receipt reference; requester cannot review their own request.
- Directors approve supported requisitions; approver cannot be requester or reviewer.
- Center Senior Leaders may approve only budgeted requisitions up to ETB 20,000 for their own center, and cannot approve their own request.
- Capital expenditure above ETB 50,000 and up to ETB 250,000 requires a separate `admin_finance` co-approval.
- Requests above the supported approval limits are blocked for Board approval: budgeted operational above ETB 500,000, unbudgeted operational above ETB 200,000, and capital expenditure above ETB 250,000.
- Petty-cash single-item requests are capped at ETB 2,000.
- Directors can record Board-referenced bank signatory groups. The authorized roster is frozen onto each requisition at approval so later roster changes cannot silently change who may attest that payment. Two distinct designated signatories must attest the same payment reference/date; the supported combinations are Group A + Group B or two Group A signatories.
- Request, review, co-approval, approval, and payment attestation are separate actors. Records use optimistic version checks and audit metadata.
- The application records payment evidence after an external bank payment; it does not initiate bank transfers.

## Important controls and limitations

### Safeguarding
- This is application-level access isolation, **not an independent encryption/key-management certification**. Records use the existing Durable Object SQLite storage. A security review must verify provider encryption, backups, operational logs, retention and recovery controls before real Tier 4 information is entered.
- The current user directory has no dedicated Safeguarding Focal Person role. Directors explicitly assign an active account. Leadership must designate trained, independent personnel and document conflicts of interest before operational use.
- No evidence/file upload is enabled for safeguarding cases. Do not upload evidence to ordinary documents or shared center storage.
- The workflow does not itself make external statutory referrals or emergency calls. Staff must follow GAI-SOP-006 and applicable law.
- Counseling notes and counseling records remain outside this module and must remain governed by GAI-SOP-008.
- No automated alerts, case SLA reminders, external referral integrations, retention automation, or anonymized Board dashboard are included.
- Do not enter full names or unnecessary identifying details in report narratives.

### Finance
- This is a requisition/control workflow, **not a full accounting system or general ledger**. It does not post double-entry transactions, maintain a chart of accounts, produce budget-to-actual variance reports, independently verify Board resolution evidence, reconcile restricted-fund balances to external bank statements or donor agreements, or produce statutory financial statements.
- Budget line approvals are recorded against a Board resolution reference; the application does not ingest or independently verify Board minutes. Restricted-fund codes are matched to receipted restricted gifts and budget lines, but donor agreements and external bank accounts are not independently reconciled.
- Invoice/receipt references are recorded, but file evidence upload is not part of this slice.
- The ETB 10,000 petty-cash float ceiling, petty-cash replenishment, cash counts, advances and settlement process are not yet implemented; only the ETB 2,000 single-item limit is enforced here.
- The current role model does not represent every Deputy Director, Finance Manager, Finance Committee and Board approval tier. Amounts beyond supported authority are blocked for offline Board approval; supported lower tiers may use a higher Director approval than the minimum authority in the DOA.
- Signatory groups are entered against a Board resolution reference before approval; the application does not independently verify bank mandates or connect to a bank.
- Monthly bank reconciliation, quarterly budget review, external audit workflow and donor CRM remain outstanding.

## Release gates

1. Run the full Node test suite and browser tests; fix every failure.
2. Have the Executive Board, Safeguarding Department and Finance Department validate role assignments, approval thresholds, signatories, referrals and closure against the approved policies.
3. Independently review access isolation, logs, backup/restore, retention and encryption controls.
4. Confirm trained SFPs and alternates are appointed for applicable centers/regions.
5. Test online workflows on iOS/Android and low-connectivity conditions. Safeguarding intake is online-only and must not be cached in the offline vault.
6. Verify Cloudflare Worker deployment and production configuration before release.
7. Do not merge/deploy until checks and institutional review are complete.

## Still outstanding in the broader v13 plan

- Full chart of accounts, double-entry ledger, budget-to-actual reporting and variance analysis, restricted-fund reconciliation, petty-cash float and advance settlement.
- Monthly bank reconciliation, quarterly budget execution review and external audit workflow.
- Full donor/grant CRM, donor contact preferences, Donor Bill of Rights acknowledgement and donor reporting.
- Board agenda, minutes, resolutions and compliance register.
- Full 42-month membership/disciple lifecycle and alumni consent.
- Complete MEAL outcome model and executive dashboard.
- HR/volunteer onboarding and safeguarding training verification.
- Center Leaders app synchronization and end-to-end integration.

## Review links

- [Repository](https://github.com/amanuelnegalign5-dotcom/gaius-ministry-nexus)
- [Implementation branch](https://github.com/amanuelnegalign5-dotcom/gaius-ministry-nexus/tree/v13/center-readiness-gates)
- [Draft pull request](https://github.com/amanuelnegalign5-dotcom/gaius-ministry-nexus/pull/32)

This branch has not been deployed to production. Do not use it for live safeguarding cases or as the authoritative finance ledger until the release gates above are satisfied.
