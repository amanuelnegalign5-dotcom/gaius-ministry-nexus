import * as store from './gaius-store.js';
import {HQ_CHARTERS,CENTER_CHARTERS} from './gaius-department-charters.js';
function mountGovernance(store, HQ_CHARTERS, CENTER_CHARTERS){
 const app=document.getElementById('app'), header=app?.querySelector('header .actions')||app?.querySelector('header');if(!header)return;
 const el=(tag,text,attrs={})=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;for(const [k,v] of Object.entries(attrs)){if(k==='class')x.className=v;else x.setAttribute(k,v);}return x;};
 const btn=(label,fn)=>{const b=el('button',label,{type:'button',class:'btn ghost'});b.onclick=fn;return b;};
 const lang=()=>localStorage.gLang==='en'?'en':'am', tr=(am,en)=>lang()==='am'?am:en;
 const dialog=el('section',null,{id:'governancePanel',style:'width:100%;overflow-wrap:anywhere;border:1px solid #bacac1;border-radius:16px;padding:14px;box-sizing:border-box;background:Canvas;color:CanvasText;'});
 window.addEventListener('gaius:nexus-governance-open',open);window.addEventListener('gaius:nexus-governance-close',close);
 let snapshot=null,me=null,tab='center',seq=0,busy=false;
 const title=(am,en)=>tr(am,en);
 const kinds={center:['ማዕከላት','Centers'],readiness:['የማዕከላት ዝግጁነት','Center readiness'],finance:['ፋይናንስ እና ወጪ ጥያቄ','Finance & expenses'],safeguarding:['የጥበቃ ሪፖርት','Safeguarding'],child:['የጋይዮስ ልጆች','Gaius Lijoch'],project:['ፕሮጀክቶች','Projects'],committee:['ኮሚቴዎች','Committees'],mentee:['Mentorship','Mentorship'],progress:['የዕቅድ ክትትል','Plan progress'],meeting:['ጉብኝትና ስብሰባ','Visits & meetings'],attendance:['የማዕከል መገኘት','Center attendance'],grants:['ፈቃድና ውክልና','Permissions & delegation'],charters:['የክፍሎች ኃላፊነት','Department charters']};
 const choices=(items)=>items.map(i=>typeof i==='string'?[i,i]:i);
 const statuses=['planned','active','completed','paused','archived','draft','submitted','approved'];
 const centerRows=()=>snapshot.records.filter(r=>r.kind==='center'&&r.status!=='archived');
 const listChoices=(rows)=>rows.map(r=>[r.id,r.name]);
 const msg=(m)=>{let s=dialog.querySelector('[data-message]');if(s)s.textContent=m;};
 async function refresh(){const mark=seq;const a=await store.command('governance.list',{});const identity=a.me||(await store.state()).me;if(mark!==seq||!dialog.isConnected)return false;snapshot=a;me=identity;return true;}
 async function open(event){if(event?.detail?.tab&&Object.hasOwn(kinds,event.detail.tab))tab=event.detail.tab;if(!store.shared){alert(tr('ይህ ክፍል የተጠበቀ ኦንላይን አገልግሎት ይፈልጋል።','This workspace requires the secure online service.'));return;}const mount=document.getElementById('v11GovernanceMount');if(!mount)return;const mark=++seq;mount.replaceChildren(dialog);dialog.replaceChildren(el('p','Loading…'));try{if(await refresh())render();}catch(e){if(mark===seq&&dialog.isConnected)dialog.replaceChildren(el('p',e.message),btn(tr('እንደገና ሞክር','Retry'),open));}}
 function close(){seq++;snapshot=null;me=null;dialog.remove();dialog.replaceChildren();}
 
 window.addEventListener('gaius:nexus-session-cleared',close);
 function suspend(){if(!dialog.isConnected)return;seq++;snapshot=null;me=null;dialog.replaceChildren(el('p',tr('ግንኙነትና ፈቃድ እንደገና ይረጋገጣል።','Reconnect to verify permissions.')),btn(tr('አድስ','Refresh'),open));}
 function resume(){if(!document.hidden&&navigator.onLine&&document.getElementById('v11GovernanceMount')&&dialog.isConnected&&!snapshot)void open();}
 window.addEventListener('offline',suspend);window.addEventListener('online',resume);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else resume();});
 async function write(action,payload){if(busy)return;busy=true;const mark=seq;try{await store.command(action,payload);if(mark===seq&&dialog.isConnected&&await refresh())render();}catch(e){if(mark===seq)msg(e.message);}finally{busy=false;}}
 function field(form,name,label,opts,value,required=false){const wrap=el('label',label,{style:'display:grid;gap:5px;margin:9px 0;'});let x;if(Array.isArray(opts)){x=el('select');for(const [k,v] of choices(opts)){const o=el('option',v,{value:k});x.append(o);}x.value=String(value??'');if(!x.value&&required&&x.options.length)x.selectedIndex=0;}else{x=el(opts==='textarea'?'textarea':'input');if(opts!=='textarea')x.type=opts||'text';x.value=value??'';}x.name=name;x.required=required;wrap.append(x);form.append(wrap);return x;}
 function editor(kind,record={},seed={}){const c=snapshot.capabilities, v={...seed,...record};const form=el('form',null,{style:'display:block;padding:12px;border:1px solid #b8c7bf;border-radius:12px;margin:10px 0;'});
 const field2=(n,l,o,val,req)=>field(form,n,l,o,val??v[n],req);
 const targets=record.id?[{centerId:record.centerId||'',region:record.region}]:c.createTargets?.[kind];
 const selectable=targets||[];
 const allowedCenterIds=new Set(selectable.map(t=>t.centerId).filter(Boolean));
 const targetCenters=targets?[...allowedCenterIds].map(id=>centerRows().find(x=>x.id===id)||{id,name:selectable.find(t=>t.centerId===id)?.name||id}):centerRows();
 const regions=targets?[...new Set(selectable.filter(t=>kind==='center'||!t.centerId).map(t=>t.region))]:['country','international'];
 field2('name',tr('ስም','Name'),'text',null,true);
 if(kind==='center'){field2('region',tr('የዳይሬክተር ወሰን','Director region'),regions,v.region||regions[0]||c.region,true);field2('country',tr('ሀገር (ISO code)','Country (ISO code)'),'text',v.country||(c.region==='country'?'ET':''),true);field2('city',tr('ከተማ','City'),'text');field2('direction',tr('አቅጣጫ','Direction'),'text');field2('level',tr('የማዕከል ደረጃ','Center level'),['','A','B','C']);field2('levelReason',tr('የደረጃ ለውጥ ምክንያት','Level change reason'),'text');field2('status','Status',['active','planned','forming','inactive','archived'],v.status||'active',true);}
 else{
 if(kind!=='project'&&kind!=='committee'||centerRows().length)field2('centerId',tr('ማዕከል','Center'),[...(regions.length?[['','—']]:[]),...listChoices(targetCenters)],v.centerId||c.centerId||(!regions.length?targetCenters[0]?.id:''),['child','mentee','attendance','readiness'].includes(kind)||!regions.length);
 if(!['child','mentee','attendance'].includes(kind)&&regions.length)field2('region','Region',regions,v.region||regions[0]||c.region,true);
 if(kind==='readiness'){field2('status','Assessment status',['draft','submitted','approved'],v.status||'draft',true);for(const [n,l] of [['safeguarding','Safeguarding'],['leadership','Leadership capacity'],['finance','Financial controls'],['programQuality','Program quality'],['facilitySafety','Facility and legal safety']])field2(n,l,[['not_assessed','Not assessed'],['not_ready','Not ready'],['ready','Ready']],v[n]||'not_assessed',true);field2('assessedOn','Assessment date','date');field2('readinessNote','Evidence summary (no personal or case-sensitive data)','textarea');}
 else if(kind==='child'){field2('status','Status',['guest','potential','active','intern','volunteer','alumni','exited','transferred'],v.status||'guest',true);field2('level',tr('የልጁ ደረጃ','Development level'),[['0','—'],['1','ግልገል / Level 1'],['2','ጠቦት / Level 2'],['3','በግ / Level 3']],v.level||0,true);for(const [n,l] of [['firstVisit','First visit'],['lastVisit','Last visit'],['joinedOn','Joined'],['leftOn','Left']])field2(n,l,'date');field2('exitReason','Exit reason','textarea');field2('mentorId','Mentor',[['','—'],...listChoices(snapshot.mentors)]);field2('batch','Batch','text');field2('church','Church','text');field2('talents','Gifts / talents','textarea');}
 else if(kind==='mentee'){field2('mentorId','Mentor',listChoices(snapshot.mentors),v.mentorId||me.id,true);field2('childId','Gaius lij',listChoices(snapshot.records.filter(r=>r.kind==='child')),v.childId,true);field2('status','Status',['active','completed','transferred','inactive'],v.status||'active',true);field2('goal','Goal','textarea');field2('challenges','Challenges','textarea');field2('nextAction','Next action','textarea');}
 else if(kind==='attendance'){field2('participantId','Leader',listChoices(snapshot.participants),v.participantId,true);field2('date','Date','date',v.date,true);field2('program','Program',[['sunday','Sunday main program / የእሁድ ፕሮግራም'],['other_center_meeting','Weekly leaders meeting (Tue–Sat) / ሳምንታዊ የመሪዎች ስብሰባ']],v.program||'sunday',true);field2('status','Attendance',['present','absent','late','excused'],v.status||'present',true);}
 else{field2('status','Status',statuses,v.status||'planned',true);field2('purpose','Purpose','textarea');field2('lead','Responsible person','text');field2('start','Start date','date');field2('end','End date','date');if(kind==='committee'){field2('members','Committee members','textarea');field2('deliverables','Deliverables / advisory communication','textarea');}if(kind==='meeting'){field2('meetingType','Meeting type',['formal','informal','visit'],v.meetingType||'formal');field2('frequency','Recurrence','text');}if(kind==='progress'){field2('department','Department','text',v.department||me.department,true);field2('planId','Six-month plan reference','text',null,true);}field2('outcome','Outcome','textarea',null,kind==='progress');field2('quantitative','Quantitative results','textarea');field2('qualitative','Qualitative results','textarea');field2('challenges','Challenges (or None)','textarea',null,kind==='progress');field2('nextAction','Next action','textarea',null,kind==='progress');field2('budget','Budget','text');}
 }
 const save=el('button',tr('አስቀምጥ','Save'),{type:'submit',class:'btn'});form.append(save);form.onsubmit=e=>{e.preventDefault();const p=Object.fromEntries(new FormData(form));if(record.id){p.id=record.id;p.version=record.version;}p.kind=kind;void write('governance.save',p);};return form;}
 function grantForm(){const form=el('form');
 form.id='directorDelegationForm';form.append(el('p',tr('ማንኛውንም ተጠቃሚ መምረጥ ይቻላል፤ የሚሰጠው ፈቃድ በተቀባዩ ሚና ይወሰናል። የማዕከል አባል ከሆነ ፈቃዱ በራሱ ማዕከል ብቻ ይሠራል። ውክልና ጊዜና ምክንያት ይጠይቃል።','Choose a recipient. HQ leaders and staff may receive delegation; center leaders may receive only their own-center permissions. Delegation requires a time limit and purpose.')));const recipient=field(form,'recipientId',tr('ተቀባይ','Recipient'),[['','— Select recipient —'],...snapshot.eligibleHQ.map(x=>[x.id,x.name+' · '+x.classification+' · '+x.role])],snapshot.eligibleHQ.some(x=>x.id===window.GAIUS_DELEGATION_RECIPIENT)?window.GAIUS_DELEGATION_RECIPIENT:'',true);window.GAIUS_DELEGATION_RECIPIENT='';
 const type=field(form,'type',tr('የፈቃድ ዓይነት','Authority type'),[['delegation','Time-limited delegation'],['permission','Standing / optional-expiry permission']],'delegation',true);
 field(form,'scope','Scope',[['organization','Organization'],['country','Ethiopia'],['international','International'],...listChoices(centerRows())],'country',true);
 const start=field(form,'startsAt','Starts (UTC)','datetime-local',''),end=field(form,'endsAt','Ends (UTC)','datetime-local',''),purpose=field(form,'purpose','Purpose','textarea',''),reference=field(form,'reference','Official delegation reference','text','');function syncType(){for(const x of [start,end,purpose,reference])x.required=type.value==='delegation';}type.onchange=syncType;syncType();
 const permissions=el('div');form.append(permissions);
 function optionsForRecipient(){permissions.replaceChildren();const person=snapshot.eligibleHQ.find(x=>x.id===recipient.value);if(!person)return;const allowed=person.grantTypes||['permission'];for(const opt of type.options)opt.disabled=!allowed.includes(opt.value);if(!allowed.includes(type.value))type.value=allowed[0];syncType();for(const [name,values] of [['modules',person.modules||[]],['actions',person.actions||[]]]){const fs=el('fieldset');fs.append(el('legend',name));for(const v of values){const l=el('label',v+' '),i=el('input',null,{type:'checkbox',name,value:v});l.prepend(i);fs.append(l,el('br'));}permissions.append(fs);}}
 function lockScope(){const person=snapshot.eligibleHQ.find(x=>x.id===recipient.value),scope=form.elements.scope;if(!scope)return;const own=person?.classification==='center';for(const o of scope.options)o.disabled=own&&o.value!==person.centerId;if(own&&person.centerId)scope.value=person.centerId;else if(scope.selectedOptions[0]?.disabled)scope.value='country';}
 recipient.onchange=()=>{optionsForRecipient();lockScope();};optionsForRecipient();lockScope();
 form.append(el('button',tr('ፈቃድ / ውክልና ስጥ','Grant permission / delegation'),{type:'submit',class:'btn'}));form.onsubmit=e=>{e.preventDefault();const f=new FormData(form),p=Object.fromEntries(f);p.modules=f.getAll('modules');p.actions=f.getAll('actions');for(const n of ['startsAt','endsAt'])p[n]=p[n]?p[n]+':00Z':null;void write('governance.grant',p);};return form;}
 function photoControls(r){const wrap=el('div');if(r.hasPhoto)wrap.append(btn(tr('ፎቶ አሳይ','Show photo'),async()=>{const mark=seq;try{const result=await store.command('governance.photo',{id:r.id});if(mark!==seq)return;const img=el('img',null,{alt:r.name,style:'max-width:160px;max-height:160px;display:block;'});img.src=result.data;wrap.append(img);}catch(e){msg(e.message);}}));if(r.actions?.setPhoto){const f=el('input',null,{type:'file',accept:'image/jpeg,image/png,image/webp'}),consent=el('input',null,{type:'checkbox'}),age=el('input',null,{type:'checkbox'});const label=el('label','Photo consent '),ageLabel=el('label','Age-appropriate/guardian consent confirmed ');label.prepend(consent);ageLabel.prepend(age);wrap.append(f,label,ageLabel,btn('Save private photo',()=>{if(!f.files[0]||!consent.checked||!age.checked){msg('Consent and photo required');return;}if(f.files[0].size>300000){msg('Photo must be under 300 KB');return;}const reader=new FileReader(),mark=seq;reader.onload=()=>{if(mark===seq)void write('governance.setPhoto',{id:r.id,data:reader.result,consent:true,ageConsentConfirmed:true});};reader.readAsDataURL(f.files[0]);}));if(r.hasPhoto)wrap.append(btn('Remove photo',()=>{if(confirm('Remove photo?'))void write('governance.setPhoto',{id:r.id,remove:true});}));}return wrap;}
 async function financePanel(){
  const mark=seq;let initial;try{initial=await store.command('finance.list',{});}catch(err){msg(err.message);return;}if(mark!==seq)return;
  const panel=el('section',null,{style:'display:grid;gap:12px;'});
  panel.append(el('p',tr('የፋይናንስ መዝገብ ETB በመጠቀም ይሠራል። የወጪ ጥያቄ፣ የFinance ማረጋገጫ፣ የዳይሬክተር ማጽደቅና የሁለት የባንክ ፈራሚዎች ማረጋገጫ ተለያይተዋል። ይህ ሞጁል ባንክ ክፍያ አያስፈጽምም፤ ከውጭ የተፈጸመውን ክፍያ ማስረጃ ይመዘግባል።','Finance records are in ETB. Request, finance review, director approval and dual bank-signatory attestation are separated. This module does not execute bank transfers; it records evidence of an externally completed payment.')));
  const form=el('form',null,{style:'border:1px solid #bbc8c2;border-radius:12px;padding:12px;'});
  form.append(el('h4',tr('አዲስ የወጪ ጥያቄ','New expense requisition')));
  field(form,'centerId',tr('ማዕከል (ካለ)','Center (optional)'),[['','—'],...listChoices(centerRows())],'');
  field(form,'department',tr('ክፍል','Department'),'text',me.department||'');
  field(form,'description',tr('የወጪ ዓላማና መግለጫ','Purpose and description'),'textarea','',true);
  field(form,'vendor',tr('አቅራቢ / ተቀባይ','Vendor / payee'),'text','',true);
  field(form,'amount',tr('መጠን (ETB)','Amount (ETB)'),'number','',true);
  field(form,'category',tr('የወጪ ምድብ','Expense type'),[['operational','Operational'],['capital','Capital expenditure'],['petty_cash','Petty cash (single item ≤ ETB 2,000)']],'operational',true);
  field(form,'budgeted',tr('በተፈቀደ በጀት ውስጥ ነው?','Covered by approved budget?'),[['true','Yes'],['false','No']],(initial.budgets||[]).some(b=>b.status==='approved')?'true':'false',true);
  field(form,'budgetId',tr('የተፈቀደ የበጀት መስመር (በጀት ከተመደበ)','Approved budget line (if budgeted)'),[['','—'],...(initial.budgets||[]).filter(b=>b.status==='approved').map(b=>[b.id,b.name+' · '+b.year+' · '+b.amount+' ETB · '+b.fundType+(b.fundCode?' · '+b.fundCode:'')])],'');
  field(form,'fundType',tr('የፈንድ ዓይነት','Fund type'),[['unrestricted','Unrestricted'],['restricted','Restricted']],'unrestricted',true);
  field(form,'fundCode',tr('የተገደበ ፈንድ ኮድ (ካለ)','Restricted fund code (if applicable)'),'text','');
  form.append(el('button',tr('ጥያቄ አስገባ','Submit requisition'),{type:'submit',class:'btn'}));
  form.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(form));p.amount=Number(p.amount);p.budgeted=p.budgeted==='true';try{const result=await store.command('finance.submit',p);if(mark!==seq)return;form.reset();msg(tr('ጥያቄው ተቀብሏል። ማጣቀሻ፦ ','Requisition submitted. Reference: ')+result.reference);await loadFinance();}catch(err){msg(err.message);}};
  panel.append(form);
  const list=el('section');panel.append(list);dialog.append(panel);
  async function loadFinance(){try{
   const data=await store.command('finance.list',{});if(mark!==seq||!dialog.isConnected)return;
   list.replaceChildren(el('h4',tr('የፋይናንስ መዝገቦች','Finance records')));
   if(snapshot.capabilities.director||me.role==='admin_finance'){
    const df=el('form',null,{style:'border:1px solid #bbc8c2;border-radius:12px;padding:10px;'});
    df.append(el('h4',tr('የልገሳ መዝገብ አስገባ','Register a donation')),el('p',tr('ልገሳ ወደ ድርጅቱ ይፋዊ የባንክ ሂሳብ ብቻ መግባት አለበት። የባንክ ማጣቀሻ እና የምንጭ ማረጋገጫ ያስፈልጋሉ።','Record only donations received into an official organizational bank account; bank and source verification are required.')));
    field(df,'donorName','Donor / organization name','text','',true);field(df,'donorType','Donor type',[['individual','Individual'],['organization','Organization']],'organization',true);
    field(df,'source','Source and legitimacy details','textarea','',true);field(df,'amount','Donation amount (ETB)','number','',true);
    field(df,'fundType','Restriction',[['unrestricted','Unrestricted'],['restricted','Restricted']],'unrestricted',true);field(df,'purpose','Donor purpose / restriction','textarea','');
    field(df,'donorRestrictionReference','Written donor restriction reference (restricted gifts)','text','');field(df,'bankReference','Official bank transaction reference','text','',true);
    field(df,'receivedOn','Received date','date',new Date().toISOString().slice(0,10),true);
    df.append(el('button',tr('ልገሳ መዝግብ','Record donation'),{type:'submit',class:'btn'}));
    df.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(df));p.amount=Number(p.amount);try{const result=await store.command('finance.donation.submit',p);msg(tr('ልገሳው ለምንጭ ማረጋገጫ ተመዝግቧል። ','Donation recorded for source vetting: ')+result.reference);await loadFinance();}catch(err){msg(err.message);}};
    list.append(df);
    const ds=el('section');ds.append(el('h4',tr('የልገሳ መዝገቦች','Donation register')));
    for(const d of data.donations||[]){const card=el('article',null,{style:'border:1px solid #bbc8c2;border-radius:10px;padding:10px;margin:8px 0;'});card.append(el('h4',d.reference+' · '+d.status),el('p',d.donorName+' · '+d.amount+' ETB · '+d.fundType),el('p',d.purpose||'Unrestricted gift'),el('p','Bank ref: '+d.bankReference+' · Recorded by: '+d.recorderName));
     if(d.status==='pending_vetting'&&d.recordedBy!==me.id){const vf=el('form',null,{style:'display:grid;gap:8px;'});field(vf,'result','Source vetting result',[['cleared','Cleared'],['rejected','Rejected']],'cleared',true);field(vf,'sourceCheckReference','Source verification reference','text','',true);field(vf,'vettingNote','Vetting note','textarea','');vf.append(el('button','Save source vetting',{type:'submit',class:'btn'}));vf.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(vf));p.id=d.id;p.version=d.version;try{await store.command('finance.donation.vet',p);await loadFinance();}catch(err){msg(err.message);}};card.append(vf);}
     if(d.status==='cleared'&&d.recordedBy!==me.id&&d.vettedBy!==me.id){const rf=el('form',null,{style:'display:grid;gap:8px;'});field(rf,'receiptNumber','Official receipt number','text','',true);rf.append(el('button','Issue official receipt',{type:'submit',class:'btn'}));rf.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(rf));p.id=d.id;p.version=d.version;try{const result=await store.command('finance.donation.receipt',p);msg(result.fundCode?'Restricted fund created: '+result.fundCode:'Official receipt recorded.');await loadFinance();}catch(err){msg(err.message);}};card.append(rf);}
     if(d.receiptNumber)card.append(el('p','Receipt: '+d.receiptNumber+(d.fundCode?' · Fund: '+d.fundCode:'')));
     ds.append(card);
    }
    if(!(data.donations||[]).length)ds.append(el('p',tr('የተመዘገበ ልገሳ የለም።','No donations recorded yet.')));
    list.append(ds);
    if((data.funds||[]).length){const fs=el('section');fs.append(el('h4',tr('የተገደቡ ፈንዶች','Restricted funds')));for(const f of data.funds)fs.append(el('p',f.fundCode+' · '+f.purpose+' · received '+f.receivedAmount+' ETB · allocated '+f.allocatedAmount+' ETB · spent '+f.spentAmount+' ETB · unallocated '+f.unallocatedBalance+' ETB'));list.append(fs);}
   }
   if(snapshot.capabilities.director){
    const bf=el('form',null,{style:'border:1px solid #bbc8c2;border-radius:12px;padding:10px;'});
    bf.append(el('h4',tr('ዓመታዊ በጀት መስመር ፍጠር','Create annual budget line')));
    field(bf,'name','Budget line name','text','',true);field(bf,'year','Budget year','number','2027',true);field(bf,'category','Budget category',[['operational','Operational'],['capital','Capital']], 'operational',true);
    field(bf,'centerId','Center (optional)',[['','—'],...listChoices(centerRows())],'');field(bf,'department','Department','text','');
    field(bf,'amount','Approved amount (ETB)','number','',true);field(bf,'fundType','Fund type',[['unrestricted','Unrestricted'],['restricted','Restricted']],'unrestricted',true);
    field(bf,'fundCode','Restricted fund code (if applicable)','text','');field(bf,'purpose','Purpose / approved scope','textarea','');
    bf.append(el('button','Create draft budget line',{type:'submit',class:'btn'}));
    bf.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(bf));p.amount=Number(p.amount);try{await store.command('finance.budget.create',p);msg('Draft budget line created. Add the Board resolution to approve it.');render();}catch(err){msg(err.message);}};
    list.append(bf);
    for(const b of data.budgets||[]){const line=el('article',null,{style:'border:1px solid #bbc8c2;border-radius:10px;padding:10px;margin:8px 0;'});line.append(el('p',b.name+' · '+b.year+' · '+b.amount+' ETB · '+b.status+' · used '+b.usedAmount+' ETB'));
     if(b.status==='draft'){const ap=el('form',null,{style:'display:flex;gap:8px;flex-wrap:wrap;'});field(ap,'boardResolutionReference','Board resolution reference','text','',true);ap.append(el('button','Record Board approval',{type:'submit',class:'btn'}));ap.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(ap));p.id=b.id;p.version=b.version;try{await store.command('finance.budget.approve',p);msg('Budget line approved against Board resolution.');render();}catch(err){msg(err.message);}};line.append(ap);}
     list.append(line);
    }
    const sf=el('form',null,{style:'border:1px solid #bbc8c2;border-radius:12px;padding:10px;'});
    sf.append(el('h4',tr('የባንክ ፈራሚዎችን ማስተካከል','Configure bank signatories')));
    const users=[['','—'],...(data.activeUsers||[]).map(x=>[x.id,x.name+' · '+x.role])];
    field(sf,'signatoryA','Signatory 1',users,data.bankSignatories?.[0]?.id||'',true);
    field(sf,'groupA','Signatory 1 group',[['A','Group A'],['B','Group B']],data.bankSignatories?.[0]?.group||'A',true);
    field(sf,'signatoryB','Signatory 2',users,data.bankSignatories?.[1]?.id||'',true);
    field(sf,'groupB','Signatory 2 group',[['A','Group A'],['B','Group B']],data.bankSignatories?.[1]?.group||'B',true);
    field(sf,'boardResolutionReference','Board resolution reference','text',data.boardResolutionReference||'',true);
    sf.append(el('button',tr('ፈራሚዎችን አስቀምጥ','Save signatories'),{type:'submit',class:'btn'}));
    sf.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(sf));try{await store.command('finance.setSignatories',{signatories:[{id:p.signatoryA,group:p.groupA},{id:p.signatoryB,group:p.groupB}],boardResolutionReference:p.boardResolutionReference});msg(tr('የፈራሚ መዝገቡ ተዘምኗል።','Bank signatories updated.'));await loadFinance();}catch(err){msg(err.message);}};
    list.append(sf);
   }
   if(!data.records.length){list.append(el('p',tr('ለእርስዎ የሚታይ የፋይናንስ መዝገብ የለም።','No finance records visible to your account yet.')));return;}
   for(const r of data.records){
    const box=el('article',null,{style:'border:1px solid #bbc8c2;border-radius:12px;padding:12px;margin:10px 0;'});
    box.append(el('h4',r.reference+' · '+r.status),el('p',r.amount+' ETB · '+r.category+' · '+(r.budgeted?'Budgeted: '+(r.budgetName||r.budgetReference):'Unbudgeted')+' · '+r.fundType),el('p',r.description),el('p',tr('አቅራቢ፦ ','Vendor: ')+r.vendor+' · '+tr('ጠያቂ፦ ','Requester: ')+r.requesterName),el('p',tr('Finance ገምጋሚ፦ ','Finance reviewer: ')+(r.reviewerName||'—')+' · '+tr('አጽዳቂ፦ ','Approver: ')+(r.approverName||'—')));
    if(r.status==='requested'&&(me.role==='admin_finance'||snapshot.capabilities.director)&&r.requesterId!==me.id){
     const rf=el('form',null,{style:'display:grid;gap:8px;'});field(rf,'receiptRef','Invoice / receipt reference','text','',true);field(rf,'reviewNote','Review notes','textarea','');if(r.fundType==='restricted')field(rf,'restrictedPurposeConfirmed','I confirm the expense matches donor restriction',[['true','Confirmed'],['false','Not confirmed']],'false',true);rf.append(el('button','Verify documents',{type:'submit',class:'btn'}));rf.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(rf));p.id=r.id;p.version=r.version;if(p.restrictedPurposeConfirmed!==undefined)p.restrictedPurposeConfirmed=p.restrictedPurposeConfirmed==='true';try{await store.command('finance.review',p);await loadFinance();}catch(err){msg(err.message);}};box.append(rf);
    }
    if(r.category==='capital'&&r.amount>50000&&r.amount<=250000&&r.status==='verified'&&me.role==='admin_finance'&&r.requesterId!==me.id&&r.reviewerId!==me.id){
     const cf=el('form',null,{style:'display:grid;gap:8px;'});field(cf,'reference','Admin & Finance co-approval reference','text','',true);cf.append(el('button','Record finance co-approval',{type:'submit',class:'btn'}));cf.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(cf));p.id=r.id;p.version=r.version;try{await store.command('finance.coApprove',p);await loadFinance();}catch(err){msg(err.message);}};box.append(cf);
    }
    if((r.status==='verified'||r.status==='co_approved')&&(snapshot.capabilities.director||(me.role==='center_senior_leader'&&snapshot.capabilities.centerId===r.centerId&&r.budgeted&&r.amount<=20000))&&r.requesterId!==me.id&&r.reviewerId!==me.id){
     const af=el('form',null,{style:'display:grid;gap:8px;'});field(af,'approvalRef','Director approval reference','text','');af.append(el('button',tr('አጽድቅ','Approve'),{type:'submit',class:'btn'}));af.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(af));p.id=r.id;p.version=r.version;try{await store.command('finance.approve',p);await loadFinance();}catch(err){msg(err.message);}};const reject=el('form',null,{style:'display:grid;gap:8px;'});field(reject,'reason','Rejection reason','textarea','',true);reject.append(el('button',tr('ውድቅ አድርግ','Reject'),{type:'submit',class:'btn ghost'}));reject.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(reject));p.id=r.id;p.version=r.version;try{await store.command('finance.reject',p);await loadFinance();}catch(err){msg(err.message);}};box.append(af,reject);
    }
    if(r.status==='approved'&&r.mySignatoryGroup){
     const pf=el('form',null,{style:'display:grid;gap:8px;'});field(pf,'paymentRef','Bank transaction reference','text','',true);field(pf,'paidOn','Payment date','date',new Date().toISOString().slice(0,10),true);pf.append(el('button',tr('የክፍያ ፊርማ አስገባ','Record bank signature'),{type:'submit',class:'btn'}));pf.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(pf));p.id=r.id;p.version=r.version;try{await store.command('finance.sign',p);await loadFinance();}catch(err){msg(err.message);}};box.append(pf);
    }
    for(const sig of r.signatures||[])box.append(el('p',tr('ፈራሚ፦ ','Signatory: ')+sig.signerName+' · Group '+sig.group+' · '+sig.paymentRef+' · '+sig.paidOn));
    list.append(box);
   }
  }catch(err){if(mark===seq&&dialog.isConnected)list.append(el('p',err.message));}}
  await loadFinance();
 }
 async function safeguardingPanel(){
  const mark=seq, panel=el('section',null,{style:'display:grid;gap:12px;'});
  const intro=el('p',tr('ይህ የጥበቃ ሪፖርት ሚስጥራዊ (Tier 4) ነው። አስቸኳይ አደጋ ካለ መጀመሪያ የተጎጂውን ደኅንነት ያስጠብቁ፣ አስፈላጊ ከሆነ የሕክምና እርዳታ ያመቻቹ። ይህ የመስመር ላይ ቅጽ አስቸኳይ እርዳታን አይተካም። የተጎጂውን ሙሉ ስም ወይም ከሚያስፈልገው በላይ የግል መረጃ አያስገቡ።','Tier 4 confidential report. If anyone is in immediate danger, first secure their safety and arrange urgent medical help if needed. This online form does not replace emergency action. Do not enter full names or unnecessary identifying details.'));
  panel.append(intro);
  const form=el('form',null,{style:'border:1px solid #bbc8c2;border-radius:12px;padding:12px;'});
  field(form,'incidentDate',tr('የክስተቱ ቀን','Incident date'),'date',new Date().toISOString().slice(0,10),true);
  field(form,'centerId',tr('ማዕከል (ካለ)','Center (if applicable)'),[['','—'],...listChoices(centerRows())],'');
  field(form,'category',tr('የሥጋት ዓይነት','Concern category'),[['abuse','Abuse'],['exploitation','Exploitation'],['neglect','Neglect'],['boundary_violation','Boundary violation'],['unsafe_environment','Unsafe environment'],['retaliation','Retaliation / intimidation'],['other','Other']],'other',true);
  field(form,'immediateSafety',tr('አሁን የደኅንነት አደጋ አለ?','Is there an immediate safety risk?'),[['true',tr('አዎ','Yes')],['false',tr('አይ','No')]],'false',true);
  field(form,'narrative',tr('አስፈላጊውን እውነታ ብቻ ይጻፉ፤ ግምት ወይም ወሬ አይጨምሩ።','Describe the minimum facts needed; distinguish direct observations from hearsay.'),'textarea','',true);
  form.append(el('button',tr('በምስጢር ሪፖርት ላክ','Submit confidential report'),{type:'submit',class:'btn'}));
  form.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(form));p.immediateSafety=p.immediateSafety==='true';try{const result=await store.command('safeguarding.submit',p);if(mark!==seq)return;form.reset();msg(tr('ሪፖርቱ ተቀብሏል። የማጣቀሻ ቁጥር፦ ','Report received. Reference: ')+result.caseRef);await loadCases();}catch(err){msg(err.message);}};
  panel.append(form);
  const list=el('section');list.append(el('h4',tr('የተመደቡ ጉዳዮች','Assigned cases / authorized oversight')));
  panel.append(list);dialog.append(panel);
  async function loadCases(){try{const data=await store.command('safeguarding.list',{});if(mark!==seq||!dialog.isConnected)return;list.replaceChildren(el('h4',tr('የተመደቡ ጉዳዮች','Assigned cases / authorized oversight')));if(!data.cases.length){list.append(el('p',tr('ለእርስዎ የተመደበ ጉዳይ የለም። የቀረቡ ሪፖርቶች በሚስጥር ይጠበቃሉ።','No cases are assigned to your account. Submitted reports remain confidential.')));return;}
   for(const r of data.cases){const box=el('article',null,{style:'border:1px solid #bbc8c2;border-radius:12px;padding:12px;margin:10px 0;'});box.append(el('h4',r.caseRef+' · '+r.status),el('p',r.severity+' · '+r.category+' · '+r.incidentDate),el('p',r.narrative),el('p',tr('የአስቸኳይ ደኅንነት ሥጋት፦ ','Immediate safety risk: ')+(r.immediateSafety?'Yes':'No')));
    const update=el('form',null,{style:'display:grid;gap:8px;'});const note=field(update,'note',tr('የሂደት ማስታወሻ','Case note'),'textarea','');
    if(snapshot.capabilities.director){field(update,'severity','Severity',[['critical','Critical'],['high','High'],['moderate','Moderate'],['low','Low']],r.severity==='unassessed'?'high':r.severity,true);const assigneeOpts=[['','—'],...(data.assignees||[]).map(x=>[x.id,x.name+' · '+x.role])];field(update,'assignedFocalId','Safeguarding Focal Person',assigneeOpts,r.assignedFocalId||'');field(update,'assignedInvestigatorId','Independent Investigator',assigneeOpts,r.assignedInvestigatorId||'');field(update,'retaliationRisk','Retaliation risk',[['false','Not identified'],['true','Identified']],String(!!r.retaliationRisk));field(update,'status','Workflow stage',[['triaged','Triage complete'],['support_active','Protection/support active'],['investigation','Independent investigation'],['action_referral','Action / referral'],['closed','Close case']],r.status==='reported'?'triaged':r.status,true);}
    else if(r.assignedFocalId===me.id){field(update,'status','Workflow stage',[['support_active','Protection/support active']], 'support_active',true);}
    else if(r.assignedInvestigatorId===me.id){field(update,'status','Workflow stage',[['investigation','Independent investigation']], 'investigation',true);}
    update.append(el('button',tr('ዝመና አስቀምጥ','Save case update'),{type:'submit',class:'btn'}));
    update.onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(update));p.id=r.id;p.version=r.version;if(p.retaliationRisk!==undefined)p.retaliationRisk=p.retaliationRisk==='true';try{await store.command('safeguarding.update',p);await loadCases();msg(tr('የጉዳይ መዝገቡ ተዘምኗል።','Case record updated.'));}catch(err){msg(err.message);}};
    box.append(update);for(const h of r.history||[])box.append(el('p',new Date(h.at).toLocaleString()+' · '+h.event+(h.note?' · '+h.note:'')));list.append(box);
   }
  }catch(err){if(mark===seq&&dialog.isConnected)list.append(el('p',err.message));}}
  await loadCases();
 }
 function render(){dialog.replaceChildren();const c=snapshot.capabilities;const top=el('div',null,{style:'display:flex;gap:12px;align-items:center;flex-wrap:wrap;'});top.append(el('h2','GAIUS Nexus · '+tr('አስተዳደር','Governance')),btn(tr('አድስ','Refresh'),open));dialog.append(top,el('p',null,{'data-message':'',role:'status'}));const nav=el('nav',null,{style:'display:flex;flex-wrap:wrap;gap:6px;'}),allowedTabs=[];for(const [k,[am,en]] of Object.entries(kinds)){if(k==='grants'&&!c.director)continue;if(k!=='safeguarding'&&k!=='finance'&&k!=='grants'&&k!=='charters'&&!(c.visibleKinds||(c.director?Object.keys(kinds):c.centerRole?['center','child','mentee','progress','attendance']:[])).includes(k))continue;allowedTabs.push(k);nav.append(btn(tr(am,en),()=>{tab=k;render();}));}if(!allowedTabs.includes(tab))tab=allowedTabs[0]||'charters';dialog.dataset.helpTab=tab;dialog.append(nav,el('h3',tr(...kinds[tab])));if(c.centerRole&&!c.centerId&&tab!=='safeguarding'&&tab!=='finance'){dialog.append(el('p',tr('የማዕከል ምደባ ከመዝገቡ ጋር አልተገናኘም። ዳይሬክተሩ የመለያዎን ማዕከል እና የማዕከላትን መዝገብ እንዲያረጋግጥ ይጠይቁ።','Your account is not linked to a registered center. Ask your director to verify the center assignment and center registry.')));if(tab!=='charters')return;}
 if(tab==='grants'){dialog.append(grantForm());for(const g of snapshot.grants){const line=el('p',(g.displayType||g.type)+' · '+(snapshot.eligibleHQ.find(x=>x.id===g.recipientId)?.name||g.recipientId)+' · '+g.scope+' · '+g.effectiveStatus+' · '+(g.endsAt||'No expiry'));if(g.status==='active')line.append(btn('Revoke',()=>void write('governance.revoke',{id:g.id})));dialog.append(line);}return;}
 if(tab==='finance'){void financePanel();return;}
 if(tab==='safeguarding'){void safeguardingPanel();return;}
 if(tab==='charters'){const ch=[...HQ_CHARTERS,...CENTER_CHARTERS];for(const a of ch.filter(x=>c.director||x.en===me.department||x.am===me.department||x.id===me.department)){dialog.append(el('h4',tr(a.am,a.en)),el('p',a.purpose),el('p',a.deliverables.join(' · ')));}return;}
 const rows=snapshot.records.filter(r=>r.kind===tab);const module=({center:'center_registry',readiness:'center_registry',child:'member_registry',project:'community_projects',committee:'document_committee',mentee:'mentorship',progress:'department_plan_tracking',meeting:'director_visits',attendance:'center_attendance'})[tab];const grants=snapshot.grants.filter(g=>g.effectiveStatus==='active'&&g.modules.includes(module));const mayAdd=!!c.createTargets?.[tab]?.length;
 if(mayAdd){const details=el('details');details.append(el('summary',tr('አዲስ ጨምር','Create new')),editor(tab));dialog.append(details);}
 if(c.director&&snapshot.catalog&&tab==='project'){const d=el('details');d.append(el('summary','Existing and planned project templates'));for(const p of snapshot.catalog.projects.filter(p=>!rows.some(r=>r.name===p.name&&r.region===c.region))){d.append(el('p',p.name+' — '+p.purpose),editor('project',{},p));}dialog.append(d);}
 if(c.director&&c.region==='international'&&snapshot.catalog&&tab==='center'){const d=el('details');d.append(el('summary','International center templates'));for(const p of snapshot.catalog.internationalCenters.filter(p=>!rows.some(r=>r.country===p.country))){d.append(editor('center',{}, {...p,region:'international'}));}dialog.append(d);}
 if(tab==='attendance')dialog.append(el('p',tr('በሳምንት ሁለት መዝገቦች፦ እሁድ እና ከማክሰኞ እስከ ቅዳሜ አንድ የመሪዎች ስብሰባ።','Two records per week: Sunday main program and one leaders meeting Tuesday–Saturday. No Monday.')));
 if(tab==='child'){const n=rows.filter(x=>x.status==='active').length;dialog.append(el('p','ጋይዮስ ልጆች / Gaius Lijoch: '+n+' active · '+rows.filter(x=>x.status==='guest').length+' guests · '+rows.filter(x=>x.status==='potential').length+' potential'));}
 if(tab==='mentee'){for(const m of snapshot.mentors){const n=new Set(rows.filter(r=>r.mentorId===m.id&&r.status==='active').map(r=>r.childId)).size;dialog.append(el('p',m.name+' · '+n+' mentees'));}}
 for(const r of rows){const box=el('article',null,{style:'border:1px solid #bbc8c2;border-radius:12px;padding:12px;margin:10px 0;'});box.append(el('h4',[r.direction,r.name].filter(Boolean).join(' — ')),el('p',[r.region,r.country,r.city,r.status,r.level?'Level '+r.level:''].filter(Boolean).join(' · ')));if(tab==='readiness')box.append(el('p','Safeguarding: '+r.safeguarding+' · Leadership: '+r.leadership+' · Finance: '+r.finance+' · Program: '+r.programQuality+' · Facility/legal: '+r.facilitySafety),el('p',r.gatesComplete?'All five readiness gates are ready':'One or more readiness gates remain open'));
 for(const k of ['purpose','outcome','challenges','nextAction','joinedOn','leftOn','firstVisit','lastVisit','goal','deliverables'])if(r[k])box.append(el('p',k+': '+r[k]));if(r.joinedOn){const days=Math.max(0,Math.floor((Date.parse(r.leftOn||new Date().toISOString().slice(0,10))-Date.parse(r.joinedOn))/86400000));box.append(el('p','Stay duration: '+days+' days'));}if(tab==='attendance')box.append(el('p',r.date+' · '+(r.program==='sunday'?'Sunday main program':'Weekly leaders meeting')));if(tab==='child'&&r.actions?.photo)box.append(photoControls(r));if(r.actions?.edit){const d=el('details');d.append(el('summary','Edit'),editor(tab,r));box.append(d);}dialog.append(box);}
 if(!rows.length)dialog.append(el('p',tr('መዝገብ የለም','No authorized records yet')));
 }
}
mountGovernance(store,HQ_CHARTERS,CENTER_CHARTERS);
