import test from 'node:test';
import assert from 'node:assert/strict';
import {governanceService,GOVERNANCE_CATALOG} from '../gaius-governance-service.js';
function setup(){
 let n=0,now=Date.parse('2026-11-25T12:00:00Z');
 const users=[{id:'d',name:'Director',role:'country_director',accountStatus:'active'},{id:'i',name:'International',role:'international_director',accountStatus:'active'},{id:'h',name:'HQ',role:'followup_leader',department:'Follow-up',accountStatus:'active'},{id:'f',name:'Finance',role:'admin_finance',accountStatus:'active'},{id:'f2',name:'Finance Two',role:'admin_finance',accountStatus:'active'},{id:'s',name:'Senior',role:'center_senior_leader',center:'East',accountStatus:'active'},{id:'m',name:'Mentor',role:'center_leader',center:'East',department:'Worship',accountStatus:'active'},{id:'w',name:'West',role:'center_senior_leader',center:'West',accountStatus:'active'},{id:'p',name:'Potential',role:'potential_center_leader',center:'East',accountStatus:'active'}];
 const map=new Map([['users',users]]);
 const db={all:k=>map.get(k)||[],one(k,id){return this.all(k).find(r=>r.id===id)||null},put(k,r){map.set(k,[...this.all(k).filter(x=>x.id!==r.id),r])},drop(k,id){map.set(k,this.all(k).filter(r=>r.id!==id))}};
 const call=(who,action,p={})=>governanceService(db,db.one('users',who),action,p,now,()=>String(++n),GOVERNANCE_CATALOG);
 const save=(who,kind,p)=>call(who,'governance.save',{kind,...p});
 const east=save('d','center',{name:'East',region:'country',country:'ET',status:'active',level:'B'}).id;
 const west=save('d','center',{name:'West',region:'country',country:'ET',status:'active',level:'C'}).id;
 const gh=save('i','center',{name:'Ghana',region:'international',country:'GH',status:'active'}).id;
 return {db,call,save,east,west,gh,setNow:t=>{now=Date.parse(t)}};
}
function createApprovedBudget(x,options={}){
 const r=x.call('d','finance.budget.create',{name:'Approved operating budget',year:'2027',category:'operational',amount:100000,centerId:'',department:'',fundType:'unrestricted',fundCode:'',purpose:'Approved institutional spending plan',...options});
 const b=x.db.one('finance_budgets',r.id);
 x.call('d','finance.budget.approve',{id:r.id,version:b.version,boardResolutionReference:'BOARD-BUDGET-2027'});
 return r.id;
}
test('directors may create new centers only in their region',()=>{const x=setup();assert.throws(()=>x.save('d','center',{name:'Brazil',region:'international',country:'BR'}),/forbidden/);assert.throws(()=>x.save('i','center',{name:'Ethiopia',region:'country',country:'ET'}),/forbidden/);assert.equal(x.call('d','governance.list').records.length,3);});
test('new projects and committee templates preserve active and planned statuses',()=>{const x=setup();assert.equal(GOVERNANCE_CATALOG.projects.length,6);assert.equal(GOVERNANCE_CATALOG.projects.filter(p=>p.status==='planned').length,2);const id=x.save('d','project',{name:'Bateal',status:'active',purpose:'Equip women'}).id;assert.equal(x.db.one('governance_records',id).name,'Bateal');assert.throws(()=>x.save('h','committee',{name:'Committee',region:'country'}),/forbidden/);});
test('senior can register lijoch; no cross-center access; mentor sees assigned lij only',()=>{const x=setup();const id=x.save('s','child',{centerId:x.east,name:'Synthetic youth',status:'active',level:1,mentorId:'m'}).id;assert.throws(()=>x.save('s','child',{centerId:x.west,name:'Unauthorized'}),/forbidden/);assert.equal(x.call('m','governance.list').records.some(r=>r.id===id),true);assert.equal(x.call('w','governance.list').records.some(r=>r.id===id),false);assert.equal(x.call('p','governance.list').records.some(r=>r.id===id),false);assert.equal(x.call('h','governance.list').records.some(r=>r.id===id),false);});
test('photo consent and photo read isolation',()=>{const x=setup();const id=x.save('s','child',{centerId:x.east,name:'Synthetic youth',status:'active',mentorId:'m'}).id;const data='data:image/png;base64,'+Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]).toString('base64');assert.throws(()=>x.call('s','governance.setPhoto',{id,data}),/photoConsentRequired/);x.call('s','governance.setPhoto',{id,data,consent:true,ageConsentConfirmed:true});assert.throws(()=>x.call('w','governance.photo',{id}),/forbidden/);assert.equal(x.call('m','governance.photo',{id}).data,data);assert.equal(JSON.stringify(x.call('d','governance.list')).includes(data),false);});
test('time-bound delegation only and no cross-center scope',()=>{const x=setup();const p={recipientId:'h',type:'delegation',scope:x.east,modules:['member_registry'],actions:['view'],purpose:'Review',reference:'D-1',startsAt:'2026-11-25T00:00:00Z',endsAt:'2026-11-26T00:00:00Z'};const id=x.save('s','child',{centerId:x.east,name:'Synthetic youth',status:'active'}).id;assert.throws(()=>x.call('h','governance.grant',p),/forbidden/);assert.throws(()=>x.call('d','governance.grant',{...p,endsAt:null}),/delegationTimeRequired/);x.call('d','governance.grant',p);assert.equal(x.call('h','governance.list').records.some(r=>r.id===id),true);x.setNow(p.endsAt);assert.equal(x.call('h','governance.list').records.some(r=>r.id===id),false);});
test('progress needs challenges; Sunday attendance same center',()=>{const x=setup();assert.throws(()=>x.save('m','progress',{centerId:x.east,name:'Progress',department:'Worship',planId:'six-month',outcome:'Done',nextAction:'Next'}),/progressDetailsRequired/);assert.throws(()=>x.save('s','attendance',{centerId:x.east,name:'Attendance',participantId:'w',date:'2026-11-29',program:'sunday',status:'present'}),/attendanceInvalid/);assert.ok(x.save('s','attendance',{centerId:x.east,name:'Attendance',participantId:'m',date:'2026-11-29',program:'sunday',status:'present'}).id);});
test('inactive accounts cannot access governance even when previously authorized',()=>{const x=setup();x.db.put('users',{...x.db.one('users','h'),accountStatus:'removed'});assert.throws(()=>x.call('h','governance.list'),/forbidden/);});


