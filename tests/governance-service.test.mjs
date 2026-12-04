import test from 'node:test';
import assert from 'node:assert/strict';
import {governanceService,GOVERNANCE_CATALOG} from '../gaius-governance-service.js';
function setup(){
 let n=0,now=Date.parse('2026-11-25T12:00:00Z');
 const users=[{id:'d',name:'Director',role:'country_director',accountStatus:'active'},{id:'i',name:'International',role:'international_director',accountStatus:'active'},{id:'h',name:'HQ',role:'followup_leader',accountStatus:'active'},{id:'s',name:'Senior',role:'center_senior_leader',center:'East',accountStatus:'active'},{id:'m',name:'Mentor',role:'center_leader',center:'East',department:'Worship',accountStatus:'active'},{id:'w',name:'West',role:'center_senior_leader',center:'West',accountStatus:'active'},{id:'p',name:'Potential',role:'potential_center_leader',center:'East',accountStatus:'active'}];
 const map=new Map([['users',users]]);
 const db={all:k=>map.get(k)||[],one(k,id){return this.all(k).find(r=>r.id===id)||null},put(k,r){map.set(k,[...this.all(k).filter(x=>x.id!==r.id),r])},drop(k,id){map.set(k,this.all(k).filter(r=>r.id!==id))}};
 const call=(who,action,p={})=>governanceService(db,db.one('users',who),action,p,now,()=>String(++n),GOVERNANCE_CATALOG);
 const save=(who,kind,p)=>call(who,'governance.save',{kind,...p});
 const east=save('d','center',{name:'East',region:'country',country:'ET',status:'active',level:'B'}).id;
 const west=save('d','center',{name:'West',region:'country',country:'ET',status:'active',level:'C'}).id;
 const gh=save('i','center',{name:'Ghana',region:'international',country:'GH',status:'active'}).id;
 return {db,call,save,east,west,gh,setNow:t=>{now=Date.parse(t)}};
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
