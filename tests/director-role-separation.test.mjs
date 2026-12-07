import test from 'node:test';
import assert from 'node:assert/strict';
import {isRecordInNationalScope,publicDirectorProfile,isEthiopianUserInDb} from '../gaius-director-policy.js';
import {canManage} from '../gaius-core.js';
import {canReadFile,canUploadFile,approveFile,v11State} from '../gaius-v11-core.js';
import {offlineSnapshot} from '../gaius-offline-vault.js';

const main={id:'main',name:'Main Director',role:'international_director',accountStatus:'active'};
const national={id:'national',name:'National Director',role:'country_director',accountStatus:'active'};
const etStaff={id:'et-staff',name:'Ethiopia Staff',role:'hq_staff',center:'Addis Center',accountStatus:'active'};
const brStaff={id:'br-staff',name:'Brazil Staff',role:'international_staff',center:'Rio Center',accountStatus:'active'};

function fakeDb(seed={}){
  const data=Object.fromEntries(Object.entries(seed).map(([k,v])=>[k,[...v]]));
  return {
    all(name){return data[name]||[];},
    one(name,id){return (data[name]||[]).find(x=>x.id===id)||null;},
    put(name,row){const rows=data[name]||(data[name]=[]);const i=rows.findIndex(x=>x.id===row.id);if(i<0)rows.push(row);else rows[i]=row;},
    data
  };
}
const db=fakeDb({
  users:[main,national,etStaff,brStaff],
  v11_records:[
    {id:'center-et',kind:'centers',status:'approved',data:{name:'Addis Center',country:'ET'}},
    {id:'center-br',kind:'centers',status:'approved',data:{name:'Rio Center',country:'BR'}},
    {id:'main-private',kind:'directorGoals',scopeType:'personal',scopeId:'main',ownerId:'main',status:'draft',data:{}},
    {id:'national-private',kind:'directorGoals',scopeType:'personal',scopeId:'national',ownerId:'national',status:'draft',data:{}},
    {id:'et-work',kind:'monthly',scopeType:'country',scopeId:'ET',ownerId:'national',status:'submitted',data:{}},
    {id:'br-work',kind:'monthly',scopeType:'country',scopeId:'BR',ownerId:'main',status:'submitted',data:{}}
  ],
  governance_records:[],
  governance_grants:[],
  v11_files:[]
});

test('National Director is restricted to Ethiopia; Main Director has global operational scope',()=>{
  assert.equal(isRecordInNationalScope(national,{scopeType:'country',scopeId:'ET'},db),true);
  assert.equal(isRecordInNationalScope(national,{scopeType:'country',scopeId:'BR'},db),false);
  assert.equal(isRecordInNationalScope(national,{scopeType:'center',scopeId:'Addis Center'},db),true);
  assert.equal(isRecordInNationalScope(national,{scopeType:'center',scopeId:'Rio Center'},db),false);
  assert.equal(isRecordInNationalScope(national,{scopeType:'organization',data:{region:'international'}},db),false);
  assert.equal(isRecordInNationalScope(main,{scopeType:'country',scopeId:'BR'},db),true);
  assert.equal(isEthiopianUserInDb(etStaff,db),true);
  assert.equal(isEthiopianUserInDb(brStaff,db),false);
});

test('Director counterpart profiles expose only public role fields',()=>{
  const profile=publicDirectorProfile({...national,username:'private-user',email:'private@example.org',phone:'+10000000000',address:{country:'ET'},photo:'private-photo'});
  assert.deepEqual(Object.keys(profile).sort(),['center','department','id','name','role'].sort());
  assert.equal('email' in profile,false);
  assert.equal('username' in profile,false);
  assert.equal('phone' in profile,false);
  assert.equal('address' in profile,false);
  assert.equal('photo' in profile,false);
});

test('director account administration respects hierarchy and country',()=>{
  assert.equal(canManage(main,etStaff,db),true);
  assert.equal(canManage(main,brStaff,db),true);
  assert.equal(canManage(main,national,db),false);
  assert.equal(canManage(national,etStaff,db),true);
  assert.equal(canManage(national,brStaff,db),false);
  assert.equal(canManage(national,main,db),false);
  assert.equal(canManage(main,main,db),false);
});