test('center readiness requires five ready gates before director approval',()=>{
 const x=setup();
 const gates={safeguarding:'ready',leadership:'ready',finance:'ready',programQuality:'ready',facilitySafety:'ready'};
 const id=x.save('s','readiness',{centerId:x.east,name:'East readiness',status:'submitted',...gates,assessedOn:'2026-11-25',readinessNote:'Evidence reviewed'}).id;
 assert.equal(x.call('s','governance.list').records.some(r=>r.id===id),true);
 assert.throws(()=>x.save('s','readiness',{centerId:x.east,name:'East readiness',status:'approved',...gates}),/readinessApprovalRequiresDirector/);
 const incomplete=x.save('s','readiness',{centerId:x.east,name:'East readiness incomplete',status:'submitted',...gates,safeguarding:'not_ready'}).id;
 assert.throws(()=>x.save('d','readiness',{centerId:x.east,name:'East readiness incomplete',status:'approved',...gates,safeguarding:'not_ready'}),/readinessGatesIncomplete/);
 x.save('d','readiness',{id,version:x.db.one('governance_records',id).version,centerId:x.east,name:'East readiness',status:'approved',...gates,assessedOn:'2026-11-25',readinessNote:'Evidence reviewed'});
 assert.equal(x.db.one('governance_records',id).gatesComplete,true);
 assert.equal(x.db.one('governance_records',id).reviewedBy,'d');
 assert.throws(()=>x.save('s','readiness',{centerId:x.west,name:'Wrong center',status:'submitted',...gates}),/forbidden/);
 assert.throws(()=>x.save('d','readiness',{name:'Missing center',status:'submitted',...gates}),/readinessCenterRequired/);
});


