import test from 'node:test';
import assert from 'node:assert/strict';
import {v11State} from '../gaius-v11-core.js';
import {isHQReporter,isNineHQDepartment,roleClass} from '../gaius-report-policy.js';
import {NEXUS_DEPARTMENT_FIELDS,HQ_UNITS} from '../gaius-v11-model.js';

function database(){
 const map=new Map();
 return {all:k=>map.get(k)||[],one(k,id){return this.all(k).find(x=>x.id===id)},put(k,r){map.set(k,[...this.all(k).filter(x=>x.id!==r.id),r]);}};
}

test('Event and Fund-raising is an HQ reporting remit with scoped center-source visibility',()=>{
 const db=database();
 const event={id:'event-user',name:'Event Lead',role:'event_leader',department:'Event and Fund-raising Team',center:'',accountStatus:'active'};
 const followup={id:'followup-user',name:'Follow-up Lead',role:'followup_leader',department:'Follow-up',center:'',accountStatus:'active'};
 db.put('users',event);db.put('users',followup);
 db.put('v11_records',{id:'event-center-report',kind:'monthly',scopeType:'center',scopeId:'Gerji',ownerId:'center-leader',ownerName:'Center Lead',status:'submitted',data:{departmentType:'event',reportMode:'center_submission',month:'2026-12',eventsHeld:2,participants:80}});
 assert.equal(roleClass(event),'hq_leader');
 assert.equal(isHQReporter(event),true);
 assert.equal(isNineHQDepartment('event'),true);
 assert.ok(HQ_UNITS.some(x=>x.id==='event'));
 assert.ok(NEXUS_DEPARTMENT_FIELDS.event.some(x=>x[0]==='fundsRaised'));
 const eventState=v11State(db,event).v11;
 assert.ok(eventState.records.some(x=>x.id==='event-center-report'),'Event leader sees center reports tagged to Event remit');
 assert.ok(eventState.capabilities.createScopes.monthly.some(x=>x.scopeType==='hq'),'Event leader can prepare the HQ department report');
 const followupState=v11State(db,followup).v11;
 assert.ok(!followupState.records.some(x=>x.id==='event-center-report'),'Other HQ departments do not see Event-only source reports');
});

test('department report export UI offers individual and filtered batch Word/PDF downloads',async()=>{
 const {readFile}=await import('node:fs/promises');
 const ui=await readFile(new URL('../gaius-v11-ui.js',import.meta.url),'utf8');
 assert.match(ui,/data-v="export"[^>]*data-as="docx"/);
 assert.match(ui,/data-v="export"[^>]*data-as="pdf"/);
 assert.match(ui,/v11ExportMode/);
 assert.match(ui,/departmentSourcePanel/);
});
