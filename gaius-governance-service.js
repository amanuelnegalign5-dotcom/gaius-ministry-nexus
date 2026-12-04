import {grantContext} from './gaius-grant-bridge.js';
import {eligibleGrantRecipient,grantTypesFor,roleClass,classifiedGrantOptions,classifiedGrant,validCenterAttendance,sameAttendanceWeek,centerRosterManager,centerLijochManager,centerMentorshipManager} from './gaius-report-policy.js';
// Server-only governance extension. Never store real profiles in public source.
export const GOVERNANCE_CATALOG={
  "projects": [
    {
      "name": "Bateal",
      "purpose": "Equip women",
      "status": "active"
    },
    {
      "name": "Man Enough",
      "purpose": "Equip men",
      "status": "active"
    },
    {
      "name": "Addicted Project",
      "purpose": "Support people affected by addiction",
      "status": "active"
    },
    {
      "name": "Bible Study Boot Camp",
      "purpose": "Bible study and discipleship training",
      "status": "active"
    },
    {
      "name": "Parenting Project",
      "purpose": "Parenting education and support",
      "status": "planned"
    },
    {
      "name": "After School Project",
      "purpose": "After-school education and development",
      "status": "planned"
    }
  ],
  "internationalCenters": [
    {
      "name": "Ghana",
      "country": "GH",
      "status": "active"
    },
    {
      "name": "Brazil",
      "country": "BR",
      "status": "active"
    },
    {
      "name": "Burkina Faso",
      "country": "BF",
      "status": "active"
    }
  ],
  "levels": [
    {
      "id": 1,
      "am": "ግልገል",
      "en": "Lamb"
    },
    {
      "id": 2,
      "am": "ጠቦት",
      "en": "Young sheep"
    },
    {
      "id": 3,
      "am": "በግ",
      "en": "Sheep"
    }
  ]
};
export function governanceService(db,u,action,p,now,idFactory,catalog,media=null){
 const fail=(msg,status=403)=>{throw Object.assign(new Error(msg),{status});};
 const check=(ok,msg='forbidden',status=403)=>{if(!ok)fail(msg,status);};
 const str=(v,n=200)=>typeof v==='string'?v.trim().slice(0,n):'';
 const live=x=>!!x?.id&&(x.accountStatus||'active')==='active'&&!x.onboarding;
 const director=x=>live(x)&&['country_director','international_director'].includes(x.role);
 const hq=eligibleGrantRecipient;
 const senior=x=>live(x)&&x.role==='center_senior_leader';
 const leaders=['center_senior_leader','center_leader','center_department_leader'];
 const potential=['potential_center_leader','potential_department_leader'];
 const centerRole=x=>live(x)&&[...leaders,...potential,'volunteer'].includes(x.role);
 const validRegion=r=>['country','international'].includes(r);
 const region=x=>x.role==='country_director'?'country':x.role==='international_director'?'international':'';
 const kindMap={center:'center_registry',readiness:'center_registry',child:'member_registry',project:'community_projects',committee:'document_committee',mentee:'mentorship',progress:'department_plan_tracking',meeting:'director_visits',attendance:'center_attendance'};
 const kinds=Object.keys(kindMap);
 const actTypes=['view','create','edit','approve','archive','export'];
 const modules=[...Object.values(kindMap),'hq_plans','hq_reports','center_plans','center_reports','monday_program','monday_attendance','department_catalog','succession','advisory_board','documents','alumni','annual_events','fundraising','finance','partnerships','evaluation','media','administration','user_management','analytics','teaching'];
 const all=()=>db.all('governance_records');
 const ctx=grantContext(db,u,now);
 const centers=()=>ctx.centers;
 const resolveCenter=x=>ctx.resolve(x?.center)||undefined;
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 const stamp=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v)&&Number.isFinite(Date.parse(v));
 const grant=(module,op,r)=>ctx.allows(module,op,{centerId:r.kind==='center'?r.id:r.centerId,region:r.region,scopeType:r.kind==='center'||r.centerId?'center':'organization'});
 const belongs=r=>{const c=resolveCenter(u);return !!c&&(r.centerId===c.id||r.kind==='center'&&r.id===c.id);};
 const canView=r=>director(u)||grant(kindMap[r.kind],'view',r)||grant(kindMap[r.kind],'edit',r)||r.ownerId===u.id&&grant(kindMap[r.kind],'create',r)||(centerRole(u)&&belongs(r)&&((['center','progress','readiness'].includes(r.kind)||r.kind==='attendance'&&(centerRosterManager(u)||r.participantId===u.id))||r.kind==='child'&&(centerLijochManager(u)||centerMentorshipManager(u)||r.mentorId===u.id)||r.kind==='mentee'&&(centerMentorshipManager(u)||r.mentorId===u.id)));
 const canWrite=(r,op)=>director(u)&&region(u)===r.region||grant(kindMap[r.kind],op,r)||(centerRole(u)&&belongs(r)&&(r.kind==='child'&&centerLijochManager(u)||r.kind==='mentee'&&centerMentorshipManager(u)||r.kind==='progress'&&leaders.includes(u.role)&&r.ownerId===u.id||r.kind==='readiness'&&senior(u)||r.kind==='attendance'&&centerRosterManager(u)));
 const canPhoto=r=>director(u)||centerRole(u)&&belongs(r)&&(centerLijochManager(u)||r.mentorId===u.id);
 const audit=(event,target)=>db.put('audit',{id:idFactory(),actorId:u.id,action:event,target,at:new Date(now).toISOString()});
 const safeRecord=r=>{const {photoId,...rest}=r;return {...rest,hasPhoto:!!photoId,actions:{edit:canWrite(r,'edit'),photo:canPhoto(r),setPhoto:canPhoto(r)&&canWrite(r,'edit')}};};
 check(live(u));
 if(action==='safeguarding.submit'){
  // Tier 4 intake is stored outside governance_records and is never exposed by governance.list.
  const centerId=str(p.centerId), c=centerId?centers().find(x=>x.id===centerId):null;
  check(!centerId||!!c,'centerInvalid',400);
  const incidentDate=str(p.incidentDate);
  check(date(incidentDate),'dateInvalid',400);
  const categories=['abuse','exploitation','neglect','boundary_violation','unsafe_environment','retaliation','other'];
  check(categories.includes(str(p.category)),'categoryInvalid',400);
  check(typeof p.immediateSafety==='boolean','immediateSafetyRequired',400);
  const narrative=str(p.narrative,4000);check(narrative.length>=10,'reportDetailsRequired',400);
  const id=idFactory(),at=new Date(now).toISOString();
  db.put('safeguarding_cases',{id,caseRef:'SAF-'+id.slice(0,8).toUpperCase(),centerId,region:c?.region||'',incidentDate,category:str(p.category),immediateSafety:p.immediateSafety,narrative,reporterId:u.id,reportedAt:at,status:'reported',severity:'unassessed',assignedFocalId:'',assignedInvestigatorId:'',retaliationRisk:false,closureSummary:'',history:[{at,actorId:u.id,event:'reported',note:'Initial confidential report received'}],version:1});
  audit(action,id);return {caseRef:'SAF-'+id.slice(0,8).toUpperCase()};
 }
 if(action==='safeguarding.list'){
  const cases=db.all('safeguarding_cases').filter(r=>director(u)||r.assignedFocalId===u.id||r.assignedInvestigatorId===u.id);
  return {cases:cases.map(r=>({...r,reporterId:director(u)?r.reporterId:undefined,history:(r.history||[]).map(h=>({...h,actorId:director(u)||h.actorId===u.id?h.actorId:undefined}))})),assignees:director(u)?db.all('users').filter(x=>live(x)).map(x=>({id:x.id,name:x.name,role:x.role})):[]};
 }
 if(action==='safeguarding.update'){
  const r=db.one('safeguarding_cases',str(p.id));check(r,'missing',404);
  const isDirector=director(u),isFocal=r.assignedFocalId===u.id,isInvestigator=r.assignedInvestigatorId===u.id;
  check(isDirector||isFocal||isInvestigator,'forbidden');
  check(r.version===p.version,'conflict',409);
  const next={...r},at=new Date(now).toISOString(),note=str(p.note,2000);
  if(isDirector){
   if(p.severity!==undefined){check(['critical','high','moderate','low'].includes(p.severity),'severityInvalid',400);next.severity=p.severity;}
   if(p.assignedFocalId!==undefined){const a=db.one('users',str(p.assignedFocalId));check(live(a)&&a.id!==r.reporterId,'focalInvalid',400);next.assignedFocalId=a.id;}
   if(p.assignedInvestigatorId!==undefined){const a=db.one('users',str(p.assignedInvestigatorId));check(live(a)&&a.id!==r.reporterId&&a.id!==(p.assignedFocalId||r.assignedFocalId),'investigatorInvalid',400);next.assignedInvestigatorId=a.id;}
   if(p.retaliationRisk!==undefined){check(typeof p.retaliationRisk==='boolean','retaliationRiskInvalid',400);next.retaliationRisk=p.retaliationRisk;}
  }
  if(p.status!==undefined){
   const status=str(p.status);
   if(isDirector){check(['triaged','support_active','investigation','action_referral','closed'].includes(status),'caseStatusInvalid',400);}
   else if(isFocal){check(status==='support_active'&&['triaged','support_active'].includes(r.status),'caseStatusInvalid',403);}
   else if(isInvestigator){check(status==='investigation'&&['support_active','investigation'].includes(r.status),'caseStatusInvalid',403);}
   if(status==='triaged'){check(r.status==='reported'||r.status==='triaged','caseStageOrderInvalid',400);check(next.severity!=='unassessed'&&!!next.assignedFocalId,'triageIncomplete',400);}
   if(status==='support_active'){check(r.status==='triaged'||r.status==='support_active','triageStageRequired',400);check(!!next.assignedFocalId,'safeguardingFocalRequired',400);}
   if(status==='investigation'){check(r.status==='support_active'||r.status==='investigation','supportStageRequired',400);check(!!next.assignedInvestigatorId&&next.assignedInvestigatorId!==next.assignedFocalId,'independentInvestigatorRequired',400);}
   if(status==='action_referral')check(r.status==='investigation'||r.status==='action_referral','investigationStageRequired',400);
   if(status==='closed')check(r.status==='action_referral'&&note.length>=10,'closureSummaryRequired',400);
   next.status=status;if(status==='closed')next.closureSummary=note;
  }
  check(note.length<=2000,'noteInvalid',400);
  next.history=[...(r.history||[]),{at,actorId:u.id,event:p.status?str(p.status):'case_updated',note}].slice(-100);
  next.updatedAt=at;next.version=r.version+1;
  db.put('safeguarding_cases',next);audit(action,r.id);return {id:r.id,version:next.version};
 }
 if(action==='finance.donation.submit'){
  check(director(u)||u.role==='admin_finance','financeAuthorityRequired',403);
  const donorName=str(p.donorName,180),donorType=str(p.donorType),source=str(p.source,1000),amount=Number(p.amount),fundType=str(p.fundType);
  check(donorName.length>=2&&['individual','organization'].includes(donorType)&&source.length>=5,'donorDetailsRequired',400);
  check(Number.isFinite(amount)&&amount>0&&amount<=100000000,'donationAmountInvalid',400);
  check(['restricted','unrestricted'].includes(fundType),'fundTypeInvalid',400);
  const purpose=str(p.purpose,1000),restrictionRef=str(p.donorRestrictionReference,160),bankReference=str(p.bankReference,160),receivedOn=str(p.receivedOn);
  check(date(receivedOn)&&bankReference.length>=3,'officialBankReceiptRequired',400);
  check(fundType!=='restricted'||purpose.length>=8&&restrictionRef.length>=3,'donorRestrictionRequired',400);
  const id=idFactory(),at=new Date(now).toISOString();
  db.put('finance_donations',{id,reference:'DON-'+id.slice(0,8).toUpperCase(),donorName,donorType,source,amount:Math.round(amount*100)/100,currency:'ETB',fundType,purpose,donorRestrictionReference:restrictionRef,bankReference,receivedOn,status:'pending_vetting',recordedBy:u.id,recordedAt:at,version:1});
  audit(action,id);return {reference:'DON-'+id.slice(0,8).toUpperCase()};
 }
 if(action==='finance.donation.vet'){
  check(director(u)||u.role==='admin_finance','financeAuthorityRequired',403);
  const r=db.one('finance_donations',str(p.id));check(r,'missing',404);check(r.version===p.version,'conflict',409);
  check(r.status==='pending_vetting'&&r.recordedBy!==u.id,'donationVettingConflict',403);
  check(['cleared','rejected'].includes(str(p.result)),'donationVettingResultInvalid',400);
  const sourceCheckReference=str(p.sourceCheckReference,160);check(sourceCheckReference.length>=3,'donorSourceCheckRequired',400);
  const next={...r,status:p.result==='cleared'?'cleared':'rejected',vettedBy:u.id,vettedAt:new Date(now).toISOString(),sourceCheckReference,vettingNote:str(p.vettingNote,1000),version:r.version+1};
  db.put('finance_donations',next);audit(action,r.id);return {id:r.id,version:next.version};
 }
 if(action==='finance.donation.receipt'){
  check(director(u)||u.role==='admin_finance','financeAuthorityRequired',403);
  const r=db.one('finance_donations',str(p.id));check(r,'missing',404);check(r.version===p.version,'conflict',409);
  check(r.status==='cleared'&&r.recordedBy!==u.id,'donationReceiptSeparationRequired',403);
  const receiptNumber=str(p.receiptNumber,120);check(receiptNumber.length>=3,'officialReceiptRequired',400);
  check(!db.all('finance_donations').some(x=>x.id!==r.id&&x.receiptNumber===receiptNumber),'receiptNumberDuplicate',409);
  let fundCode='';
  if(r.fundType==='restricted'){
   fundCode='RF-'+r.id.slice(0,8).toUpperCase();
   db.put('finance_funds',{id:idFactory(),fundCode,donationId:r.id,donorName:r.donorName,purpose:r.purpose,receivedAmount:r.amount,currency:'ETB',status:'active',createdAt:new Date(now).toISOString()});
  }
  const next={...r,status:'receipted',receiptNumber,receiptedBy:u.id,receiptedAt:new Date(now).toISOString(),fundCode,version:r.version+1};
  db.put('finance_donations',next);audit(action,r.id);return {id:r.id,version:next.version,fundCode};
 }
 if(action==='finance.budget.create'){
  check(director(u),'financeAuthorityRequired',403);
  const amount=Number(p.amount),centerId=str(p.centerId),c=centerId?centers().find(x=>x.id===centerId):null;
  check(Number.isFinite(amount)&&amount>0&&amount<=100000000,'budgetAmountInvalid',400);
  check(!centerId||!!c,'centerInvalid',400);
  const name=str(p.name,160),year=str(p.year,4),category=str(p.category);
  check(name.length>=3&&/^20\d{2}$/.test(year),'budgetDetailsRequired',400);
  check(['operational','capital'].includes(category),'budgetCategoryInvalid',400);
  const fundType=str(p.fundType)||'unrestricted',fundCode=str(p.fundCode,120);
  check(['restricted','unrestricted'].includes(fundType)&& (fundType!=='restricted'||fundCode.length>=2),'budgetFundInvalid',400);
  if(fundType==='restricted'){const fund=db.all('finance_funds').find(x=>x.fundCode===fundCode&&x.status==='active');check(!!fund,'restrictedFundNotFound',400);check(str(p.purpose,1000).length>=8,'restrictedBudgetPurposeRequired',400);}
  const id=idFactory(),at=new Date(now).toISOString();
  db.put('finance_budgets',{id,name,year,category,centerId,region:c?.region||region(u),department:str(p.department),amount:Math.round(amount*100)/100,currency:'ETB',fundType,fundCode,purpose:str(p.purpose,1000),status:'draft',createdBy:u.id,createdAt:at,version:1});
  audit(action,id);return {id};
 }
 if(action==='finance.budget.approve'){
  check(director(u),'financeAuthorityRequired',403);
  const b=db.one('finance_budgets',str(p.id));check(b,'missing',404);
  check(b.version===p.version,'conflict',409);check(b.status==='draft','budgetNotDraft',400);
  const reference=str(p.boardResolutionReference,120);check(reference.length>=3,'boardResolutionRequired',400);
  if(b.fundType==='restricted'){const fund=db.all('finance_funds').find(x=>x.fundCode===b.fundCode&&x.status==='active');check(!!fund,'restrictedFundNotFound',400);const allocated=db.all('finance_budgets').filter(x=>x.id!==b.id&&x.status==='approved'&&x.fundCode===b.fundCode).reduce((n,x)=>n+x.amount,0);check(allocated+b.amount<=fund.receivedAmount,'restrictedFundBudgetExceeded',400);}
  const next={...b,status:'approved',boardResolutionReference:reference,approvedBy:u.id,approvedAt:new Date(now).toISOString(),version:b.version+1};
  db.put('finance_budgets',next);audit(action,b.id);return {id:b.id,version:next.version};
 }
 if(action==='finance.setSignatories'){
  check(director(u),'financeAuthorityRequired',403);
  check(Array.isArray(p.signatories)&&p.signatories.length>=2&&p.signatories.length<=8,'signatoriesRequired',400);
  const signatories=p.signatories.map(x=>({id:str(x?.id),group:str(x?.group)}));
  check(new Set(signatories.map(x=>x.id)).size===signatories.length,'signatoriesDuplicate',400);
  check(signatories.every(x=>x.id&&['A','B'].includes(x.group)&&live(db.one('users',x.id))),'signatoryInvalid',400);
  check(signatories.some(x=>x.group==='A'),'groupASignatoryRequired',400);
  const reference=str(p.boardResolutionReference,120);check(reference.length>=3,'boardResolutionRequired',400);
  db.put('finance_config',{id:'bank-signatories',signatories,boardResolutionReference:reference,updatedBy:u.id,updatedAt:new Date(now).toISOString()});
  audit(action,'bank-signatories');return {};
 }
 if(action==='finance.list'){
  const config=db.one('finance_config','bank-signatories'),my=config?.signatories?.find(x=>x.id===u.id);
  const ownCenter=resolveCenter(u)?.id||'';
  const records=db.all('finance_records').filter(r=>director(u)||u.role==='admin_finance'||r.requesterId===u.id||r.signatoryPolicy?.some(x=>x.id===u.id)&&['approved','paid'].includes(r.status)||my&&['approved','paid'].includes(r.status)||senior(u)&&r.centerId===ownCenter&&r.budgeted&&r.amount<=20000);
  return {records:records.map(r=>({...r,mySignatoryGroup:r.signatoryPolicy?.find(x=>x.id===u.id)?.group||my?.group||'',budgetName:db.one('finance_budgets',r.budgetId)?.name||'',requesterName:db.one('users',r.requesterId)?.name||'',reviewerName:db.one('users',r.reviewerId)?.name||'',approverName:db.one('users',r.approverId)?.name||'',coApproverName:db.one('users',r.coApproverId)?.name||'',signatures:(r.signatures||[]).map(x=>({...x,signerName:db.one('users',x.signerId)?.name||''}))})),budgets:db.all('finance_budgets').filter(b=>director(u)||u.role==='admin_finance'||(b.status==='approved'&&(ownCenter?b.centerId===ownCenter:!b.centerId&&(!b.department||b.department===u.department)))).map(b=>({...b,usedAmount:db.all('finance_records').filter(r=>r.budgetId===b.id&&r.status!=='rejected').reduce((n,r)=>n+r.amount,0)})),bankSignatories:director(u)?(config?.signatories||[]):undefined,boardResolutionReference:director(u)?config?.boardResolutionReference:undefined,activeUsers:director(u)?db.all('users').filter(x=>live(x)).map(x=>({id:x.id,name:x.name,role:x.role})):[],mySignatoryGroup:my?.group||'',donations:director(u)||u.role==='admin_finance'?db.all('finance_donations').map(r=>({...r,recorderName:db.one('users',r.recordedBy)?.name||'',vetterName:db.one('users',r.vettedBy)?.name||'',receipterName:db.one('users',r.receiptedBy)?.name||''})):[],funds:director(u)||u.role==='admin_finance'?db.all('finance_funds').map(f=>{const spent=db.all('finance_records').filter(r=>r.fundCode===f.fundCode&&r.status==='paid').reduce((n,r)=>n+r.amount,0);const allocated=db.all('finance_budgets').filter(b=>b.fundCode===f.fundCode&&b.status==='approved').reduce((n,b)=>n+b.amount,0);return {...f,spentAmount:spent,allocatedAmount:allocated,availableBalance:f.receivedAmount-spent,unallocatedBalance:f.receivedAmount-allocated};}):[]};
 }
 if(action==='finance.submit'){
  const amount=Number(p.amount),category=str(p.category),centerId=str(p.centerId),c=centerId?centers().find(x=>x.id===centerId):null;
  check(Number.isFinite(amount)&&amount>0&&amount<=10000000,'amountInvalid',400);
  check(['operational','capital','petty_cash'].includes(category),'expenseCategoryInvalid',400);
  check(!centerId||!!c,'centerInvalid',400);
  check(typeof p.budgeted==='boolean','budgetStatusRequired',400);
  const budgetId=str(p.budgetId),budgetedBudget=p.budgeted?db.one('finance_budgets',budgetId):null;
  check(!p.budgeted||budgetedBudget?.status==='approved','approvedBudgetRequired',400);
  const fundType=str(p.fundType)||'unrestricted';check(['restricted','unrestricted'].includes(fundType),'fundTypeInvalid',400);
  const fundCode=str(p.fundCode,120);check(fundType!=='restricted'||fundCode.length>=2,'restrictedFundCodeRequired',400);
  if(fundType==='restricted'){check(!!db.all('finance_funds').find(x=>x.fundCode===fundCode&&x.status==='active'),'restrictedFundNotFound',400);check(p.budgeted===true,'restrictedFundMustBeBudgeted',400);}
  if(p.budgeted){check(budgetedBudget.category===category&&budgetedBudget.fundType===fundType&&budgetedBudget.fundCode===fundCode,'budgetMismatch',400);check((budgetedBudget.centerId||'')===centerId,'budgetCenterMismatch',400);check(!budgetedBudget.department||budgetedBudget.department===str(p.department||u.department),'budgetDepartmentMismatch',400);const used=db.all('finance_records').filter(r=>r.budgetId===budgetId&&r.status!=='rejected').reduce((n,r)=>n+r.amount,0);check(used+amount<=budgetedBudget.amount,'budgetExceeded',400);}
  const budgetReference=p.budgeted?budgetedBudget.name+' / '+budgetedBudget.year:str(p.budgetReference,120);
  if(category==='petty_cash')check(amount<=2000,'pettyCashSingleExpenseLimit',400);
  const id=idFactory(),at=new Date(now).toISOString();
  const row={id,reference:'FIN-'+id.slice(0,8).toUpperCase(),requesterId:u.id,centerId,region:c?.region||region(u),department:str(p.department||u.department),description:str(p.description,2000),vendor:str(p.vendor,240),amount:Math.round(amount*100)/100,currency:'ETB',category,budgeted:p.budgeted,budgetId:p.budgeted?budgetId:'',budgetReference,fundType,fundCode,status:'requested',reviewerId:'',receiptRef:'',reviewNote:'',coApproverId:'',approverId:'',approvalRef:'',signatures:[],createdAt:at,updatedAt:at,version:1};
  check(row.description.length>=8,'descriptionRequired',400);check(row.vendor.length>=2,'vendorRequired',400);
  db.put('finance_records',row);audit(action,id);return {reference:row.reference};
 }
 if(action==='finance.review'){
  const r=db.one('finance_records',str(p.id));check(r,'missing',404);
  check(r.version===p.version,'conflict',409);
  check(u.role==='admin_finance'||director(u),'financeReviewerRequired',403);
  check(r.status==='requested'&&r.requesterId!==u.id,'financeReviewConflict',403);
  const receiptRef=str(p.receiptRef,160);check(receiptRef.length>=3,'receiptReferenceRequired',400);
  if(r.fundType==='restricted')check(p.restrictedPurposeConfirmed===true,'restrictedPurposeCheckRequired',400);
  const next={...r,status:'verified',reviewerId:u.id,receiptRef,reviewNote:str(p.reviewNote,1000),restrictedPurposeConfirmed:r.fundType==='restricted'?true:false,updatedAt:new Date(now).toISOString(),version:r.version+1};
  db.put('finance_records',next);audit(action,r.id);return {id:r.id,version:next.version};
 }
 if(action==='finance.coApprove'){
  const r=db.one('finance_records',str(p.id));check(r,'missing',404);
  check(r.version===p.version,'conflict',409);
  check(u.role==='admin_finance'&&r.category==='capital'&&r.amount>50000&&r.amount<=250000,'financeCoApprovalRequired',403);
  check(r.status==='verified'&&u.id!==r.requesterId&&u.id!==r.reviewerId,'financeRoleConflict',403);
  const next={...r,status:'co_approved',coApproverId:u.id,coApprovalReference:str(p.reference,120),updatedAt:new Date(now).toISOString(),version:r.version+1};
  check(next.coApprovalReference.length>=2,'coApprovalReferenceRequired',400);
  db.put('finance_records',next);audit(action,r.id);return {id:r.id,version:next.version};
 }
 if(action==='finance.approve'){
  const r=db.one('finance_records',str(p.id));check(r,'missing',404);
  check(r.version===p.version,'conflict',409);check(director(u)||(senior(u)&&r.centerId&&resolveCenter(u)?.id===r.centerId&&r.budgeted&&r.amount<=20000),'financeApproverRequired',403);
  check(r.status==='verified'||r.status==='co_approved','financeNotVerified',400);
  check(u.id!==r.requesterId&&u.id!==r.reviewerId,'financeRoleConflict',403);
  if(r.category==='capital'&&r.amount>250000)fail('boardApprovalRequired',403);
  if(r.category==='capital'&&r.amount>50000&&r.amount<=250000)check(r.status==='co_approved'&&r.coApproverId!==u.id,'financeCoApprovalRequired',403);
  if(r.category!=='capital'&&r.budgeted&&r.amount>500000)fail('boardApprovalRequired',403);
  if(r.category!=='capital'&&!r.budgeted&&r.amount>200000)fail('boardApprovalRequired',403);
  const config=db.one('finance_config','bank-signatories');check(config?.signatories?.length>=2,'bankSignatoriesNotConfigured',400);
  const next={...r,status:'approved',approverId:u.id,approvalRef:str(p.approvalRef,120),signatoryPolicy:config.signatories.map(x=>({...x})),approvedAt:new Date(now).toISOString(),updatedAt:new Date(now).toISOString(),version:r.version+1};
  db.put('finance_records',next);audit(action,r.id);return {id:r.id,version:next.version};
 }
 if(action==='finance.reject'){
  const r=db.one('finance_records',str(p.id));check(r,'missing',404);
  check(r.version===p.version,'conflict',409);check(director(u),'financeApproverRequired',403);
  check(['requested','verified','co_approved'].includes(r.status)&&u.id!==r.requesterId&&u.id!==r.reviewerId,'financeRoleConflict',403);
  const reason=str(p.reason,1000);check(reason.length>=8,'rejectionReasonRequired',400);
  const next={...r,status:'rejected',approverId:u.id,rejectionReason:reason,updatedAt:new Date(now).toISOString(),version:r.version+1};
  db.put('finance_records',next);audit(action,r.id);return {id:r.id,version:next.version};
 }
 if(action==='finance.sign'){
  const r=db.one('finance_records',str(p.id));check(r,'missing',404);
  check(r.version===p.version,'conflict',409);check(r.status==='approved','financeNotApproved',400);
  const policy=r.signatoryPolicy||db.one('finance_config','bank-signatories')?.signatories||[];check(policy.length>=2,'bankSignatoriesNotConfigured',400);
  const signer=policy.find(x=>x.id===u.id);check(!!signer,'notAuthorizedSignatory',403);
  check(![r.requesterId,r.reviewerId,r.coApproverId,r.approverId].includes(u.id),'financeRoleConflict',403);
  const paymentRef=str(p.paymentRef,160),paidOn=str(p.paidOn);check(paymentRef.length>=3&&date(paidOn),'paymentEvidenceRequired',400);
  const signatures=[...(r.signatures||[])];check(!signatures.some(x=>x.signerId===u.id),'duplicatePaymentSignature',409);
  if(signatures.length)check(signatures[0].paymentRef===paymentRef&&signatures[0].paidOn===paidOn,'paymentEvidenceMismatch',400);
  signatures.push({signerId:u.id,group:signer.group,paymentRef,paidOn,signedAt:new Date(now).toISOString()});
  if(signatures.length>=2){
   check(signatures.length===2&&signatures.some(x=>x.group==='A')&&(signatures.some(x=>x.group==='B')||signatures.filter(x=>x.group==='A').length===2),'dualSignatureRuleFailed',403);
  }
  const next={...r,signatures,status:signatures.length===2?'paid':'approved',paymentRef,paidOn,updatedAt:new Date(now).toISOString(),version:r.version+1};
  db.put('finance_records',next);audit(action,r.id);return {id:r.id,version:next.version,status:next.status};
 }
 if(action==='governance.list'){
  const records=all().filter(canView).map(safeRecord);
  const targets=kind=>[...(kind==='center'?[]:centers().map(c=>({region:c.region,centerId:c.id,name:[c.direction,c.name].filter(Boolean).join(' — ')}))),...['center','project','committee','meeting','progress'].includes(kind)?['country','international'].map(region=>({region,centerId:''})):[]];
  const createTargets=Object.fromEntries(kinds.map(kind=>[kind,targets(kind).filter(t=>canWrite({kind,region:t.region,centerId:t.centerId,id:'',ownerId:u.id},'create'))]));
  const viewKinds=kinds.filter(k=>ctx.grants.some(g=>g.modules.includes(kindMap[k])&&g.actions.some(a=>['view','edit','create'].includes(a))));
  const centersFor=ks=>new Set([...ks.flatMap(k=>createTargets[k]||[]).map(t=>t.centerId),...records.filter(r=>ks.includes(r.kind)&&r.actions.edit).map(r=>r.centerId),ctx.own?.id].filter(Boolean));
  const participantCenters=centersFor(['attendance']),mentorCenters=centersFor(['child','mentee']);
  return {me:{id:u.id,role:u.role,department:u.department,center:u.center},records,grants:db.all('governance_grants').filter(g=>director(u)||hq(u)&&g.recipientId===u.id&&classifiedGrant(u,g.modules,g.actions)).map(g=>({...g,displayType:roleClass(db.one('users',g.recipientId))==='center'&&g.type==='delegation'?'legacy_center_permission':g.type,effectiveStatus:g.status==='revoked'?'revoked':!classifiedGrant(db.one('users',g.recipientId),g.modules,g.actions)||!director(db.one('users',g.issuerId))?'ineligible':g.endsAt&&Date.parse(g.endsAt)<=now?'expired':g.startsAt&&Date.parse(g.startsAt)>now?'scheduled':'active'})),catalog:director(u)?catalog:null,capabilities:{createTargets,visibleKinds:[...new Set([...records.map(r=>r.kind),...kinds.filter(k=>createTargets[k].length),...viewKinds,...(centerRole(u)&&ctx.own?['center','child','mentee','progress','attendance']:[])])],director:director(u),region:region(u),senior:senior(u),centerId:resolveCenter(u)?.id||'',centerRole:centerRole(u),hq:hq(u),canManageChildren:centerLijochManager(u)||director(u),canManageAttendance:centerRosterManager(u)||director(u),canManageMentorship:centerMentorshipManager(u)||director(u),canMentor:leaders.includes(u.role)},participants:db.all('users').filter(x=>live(x)&&[...leaders,...potential].includes(x.role)&&(director(u)||participantCenters.has(resolveCenter(x)?.id))).map(x=>({id:x.id,name:x.name,centerId:resolveCenter(x)?.id||''})),eligibleHQ:director(u)?db.all('users').filter(hq).map(x=>({id:x.id,name:x.name,role:x.role,classification:roleClass(x),centerId:roleClass(x)==='center'?(resolveCenter(x)?.id||''):'',...classifiedGrantOptions(x),grantTypes:grantTypesFor(x)})):[],mentors:db.all('users').filter(x=>live(x)&&leaders.includes(x.role)&&(director(u)||mentorCenters.has(resolveCenter(x)?.id))).map(x=>({id:x.id,name:x.name,centerId:resolveCenter(x)?.id||''}))};
 }
 if(action==='governance.grant'){
  check(director(u));const recipient=db.one('users',str(p.recipientId));check(hq(recipient),'recipientInvalid',400);
  const type=str(p.type),scope=str(p.scope),startsAt=p.startsAt||null,endsAt=p.endsAt||null;
  check(['permission','delegation'].includes(type)&&(['organization','country','international'].includes(scope)||centers().some(c=>c.id===scope)),'scopeInvalid',400);
  check(grantTypesFor(recipient).includes(type),'grantTypeInvalid',400);
  check(classifiedGrant(recipient,p.modules,p.actions),'permissionsInvalid',400);
  if(roleClass(recipient)==='center')check(!!resolveCenter(recipient)&&scope===resolveCenter(recipient).id,'scopeInvalid',400);
  check((!startsAt||stamp(startsAt))&&(!endsAt||stamp(endsAt))&&(!startsAt||!endsAt||Date.parse(endsAt)>Date.parse(startsAt))&&(!endsAt||Date.parse(endsAt)>now),'dateInvalid',400);
  check(type!=='delegation'||startsAt&&endsAt&&str(p.purpose,1000)&&str(p.reference),'delegationTimeRequired',400);
  const g={id:idFactory(),issuerId:u.id,recipientId:recipient.id,type,scope,modules:[...new Set(p.modules)],actions:[...new Set(p.actions)],startsAt,endsAt,purpose:str(p.purpose,1000),reference:str(p.reference),status:'active',createdAt:new Date(now).toISOString()};
  db.put('governance_grants',g);audit(action,g.id);return {id:g.id};
 }
 if(action==='governance.revoke'){
  check(director(u));const g=db.one('governance_grants',str(p.id));check(g,'missing',404);db.put('governance_grants',{...g,status:'revoked',revokedAt:new Date(now).toISOString(),revokedBy:u.id});audit(action,g.id);return {};
 }
 if(action==='governance.photo'){
  const r=db.one('governance_records',str(p.id));check(r?.kind==='child'&&canPhoto(r),'forbidden');check(r.photoId,'missing',404);const ph=db.one('governance_photos',r.photoId);check(ph,'missing',404);audit(action,r.id);return ph.storageKey?{storageKey:ph.storageKey}:{data:ph.data};
 }
 if(action==='governance.setPhoto'){
  const r=db.one('governance_records',str(p.id));check(r?.kind==='child'&&canWrite(r,'edit')&&canPhoto(r),'forbidden');
  const previous=r.photoId?db.one('governance_photos',r.photoId):null;
  if(media?.expectedVersion!==undefined)check(media.expectedVersion===r.version,'conflict',409);
  if(p.remove===true){
    if(media?.prepare)return {version:r.version,previousKey:previous?.storageKey||null};
    if(r.photoId)db.drop('governance_photos',r.photoId);
    db.put('governance_records',{...r,photoId:null,version:r.version+1});audit(action,r.id);
    return {previousKey:previous?.storageKey||null};
  }
  check(p.consent===true&&p.ageConsentConfirmed===true,'photoConsentRequired',400);
  const v=typeof p.data==='string'?p.data:'';check(v.length<=420000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v),'photoInvalid',400);
  // Decode magic bytes; never accept SVG or executable formats.
  const [head,b64]=v.split(',');let raw;try{raw=atob(b64.slice(0,32));}catch{fail('photoInvalid',400);}
  check(head.includes('jpeg')?raw.charCodeAt(0)===255&&raw.charCodeAt(1)===216&&raw.charCodeAt(2)===255:head.includes('png')?raw.startsWith('\x89PNG\r\n\x1a\n'):raw.startsWith('RIFF')&&raw.slice(8,12)==='WEBP','photoInvalid',400);
  if(media?.prepare)return {version:r.version,previousKey:previous?.storageKey||null};
  const photoId=r.photoId||idFactory();
  db.put('governance_photos',{id:photoId,...(media?.storageKey?{storageKey:media.storageKey}:{data:v}),consentAt:new Date(now).toISOString(),by:u.id});
  db.put('governance_records',{...r,photoId,version:r.version+1});audit(action,r.id);
  return {previousKey:previous?.storageKey||null};
 }
 if(action!=='governance.save')fail('unknown',404);
 const kind=str(p.kind);check(kinds.includes(kind),'kindInvalid',400);
 const old=p.id?db.one('governance_records',str(p.id)):null;check(!p.id||old?.kind===kind,'missing',404);
 if(old)check(old.version===p.version,'conflict',409);
 const centerId=old?.centerId||str(p.centerId);
 const c=centers().find(x=>x.id===centerId);
 const reg=old?.region||(kind==='center'?str(p.region):c?.region||str(p.region)||region(u));
 check(validRegion(reg),'regionInvalid',400);
 const row={id:old?.id||idFactory(),kind,region:reg,centerId:kind==='center'?'':centerId,ownerId:old?.ownerId||u.id,version:(old?.version||0)+1,updatedAt:new Date(now).toISOString(),createdAt:old?.createdAt||new Date(now).toISOString(),name:str(p.name),status:str(p.status)||'active'};
 check(canWrite({...row,mentorId:old?.mentorId||str(p.mentorId)},old?'edit':'create'));
 if(old)check(canView(old)||canWrite(old,'edit'));
 if(kind==='readiness')check(!!centerId,'readinessCenterRequired',400);
 if(['child','mentee','attendance','readiness'].includes(kind)||centerId)check(c&&c.region===reg,'centerInvalid',400);
 check(row.name,'nameRequired',400);
 if(kind==='center'){
  row.country=str(p.country,2).toUpperCase();row.city=str(p.city);row.direction=str(p.direction);row.level=str(p.level);
  check(/^[A-Z]{2}$/.test(row.country)&&((reg==='country')===(row.country==='ET')),'countryInvalid',400);
  check(['','A','B','C'].includes(row.level)&&['active','planned','forming','inactive','archived'].includes(row.status),'levelInvalid',400);
  row.levelHistory=[...(old?.levelHistory||[]),...((old?.level||'')!==row.level?[{from:old?.level||'',to:row.level,at:row.updatedAt,by:u.id,reason:str(p.levelReason)}]:[])];
  if(old&&old.level!==row.level)check(str(p.levelReason),'levelReasonRequired',400);
 }else if(kind==='readiness'){
  const gates=['safeguarding','leadership','finance','programQuality','facilitySafety'];
  for(const gate of gates){row[gate]=str(p[gate])||'not_assessed';check(['not_assessed','not_ready','ready'].includes(row[gate]),'readinessGateInvalid',400);}
  row.readinessNote=str(p.readinessNote,2000);row.assessedOn=str(p.assessedOn);check(!row.assessedOn||date(row.assessedOn),'dateInvalid',400);
  check(['draft','submitted','approved'].includes(row.status),'readinessStatusInvalid',400);
  if(row.status==='approved'){
   check(director(u),'readinessApprovalRequiresDirector',403);
   check(gates.every(g=>row[g]==='ready'),'readinessGatesIncomplete',400);
   row.reviewedAt=new Date(now).toISOString();row.reviewedBy=u.id;
  }else if(old?.status==='approved'){
   check(director(u),'readinessApprovalLocked',403);
   row.reviewedAt=null;row.reviewedBy=null;
  }
  row.gatesComplete=gates.every(g=>row[g]==='ready');
 }else if(kind==='child'){
  row.level=Number(p.level||0);row.joinedOn=str(p.joinedOn);row.leftOn=str(p.leftOn);row.lastVisit=str(p.lastVisit);row.firstVisit=str(p.firstVisit);row.exitReason=str(p.exitReason,1000);row.mentorId=str(p.mentorId);row.batch=str(p.batch);row.church=str(p.church);row.talents=str(p.talents,1000);row.photoId=old?.photoId||null;
  check([0,1,2,3].includes(row.level)&&['guest','potential','active','intern','volunteer','alumni','exited','transferred'].includes(row.status),'statusInvalid',400);
  for(const d of [row.joinedOn,row.leftOn,row.firstVisit,row.lastVisit])check(!d||date(d),'dateInvalid',400);
  check(!row.leftOn||row.joinedOn&&row.leftOn>=row.joinedOn,'dateInvalid',400);
  check(!['exited','alumni','transferred'].includes(row.status)||row.leftOn&&row.exitReason,'exitDetailsRequired',400);
  if(row.mentorId){const m=db.one('users',row.mentorId);check(live(m)&&leaders.includes(m.role)&&resolveCenter(m)?.id===centerId,'mentorInvalid',400);}
 }else if(kind==='mentee'){
  row.mentorId=str(p.mentorId);row.childId=str(p.childId);const child=db.one('governance_records',row.childId),m=db.one('users',row.mentorId);
  check(child?.kind==='child'&&child.centerId===centerId&&live(m)&&leaders.includes(m.role)&&resolveCenter(m)?.id===centerId,'mentorInvalid',400);
  check(['active','completed','transferred','inactive'].includes(row.status),'statusInvalid',400);
  check(!all().some(x=>x.kind==='mentee'&&x.id!==row.id&&x.childId===row.childId&&x.status==='active'&&row.status==='active'),'duplicateMentee',409);
  row.name=child.name;check(child.mentorId===row.mentorId,'mentorAssignmentRequired',400);row.goal=str(p.goal,2000);row.challenges=str(p.challenges,2000);row.nextAction=str(p.nextAction,2000);
 }else if(kind==='attendance'){
  row.participantId=str(p.participantId);row.date=str(p.date);row.program=str(p.program);
  const participant=db.one('users',row.participantId);
  check(live(participant)&&[...leaders,...potential].includes(participant.role)&&resolveCenter(participant)?.id===centerId&&date(row.date)&&['sunday','other_center_meeting'].includes(row.program)&&['present','absent','late','excused'].includes(row.status),'attendanceInvalid',400);
  check(validCenterAttendance(row.date,row.program),row.program==='sunday'?'sundayRequired':'weeklyMeetingDayInvalid',400);
  check(!all().some(x=>x.kind==='attendance'&&x.id!==row.id&&x.centerId===centerId&&sameAttendanceWeek(x,row)),'attendanceExists',409);
  check(!db.all('v11_records').some(x=>x.kind==='centerAttendance'&&x.status!=='archived'&&x.scopeType==='center'&&[c.id,c.name,[c.direction,c.name].filter(Boolean).join(' — ')].includes(x.scopeId)&&sameAttendanceWeek({date:x.data?.date,program:x.data?.eventType,participantId:x.data?.participantId},row)),'attendanceExists',409);
  row.name=participant.name;
 }else{
  row.purpose=str(p.purpose,4000);row.lead=str(p.lead);row.start=str(p.start);row.end=str(p.end);row.challenges=str(p.challenges,4000);row.nextAction=str(p.nextAction,4000);row.outcome=str(p.outcome,4000);row.department=str(p.department);row.planId=str(p.planId);row.meetingType=str(p.meetingType);row.frequency=str(p.frequency);row.budget=str(p.budget,80);row.members=str(p.members,4000);row.deliverables=str(p.deliverables,4000);row.quantitative=str(p.quantitative,2000);row.qualitative=str(p.qualitative,4000);
  check(['planned','active','completed','paused','archived','draft','submitted','approved'].includes(row.status),'statusInvalid',400);
  check(!row.start||date(row.start),'dateInvalid',400);check(!row.end||date(row.end)&&(!row.start||row.end>=row.start),'dateInvalid',400);
  if(kind==='progress'){check(row.planId&&row.department&&row.outcome&&row.challenges&&row.nextAction,'progressDetailsRequired',400);if(!director(u)&&!grant('department_plan_tracking','approve',row))check(!['approved','archived'].includes(row.status),'approvalRequiresAuthority');if(centerRole(u))check(row.department===u.department,'departmentScopeMismatch');}
 }
 db.put('governance_records',row);audit(action,row.id);return {id:row.id};
}