test('safeguarding intake is Tier 4 isolated and follows assigned case workflow',()=>{
 const x=setup();
 const submitted=x.call('s','safeguarding.submit',{centerId:x.east,incidentDate:'2026-11-25',category:'neglect',immediateSafety:true,narrative:'Immediate safety concern reported for urgent follow-up.'});
 assert.match(submitted.caseRef,/^SAF-/);
 assert.equal(x.call('s','safeguarding.list').cases.length,0);
 assert.equal(x.call('w','safeguarding.list').cases.length,0);
 const first=x.call('d','safeguarding.list').cases[0];
 assert.equal(first.status,'reported');
 assert.equal(first.severity,'unassessed');
 assert.throws(()=>x.call('s','safeguarding.update',{id:first.id,version:first.version,status:'closed',note:'Closed'}),/forbidden/);
 assert.throws(()=>x.call('d','safeguarding.update',{id:first.id,version:first.version,status:'triaged'}),/triageIncomplete/);
 assert.throws(()=>x.call('d','safeguarding.update',{id:first.id,version:first.version,severity:'high',assignedFocalId:'h',assignedInvestigatorId:'m',status:'investigation',note:'Cannot skip protection stage.'}),/supportStageRequired/);
 const triaged=x.call('d','safeguarding.update',{id:first.id,version:first.version,severity:'high',assignedFocalId:'h',assignedInvestigatorId:'m',status:'triaged',note:'Independent safeguarding focal person assigned.'});
 assert.equal(x.call('h','safeguarding.list').cases.length,1);
 assert.equal(x.call('h','safeguarding.list').cases[0].history[0].actorId,undefined);
 assert.equal(x.call('m','safeguarding.list').cases.length,1);
 assert.equal(x.call('s','safeguarding.list').cases.length,0);
 assert.throws(()=>x.call('h','safeguarding.update',{id:first.id,version:triaged.version,status:'investigation',note:'Investigate'}),/caseStatusInvalid/);
 const supported=x.call('h','safeguarding.update',{id:first.id,version:triaged.version,status:'support_active',note:'Immediate support and protection coordinated.'});
 const investigated=x.call('m','safeguarding.update',{id:first.id,version:supported.version,status:'investigation',note:'Independent review initiated.'});
 const referred=x.call('d','safeguarding.update',{id:first.id,version:investigated.version,status:'action_referral',note:'Referral and institutional action reviewed.'});
 assert.throws(()=>x.call('d','safeguarding.update',{id:first.id,version:referred.version,status:'closed',note:'Short'}),/closureSummaryRequired/);
 const closed=x.call('d','safeguarding.update',{id:first.id,version:referred.version,status:'closed',note:'Actions and referrals completed; follow-up responsibility recorded.'});
 assert.equal(x.call('d','safeguarding.list').cases[0].status,'closed');
 assert.equal(closed.version,referred.version+1);
});
test('safeguarding submission validates minimum report fields and prevents same focal/investigator',()=>{
 const x=setup();
 assert.throws(()=>x.call('s','safeguarding.submit',{incidentDate:'2026-11-25',category:'other',immediateSafety:true,narrative:'Too short'}),/reportDetailsRequired/);
 const r=x.call('s','safeguarding.submit',{centerId:x.east,incidentDate:'2026-11-25',category:'other',immediateSafety:false,narrative:'A safeguarding concern requires review and response.'});
 const c=x.call('d','safeguarding.list').cases.find(z=>z.id);
 assert.ok(c);
 assert.throws(()=>x.call('d','safeguarding.update',{id:c.id,version:c.version,severity:'critical',assignedFocalId:'h',assignedInvestigatorId:'h',status:'triaged'}),/investigatorInvalid/);
});