test('V11 personal records and personal files are owner-only between directors',()=>{
  const mainRows=v11State(db,main).v11.records.map(r=>r.id);
  const nationalRows=v11State(db,national).v11.records.map(r=>r.id);
  assert.ok(mainRows.includes('main-private'));
  assert.ok(!mainRows.includes('national-private'));
  assert.ok(nationalRows.includes('national-private'));
  assert.ok(!nationalRows.includes('main-private'));
  assert.ok(mainRows.includes('br-work'));
  assert.ok(nationalRows.includes('et-work'));
  assert.ok(!nationalRows.includes('br-work'));
  assert.equal(canReadFile(main,{id:'f1',ownerId:'national',scopeType:'personal',status:'approved'},db),false);
  assert.equal(canReadFile(national,{id:'f2',ownerId:'main',scopeType:'personal',status:'approved'},db),false);
  assert.equal(canReadFile(main,{id:'f4',ownerId:'national',scopeType:'personal',status:'approved',allowedUserIds:['main']},db),false);
  assert.equal(canReadFile(national,{id:'f5',ownerId:'main',scopeType:'personal',status:'approved',allowedUserIds:['national']},db),false);
  assert.equal(canReadFile(main,{id:'f3',ownerId:'main',scopeType:'personal',status:'approved'},db),true);
});

test('National Director cannot read, upload, or review foreign-country files',()=>{
  const foreign={id:'foreign-file',ownerId:'br-staff',scopeType:'country',scopeId:'BR',country:'BR',status:'submitted'};
  const local={id:'local-file',ownerId:'et-staff',scopeType:'country',scopeId:'ET',country:'ET',status:'submitted'};
  assert.equal(canReadFile(national,foreign,db),false);
  assert.equal(canReadFile(national,local,db),true);
  assert.equal(canReadFile(main,foreign,db),true);
  assert.equal(canUploadFile(national,'country','BR',db),false);
  assert.equal(canUploadFile(national,'country','ET',db),true);
  assert.equal(canUploadFile(main,'country','BR',db),true);
  db.put('v11_files',foreign);
  assert.throws(()=>approveFile(db,national,'foreign-file','approved'),/forbidden/);
  assert.deepEqual(approveFile(db,main,'foreign-file','approved'),{id:'foreign-file'});
});

test('V11 country scopes differ by Director role',()=>{
  const mainState=v11State(db,main);
  const nationalState=v11State(db,national);
  assert.equal(mainState.v11.capabilities.mainDirector,true);
  assert.equal(mainState.v11.capabilities.nationalDirector,false);
  assert.equal(nationalState.v11.capabilities.mainDirector,false);
  assert.equal(nationalState.v11.capabilities.nationalDirector,true);
  assert.deepEqual(mainState.v11.capabilities.createScopes.monthly.filter(x=>x.scopeType==='country').map(x=>x.scopeId).sort(),['BR','ET']);
  assert.deepEqual(nationalState.v11.capabilities.createScopes.monthly.filter(x=>x.scopeType==='country').map(x=>x.scopeId),['ET']);
});

test('offline snapshot preserves role-specific command center and country scope without exporting private director data',()=>{
  const now=Date.now();
  const state={
    me:main,
    directory:[{id:'national',name:'National Director',role:'country_director',center:'',department:'',email:'private@example.org'}],
    authorization:{offlineLease:{issuedAt:now,operationsUntil:now+86400000,attendanceUntil:now+86400000},offlineMondayRoster:[]},
    attendance:[],
    reports:[],
    plans:[],
    projects:[],
    announcements:[],
    documents:[],
    v11:{records:[],files:[],capabilities:{director:true,mainDirector:true,nationalDirector:false,oversight:true,createScopes:{monthly:[{scopeType:'country',scopeId:'ET'}]},readableKinds:['monthly'],defaultScopeType:'organization',defaultScopeId:'org'}}
  };
  const snapshot=offlineSnapshot(state,now,true);
  assert.equal(snapshot.nav.mainDirector,true);
  assert.equal(snapshot.nav.nationalDirector,false);
  assert.equal(snapshot.createScopes.monthly[0].scopeType,'country');
  assert.equal(snapshot.createScopes.monthly[0].scopeId,'ET');
  assert.deepEqual(snapshot.directory[0],{id:'national',name:'National Director',role:'country_director',center:'',department:''});
});