test('finance requisition enforces requester, reviewer, approver and two bank signatories',()=>{
 const x=setup();
 const budgetId=createApprovedBudget(x,{centerId:x.east,amount:50000});
 const r=x.call('s','finance.submit',{centerId:x.east,budgetId,description:'Purchase teaching materials for weekly discipleship.',vendor:'Local supplier',amount:15000,category:'operational',budgeted:true,budgetReference:'FY27-EDU-04',fundType:'unrestricted'});
 assert.match(r.reference,/^FIN-/);
 const record=()=>x.call('d','finance.list').records.find(z=>z.reference===r.reference);
 assert.equal(record().status,'requested');
 assert.throws(()=>x.call('s','finance.review',{id:record().id,version:record().version,receiptRef:'INV-1'}),/financeReviewerRequired/);
 assert.throws(()=>x.call('f','finance.approve',{id:record().id,version:record().version}),/financeApproverRequired/);
 const reviewed=x.call('f','finance.review',{id:record().id,version:record().version,receiptRef:'INV-2026-11',reviewNote:'Invoice and budget reference checked.'});
 assert.throws(()=>x.call('f','finance.approve',{id:record().id,version:record().version}),/financeApproverRequired/);
 assert.throws(()=>x.call('w','finance.approve',{id:record().id,version:record().version}),/financeApproverRequired/);
 assert.throws(()=>x.call('d','finance.approve',{id:record().id,version:record().version,approvalRef:'DIR-APP-01'}),/bankSignatoriesNotConfigured/);
 x.call('d','finance.setSignatories',{signatories:[{id:'h',group:'A'},{id:'m',group:'B'}],boardResolutionReference:'BOARD-RES-2026-01'});
 const approved=x.call('d','finance.approve',{id:record().id,version:record().version,approvalRef:'DIR-APP-01'});
 assert.equal(record().status,'approved');
 const first=x.call('h','finance.sign',{id:record().id,version:record().version,paymentRef:'BANK-001',paidOn:'2026-11-25'});
 assert.equal(first.status,'approved');
 assert.throws(()=>x.call('h','finance.sign',{id:record().id,version:record().version,paymentRef:'BANK-001',paidOn:'2026-11-25'}),/duplicatePaymentSignature/);
 const second=x.call('m','finance.sign',{id:record().id,version:record().version,paymentRef:'BANK-001',paidOn:'2026-11-25'});
 assert.equal(second.status,'paid');
 assert.equal(record().signatures.length,2);
 assert.equal(x.call('s','finance.list').records.length,1);
});
test('finance policy caps, petty cash limit and restricted fund coding are enforced',()=>{
 const x=setup();
 assert.throws(()=>x.call('s','finance.submit',{description:'Petty cash purchase for office supplies',vendor:'Vendor',amount:2001,category:'petty_cash',budgeted:false,fundType:'unrestricted'}),/pettyCashSingleExpenseLimit/);
 assert.throws(()=>x.call('s','finance.submit',{description:'Restricted program materials purchase',vendor:'Vendor',amount:1000,category:'petty_cash',budgeted:false,fundType:'restricted'}),/restrictedFundCodeRequired/);
 const budgetId=createApprovedBudget(x,{amount:700000});
 const r=x.call('s','finance.submit',{budgetId,description:'Large planned equipment procurement',vendor:'Supplier',amount:600000,category:'operational',budgeted:true,budgetReference:'FY27-CAP-01',fundType:'unrestricted'});
 const row=x.call('d','finance.list').records.find(z=>z.reference===r.reference);
 x.call('f','finance.review',{id:row.id,version:row.version,receiptRef:'INV-600K'});
 assert.throws(()=>x.call('d','finance.approve',{id:row.id,version:x.call('d','finance.list').records.find(z=>z.id===row.id).version,approvalRef:'DIRECTOR'}),/boardApprovalRequired/);
});
test('capital procurement above 50,000 ETB requires a separate finance co-approval',()=>{
 const x=setup();
 const budgetId=createApprovedBudget(x,{amount:80000,category:'capital'});
 const r=x.call('s','finance.submit',{budgetId,description:'Capital purchase for center equipment',vendor:'Equipment supplier',amount:60000,category:'capital',budgeted:true,budgetReference:'FY27-CAP-02',fundType:'unrestricted'});
 const row=()=>x.call('d','finance.list').records.find(z=>z.reference===r.reference);
 x.call('f','finance.review',{id:row().id,version:row().version,receiptRef:'INV-CAP-01'});
 assert.throws(()=>x.call('d','finance.approve',{id:row().id,version:row().version,approvalRef:'DIR-01'}),/financeCoApprovalRequired/);
 x.call('f2','finance.coApprove',{id:row().id,version:row().version,reference:'AF-CO-01'});
 x.call('d','finance.setSignatories',{signatories:[{id:'h',group:'A'},{id:'m',group:'B'}],boardResolutionReference:'BOARD-CAP-01'});
 x.call('d','finance.approve',{id:row().id,version:row().version,approvalRef:'DIR-02'});
 assert.equal(row().status,'approved');
});
test('finance signatory set must be board-referenced and include Group A',()=>{
 const x=setup();
 assert.throws(()=>x.call('d','finance.setSignatories',{signatories:[{id:'h',group:'B'},{id:'m',group:'B'}],boardResolutionReference:'BR-1'}),/groupASignatoryRequired/);
 assert.throws(()=>x.call('f','finance.setSignatories',{signatories:[{id:'h',group:'A'},{id:'m',group:'B'}],boardResolutionReference:'BR-1'}),/financeAuthorityRequired/);
});


test('center senior leader may approve only small budgeted expense for own center',()=>{
 const x=setup();
 const budgetId=createApprovedBudget(x,{centerId:x.east,amount:30000});
 const r=x.call('m','finance.submit',{centerId:x.east,budgetId,description:'Approved weekly center program supplies',vendor:'Center vendor',amount:20000,category:'operational',budgeted:true,budgetReference:'CENTER-FY27-01',fundType:'unrestricted'});
 const row=x.call('d','finance.list').records.find(z=>z.reference===r.reference);
 x.call('f','finance.review',{id:row.id,version:row.version,receiptRef:'CENTER-INV-01'});
 const verified=x.call('d','finance.list').records.find(z=>z.id===row.id);
 x.call('d','finance.setSignatories',{signatories:[{id:'h',group:'A'},{id:'m',group:'B'}],boardResolutionReference:'BOARD-CENTER-01'});
 x.call('s','finance.approve',{id:row.id,version:verified.version,approvalRef:'CENTER-LEAD-APPROVAL'});
 assert.equal(x.call('d','finance.list').records.find(z=>z.id===row.id).status,'approved');
});

test('budgeted requisitions require approved matching budgets and cannot exceed remaining line',()=>{
 const x=setup();
 assert.throws(()=>x.call('s','finance.budget.create',{name:'Unapproved line',year:'2027',category:'operational',amount:10000}),/financeAuthorityRequired/);
 const budgetId=createApprovedBudget(x,{centerId:x.east,amount:100000});
 const p={centerId:x.east,budgetId,description:'First program material order',vendor:'Vendor A',amount:60000,category:'operational',budgeted:true,fundType:'unrestricted'};
 x.call('s','finance.submit',p);
 assert.throws(()=>x.call('m','finance.submit',{...p,description:'Second program material order',vendor:'Vendor B'}),/budgetExceeded/);
 assert.throws(()=>x.call('m','finance.submit',{...p,centerId:x.west,description:'Cross center spending',vendor:'Vendor C'}),/budgetCenterMismatch/);
 const b=x.call('d','finance.list').budgets.find(z=>z.id===budgetId);
 assert.equal(b.usedAmount,60000);
});


test('donation source vetting, receipt separation and restricted fund creation are enforced',()=>{
 const x=setup();
 const r=x.call('f','finance.donation.submit',{donorName:'Example Foundation',donorType:'organization',source:'Verified institutional bank transfer',amount:50000,fundType:'restricted',purpose:'Youth safeguarding training',donorRestrictionReference:'DONOR-AGREEMENT-01',bankReference:'BANK-DON-001',receivedOn:'2026-11-25'});
 const donation=()=>x.call('d','finance.list').donations.find(z=>z.reference===r.reference);
 assert.equal(donation().status,'pending_vetting');
 assert.equal(x.call('s','finance.list').donations.length,0);
 assert.throws(()=>x.call('f','finance.donation.vet',{id:donation().id,version:donation().version,result:'cleared',sourceCheckReference:'CHECK-01'}),/donationVettingConflict/);
 x.call('d','finance.donation.vet',{id:donation().id,version:donation().version,result:'cleared',sourceCheckReference:'LEGAL-SOURCE-01',vettingNote:'Source review completed.'});
 assert.equal(donation().recordedBy,'f');
 const receipt=x.call('d','finance.donation.receipt',{id:donation().id,version:donation().version,receiptNumber:'RCPT-001'});
 assert.match(receipt.fundCode,/^RF-/);
 assert.equal(donation().status,'receipted');
 assert.equal(donation().fundCode,receipt.fundCode);
 assert.notEqual(donation().recordedBy,donation().receiptedBy);
 assert.equal(x.call('f','finance.list').funds[0].receivedAmount,50000);
});
test('restricted donations can only fund approved purpose-linked budget lines and restricted expenses',()=>{
 const x=setup();
 const r=x.call('f','finance.donation.submit',{donorName:'Example Foundation',donorType:'organization',source:'Verified institutional bank transfer',amount:50000,fundType:'restricted',purpose:'Youth safeguarding training',donorRestrictionReference:'DONOR-AGREEMENT-02',bankReference:'BANK-DON-002',receivedOn:'2026-11-25'});
 const d=()=>x.call('d','finance.list').donations.find(z=>z.reference===r.reference);
 x.call('d','finance.donation.vet',{id:d().id,version:d().version,result:'cleared',sourceCheckReference:'SOURCE-02'});
 x.call('f2','finance.donation.receipt',{id:d().id,version:d().version,receiptNumber:'RCPT-002'});
 const fundCode=d().fundCode;
 assert.throws(()=>x.call('d','finance.budget.create',{name:'Restricted budget',year:'2027',category:'operational',amount:40000,fundType:'restricted',fundCode:'UNKNOWN',purpose:'Youth safeguarding training'}),/restrictedFundNotFound/);
 const b=x.call('d','finance.budget.create',{name:'Safeguarding training budget',year:'2027',category:'operational',amount:40000,fundType:'restricted',fundCode,purpose:'Youth safeguarding training activities'});
 const budget=x.db.one('finance_budgets',b.id);
 x.call('d','finance.budget.approve',{id:b.id,version:budget.version,boardResolutionReference:'BOARD-RESTRICTED-01'});
 assert.throws(()=>x.call('s','finance.submit',{description:'Restricted training materials purchase',vendor:'Training supplier',amount:1000,category:'operational',budgeted:false,fundType:'restricted',fundCode}),/restrictedFundMustBeBudgeted/);
 const expense=x.call('s','finance.submit',{description:'Restricted training materials purchase',vendor:'Training supplier',amount:30000,category:'operational',budgeted:true,budgetId:b.id,fundType:'restricted',fundCode});
 const row=x.call('d','finance.list').records.find(z=>z.reference===expense.reference);
 assert.throws(()=>x.call('f','finance.review',{id:row.id,version:row.version,receiptRef:'INV-RESTRICTED-01'}),/restrictedPurposeCheckRequired/);
 x.call('f','finance.review',{id:row.id,version:row.version,receiptRef:'INV-RESTRICTED-01',restrictedPurposeConfirmed:true,reviewNote:'Donor restriction and purpose verified.'});
 const fund=x.call('f','finance.list').funds.find(z=>z.fundCode===fundCode);
 assert.equal(fund.unallocatedBalance,10000);
});


test('HQ department leaders can select approved budget lines for their own department',()=>{
 const x=setup();
 const b=x.call('d','finance.budget.create',{name:'Follow-up department budget',year:'2027',category:'operational',amount:40000,department:'Follow-up',fundType:'unrestricted'});
 const row=x.db.one('finance_budgets',b.id);
 x.call('d','finance.budget.approve',{id:b.id,version:row.version,boardResolutionReference:'BOARD-FOLLOWUP-01'});
 assert.equal(x.call('h','finance.list').budgets.some(z=>z.id===b.id),true);
 const r=x.call('h','finance.submit',{description:'Follow-up department training materials',vendor:'Training vendor',amount:12000,category:'operational',budgeted:true,budgetId:b.id,fundType:'unrestricted',department:'Follow-up'});
 assert.match(r.reference,/^FIN-/);
});
