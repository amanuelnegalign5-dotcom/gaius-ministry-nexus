import * as vault from './gaius-offline-vault.js';
import {eligibleGrantRecipient,isCenterAccount,OFFLINE_POLICY_OPTIONS,hqDepartmentAliases} from './gaius-report-policy.js';
import * as store from './gaius-store.js';
import {V11_KINDS, V11_KINDS_LIST,HQ_UNITS,CENTER_UNITS,FOCUS,TEACHING_UNITS,NEXUS_DEPARTMENT_FIELDS} from './gaius-v11-model.js';
import {visitCompliance,indicators,safePerformance,compatiblePlannedActual} from './gaius-nexus-analytics.js';
import {makeDocx,makePdf,saveDownload} from './gaius-v11-export.js';
// New v11 module coexists with v10.3: old screens, reports and workflows remain intact.
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
const localLang=()=>localStorage.gLang==='en'?'en':'am';
const text=(am,en)=>localLang()==='am'?am:en;
const statusText=s=>({draft:text('ረቂቅ','Draft'),submitted:text('ለማጽደቅ ቀርቧል','Submitted'),approved:text('ጸድቋል','Approved'),revision_requested:text('ማሻሻያ ተጠይቋል','Changes requested'),rejected:text('ውድቅ','Rejected'),archived:text('ተመዝግቦ ተዘግቷል','Archived'),pending:text('ማጽደቅ ይጠብቃል','Pending')}[s]||s);
const scopeLabel=s=>({organization:text('ድርጅት','Organization'),hq:'HQ',center:text('ማዕከል','Center'),personal:text('የግል','Personal')}[s]||s);
const validFileName=name=>String(name).replace(/[^\p{L}\p{N}_.-]+/gu,'_').slice(0,85)||'GAIUS';
let active=false,section='overview',state=null,kind='plans6',editing=null,queueBusy=false,previewUrl=null,reportModeSelection='';
let analysisFilters={month:'',center:'',department:'',ethiopianYear:'',ethiopianMonth:'',startDate:'',endDate:'',focus:'',status:'',unit:''},selectedCenter='',selectedWeek='';
const root=document.createElement('section');root.id='gaiusV11';root.className='v11root';root.hidden=true;
const app=$('app'),oldMain=app.querySelector('main'),header=app.querySelector('header .actions')||app.querySelector('header');
const launch=document.createElement('button');launch.type='button';launch.className='btn ghost';launch.id='v11launch';launch.textContent='✦ '+text('ጋይዮስ ኔክሰስ','Gaius Nexus');header.prepend(launch);app.append(root);
const centerNav=document.createElement('nav');centerNav.id='centerWorkspaceNav';centerNav.className='wrap centerWorkspaceNav';centerNav.hidden=true;app.querySelector('header').append(centerNav);
function centerLinks(ctx){const c=ctx?.capabilities||{},read=c.readableKinds||c.allowedKinds||[],center=ctx?.me?.center;return [{section:'overview',am:'የማዕከል ሥራ',en:'Center workspace'},...center?[...read.includes('plans6')?[{section:'records',kind:'plans6',am:'ዕቅዶች',en:'Center plans'}]:[],...read.includes('monthly')?[{section:'records',kind:'monthly',am:'ሪፖርቶች',en:'Center reports'}]:[],...read.includes('centerAttendance')?[{section:'records',kind:'centerAttendance',am:'መገኘት',en:'Center attendance'}]:[],...ctx.shared?[{section:'governance',tab:'child',am:'የጋይዮስ ልጆች',en:'Gaius Lijoch'},{section:'governance',tab:'mentee',am:'መካሪነት',en:'Mentorship'},{section:'governance',tab:'progress',am:'ዕቅድ ክትትል',en:'Plan progress'}]:[],...c.canUploadFile?[{section:'files',am:'ሰነዶች',en:'Files'}]:[]]:[]];}
function drawCenterNav(){const ctx=window.GAIUS_NAV_CONTEXT;centerNav.replaceChildren();centerNav.hidden=!isCenterAccount(ctx?.me);if(centerNav.hidden)return;launch.textContent='✦ '+text('የማዕከል ሥራ','Center workspace');for(const link of centerLinks(ctx)){const b=document.createElement('button');b.type='button';b.className='btn ghost';b.textContent=text(link.am,link.en);b.dataset.centerShortcut=link.kind||link.tab||link.section;b.onclick=()=>void openDestination(link);centerNav.append(b);}if(!ctx.me.center){const p=document.createElement('p');p.className='notice';p.textContent=text('የማዕከል ምደባ የለም። ዳይሬክተሩ ትክክለኛውን ማዕከል እንዲመድብ ይጠይቁ።','No center is assigned. Ask your director to assign your actual center before managing center records.');centerNav.append(p);}}
async function openDestination(link){if(opening)return;editing=null;if(link.kind)kind=link.kind;requestedGovernanceTab=link.tab||null;if(active){section=link.section;try{await update(true);}catch(e){alertMsg(e.message,true);}}else await open(link.section);}
let requestedGovernanceTab=null;
window.addEventListener('gaius:nexus-state-refreshed',()=>{drawCenterNav();if(active&&root.querySelector('#v11form:focus-within,.legacyOfflineForm:focus-within,.legacyOfflineReview:focus-within,.legacyOfflineComment:focus-within'))return;if(active&&!opening)void update(true).catch(e=>{close();root.replaceChildren();state=null;showOpenError(e);});});
window.addEventListener('gaius:nexus-session-cleared',()=>{centerNav.hidden=true;centerNav.replaceChildren();});
$('langApp')?.addEventListener('change',drawCenterNav);if(window.GAIUS_NAV_CONTEXT)drawCenterNav();
function alertMsg(m,error=false){const x=$('v11notice');if(x){x.textContent=String(m||'');x.className='v11notice '+(error?'v11error':'');x.hidden=false;}}
async function load(reuse=false){
 const localOwner=sessionStorage.getItem('gaius.offline.localSession');
 if(localOwner&&!store.hasSession()){
  const local=vault.offlineState(localOwner);// Keep the signed-in shell while its encrypted data is locked or expired.
  state=local||{me:{id:localOwner},offlineOnly:true,v11:{records:[],files:[],capabilities:{}}};
  if(!state.extended&&!['records','offline','reference','cachedLegacy'].includes(section))section='offline';return state;
 }
 try{
  if(store.shared&&!navigator.onLine)throw Error('offline');
  state=await store.state({reuse});
  if(!state.onboarding&&vault.vaultUnlocked(state.me.id)){try{await vault.refreshVault(state);localStorage.setItem('gaius.offline.device',JSON.stringify({at:Date.now(),me:{id:state.me.id}}));}catch(e){vault.lockVault();localStorage.removeItem('gaius.offline.device');console.warn('Offline snapshot refresh failed:',e.message);}}
  if(state.onboarding)throw Error(text('መጀመሪያ መገለጫዎን ያጠናቅቁ','Complete your profile first'));
  // Only a minimal identity marker is cached; never cache organizational lists
  // or confidential backend records in offline session storage.
  sessionStorage.setItem('gaius.v11.offlineIdentity',JSON.stringify({at:Date.now(),me:{id:state.me.id,name:state.me.name,role:state.me.role,department:state.me.department,center:state.me.center}}));
 }catch(e){
  if(e.message==='expired'){const owner=state?.me?.id||JSON.parse(localStorage.getItem('gaius.offline.device')||'null')?.me?.id;if(owner&&await vault.hasVault(owner)){store.clearOnlineSession();vault.lockVault();sessionStorage.setItem('gaius.offline.localSession',owner);state={me:{id:owner},offlineOnly:true,v11:{records:[],files:[],capabilities:{}}};section='offline';return state;}}
  if(e.message!=='offline')throw e;
  const cached=JSON.parse(sessionStorage.getItem('gaius.v11.offlineIdentity')||localStorage.getItem('gaius.offline.device')||'null');
  if(!store.hasSession()&&!localStorage.getItem('gaius.offline.device'))throw e;
  if(!cached?.me||!localStorage.getItem('gaius.offline.device')&&(Date.now()<cached.at||Date.now()-cached.at>86400000))throw Error(text('ያለ ኢንተርኔት መለያ ማረጋገጥ አልተቻለም','Offline identity expired; reconnect to verify'));
  state=vault.offlineState(cached.me.id)||{me:cached.me,directory:[],v11:{records:[],files:[],capabilities:{}},offlineOnly:true};
  if(!state.extended&&!['records','offline','reference','cachedLegacy'].includes(section))section='offline';
 }
 return state;
}
const directorRole=role=>role==='country_director'||role==='international_director';
const HQ_ROLE_UNIT={admin_finance:'admin-finance',followup_leader:'followup',service_leader:'coordination',counseling_leader:'counseling',support_leader:'support',establishment_leader:'establishment',media_leader:'media-pr',research_leader:'research',monday_leader:'monday-staff',event_leader:'event'};
const departmentKey=value=>{const v=String(value||'').trim().toLowerCase();const direct=HQ_UNITS.find(u=>[u.id,u.en,u.am].some(x=>String(x).trim().toLowerCase()===v));if(direct)return direct.id;for(const [role,names] of Object.entries(hqDepartmentAliases))if(names.some(n=>String(n).trim().toLowerCase()===v))return HQ_ROLE_UNIT[role]||value;return value;};
let autoOpenedDirectorId=null,opening=false,viewEpoch=0;
function showOpenError(e){
 const message=text('የሥራ ቦታ መክፈት አልተቻለም፦ ','Could not open workspace: ')+(e?.message||String(e));
 const notice=$('feedback');
 if(notice){notice.replaceChildren();notice.textContent=message;notice.classList.remove('hide');notice.classList.add('error');}
 else alert(message);
}
async function open(requestedSection=null){
 if(active||opening)return;
 opening=true;
 const epoch=++viewEpoch;
 launch.disabled=true;
 // Replace the legacy page with a stable loading surface immediately:
 // director data is revalidated before protected records are drawn.
 app.classList.add('nexus-mode');
 root.hidden=false;
 oldMain.style.display='none';
 root.innerHTML='<div class="v11wrap"><div class="v11box" role="status" aria-live="polite">Loading Gaius Nexus… / ጋይዮስ ኔክሰስ እየተከፈተ ነው…</div></div>';
 try{
  await load(true);
  if(epoch!==viewEpoch)return; // user signed out or closed while data loaded
  if(state.offlineOnly)section=state.extended&&caps().director?'director':state.extended?'overview':'offline';
  else if(requestedSection==='delegation'&&caps().director&&store.shared)section='delegation';
  else if(directorRole(my().role)&&caps().director)section='director';
  else if(requestedSection&&requestedSection!=='delegation')section=requestedSection;
  else section='overview';
  active=true;
  app.classList.add('nexus-mode');
  root.hidden=false;
  oldMain.style.display='none';
  await render();
  if(epoch===viewEpoch)window.scrollTo({top:0,behavior:'auto'});
 }catch(e){
  if(epoch!==viewEpoch)return;
  active=false;
  root.hidden=true;
  app.classList.remove('nexus-mode');
  oldMain.style.display='';
  autoOpenedDirectorId=null;
  showOpenError(e);
 }finally{opening=false;launch.disabled=false;}
}
window.addEventListener('gaius:offline-login',()=>{if(active){section='offline';editing=null;legacyEdit=null;void update().catch(e=>alertMsg(e.message,true));}else if(!opening)void open('offline');});
function close(){
 window.dispatchEvent(new Event('gaius:nexus-governance-close'));
 if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}
 ++viewEpoch;
 active=false;
 root.hidden=true;
 app.classList.remove('nexus-mode');
 oldMain.style.display='';
 window.dispatchEvent(new Event('gaius:nexus-legacy-open'));
}
// Tapping the launcher while the director workspace is already visible must NOT
// make it disappear; the separate "Back to existing pages" control closes it.
launch.onclick=()=>{
 if(active){section=directorRole(my().role)&&caps().director?'director':'overview';void render();window.scrollTo({top:0,behavior:'auto'});}
 else void open();
};
// The Director lands in their Command Center on successful login, without losing
// any preserved v10 pages. Other roles keep their existing restricted landing pages.
function maybeAutoOpen(identity={}){
 if(!identity.id||autoOpenedDirectorId===identity.id)return;
 drawCenterNav();
 if(!directorRole(identity.role)&&!['center_senior_leader','center_leader','center_department_leader','potential_center_leader','potential_department_leader'].includes(identity.role))return;
 autoOpenedDirectorId=identity.id;
 void open();
}
window.addEventListener('gaius:nexus-session-ready',event=>maybeAutoOpen(event.detail||{}));
window.addEventListener('gaius:nexus-open-delegation',event=>{window.GAIUS_DELEGATION_RECIPIENT=event.detail?.recipientId||'';if(active&&caps().director){section='delegation';void render();}else void open('delegation');});
// A fast local or cached session can finish before this module registers its listener.
if(window.GAIUS_ACTIVE_IDENTITY)queueMicrotask(()=>maybeAutoOpen(window.GAIUS_ACTIVE_IDENTITY||{}));
window.addEventListener('gaius:nexus-session-cleared',()=>{
 close();root.replaceChildren();state=null;autoOpenedDirectorId=null;section='overview';mondayEdit=null;
});
$('langApp')?.addEventListener('change',()=>{if(active)void render();});
app.addEventListener('click',e=>{if(active&&(e.target.closest('button.nav')||e.target.closest('#logout')))close();},true);
window.addEventListener('online',()=>{if(active){alertMsg(text('ኢንተርኔት ተመልሷል፤ ያልተላኩ ረቂቆችን መላክ ይችላሉ','Online: pending drafts can now sync'));}});
const my=()=>state?.me||{};const caps=()=>state?.v11?.capabilities||{};const records=()=>state?.v11?.records||[];
const mine=()=>caps().defaultScopeType||(my().center?'center':my().department?'hq':'personal');
const appStrings={cachedLegacy:['የቀድሞ መዝገቦች','Previous workspace'],director:['የዳይሬክተር ሥራ','Director workspace'],analytics:['የማዕከላት ትንታኔ','Center analytics'],overview:['ዋና እይታ','Overview'],records:['ሥራ መዝገቦች','Operations'],files:['የሰነድ ማከማቻ','File uploads'],offline:['ያልተላኩ ረቂቆች','Offline drafts'],governance:['የጋይዮስ አስተዳደር','Governance'],delegation:['ውክልናና ፈቃድ','Delegation & permissions'],reference:['የድርጅት ስሞች','Official names']};
const tr=s=>s==='director'?(caps().mainDirector?text('የዓለም አቀፍ ዋና ትዕዛዝ ማዕከል','Global Ministry Command Center'):text('የብሔራዊ ዳይሬክተር ዋና ገጽ','National Director Command Center')):appStrings[s]?(localLang()==='am'?appStrings[s][0]:appStrings[s][1]):s;
function availableSections(){if(state?.offlineOnly){const n=state.offlineNav||{};if(state.extended)return [...(n.director?['director']:[]),...(n.director||n.oversight?['analytics']:[]),'overview',...(myAvailableKinds().length||state.onlineKinds?.length?['records']:[]),...(n.files?['files']:[]),...(n.governance?['governance']:[]),...(n.director?['delegation']:[]),...(state.snapshotAt?['cachedLegacy']:[]),'offline','reference'];return [...(state.snapshotAt?['cachedLegacy']:[]),...(myAvailableKinds().length?['records']:[]),'offline',...(vault.vaultUnlocked(my().id)&&my().role?['reference']:[])];}return Object.keys(appStrings).filter(x=>x==='cachedLegacy'?false:x==='director'?caps().director:x==='delegation'?caps().director&&store.shared&&!state.offlineOnly:x==='analytics'?(caps().director||caps().oversight):x==='records'?myAvailableKinds().length>0:x==='files'?(caps().canUploadFile||(state?.v11?.files||[]).length>0):x==='governance'?store.shared&&!state.offlineOnly&&(caps().director||mine()==='center'||!!my().center||caps().hqReports||eligibleGrantRecipient(my())):true);}
function frame(content){const offlineBanner=state?.offlineOnly?'<div class="v11guide" role="status">'+text('Offline — የተቀመጠ መረጃ፤ ለውጦች የServer ማረጋገጫ ይጠብቃሉ።','Offline — last saved data; changes await server confirmation.')+(state.snapshotAt?' · '+escape(new Date(state.snapshotAt).toLocaleString()):'')+' <button type="button" data-v="reconnect">'+text('ግንኙነት ፈትሽ','Reconnect')+'</button></div>':'';root.innerHTML=`<div class="v11wrap"><div class="v11top"><div class="v11identity"><img class="v11logo" src="./icons/official-logo.jpg" alt="Gaius Ministry logo"><div><h1>Gaius Nexus <small>v12.2.5</small></h1><p>${text('የድርጅት አመራር፣ እቅድ፣ ሪፖርትና ክትትል','Ministry leadership, planning, reporting and follow-up')}</p></div></div><button type="button" class="btn ghost" data-v="close">${text('ወደ ነባር ገጾች ተመለስ','Back to existing pages')}</button></div>
  <div class="v11nav">${availableSections().map(x=>`<button class="${section===x?'on':''}" type="button" data-v="section" data-section="${x}">${tr(x)}${state.offlineOnly&&['governance','delegation'].includes(x)?' · '+text('Online ያስፈልጋል','Online required'):''}</button>`).join('')}</div><div id="v11notice" class="v11notice" hidden></div><div class="v11content">${offlineBanner}${content}</div></div>`;}
function tile(title,value,desc=''){return `<div class="v11tile"><span>${escape(title)}</span><strong>${escape(value)}</strong><small>${escape(desc)}</small></div>`;}
function dashboard(){const all=records().filter(r=>r.kind!=='centers'&&r.kind!=='centerUnits');const approved=all.filter(r=>r.status==='approved'),pending=all.filter(r=>r.status==='submitted');
 const centers=records().filter(r=>r.kind==='centers'),month=records().filter(r=>r.kind==='monthly'),pulses=records().filter(r=>r.kind==='followups');
 const total=(k)=>pulses.filter(r=>r.status==='approved').reduce((a,r)=>a+(Number(r.data?.[k])||0),0);
 const today=new Date().toISOString().slice(0,10),in14=new Date(Date.now()+14*86400000).toISOString().slice(0,10);
 const incomplete=all.filter(r=>r.data?.due&&r.data.due<today&&r.status!=='approved'&&r.status!=='archived');
 const upcoming=all.filter(r=>{const due=r.data?.due||r.data?.date||r.data?.reviewDate||r.data?.next;return due&&due>=today&&due<=in14;}).slice(0,12);
 frame(`${isCenterAccount(my())?'<div class="v11box"><h2>'+escape(text('የማዕከል ዋና ገጽ','My center workspace'))+'</h2><p>'+escape(my().center||text('ማዕከል አልተመደበም። ዳይሬክተሩን ያነጋግሩ።','No center assigned. Contact your director.'))+'</p></div>':''}<div class="v11guide">${text('ይህ ዳሽቦርድ ከተፈቀዱ መዝገቦች ብቻ ይሰላል። ያልተላኩ ረቂቆች እና አሁን ያልተገናኙ ማዕከላት በቁጥሮች አይካተቱም።','Only authorized saved records contribute to this dashboard. Unsubmitted drafts and unintegrated center data are excluded.')}</div>
 <div class="v11tiles">${tile(text('የቀረቡ ጉዳዮች','Pending review'),pending.length)}${tile(text('የጸደቁ ጉዳዮች','Approved'),approved.length)}${tile(text('የማዕከላት መዝገብ','Centers'),centers.length)}${tile(text('ወርሃዊ ሪፖርቶች','Monthly reports'),month.length)}${tile(text('ያለፈ ቀነ ገደብ','Overdue'),incomplete.length)}${caps().director||caps().oversight?tile(text('የእሁድ ተሳታፊዎች ድምር','Sunday participants, recorded'),total('sundayProgram')):''}</div>
 <div class="v11box"><h2>${text('የቅርብ ጊዜ ሥራዎች','Recent activities')}</h2>${all.slice().sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||''))).slice(0,8).map(card).join('')||'<p>—</p>'}</div><div class="v11box"><h2>${text('በ14 ቀናት ውስጥ የሚደርሱ ስብሰባዎችና ሥራዎች','Upcoming meetings and deadlines (14 days)')}</h2>${upcoming.map(card).join('')||'<p>—</p>'}</div>`);
}
function myAvailableKinds(){return (caps().readableKinds||caps().allowedKinds||[]).filter(k=>V11_KINDS[k]);}
const opts=(values,selected)=>values.map(([v,l])=>`<option value="${escape(v)}" ${String(v)===String(selected)?'selected':''}>${escape(l)}</option>`).join('');
function userOptions(cur){const list=kind==='centerAttendance'&&caps().attendanceParticipants?caps().attendanceParticipants:state.directory||[];return opts([['','—'],...list.map(u=>[u.id,u.name+' · '+(u.department||u.center||u.role||'')]),...(cur&&!list.some(u=>u.id===cur)?[[cur,text('ቀድሞ የተመደበ','Existing assignment')]]:[])],cur);}
function centerOptions(cur){const names=records().filter(r=>r.kind==='centers').map(r=>r.data.name);if(my().center&&!names.includes(my().center))names.push(my().center);return opts([['','—'],...names.map(s=>[s,s])],cur);}
function field(f,value=''){const [key,am,en,type,required]=f,label=escape(localLang()==='am'?am:en)+(required?' *':'');let control;
 const select=items=>`<select data-field="${key}" ${required?'required':''}>${opts(items,value)}</select>`;
 switch(type){
 case 'long':control=`<textarea data-field="${key}" rows="4" ${required?'required':''}>${escape(value)}</textarea>`;break;
 case 'focus':control=select([['','—'],...FOCUS.map(v=>[v[0],text(v[1],v[2])])]);break;
 case 'teachingunit':control=select([['','—'],...TEACHING_UNITS.map(x=>[x,x])]);break;
 case 'centerunit':control=select([['','—'],...CENTER_UNITS.map(u=>[u.id,text(u.am,u.en)])]);break;
 case 'center':control=select([['','—'],...records().filter(r=>r.kind==='centers').map(r=>[r.data.name,r.data.name]),...(my().center?[[my().center,my().center]]:[])]);break;
 case 'user':control=`<select data-field="${key}" ${required?'required':''}>${userOptions(value)}</select>`;break;
 case 'registrycenter':control=select([['','—'],...records().filter(r=>r.kind==='centers'&&r.status!=='archived').map(r=>[r.id,r.data.name+' · '+(r.data.location||'')]),...(value&&!records().some(r=>r.kind==='centers'&&r.id===value)?[[value,text('ቀድሞ የተመደበ','Existing assignment')]]:[])]);break;
 case 'city':control=select([['','—'],['addis_ababa','Addis Ababa / አዲስ አበባ'],['bishoftu','Bishoftu / Debre Zeit'],['other','Other / ሌላ']]);break;
 case 'department':control=select([['','—'],...HQ_UNITS.map(u=>[u.id,text(u.am,u.en)])]);break;
 case 'advisorytype':control=select([['','—'],['individual',text('የወር የአንድ አማካሪ ግንኙነት','Monthly individual contact')],['formal',text('መደበኛ የቦርድ ሪፖርት ስብሰባ','Formal board reporting meeting')]]);break;
 case 'progressStatus':control=select([['','—'],['not_started',text('አልተጀመረም','Not started')],['in_progress',text('በመካሄድ ላይ','In progress')],['completed',text('ተጠናቋል','Completed')],['blocked',text('ተገድቧል','Blocked')]]);break;
  case 'reportmode':control=select([['center_submission',text('የማዕከል ተግባራዊ ሪፖርት','Center functional submission')],['department_performance',text('የHQ ክፍል የራሱ የተግባር ሪፖርት','HQ department performance report')],['centers_consolidated',text('ከማዕከላት የተሰበሰበ የክፍል ሪፖርት','Department report consolidated from centers')]]);break;
 case 'level':control=select([['','—'],['C','C / ሐ'],['B','B / ለ'],['A','A / ሀ']]);break;
 case 'slot':control=select([['','—'],['1','1'],['2','2']]);break;
 case 'meeting':control=select([['','—'],['sunday','Sunday'],['weekly','Weekly leaders meeting (Tue–Sat)']]);break;
 case 'attendance':control=select([['','—'],['present','Present'],['absent','Absent'],['late','Late'],['excused','Excused']]);break;
 case 'board':control=select([['','—'],['board','Board'],['advisory','Advisory Board']]);break;
 case 'manual':control=select([['','—'],['ministry','Ministry manual'],['teaching','Teaching roadmap'],['policy','Policy'],['other','Other']]);break;
 case 'readiness':control=select([['','—'],['developing','Developing'],['ready','Ready'],['review','Review needed']]);break;
 case 'priority':control=select([['','—'],['high','High'],['normal','Normal'],['low','Low']]);break;
 default:control=`<input data-field="${key}" type="${type==='number'?'number':type==='month'?'month':type==='date'?'date':'text'}" ${type==='number'?'min="0" step="any"':''} value="${escape(value)}" ${required?'required':''}>`;
 }
 return `<label class="v11field"><span>${label}</span>${control}</label>`;
}
function scopeForm(rec){const director=caps().director;
 if(caps().createScopes&&store.shared&&!state?.offlineOnly){
  const scopes=rec?[{scopeType:rec.scopeType,scopeId:rec.scopeId}]:caps().createScopes[kind]||[];
  if(!scopes.length)return '';
  const label=x=>x.scopeType==='personal'?text('የግል','Personal'):x.scopeType==='organization'?text('ድርጅት','Organization'):x.scopeType==='country'?text('አገር','Country')+' · '+(x.label||x.scopeId):x.scopeType.toUpperCase()+' · '+(x.label||x.scopeId);
  const first=scopes[0];
  return (scopes.length>1?'<label class="v11field"><span>'+text('የተፈቀደ ወሰን','Authorized scope')+'</span><select id="v11AuthorizedScope">'+opts(scopes.map((x,i)=>[String(i),label(x)]),'0')+'</select></label>':'<p class="v11muted">'+escape(label(first))+'</p>')+'<input type="hidden" id="v11Scope" value="'+escape(first.scopeType)+'"><input type="hidden" id="v11ScopeId" value="'+escape(first.scopeId)+'">';
 }
 const choices=director?[['organization',text('ለድርጅት','Organization')],['hq','HQ'],['center',text('ማዕከል','Center')],['personal',text('የግል','Personal')]]:mine()==='center'?[['center',text('የራሴ ማዕከል','My center')]]:mine()==='hq'?[['hq',text('የራሴ ክፍል','My HQ department')]]:[['personal',text('የራሴ ዕቅድና ሪፖርት','My private plans and reports')]];
 let sc=rec?.scopeType||(V11_KINDS[kind].personalOnly?'personal':choices[0][0]);if(V11_KINDS[kind].centerOnly)sc='center';
 const id=rec?.scopeId||(sc==='personal'?my().id:sc==='hq'?my().department:sc==='center'?my().center:'org');
 const deptOpts=[...HQ_UNITS.map(u=>[u.en,text(u.am,u.en)]),...(my().department?[[my().department,my().department]]:[])];
 const selectors=director?`<label class="v11field"><span>${text('የውሂብ ወሰን','Scope')}</span><select id="v11Scope">${opts(V11_KINDS[kind].centerOnly?choices.filter(x=>x[0]==='center'):V11_KINDS[kind].personalOnly?choices.filter(x=>x[0]==='personal'):choices,sc)}</select></label>`:'<input type="hidden" id="v11Scope" value="'+sc+'">';
 const unit=director?`<label class="v11field"><span>${text('የሚመለከተው ክፍል/ማዕከል','Assigned unit / center')}</span><input id="v11ScopeId" value="${escape(id)}" placeholder="${text('የማዕከሉ ስም ወይም የክፍሉ ስም','Center or department name')}"></label>`:`<input type="hidden" id="v11ScopeId" value="${escape(id)}">`;
 return selectors+unit;
}
const SPECIAL_FIELDS=new Set(Object.values(NEXUS_DEPARTMENT_FIELDS).flat().map(x=>x[0]));
function reportFields(rec){
  if(state?.offlineOnly&&!state.extended)return V11_KINDS[kind].fields.filter(f=>f[0]!=='fileId'&&!(kind==='centerAttendance'&&f[0]==='note')).map(f=>field(f,rec?.data?.[f[0]]??'')).join('');
  if(state?.offlineOnly&&kind!=='monthly')return V11_KINDS[kind].fields.filter(f=>!['fileId','photoFileId'].includes(f[0])&&!(kind==='centerAttendance'&&f[0]==='note')).map(f=>field(f,rec?.data?.[f[0]]??'')).join('');
  if(kind!=='monthly')return V11_KINDS[kind].fields.map(f=>field(f,rec?.data?.[f[0]]??'')).join('');
  const isHQ=caps().director||mine()==='hq',unit=departmentKey(rec?.data?.departmentType||HQ_ROLE_UNIT[my().role]||my().department||''),mode=rec?.data?.reportMode||reportModeSelection||(isHQ?'department_performance':'center_submission');
  const common=V11_KINDS.monthly.fields.filter(f=>!SPECIAL_FIELDS.has(f[0])&&!['departmentType','reportMode','centersCovered','reportsReceived','reportsMissing','centerFindings','centerChallenges','recommendations'].includes(f[0])&&(!state.offlineOnly||f[0]!=='fileId'));
  const deptSelect=`<label class="v11field"><span>${text('የሪፖርት ተጠሪ HQ ክፍል','Responsible HQ department')} *</span><select id="v11DepartmentType" data-field="departmentType" required>${opts([['','—'],...HQ_UNITS.map(u=>[u.id,text(u.am,u.en)])],unit)}</select></label>`;
  const modeSelect=isHQ?`<label class="v11field"><span>${text('የሪፖርት ዓይነት','Report type')}</span><select id="v11ReportMode" data-field="reportMode">${opts([['department_performance',text('የክፍሉ የራሱ ሥራ','Department’s own work')],['centers_consolidated',text('ከማዕከላት የተሰበሰበ ሪፖርት','Consolidated center report')]],mode)}</select></label>`:'<input type="hidden" data-field="reportMode" value="center_submission">';
  const base=common.map(f=>field(f,rec?.data?.[f[0]]??'')).join('');
  if(isCenterAccount(my())){const centerUnit=CENTER_UNITS.find(x=>[x.id,x.en,x.am].some(v=>String(v).trim().toLowerCase()===String(my().department||'').trim().toLowerCase()));const centerDept=rec?.data?.centerDepartment||centerUnit?.id||'';const centerDeptSelect=`<label class="v11field"><span>${text('የማዕከሉ የሥራ ክፍል','Center functional department')} *</span><select data-field="centerDepartment" required>${opts([['','—'],...CENTER_UNITS.map(x=>[x.id,text(x.am,x.en)])],centerDept)}</select></label>`;const centerFields=(NEXUS_DEPARTMENT_FIELDS[unit]||[]).map(f=>field(f,rec?.data?.[f[0]]??'')).join('');return deptSelect+centerDeptSelect+base+`<div id="v11DeptExtras" class="v11extras"><h3>${text('የተመረጠው የHQ ክፍል የሚፈልገው የማዕከል መረጃ','Department-specific center data')}</h3>${centerFields}</div><p class="v11guide">${text('ሪፖርቱን በትክክለኛው የHQ ክፍል ይመድቡ። የግል ስም፣ የምክር ጉዳይ ወይም ሚስጥራዊ መረጃ አታስገቡ፤ በቁጥርና በአጠቃላይ መረጃ ብቻ ይሙሉ።','Assign the report to the responsible HQ department. Do not enter names, individual counseling cases or confidential personal details. Use aggregate data only.')}</p>`;}
  if(!isHQ)return base;
  const extras=(NEXUS_DEPARTMENT_FIELDS[unit]||[]).map(f=>field(f,rec?.data?.[f[0]]??'')).join('');
  const consolidated=mode==='centers_consolidated'?`<div class="v11extras"><h3>${text('የማዕከላት የተሰበሰበ መረጃ','Consolidated center information')}</h3>${field(['centersCovered','የተሸፈኑ ማዕከላት','Centers covered','long'],rec?.data?.centersCovered??'')}${field(['reportsReceived','የተቀበሉ ሪፖርቶች ብዛት','Reports received','number'],rec?.data?.reportsReceived??'')}${field(['reportsMissing','ያልቀረቡ ሪፖርቶች/ማዕከላት','Missing reports / centers','long'],rec?.data?.reportsMissing??'')}${field(['centerFindings','የማዕከላት ዋና ግኝቶች','Key findings from centers','long'],rec?.data?.centerFindings??'')}${field(['centerChallenges','የማዕከላት ተግዳሮቶች','Challenges across centers','long'],rec?.data?.centerChallenges??'')}${field(['recommendations','የHQ ክፍሉ ምክረ ሃሳብ','Department recommendations','long'],rec?.data?.recommendations??'')}${extras}</div>`:'';
  return modeSelect+'<input type="hidden" data-field="departmentType" value="'+escape(unit)+'">'+base+(mode==='centers_consolidated'?consolidated:'<div id="v11DeptExtras" class="v11extras">'+extras+'</div>');
}
function formHTML(rec){return `<div class="v11box"><h2>${rec?text('ረቂቅ ማስተካከያ','Edit draft'):text('አዲስ መዝገብ','New record')} — ${text(V11_KINDS[kind].am,V11_KINDS[kind].en)}</h2><p class="v11guide">${text('እቅዶችና ሪፖርቶች መጀመሪያ እንደ ረቂቅ ይቀመጣሉ፤ ለማጽደቅ በተለየ አዝራር ያስገቡ። ያለ ኢንተርኔት ረቂቆች በዚህ መሣሪያ ይቀመጣሉ።','Save drafts first, then submit them for approval. Offline drafts remain on this device until synced.')}</p><form id="v11form"><div class="v11fields">${scopeForm(rec)}${reportFields(rec)}</div><div class="v11actions"><button class="btn" type="submit">${text('ረቂቅ አስቀምጥ','Save draft')}</button><button class="btn ghost" type="button" data-v="cancel">${text('ሰርዝ','Cancel')}</button></div></form></div>`;}
function card(r){const def=V11_KINDS[r.kind]||{},data=r.data||{};const title=data.title||data.name||data.activity||data.topic||data.member||(r.kind==='visits'?records().find(x=>x.id===data.centerRecordId)?.data?.name:'')||def.am||r.kind;
 const allowEdit=r.actions?.edit===true;
 const canReview=r.actions?.approve===true;
 const fields=r.kind==='monthly'?[['Activity',data.activity],['Planned',data.planned],['Achieved',data.achieved],['Performance',safePerformance(data.planned,data.achieved)===null?'N/A':safePerformance(data.planned,data.achieved).toFixed(1)+'%'],['Focus',data.focus],['Key Result',data.result],['Challenge',data.challenge],['Next Action',data.next]]:Object.entries(data).filter(([,v])=>v!==''&&v!=null).slice(0,4);
 const actions=[];
 if(allowEdit)actions.push(`<button type="button" data-v="edit" data-id="${r.id}">${text('አርትዕ','Edit')}</button>`);
 if(r.actions?.submit)actions.push(`<button type="button" data-v="transition" data-id="${r.id}" data-decision="submit">${text('ለማጽደቅ ላክ','Submit')}</button>`);
 if(r.actions?.requestChanges&&!canReview)actions.push(`<button type="button" data-v="transition" data-id="${r.id}" data-decision="revision_requested">${text('ማሻሻያ ጠይቅ','Request changes')}</button>`);
 if(canReview){actions.push(`<button type="button" data-v="transition" data-id="${r.id}" data-decision="approve">${text('አጽድቅ','Approve')}</button>`,`<button type="button" data-v="transition" data-id="${r.id}" data-decision="revision_requested">${text('ማሻሻያ ጠይቅ','Request changes')}</button>`);}
 if(!state.offlineOnly&&r.kind==='visits'&&r.ownerId===my().id&&['draft','revision_requested'].includes(r.status))actions.push(`<button type="button" data-v="completeVisit" data-id="${r.id}">${text('ጉብኝት ተጠናቋል','Mark visit completed')}</button>`);
 if(r.actions?.revise)actions.push(`<button type="button" data-v="transition" data-id="${r.id}" data-decision="revise">${text('አዲስ ቅጂ','New revision')}</button>`);
 if(r.actions?.archive)actions.push(`<button type="button" data-v="transition" data-id="${r.id}" data-decision="archive">${text('ማህደር','Archive')}</button>`);
 if(['monthly','plans6','followups','manuals','directorGoals','visits'].includes(r.kind))actions.push(`<button type="button" data-v="export" data-id="${r.id}" data-as="docx">Word</button>`,`<button type="button" data-v="export" data-id="${r.id}" data-as="pdf">PDF</button>`);
 return `<article class="v11record" data-id="${escape(r.id)}"><div class="v11recordhead"><h3>${escape(title)}</h3><span class="v11status">${statusText(r.status)}</span></div><p class="v11muted">${escape(text(def.am,def.en))} · ${scopeLabel(r.scopeType)} ${escape(r.scopeId||'')} · ${escape(r.ownerName||'')} · ${escape((r.updatedAt||'').slice(0,10))}</p>${(data.fileId||data.photoFileId)?`<div class="v11gallery"><img data-v11-media="${escape(data.fileId||data.photoFileId)}" alt="Approved report evidence / member photo" hidden><small>${text('የተፈቀደ ማስረጃ ፎቶ','Approved evidence photo')}</small></div>`:''}<div class="v11summary">${fields.map(([k,v])=>`<p><b>${escape(k)}:</b> ${escape(String(v??'—').slice(0,500))}</p>`).join('')}</div><details><summary>${text('ሙሉ መረጃ / የታሪክ ማስታወሻ','Full details / review history')}</summary>${Object.entries(data).map(([k,v])=>`<p class="${k==='body'?'v11fulltext':''}"><b>${escape(k)}:</b> ${escape(v)}</p>`).join('')}${r.kind==='manuals'&&r.sourceSnapshot?.body?`<details class="v11original"><summary>${text('ያልተቀየረ የምንጭ ጽሑፍ','Original imported text (read-only)')}</summary><p class="v11fulltext">${escape(r.sourceSnapshot.body)}</p></details>`:''}<p>${r.history?.map(e=>escape(e.action+' · '+e.byName+' · '+e.at.slice(0,16)+' '+(e.note||''))).join(' | ')||''}</p></details><div class="v11actions">${actions.join('')}</div></article>`;
}
function departmentSourcePanel(){
 if(state?.offlineOnly||caps().director||mine()!=='hq')return '';
 const unit=departmentKey(my().department);
 const sources=records().filter(r=>r.kind==='monthly'&&r.scopeType==='center'&&departmentKey(r.data?.departmentType)===unit&&['submitted','approved'].includes(r.status)&&(r.data?.reportMode||'center_submission')==='center_submission')
  .sort((a,b)=>String(b.data?.month||'').localeCompare(String(a.data?.month||''))||String(a.scopeId).localeCompare(String(b.scopeId)));
 const fields=NEXUS_DEPARTMENT_FIELDS[unit]||[];
 const totals=fields.filter(f=>f[3]==='number').map(f=>({label:localLang()==='am'?f[1]:f[2],value:sources.reduce((n,r)=>n+(Number(r.data?.[f[0]])||0),0)})).filter(x=>x.value>0);
 const centers=[...new Set(sources.map(r=>r.scopeId))];
 return `<div class="v11box"><h2>${text('ከማዕከላት የመጡ የክፍሉ ምንጭ ሪፖርቶች','Center source reports for your department')}</h2><p class="v11guide">${text('ከዚህ በታች የሚታዩት ሪፖርቶች በራስዎ የHQ ኃላፊነት የተመደቡ፣ የቀረቡ ወይም የጸደቁ የማዕከላት ሪፖርቶች ብቻ ናቸው። ዋናውን የማዕከል ሪፖርት አይቀይሩ፤ በሁለተኛው የሪፖርት ዓይነት የራስዎን ትንተናና ማጠቃለያ ያዘጋጁ።','Only submitted or approved center reports assigned to your HQ remit appear here. Source reports are read-only; use the second report type to write your own analysis and consolidation.')}</p><div class="v11tiles">${tile(text('የተቀበሉ ሪፖርቶች','Source reports received'),sources.length)}${tile(text('የተወከሉ ማዕከላት','Centers represented'),centers.length)}</div>${totals.length?`<div class="v11tiles">${totals.map(x=>tile(x.label,x.value,text('ከሚታዩ ሪፖርቶች ድምር','Sum across visible source reports'))).join('')}</div>`:''}${sources.map(r=>{const shown=[['activity',text('ተግባር','Activity')],['planned',text('የታቀደ','Planned')],['achieved',text('የተከናወነ','Achieved')],['result',text('ውጤት','Result')],['challenge',text('ተግዳሮት','Challenge')],...fields.map(f=>[f[0],text(f[1],f[2])])].filter(([k])=>r.data?.[k]!==''&&r.data?.[k]!=null);return `<article class="v11record"><div class="v11recordhead"><h3>${escape(r.scopeId)} · ${escape(r.data?.month||'')}</h3><span class="v11status">${statusText(r.status)}</span></div><p class="v11muted">${escape(r.data?.title||r.data?.activity||text('የማዕከል ሪፖርት','Center report'))} · ${escape(r.ownerName||'')}</p><details><summary>${text('ምንጭ መረጃ አሳይ','View source details')}</summary><div class="v11summary">${shown.map(([k,label])=>`<p><b>${escape(label)}:</b> ${escape(String(r.data?.[k]??'—'))}</p>`).join('')}</div></details></article>`}).join('')||`<p class="v11muted">${text('ለዚህ ዲፓርትመንት ገና የቀረበ የማዕከል ሪፖርት የለም።','No submitted center source reports are available for this department yet.')}</p>`}</div>`;
}
function recordsScreen(){const available=myAvailableKinds(),list=[...new Set([...available,...(state.offlineOnly?state.onlineKinds||[]:[])])].filter(k=>V11_KINDS[k]);if(!list.includes(kind)){kind=list[0]||'plans6';editing=null;}
 if(!list.length){frame(`<div class="v11box"><p>${text('ለዚህ ሚና የሥራ መዝገብ ማስገባት አልተፈቀደም።','No record-editing modules are assigned to this role.')}</p></div>`);return;}
 const chosen=records().filter(r=>r.kind===kind&&r.status!=='archived').sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));
 frame(`<div class="v11box"><label class="v11field"><span>${text('የሥራ ክፍል ምረጥ','Choose module')}</span><select id="v11Kind">${opts(list.map(x=>[x,text(V11_KINDS[x].am,V11_KINDS[x].en)+(state.offlineOnly&&!available.includes(x)?' · '+text('Online ያስፈልጋል','Online required'):'')]),kind)}</select></label><p class="v11guide">${kind==='manuals'?text('የጋይዮስ መመሪያንና የትምህርት ሂደትን በሙሉ ጽሑፍ በዚህ ገጽ ይያዙ። የግል ሰነዶችን በይፋ ወደ GitHub አትጫኑ።','Import the complete manual and teaching roadmap securely here. Do not publish confidential source documents in GitHub.'):text('በአማርኛና English የሚሠራ የተዋቀረ መዝገብ።','Structured bilingual records.')}</p></div>${state.offlineOnly&&!available.includes(kind)?'<p class="v11guide">'+text('ይህ ክፍል Online ማረጋገጫ ይፈልጋል።','This module requires an online connection.')+'</p>':editing?.actions?.edit||(caps().allowedKinds||[]).includes(kind)?formHTML(editing):''}${kind==='monthly'&&!state.offlineOnly?departmentSourcePanel():''}<div class="v11box"><h2>${text('የተፈቀዱ መዝገቦች','Visible records')} (${chosen.length})</h2>${chosen.map(card).join('')||'<p class="v11muted">'+text('ገና መዝገብ የለም','No records yet')+'</p>'}</div>${kind==='monthly'&&!state.offlineOnly?'<div class="v11box"><h3>'+text('ሪፖርቶችን በአንድ ጊዜ አውርድ','Batch report download')+'</h3><p class="v11guide">'+text('በወር፣ በማዕከል፣ በHQ ክፍል እና በሪፖርት ወሰን ማጣራት ይችላሉ። የሚታዩና የተፈቀዱ መረጃዎች ብቻ ይካተታሉ።','Filter by month, center, HQ department and source. Only visible, authorized reports are included.')+'</p><div class="v11fields"><label class="v11field"><span>'+text('ወር','Month')+'</span><input id="v11ExportMonth" type="month"></label><label class="v11field"><span>'+text('የሪፖርት ወሰን','Source scope')+'</span><select id="v11ExportSource"><option value="all">'+text('ሁሉም','All')+'</option><option value="center">'+text('ማዕከላት','Centers')+'</option><option value="hq">HQ</option></select></label><label class="v11field"><span>HQ '+text('ክፍል','Department')+'</span><select id="v11ExportDepartment"><option value="">'+text('ሁሉም','All')+'</option>'+HQ_UNITS.map(u=>'<option value="'+u.id+'">'+text(u.am,u.en)+'</option>').join('')+'</select></label><label class="v11field"><span>'+text('ማዕከል','Center')+'</span><select id="v11ExportCenter"><option value="">'+text('ሁሉም','All')+'</option>'+[...new Set(records().filter(r=>r.kind==='monthly'&&r.scopeType==='center').map(r=>r.scopeId))].map(c=>'<option value="'+escape(c)+'">'+escape(c)+'</option>').join('')+'</select></label><label class="v11field"><span>'+text('የሪፖርት ዓይነት','Report type')+'</span><select id="v11ExportMode"><option value="all">'+text('ሁሉም','All')+'</option><option value="center_submission">'+text('የማዕከል ሪፖርት','Center submission')+'</option><option value="department_performance">'+text('የHQ የራሱ ሥራ','HQ department performance')+'</option><option value="centers_consolidated">'+text('የማዕከላት ማጠቃለያ','Consolidated center report')+'</option></select></label></div><p class="v11guide">'+text('ሁሉንም የሚፈቀዱ ወርሃዊ ሪፖርቶች ለማውረድ የወርና የማዕከል ማጣሪያዎችን ባዶ ያድርጉ።','To download all authorized monthly reports, leave month and center blank and keep report type set to All.')+'</p><button type="button" data-v="exportBatch" data-as="docx">'+text('በWord አውርድ','Download as Word')+'</button> <button type="button" data-v="exportBatch" data-as="pdf">'+text('በPDF አውርድ','Download as PDF')+'</button></div>':''}${kind==='monthly'&&caps().director&&!state.offlineOnly?legacyReports():''}`);
}
function legacyReports(){const items=window.GAIUS_V10?.originals||[];return `<div class="v11box"><h2>${text('የv10 የጥቅምት ስድስት ኦሪጅናል ሪፖርቶች','Six preserved v10 October source reports')}</h2><p class="v11guide">${text('ይህ የታሪካዊ ጽሑፍ ነው፤ አዲስ ሪፖርት አይደለም።','Historical originals, not newly submitted reports.')}</p>${items.map((r,i)=>`<article class="v11record"><h3>${escape(localLang()==='am'?r.amTitle:r.enTitle)}</h3><details><summary>${text('ይዘት አሳይ','Show content')}</summary><pre class="v11body">${escape(localLang()==='am'?r.am:r.en)}</pre></details><button type="button" data-v="legacy-export" data-legacy="${i}" data-as="docx">Word</button> <button type="button" data-v="legacy-export" data-legacy="${i}" data-as="pdf">PDF</button></article>`).join('')}</div>`;}
// Accessible native file inputs remain directly tappable on iPhone and desktop.
function filePickerHTML(id,type='json'){
 const json=type==='json',accept=json?'.json,application/json':'.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp,.mp4';
 const label=json?text('የJSON ፋይል ምረጥ','Choose JSON file'):text('ሰነድ/ምስል ምረጥ','Choose document or image');
 const help=json?text('ይህ ቅጽ JSON (.json) ብቻ ይቀበላል። Word (.docx) በቀጥታ አትምረጥ፤ በiPhone Files → Downloads ውስጥ የተቀመጠውን JSON ምረጥ።','Only a .json import file works here, not the original Word documents. On iPhone select Browse → Downloads in Files.'):text('ይህ ባህሪ Cloudflare R2 ማከማቻ ይፈልጋል።','This file upload requires Cloudflare R2 storage.');
 return `<div class="v11picker"><label for="${escape(id)}" class="v11pickerLabel">${escape(label)}</label><input class="v11pickerInput" type="file" id="${escape(id)}" accept="${accept}" aria-describedby="${escape(id)}Help ${escape(id)}Status" required><p class="v11pickerStatus" id="${escape(id)}Status" data-file-status="${escape(id)}" role="status" aria-live="polite">${text('ፋይል አልተመረጠም','No file selected')}</p><p class="v11pickerHelp" id="${escape(id)}Help">${escape(help)}</p></div>`;
}
function filesScreen(){
 if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}
 const files=state?.v11?.files||[],ready=state?.services?.mediaUploads===true;
 const canUpload=caps().canUploadFile,admin=caps().director;
 const scope=admin?'personal':caps().defaultScopeType||mine();
 const scopeId=admin?my().id:caps().defaultScopeId||my().id;
 const users=(state?.directory||[]).filter(u=>u.id!==my().id&&u.accountStatus==='active');
 const fmt=f=>f.type==='application/pdf'?'PDF':f.type?.startsWith('image/')?'Image':/presentation|powerpoint/.test(f.type)?'PowerPoint':/spreadsheet|excel|csv/.test(f.type)?'Excel':/word/.test(f.type)?'Word':f.type==='video/mp4'?'Video':'File';
 const canPreview=f=>f.type==='application/pdf'||['image/png','image/jpeg','image/webp','text/plain','text/csv'].includes(f.type);
 const cards=files.map(f=>`<article class="v11record v11filecard"><div class="v11recordhead"><h3>📁 ${escape(f.name)}</h3><span class="v11status">${escape(statusText(f.status))}</span></div><p class="v11muted">${fmt(f)} · ${(f.size/1024).toFixed(0)} KB · ${escape(scopeLabel(f.scopeType))} / ${escape(f.scopeId)}</p>
 <div class="v11actions"><button type="button" data-v="download" data-id="${escape(f.id)}">${text('አውርድ','Download')}</button>${canPreview(f)?`<button type="button" data-v="previewFile" data-id="${escape(f.id)}">${text('ተመልከት','Preview')}</button>`:''}
 ${f.offlineAllowed&&vault.extendedEnabled(my().id)?`<button type="button" data-v="cacheFile" data-id="${escape(f.id)}">${text('Offline አስቀምጥ','Save encrypted offline copy')}</button>`:''}${admin&&(f.offlineEligible||f.offlineAllowed)?`<button type="button" data-v="fileOfflinePolicy" data-id="${escape(f.id)}">${f.offlineAllowed?text('Offline ፈቃድ አንሳ','Revoke offline classification'):text('Offline ለማንበብ ፍቀድ','Classify as safe for offline')}</button>`:''}
 ${f.actions?.review?`<button type="button" data-v="fileReview" data-id="${escape(f.id)}" data-decision="approved">${text('አጽድቅ','Approve')}</button><button type="button" data-v="fileReview" data-id="${escape(f.id)}" data-decision="rejected">${text('ውድቅ','Reject')}</button>`:''}</div>
 ${admin?`<details><summary>${text('የሰነዱን መዳረሻ አስተዳድር','Manage file access')}</summary><form class="v11FileGrants" data-file-id="${escape(f.id)}"><p class="v11guide">${text('በአስተዳዳሪ የተመረጡ ሰዎች ሰነዱ ከጸደቀ በኋላ ብቻ ይደርሳቸዋል።','Selected people can open the file only after approval. This does not grant HQ report access.')}</p><div class="v11grants">${users.map(u=>`<label><input type="checkbox" name="allowedUser" value="${escape(u.id)}" ${(f.allowedUserIds||[]).includes(u.id)?'checked':''}> ${escape(u.name)} · ${escape(u.role)}</label>`).join('')||'<p>No other active users</p>'}</div><button class="btn" type="submit">${text('መዳረሻ አስቀምጥ','Save access permissions')}</button></form></details>`:''}
 </article>`).join('')||'<p>—</p>';
 const targets=caps().uploadScopes||[];
 const choices=!admin&&targets.length?`<label class="v11field"><span>${text('የተፈቀደ ወሰን','Authorized scope')}</span><select id="v11UploadTarget">${opts(targets.map((x,i)=>[String(i),scopeLabel(x.scopeType)+' · '+(x.label||x.scopeId)]),'0')}</select></label>`:admin?`<label class="v11field"><span>${text('የፋይሉ ወሰን','Access scope')}</span><select id="v11FileScope"><option value="personal">${text('የግል','Personal')}</option><option value="organization">${text('ድርጅት','Organization')}</option><option value="hq">HQ</option><option value="center">${text('ማዕከል','Center')}</option></select></label><label class="v11field"><span>${text('የክፍሉ/ማዕከሉ ትክክለኛ ስም','Exact HQ department or center name')}</span><input id="v11FileUnit" value="${escape(scopeId)}" placeholder="e.g. Media or Gerji"></label>`:
 `<input type="hidden" id="v11FileScope" value="${escape(scope)}"><input type="hidden" id="v11FileUnit" value="${escape(scopeId)}">`;
 frame(`<div class="v11box"><h2>${text('የተጠበቀ የሰነዶች ማከማቻ','Secure document library')}</h2><p class="v11guide">${text('PDF፣ Word፣ PowerPoint፣ Excel፣ ምስሎች፣ CSV፣ TXT እና MP4 ይደገፋሉ። የግል ሰነዶች ወደ Public GitHub አይሄዱም።','Supports PDF, Word, PowerPoint, Excel, images, CSV, TXT and MP4. Private documents never go into the public GitHub site.')}</p>
 ${!ready?`<p role="status" class="v11notice v11error">${text('የተጠበቀ ማከማቻ አልተገናኘም። አስተዳዳሪውን አነጋግር።','Private media storage is not available. Contact the administrator.')}</p>`:''}
 ${ready?`<p class="v11guide">${text('የአንድ ፋይል ከፍተኛ መጠን','Maximum file size')}: ${(state.services.maxFileBytes||10485760)/1048576} MB · ${state.services.mediaMode==='sqlite'?text('የነፃ Database ማከማቻ','Free database storage'): 'R2'}</p>`:''}
 ${canUpload?`<form id="v11Upload">${filePickerHTML('v11File','attachment')}${choices}<button class="btn" type="submit" ${ready?'':'disabled'}>${text('ለማጽደቅ ፋይል ጫን','Upload for approval')}</button></form>`:`<p>${text('የፋይል መጫን ፈቃድ ከአስተዳዳሪ ጠይቅ።','Ask an administrator to grant file upload access.')}</p>`}</div>
 <div id="v11filepreview" class="v11box" hidden></div>
 <div class="v11box"><h2>${text('የሚደርሱኝ ፋይሎች','Files I can access')} (${files.length})</h2>${cards}</div>`);
}
const DBNAME='gaius-v11-local-drafts', STORE='drafts';
function draftDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DBNAME,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function pending(){const d=await draftDb();return new Promise((resolve,reject)=>{const tr=d.transaction(STORE,'readonly');const q=tr.objectStore(STORE).getAll();q.onsuccess=()=>{const all=q.result.filter(x=>x.ownerId===my().id);d.close();resolve(all);};q.onerror=()=>reject(q.error);});}
async function draftPut(data){const d=await draftDb();return new Promise((resolve,reject)=>{const tr=d.transaction(STORE,'readwrite');tr.objectStore(STORE).put(data);tr.oncomplete=()=>{d.close();resolve();};tr.onerror=()=>reject(tr.error);});}
async function draftDelete(id){const d=await draftDb();return new Promise((resolve,reject)=>{const tr=d.transaction(STORE,'readwrite');tr.objectStore(STORE).delete(id);tr.oncomplete=()=>{d.close();resolve();};tr.onerror=()=>reject(tr.error);});}
function offlinePolicyForm(){
 const p=state?.authorization?.offlinePolicy;if(state.offlineOnly||!caps().director||!p)return '';
 const labels={country_director:['የብሔራዊ ዳይሬክተር','National director'],international_director:['ዓለም አቀፍ ዳይሬክተር','International director'],hq:['HQ መሪዎችና ሠራተኞች','HQ leaders and staff'],center:['የማዕከል መሪዎች','Center leaders'],volunteer:['በጎ ፈቃደኞች','Volunteers'],operations:['የሥራ ረቂቅ ከፍተኛ ጊዜ','Operations maximum'],attendance:['የመገኘትና የተጠበቀ መረጃ ከፍተኛ ጊዜ','Attendance & restricted records maximum']};
 return '<div class="v11box"><h2>'+text('የOffline ፈቃድ ቅንብር','Offline access policy')+'</h2><p>'+text('የሚናና የመረጃ ደረጃ ገደብ ከሁለቱ አነስተኛው ይሠራል። ጊዜያዊ ውክልና ቀድሞ ሊያበቃ ይችላል።','The shorter role and data-category limit applies. A temporary grant may expire sooner.')+'</p><form id="offlinePolicyForm" data-version="'+Number(p.version)+'">'+Object.entries(labels).map(([key,label])=>'<label class="v11field"><span>'+text(...label)+'</span><select name="'+key+'">'+opts(OFFLINE_POLICY_OPTIONS.filter(n=>key!=='attendance'||n<=7).map(n=>[String(n),n===0?text('ተዘግቷል','Disabled'):n+' '+text('ቀናት','days')]),String(p.values[key]))+'</select></label>').join('')+'<button class="btn" type="submit">'+text('ቅንብር አስቀምጥ','Save offline policy')+'</button></form><p>'+text('ለOffline ላሉ መሣሪያዎች ለውጡ ሲገናኙ ይደርሳል።','Policy changes reach disconnected devices when they reconnect.')+'</p></div>';
}
let legacyTab='dashboard',legacyMonth='';

let legacyEdit=null;
const LEGACY_FORM={
 legacyReport:[['recordId','Record ID','መዝገብ ቁጥር'],['month','Reporting month','የሪፖርት ወር','month',true],['activityDate','Activity date','የተግባር ቀን','date'],['department','Department','ክፍል','text',true],['center','Center','ማዕከል'],['activity','Activity','ተግባር','text',true],['planned','Planned','የታቀደ','number'],['actual','Actual','የተከናወነ','number'],['result','Result','ውጤት','long'],['problem','Problem','ችግር','long'],['challenge','Challenge','ተግዳሮት','long'],['actionTaken','Action taken','የተወሰደ እርምጃ','long'],['nextAction','Next action','ቀጣይ እርምጃ','long'],['actionOwner','Responsible person','ኃላፊ'],['dueDate','Due date','ቀነ ገደብ','date'],['priority','Priority','ቅድሚያ'],['dataSource','Data source','የመረጃ ምንጭ'],['views','Views','ዕይታ','number'],['engagement','Engagement','ተሳትፎ','number'],['followers','Followers','ተከታዮች','number']],
 legacyPlan:[['title','Plan title','የዕቅድ ርዕስ','text',true],['month','Month','ወር','month',true],['department','Department','ክፍል','text',true],['objective','Objective','ዓላማ','long',true],['target','Target','ግብ'],['owner','Owner','ኃላፊ'],['dueDate','Due date','ቀነ ገደብ','date'],['projectId','Linked project','ተያያዥ ፕሮጀክት','project']],
 legacyProject:[['title','Project title','የፕሮጀክት ርዕስ','text',true],['body','Description','መግለጫ','long'],['owner','Owner','ኃላፊ'],['due','Due date','ቀነ ገደብ','date']],
 legacyAnnouncement:[['title','Announcement title','የማስታወቂያ ርዕስ','text',true],['body','Announcement','ማስታወቂያ','long']],
 legacyDocument:[['title','Document title','የሰነድ ርዕስ','text',true],['type','Type','ዓይነት'],['expiry','Expiry','የሚያበቃበት ቀን','date'],['fileName','File name (registry only)','የፋይል ስም','text',true]]
};
const legacyBucket={legacyReport:'reports',legacyPlan:'plans',legacyProject:'projects',legacyAnnouncement:'announcements',legacyDocument:'documents'};
const legacyRight=k=>state.legacy?.rights?.[k]===true;
function legacyForm(k,r=null){
 if(!legacyRight(k))return '';
 const fields=LEGACY_FORM[k],today=new Date().toISOString().slice(0,10),director=directorRole(my().role);
 const values=r||{month:today.slice(0,7),activityDate:today,department:my().department||''};
 const heading=({legacyReport:['ወርሃዊ ሪፖርት','Monthly report'],legacyPlan:['ዕቅድ','Plan'],legacyProject:['ፕሮጀክት','Project'],legacyAnnouncement:['ማስታወቂያ','Announcement'],legacyDocument:['ሰነድ መዝገብ','Document registry']})[k];
 return `<form class="v11box legacyOfflineForm" data-kind="${k}" data-id="${escape(r?.id||'')}" data-version="${r?Number(r._v):0}" data-review-version="${r?Number(r.reviewVersion||0):0}"><h3>${text(r?'አርትዕ':'አዲስ',r?'Edit':'New')} · ${text(...heading)}</h3><p class="v11guide">${text('ሚስጥራዊ መረጃ አያስገቡ። ይህ ረቂቅ ከግንኙነት በኋላ ይረጋገጣል።','Do not enter confidential information. Drafts are encrypted and validated when synced.')}</p><div class="v11fields">${fields.map(([key,en,am,type='text',req=false])=>{
 const v=values[key]??'',required=req?' required':'',label=escape(text(am,en))+(req?' *':'');let c;
 if(key==='center'&&!director)return '<input type="hidden" name="center" value="">';
 if(type==='long')c='<textarea name="'+key+'" rows="3"'+required+'>'+escape(v)+'</textarea>';
 else if(type==='project')c='<select name="projectId">'+opts([['','—'],...(state.legacy?.projects||[]).map(p=>[p.id,p.title]),...(v&&!(state.legacy?.projects||[]).some(p=>p.id===v)?[[v,v]]:[])],v)+'</select>';
 else c='<input name="'+key+'" type="'+type+'" value="'+escape(v)+'"'+required+(type==='number'?' min="0" step="any"':'')+(key==='department'&&!director?' readonly':'')+'>';
 return '<label class="v11field"><span>'+label+'</span>'+c+'</label>';
 }).join('')}${['legacyReport','legacyPlan'].includes(k)?'<label class="v11field"><span>'+text('ሁኔታ','Status')+'</span><select name="status">'+opts([['draft',text('ረቂቅ','Draft')],['submitted',text('ለማጽደቅ ላክ','Submit when synced')],['delayed',text('ዘግይቷል','Delayed')]],'draft')+'</select></label>':''}</div><button type="submit" class="btn">${text('Offline ረቂቅ አስቀምጥ','Save offline draft')}</button>${r?'<button type="button" data-v="legacyCancel">'+text('ተወው','Cancel')+'</button>':''}</form>`;
}
function legacyRows(k,rows,details){
 const showReview=legacyRight('legacyReview')&&['legacyReport','legacyPlan'].includes(k);
 return rows.map(r=>`<article class="v11record">${details([Object.fromEntries(Object.entries(r).filter(([key])=>!['_v','editable','reviewVersion'].includes(key)))],x=>x.title||x.activity||x.id)}<div class="v11actions">${r.editable&&legacyRight(k)?'<button data-v="legacyEdit" data-kind="'+k+'" data-id="'+escape(r.id)+'">'+text('አርትዕ','Edit')+'</button>':''}</div>${showReview&&r.status!=='draft'&&Number.isInteger(r._v)?`<form class="legacyOfflineReview" data-kind="${k==='legacyPlan'?'plan':'report'}" data-id="${escape(r.id)}" data-version="${Number(r._v)}" data-review-version="${Number(r.reviewVersion||0)}"><label class="v11field">${text('ውሳኔ','Review decision')}<select name="decision">${opts([['approved',text('አጽድቅ','Approve')],['revision_requested',text('ማሻሻያ','Request revision')],['under_review',text('እየተገመገመ','Under review')],...(r.status==='approved'?[['locked',text('ቆልፍ','Lock')]]:[])].filter(x=>x[0]!==r.status),'')}</select></label><label class="v11field">${text('ምክንያት','Review note')}<textarea name="note" rows="2"></textarea></label><button type="submit">${text('ውሳኔ አስቀምጥ','Queue decision')}</button></form>`:''}${k==='legacyReport'&&legacyRight('legacyComment')?`<form class="legacyOfflineComment" data-id="${escape(r.id)}"><label class="v11field">${text('ለሁሉም የሚታይ አስተያየት','Visible director comment')}<textarea name="text" rows="2" required></textarea></label><button type="submit">${text('አስተያየት አስቀምጥ','Queue comment')}</button></form>`:''}</article>`).join('');
}
function legacyEditor(k,rows,details){
 const r=legacyEdit?.kind===k?rows.find(x=>x.id===legacyEdit.id):null;
 return legacyForm(k,r)+legacyRows(k,rows,details)||'<p>'+text('በዚህ ሚና የሚጻፍ ወይም የተቀመጠ መዝገብ የለም።','No writable or cached records for this role.')+'</p>';
}
function legacyShortcut(k,label){return myAvailableKinds().includes(k)?'<button data-v="openKind" data-kind="'+k+'">'+escape(label)+'</button>':'';}

function cachedLegacyScreen(){
 const labels=window.GAIUS_V10.translations[localLang()];
 const allowed=state.offlineNav?.legacyPages||[];
 const tabs=[...app.querySelectorAll('.tabs [data-page]')].filter(b=>allowed.includes(b.dataset.page));
 const names=Object.fromEntries(tabs.map(b=>[b.dataset.page,labels[b.dataset.i]||b.textContent]));
 const home=names.dashboard?'dashboard':tabs[0]?.dataset.page;
 if(!names[legacyTab])legacyTab=home;
 const nav=tabs.map(b=>{
  const page=b.dataset.page;
  return `<button type="button" class="btn ${legacyTab===page?'on':'ghost'}" data-v="legacyTab" data-page="${escape(page)}" aria-current="${legacyTab===page?'page':'false'}">${escape(names[page])}</button>`;
 }).join('');
 const online=text('ይህን ገጽ ለመጠቀም Online ይግቡ።','Sign in online to use this page.');
 const empty=text('በዚህ መሣሪያ የተቀመጠ መዝገብ የለም።','No saved records on this device.');
 const details=(rows,title)=>rows.map(r=>`<details class="v11record"><summary>${escape(title(r))}</summary>${Object.entries(r).filter(([k,v])=>k!=='id'&&v!=null&&v!=='').map(([k,v])=>`<p><b>${escape(k)}</b> ${escape(v)}</p>`).join('')}</details>`).join('')||empty;
 const reports=state.legacy?.reports||[],plans=state.legacy?.plans||[];
 let body='';
 const shortcuts=myAvailableKinds().map(k=>legacyShortcut(k,text(V11_KINDS[k].am,V11_KINDS[k].en))).join('');
 const upgrade=state.extended&&!state.legacy?.rights?'<p class="v11guide">'+text('አዲሱን የOffline ፈቃድ ለማዘመን Online ግቡና vault ይክፈቱ።','Connect online and unlock the vault once to refresh the new offline form permissions.')+'</p>':'';
 if(!home||!state.extended){
  body=text('የተፈቀዱ ገጾችና መዝገቦች በዚህ መሣሪያ እንዲቀመጡ Online ይግቡ፣ ሙሉ Offline የሥራ ቦታውን ያንቁ።','Sign in online and enable the extended workspace on this device to save authorized pages and records.');
 }else if(legacyTab==='dashboard'){
  const months=[...new Set(reports.map(r=>r.month).filter(Boolean))].sort().reverse();
  if(!months.includes(legacyMonth))legacyMonth='';
  const rows=reports.filter(r=>!legacyMonth||r.month===legacyMonth);
  const counts=[[labels.reports,rows.length],[labels.approved,rows.filter(r=>r.status==='approved'||r.status==='locked').length],[text('ረቂቆች','Drafts'),rows.filter(r=>r.status==='draft').length]];
  body=`<label class="v11field">${escape(labels.month)}<select id="legacyOfflineMonth">${opts([['',text('ሁሉም ወራት','All months')],...months.map(m=>[m,m])],legacyMonth)}</select></label><div class="kpis">${counts.map(([label,count])=>`<div class="kpi"><b>${count}</b><span>${escape(label)}</span></div>`).join('')}</div><h3>${escape(labels.recent)}</h3>${details([...rows].sort((a,b)=>String(b.updatedAt||b.month).localeCompare(String(a.updatedAt||a.month))).slice(0,5),r=>r.title||r.activity||r.id)}`;
 }else if(legacyTab==='reports'||legacyTab==='plans'){
  body=legacyTab==='reports'?legacyEditor('legacyReport',reports,details):legacyEditor('legacyPlan',plans,details);
 }else if(legacyTab==='attendance'){
  const people=new Map((state.directory||[]).map(p=>[p.id,p.name]));
  body=(vault.mondayRoster(my().id).length?'<button data-v="section" data-section="offline">'+text('አዲስ መገኘት መዝግብ','Record attendance')+'</button>':'')+(state.mondayRecords||[]).map(r=>`<article class="v11record">${escape(people.get(r.personId)||r.personId)} · ${escape(r.date)} · ${escape(r.status)} ${vault.mondayRoster(my().id).some(p=>p.id===r.personId)?`<button data-v="editMonday" data-id="${escape(r.id)}">${text('አርትዕ','Edit')}</button>`:''}</article>`).join('')||empty;
 }else if(legacyTab==='directory'){
  body=details(state.directory||[],p=>p.name||p.id);
 }else if(legacyTab==='profilePage'){
  body=details([state.me],p=>p.name||p.id);
  }else if(legacyTab==='documents'){
  body=legacyEditor('legacyDocument',state.legacy?.documents||[],details)+(availableSections().includes('files')?'<button data-v="section" data-section="files">'+text('የተቀመጡ ሰነዶችን ክፈት','Open saved documents')+'</button>':'');
 }else if(legacyTab==='reportEntry'){
  body=legacyForm('legacyReport')+legacyShortcut('monthly',text('የኔክሰስ ወርሃዊ ሪፖርት','Nexus monthly report'));
 }else if(legacyTab==='workspace'){
  body=legacyShortcut('tasks',text('ሥራዎችና ውሳኔዎች','Tasks and decisions'))+legacyShortcut('initiatives',text('የኔክሰስ ፕሮጀክቶች','Nexus projects'))+legacyEditor('legacyProject',state.legacy?.projects||[],details)+legacyEditor('legacyAnnouncement',state.legacy?.announcements||[],details);
 }else if(legacyTab==='board'){
  body=legacyEditor('legacyAnnouncement',state.legacy?.announcements||[],details)+legacyShortcut('updates',text('የኔክሰስ ዜና','Nexus updates'));
 }else body=online;
 root.innerHTML=`<div class="v11wrap"><header class="v11top"><h1>${text('የጋይዮስ ዳሽቦርድ','Gaius dashboard')}</h1><button class="btn ghost" data-v="section" data-section="${state.extended?(caps().director?'director':'overview'):'offline'}">Gaius Nexus</button></header><nav class="v11nav" aria-label="${text('ነባር ገጾች','Existing pages')}">${nav}</nav><div id="v11notice" hidden></div><div class="v11guide">${text('Offline · በመሣሪያው ላይ የተቀመጠ መረጃ','Offline · Data saved on this device')} <button data-v="reconnect">${text('ግንኙነት ፈትሽ','Reconnect')}</button> <button data-v="section" data-section="offline">${text('ያልተላኩ ረቂቆች','Pending drafts')}</button></div><section class="v11box"><h2>${escape(names[legacyTab]||text('ነባር ገጾች','Existing pages'))}</h2>${upgrade}${body}${shortcuts?'<div class="v11box"><h3>'+text('የተፈቀዱ የኔክሰስ ተግባራት','Your authorized Nexus modules')+'</h3><div class="v11actions">'+shortcuts+'</div></div>':''}</section></div>`;
}
async function offlineFilesScreen(){const owner=my().id,mark=viewEpoch,files=await vault.cachedFiles(owner);if(!active||section!=='files'||my().id!==owner||mark!==viewEpoch)return;frame('<div class="v11box"><h2>'+text('የተመሰጠሩ Offline ሰነዶች','Encrypted offline documents')+'</h2><p>'+text('የተፈቀደና በዚህ መሣሪያ የተቀመጠ ሰነድ ብቻ ይነበባል። ማውረድ ከVault ውጭ ቅጂ ይፈጥራል።','Only classified documents saved on this device can be opened. Downloading creates a copy outside the encrypted vault.')+'</p>'+files.map(f=>'<article class="v11record"><b>'+escape(f.name)+'</b> · '+Math.ceil(f.size/1024)+' KB <button type="button" data-v="readCachedFile" data-id="'+escape(f.id)+'">'+text('አውርድ','Download')+'</button> <button type="button" data-v="removeCachedFile" data-id="'+escape(f.id)+'">'+text('የመሣሪያ ቅጂ አስወግድ','Remove local copy')+'</button></article>').join('')+(files.length?'':'<p>'+text('የተቀመጠ ሰነድ የለም።','No saved offline documents.')+'</p>')+'</div>');}
function onlineRequiredScreen(){frame('<div class="v11box"><h2>'+escape(tr(section))+'</h2><p>'+text('ይህ ገጽ በፈቃድዎ ውስጥ አለ፤ ሚስጥራዊ መረጃ ወይም የServer ማረጋገጫ ስለሚፈልግ Online ይጠቀሙ።','This page remains in your authorized workspace. Connect online to access protected information and server actions.')+'</p></div>');}
let mondayEdit=null;
async function offlineScreen(){
 const owner=my().id,epoch=viewEpoch,unlocked=vault.vaultUnlocked(owner),configured=await vault.hasVault(owner),drafts=unlocked?await vault.listDrafts(owner):[],legacy=await pending(),monday=vault.mondayRoster(owner),lease=vault.vaultLease(owner);
 if(!active||epoch!==viewEpoch||owner!==my().id||section!=='offline')return;
 frame(`<div class="v11box"><h2>${text('የOffline ሥራ','Offline workspace')} · ${state.offlineOnly?text('ግንኙነት የለም','Offline'):text('ግንኙነት አለ','Online')}</h2>
 <p class="v11guide">${text('ረቂቆች በልዩ የይለፍ ሐረግ ይጠበቃሉ። ፈቃድ በሚናና በመረጃ ደረጃ ይገደባል፤ ከመላክ በፊት Server ይፈትሻል። የግል ሰነድ፣ ፎቶ እና ሚስጥራዊ ማስታወሻ አታስቀምጡ።','Drafts are encrypted using a separate passphrase. After enabling or unlocking online, use your username and this passphrase on the sign-in page to sign in offline. Offline access follows the role and data policy and is rechecked by the server. Do not include confidential notes, photos or private documents.')}</p>
 ${lease?`<p>${text('የሥራ ረቂቅ ፈቃድ','Operations access')}: ${escape(new Date(lease.operationsUntil).toLocaleString())} · ${text('የመገኘትና የተጠበቀ መረጃ ፈቃድ','Attendance & restricted access')}: ${escape(new Date(lease.attendanceUntil).toLocaleString())}</p>`:''}
 ${state.offlineOnly&&navigator.onLine&&!store.hasSession()?`<form id="offlineReauth"><h3>${text('ከመለያዎ ሳይወጡ ዳግም ይረጋገጡ','Verify your account without logging out')}</h3><label class="v11field">${text('የተጠቃሚ ስም','Username')}<input name="username" autocomplete="username" required></label><label class="v11field">${text('የOnline ይለፍ ቃል','Online password')}<input name="password" type="password" autocomplete="current-password" required></label><button type="submit" class="btn">${text('አረጋግጥ','Reconnect account')}</button></form>`:''}
 ${!unlocked?`<form id="offlineUnlock"><label class="v11field"><span>${text('የOffline ይለፍ ሐረግ','Offline passphrase (10+ characters)')}</span><input id="offlinePassphrase" type="password" minlength="10" required autocomplete="off"></label><button class="btn" type="submit" ${!configured&&state.offlineOnly?'disabled':''}>${configured?text('ክፈት','Unlock'):text('Offline አንቃ','Enable offline mode')}</button></form><p>${text('የይለፍ ሐረጉን ከረሱ የተቀመጡ ረቂቆች ሊመለሱ አይችሉም።','If you forget this passphrase, encrypted drafts cannot be recovered.')}</p>`:`<p>${text('የተጠበቁ ረቂቆች','Encrypted pending drafts')}: ${drafts.length}</p><div class="v11actions"><button class="btn" data-v="sync" ${!navigator.onLine?'disabled':''}>${text('አመሳስል','Sync now')}</button><button data-v="section" data-section="records" ${!myAvailableKinds().length?'disabled':''}>${text('ረቂቅ ጻፍ','Create draft')}</button><button data-v="lockOffline">${text('ቆልፍ','Lock offline vault')}</button></div>${drafts.map(d=>`<article class="v11record"><b>${escape(V11_KINDS[d.payload.kind]?.en||d.payload.kind)}</b><p>${escape(d.payload.data?.title||d.payload.data?.topic||d.payload.data?.date||d.payload.decision||d.payload.kind)}</p><small>${escape(d.createdAt)} · ${d.error?escape(d.error):text('ለመላክ ይጠብቃል','Pending sync')}${d.conflicts?.length?' · '+escape(d.conflicts.join(', ')):''}</small><details><summary>${text('የተዘጋጀ ለውጥ','Queued change')}</summary><pre class="v11body">${escape(JSON.stringify(d.payload,null,2))}</pre></details><button data-v="dropEncrypted" data-id="${escape(d.id)}">${text('ረቂቅ ሰርዝ','Discard draft')}</button></article>`).join('')}`}</div>
 ${monday.length?`<div class="v11box"><h2>${text('የሰኞ መገኘት ረቂቅ','Monday attendance draft')}</h2><form id="offlineMonday"><label class="v11field"><span>${text('ቀን (ሰኞ)','Date (Monday)')}</span><input name="date" type="date" value="${escape(mondayEdit?.date||'')}" ${mondayEdit?'readonly':''} required></label><label class="v11field"><span>${text('ሠራተኛ','Staff member')}</span><select name="personId" required>${opts([['','—'],...monday.filter(p=>!mondayEdit||p.id===mondayEdit.personId).map(p=>[p.id,p.name])],mondayEdit?.personId||'')}</select></label><label class="v11field"><span>${text('ሁኔታ','Status')}</span><select name="status" required>${opts([['present',text('ተገኝቷል','Present')],['absent',text('አልተገኘም','Absent')],['late',text('ዘግይቷል','Late')],['permitted',text('በፈቃድ','Permitted') ]],mondayEdit?.status||'present')}</select></label><button class="btn" type="submit">${text('ረቂቅ አስቀምጥ','Save attendance draft')}</button></form></div>`:''}
 ${unlocked&&!state.offlineOnly?`<div class="v11box"><h2>${text('ሙሉ Offline የሥራ ቦታ','Extended offline workspace')}</h2><p>${text('በዚህ የታመነ መሣሪያ ብቻ የተፈቀዱ መዝገቦችን በEncryption አስቀምጥ። ሚስጥራዊ ሰነዶችና ፎቶዎች አይወርዱም።','On a trusted device only, opt in to encrypted authorized records, analytics and versioned draft edits. Confidential source documents and photos remain online.')}</p><button data-v="extended" data-enable="${vault.extendedEnabled(owner)?'no':'yes'}">${vault.extendedEnabled(owner)?text('ወደ ረቂቅ ብቻ ተመለስ','Disable extended workspace'):text('የOffline ሥራ ቦታ አንቃ','Enable extended workspace')}</button></div>`:''}
 ${offlinePolicyForm()}
 ${legacy.length?`<div class="v11box"><p>${text('ነባር ያልተመሰጠሩ ረቂቆች','Older unencrypted drafts')}: ${legacy.length}. ${text('አዲስ ያልተመሰጠረ ረቂቅ አይፈጠርም።','No new unencrypted drafts are created.')}</p><button data-v="syncLegacy" ${state.offlineOnly?'disabled':''}>${text('ነባር ረቂቆችን ላክ','Sync older drafts')}</button>${legacy.map(d=>`<button data-v="dropDraft" data-id="${escape(d.id)}">${text('ነባር ረቂቅ ሰርዝ','Discard older draft')} · ${escape(d.createdAt||'')}</button>`).join('')}</div>`:''}`);
}

function reference(){frame(`${!isCenterAccount(my())?`<div class="v11box"><h2>${text('የተረጋገጠ የHQ ክፍል መጠሪያ ዝርዝር','Source-aligned HQ departments')}</h2>${HQ_UNITS.map(x=>`<p><b>${escape(x.am)}</b> — ${escape(x.en)} ${x.unverified?'('+text('ስም ይረጋገጥ','name to confirm')+')':''}</p>`) .join('')}</div>`:''}<div class="v11box"><h2>${text('የማዕከል ክፍሎች','Center departments')}</h2>${CENTER_UNITS.map(x=>`<p><b>${escape(x.am)}</b> — ${escape(x.en)}</p>`).join('')}</div><div class="v11box"><h2>${text('የትምህርት ሂደት ሰባት ክፍሎች','Teaching roadmap units')}</h2>${TEACHING_UNITS.map((x,i)=>`<p>${i+1}. ${escape(x)}</p>`).join('')}<p class="v11guide">${text('የመጀመሪያውን ሙሉ ሰነድ በOperations → Master Documents ውስጥ በዳይሬክተር ፈቃድ ያስገቡ።','The full source can be securely pasted and versioned in Operations → Master Documents by an authorized Director.')}</p></div>`);}
const safeNum=n=>Number.isFinite(Number(n))?Number(n):0;
const fmt=n=>new Intl.NumberFormat(localLang()==='am'?'en-US':'en-US').format(Number(n)||0);
function barList(items,valueKey='total',isCenter=true){
 const max=Math.max(1,...items.map(r=>Number(r[valueKey])||0));
 return items.length?`<div class="nexusbars">${items.map(r=>`<div class="nexusbar"><button type="button" class="nexusbarlabel" data-v="showCenter" data-center="${escape(r.name)}" ${isCenter?'':'disabled'}>${escape(r.name)}</button><div class="nexusbartrack"><div class="nexusbarfill" style="width:${Math.max(0,Math.min(100,(Number(r[valueKey])||0)*100/max))}%"></div></div><b>${fmt(r[valueKey])}</b></div>`).join('')}</div>`:`<p class="v11muted">${text('የተረጋገጠ መረጃ የለም','No verified data')}</p>`;
}
function sundayLine(weekly){
 if(!weekly.length)return `<p class="v11muted">${text('የተረጋገጠ የእሁድ ተሳትፎ መረጃ የለም','No verified Sunday attendance data')}</p>`;
 const last=weekly.slice(-10),w=640,h=170,pad=30,max=Math.max(1,...last.map(x=>x.attendance));
 const coords=last.map((x,i)=>[pad+(w-2*pad)*(last.length===1?.5:i/(last.length-1)),h-pad-(h-2*pad)*x.attendance/max]);
 const points=coords.map(([x,y])=>`${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
 return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Weekly Sunday attendance" class="nexusline"><path d="M${pad},${h-pad} L${w-pad},${h-pad}" stroke="#cbd9d3"/><polyline fill="none" stroke="#167454" stroke-width="4" stroke-linejoin="round" points="${points}"/>${coords.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="5" fill="#167454"><title>${escape(last[i].week)}: ${fmt(last[i].attendance)}</title></circle>`).join('')}</svg><div class="nexuslegend">${escape(last[0].week)} — ${escape(last[last.length-1].week)}</div>`;
}
function mainDirectorScreen(){
 const all=records(),today=new Date().toISOString().slice(0,10);
 const centers=all.filter(r=>r.kind==='centers'&&r.status!=='archived');
 const countryCode=r=>String(r.data?.country||'').trim().toUpperCase()||'ET';
 const countryName=code=>({ET:'Ethiopia',BR:'Brazil',BF:'Burkina Faso',GH:'Ghana'}[code]||code||'Unspecified country');
 const countryCounts=new Map();
 for(const c of centers){const code=countryCode(c);countryCounts.set(code,(countryCounts.get(code)||0)+1);}
 const internationalCenters=centers.filter(c=>countryCode(c)!=='ET');
 const reports=all.filter(r=>r.kind==='monthly'&&r.status!=='archived');
 const hqReports=reports.filter(r=>r.scopeType==='hq'||r.data?.reportMode==='department_performance');
 const centerReports=reports.filter(r=>r.scopeType==='center'||r.data?.reportMode==='center_submission');
 const pending=all.filter(r=>r.status==='submitted');
 const approved=all.filter(r=>r.status==='approved');
 const overdue=all.filter(r=>{const d=r.data?.due||r.data?.date||r.data?.reviewDate||r.data?.next;return d&&d<today&&!['approved','archived','completed'].includes(r.status);});
 const initiatives=all.filter(r=>r.kind==='initiatives'&&r.status!=='archived');
 const budgetRecords=initiatives.filter(r=>r.data?.budget!==undefined&&r.data?.budget!==null&&String(r.data.budget).trim()!=='').length;
 const people=state.directory||[];
 const countryDirectors=people.filter(p=>p.role==='country_director');
 const internationalStaff=people.filter(p=>p.role==='international_staff');
 const hqLeaders=people.filter(p=>['admin_finance','followup_leader','service_leader','counseling_leader','support_leader','establishment_leader','media_leader','research_leader','monday_leader','event_leader'].includes(p.role));
 const personalGoals=all.filter(r=>r.kind==='directorGoals'&&r.scopeType==='personal'&&r.ownerId===my().id);
 const departments=HQ_UNITS.map(d=>{
  const rows=hqReports.filter(r=>[d.id,d.en,d.am].some(v=>String(v).toLowerCase()===String(r.scopeId||r.data?.departmentType||'').toLowerCase()));
  return {name:text(d.am,d.en),total:rows.length,submitted:rows.filter(r=>r.status==='submitted').length,approved:rows.filter(r=>r.status==='approved').length};
 });
 const countryRows=[...countryCounts.entries()].sort((a,b)=>a[0]==='ET'?-1:b[0]==='ET'?1:a[0].localeCompare(b[0]));
 frame(`<div class="v11guide"><strong>${text('የGAIUS Ministry ዋና ዳይሬክተር የዓለምአቀፍ ትዕዛዝ ማዕከል','GAIUS Ministry Main Director — Global Command Center')}</strong><p>${text('ይህ ዳሽቦርድ የሚኒስትሪውን ዓለምአቀፍና ሀገር አቀፍ ሥራ፣ ዋና ቢሮ፣ ማዕከላት፣ ሪፖርቶች፣ አመራር እና ስልታዊ እድገት በአንድ ቦታ ያሳያል። የNational Director የግል ፕሮፋይልና የግል ሰነዶች ግን አይታዩም።','This workspace provides ministry-wide oversight across countries, centers, HQ departments, reporting, leadership and strategic development. The National Director’s personal profile and private files remain inaccessible.')}</p></div>
 <div class="v11tiles">${tile(text('የሚኒስትሪ ማዕከላት','Ministry centers'),centers.length)}${tile(text('የሚኒስትሪው አገሮች','Countries represented'),countryCounts.size)}${tile(text('የጸደቁ ሪፖርቶች','Approved reports'),approved.length)}${tile(text('ለውሳኔ የሚጠብቁ','Pending review'),pending.length)}${tile(text('የጊዜ ገደብ ያለፈባቸው','Overdue actions'),overdue.length)}${tile(text('የተመዘገቡ ፕሮጀክቶች','Recorded initiatives'),initiatives.length)}</div>
 <div class="v11box"><h2>${text('ዓለምአቀፍ የማዕከላት እና የአገር አጠቃላይ እይታ','Global country and center portfolio')}</h2><div class="v11tiles">${countryRows.map(([code,count])=>tile(countryName(code),count,text('ማዕከላት','Centers'))).join('')}</div><p class="v11muted">${text('የአገር መዝገብ በCenter Registry ውስጥ የአገር ኮድ (ISO) በመመዝገብ ይሟላል።','Country coverage is derived from the country codes recorded in the Center Registry.')}</p>${internationalCenters.slice(0,12).map(c=>`<article class="v11record"><b>${escape(c.data?.name||c.name)}</b> · ${escape(countryName(countryCode(c)))} · ${escape(c.data?.level||'')}</article>`).join('')||'<p class="v11muted">No international center registry data yet.</p>'}<div class="v11actions"><button type="button" class="btn" data-v="openKind" data-kind="centers">${text('የአገር / ማዕከል መዝገብ አስተዳድር','Manage country and center registry')}</button><button type="button" class="btn ghost" data-v="openKind" data-kind="visits">${text('የማዕከላት ጉብኝት መዝግብ','Manage center visits')}</button></div></div>
 <div class="v11box"><h2>${text('የዋና ቢሮ ዲፓርትመንቶች አፈጻጸም','HQ departmental performance')}</h2><div class="v11tiles">${tile(text('የHQ ሪፖርቶች','HQ reports'),hqReports.length)}${tile(text('የማዕከላት ሪፖርቶች','Center reports'),centerReports.length)}${tile(text('የአሁኑ አመራር','HQ leaders'),hqLeaders.length)}</div>${departments.map(d=>`<article class="v11record"><b>${escape(d.name)}</b><p>${text('ጠቅላላ','Total')}: ${d.total} · ${text('ቀርቧል','Submitted')}: ${d.submitted} · ${text('ጸድቋል','Approved')}: ${d.approved}</p></article>`).join('')}<div class="v11actions"><button type="button" class="btn" data-v="section" data-section="analytics">${text('የሚኒስትሪ ትንታኔ ክፈት','Open ministry analytics')}</button><button type="button" class="btn ghost" data-v="openKind" data-kind="monthly">${text('የዲፓርትመንት ሪፖርት ክፈት','Review department reports')}</button></div></div>
 <div class="v11box"><h2>${text('የሀገር አመራርና ዓለምአቀፍ ሠራተኞች','Country leadership and international staff')}</h2><div class="v11tiles">${tile(text('የሀገር ዳይሬክተሮች','National directors'),countryDirectors.length)}${tile(text('ዓለምአቀፍ ሠራተኞች','International staff'),internationalStaff.length)}</div>${countryDirectors.map(p=>`<article class="v11record"><b>${escape(p.name)}</b> · ${text('ብሔራዊ ዳይሬክተር','National Director')}<p class="v11muted">${escape(p.department||'')}</p></article>`).join('')||'<p class="v11muted">No national director profile available.</p>'}<div class="v11actions"><button type="button" class="btn ghost" data-v="section" data-section="governance">${text('የአመራር እና ፈቃድ አስተዳደር','Leadership and governance')}</button><button type="button" class="btn ghost" data-v="section" data-section="delegation">${text('ውክልና አስተዳድር','Manage delegation')}</button></div></div>
 <div class="v11box"><h2>${text('ፕሮጀክቶች፣ በጀትና ሀብት ማሰባሰብ','Projects, budget and fundraising')}</h2><div class="v11tiles">${tile(text('የተመዘገቡ ፕሮጀክቶች','Recorded initiatives'),initiatives.length)}${tile(text('የበጀት መረጃ የተመዘገበባቸው','Initiatives with budget data'),budgetRecords)}</div>${initiatives.slice().reverse().slice(0,8).map(r=>`<article class="v11record"><b>${escape(r.data?.title||r.name)}</b><p>${escape(r.status)} · ${escape(r.data?.due||'')}${r.data?.budget!==undefined&&r.data?.budget!==null&&String(r.data.budget).trim()!==''?' · '+fmt(r.data.budget)+' '+escape(r.data?.currency||''):''}</p></article>`).join('')||'<p class="v11muted">No initiative records yet.</p>'}<div class="v11actions"><button type="button" class="btn" data-v="openKind" data-kind="initiatives">${text('ፕሮጀክቶች አስተዳድር','Manage initiatives')}</button><button type="button" class="btn ghost" data-v="openKind" data-kind="tasks">${text('የውሳኔና ተግባር መዝገብ','Manage tasks and decisions')}</button></div></div>
 <div class="v11box"><h2>${text('ስልታዊ አመራርና የድርጅት ልማት','Strategic leadership and ministry development')}</h2><div class="nexusresponsibilities">${[['የስልታዊ ግቦች','directorGoals'],['የሰነድ ኮሚቴና ዋና ሰነዶች','committees'],['ትምህርትና ሥልጠና','teaching'],['የአማካሪ ቦርድ ስብሰባ','advisoryMeetings'],['የውሳኔና ክትትል ሥራዎች','tasks']].map(([label,k])=>`<button type="button" class="nexusaction" data-v="openKind" data-kind="${k}">${text(label,label)} <span>›</span></button>`).join('')}</div></div>
 <div class="v11box"><h2>${text('የMain Director የግል የሥራ ቦታ','Main Director private workspace')}</h2><p class="v11guide">${text('የራስህ ስትራቴጂካዊ ግቦችና የግል መዝገቦች ለአንተ ብቻ ይታያሉ። የNational Director የግል መረጃ አይካተትም።','Your personal strategic goals and private records are visible only to you. The National Director’s personal data is excluded.')}</p><div class="v11tiles">${tile(text('የግል ስትራቴጂካዊ ግቦች','Personal strategic goals'),personalGoals.length)}</div><button type="button" class="btn" data-v="openKind" data-kind="directorGoals">${text('የግል ግቦችን ክፈት','Open my private goals')}</button><button type="button" class="btn ghost" data-v="section" data-section="files">${text('የግል ሰነዶች','Private documents')}</button></div>`);
}
function directorScreen(){
 if(caps().mainDirector){mainDirectorScreen();return;}
 if(!caps().director){section='overview';dashboard();return;}
 const goal=records().filter(r=>r.kind==='directorGoals'&&r.ownerId===my().id),sourceTotal=goal.reduce((sum,r)=>sum+safeNum(r.sourceSnapshot?.budget??r.data?.budget),0);
 const visits=visitCompliance(records()),today=new Date().toISOString().slice(0,10);
 const advisory=records().filter(r=>r.kind==='advisoryMeetings');
 const sourceDocs=records().filter(r=>r.kind==='manuals'&&r.importTag&&r.status!=='archived');
 const month=today.slice(0,7);const personalContacts=advisory.filter(r=>r.data?.engagementType==='individual'&&r.data?.date?.slice(0,7)===month&&r.status==='approved');
 const formal=advisory.filter(r=>r.data?.engagementType==='formal'&&r.status==='approved');
 const responsibilities=[
 [text('የድርጅት ራዕይና መመሪያ','Vision and organizational governance'),'directorGoals'],
 [text('የHQ ክፍሎች ክትትል','HQ departmental reviews'),'monthly'],
 [text('የማዕከላት ጉብኝት','Center leadership visits'),'visits'],
 [text('የመሪዎች እድገትና ተተኪነት','Mentorship and succession'),'succession'],
 [text('የትምህርትና የሰነድ ልማት','Teaching and document development'),'teaching'],
 [text('የአማካሪ ቦርድ ስብሰባ','Advisory board engagement'),'advisoryMeetings'],
 [text('ፋይናንስና ሀብት ማሰባሰብ','Finance and resource mobilization'),'initiatives'],
 [text('አጋርነትና አዲስ ማዕከላት','Partnerships and center establishment'),'tasks']];
 frame(`<div class="v11guide">${text('የNational Director የግል ሥራ መዝገቦች ለባለቤታቸው ብቻ ይታያሉ። ለስልታዊ ዕቅድ ሰነዱ በግል ማስገባት ያስፈልጋል።','National Director personal records are owner-only. The original plan must be imported privately; it is never embedded in public source code.')}</div>
 <div class="v11tiles">${tile(text('የስልታዊ ግቦች','Strategic objectives'),goal.length?goal.length:text('አልተጫነም','Not imported'))}${tile(text('የመጀመሪያው በጀት','Source budget'),goal.length?fmt(sourceTotal)+' ETB':'No data')}${tile(text('በዚህ ወር የተጎበኙ ማዕከላት','Centers meeting visit target'),visits.filter(x=>x.completed).length+' / '+visits.filter(x=>x.frequency).length)}${tile(text('የወሩ የአማካሪ ግንኙነት','Individual advisory contact this month'),personalContacts.length)}</div>
 ${!state.offlineOnly&&my().role==='country_director'&&goal.length===0?`<div class="v11box"><h2>${text('የመጀመሪያውን 16 የ6 ወር እቅዶች አስገባ','Import original 16-objective six-month plan')}</h2><p class="v11guide">${text('የግል JSON ፋይሉን ከChatGPT ውስጥ ወደ መሣሪያህ አውርድ። በPublic GitHub ላይ አትጫን። በእውነተኛ Backend ሲገናኝ ብቻ ይህን ያስገባ።','Select the separate private plan JSON file. Never upload it to the public GitHub repository. Import requires the live authenticated backend.')}</p><form id="nexusPlanImport">${filePickerHTML('nexusPlanFile')}<button class="btn" type="submit" ${store.shared?'':'disabled'}>${text('የግል እቅድ አስገባ','Import privately')}</button></form></div>`:''}
 <div class="v11box"><h2>${text('የምንጭ ሰነዶች ሙሉ ጽሑፍ','Original source document texts')}</h2>
 <p class="v11guide">${text('English Ministry Manual፣ የትምህርት ሂደትና የDirector የ6 ወር ዕቅድ ከWord የተወሰደ ጽሑፍ እዚህ ይጫናል። ኦሪጅናል DOCX ፋይሎቹ ራሳቸው አይጫኑም። የግል JSON በGitHub አታስገባ።','Import source-derived text from the English manual, teaching roadmap and six-month Director plan. The original DOCX files stay private. Never upload the source bundle to public GitHub.')}</p>
 <p><strong>${text('የተጫኑ','Imported')}: ${sourceDocs.length} / 3</strong></p>
 ${sourceDocs.map(r=>`<p>✓ ${escape(r.data.title)} · ${scopeLabel(r.scopeType)}</p>`).join('')}
 ${!state.offlineOnly&&my().role==='country_director'?`<form id="nexusSourceImport">${filePickerHTML('nexusSourceFile')}<button class="btn" type="submit" ${store.shared?'':'disabled'}>${text('የሰነዶቹን ጽሑፍ በግል አስገባ','Import source documents privately')}</button></form>`:''}
 <button type="button" class="btn ghost" data-v="openKind" data-kind="manuals">${text('ሙሉ ሰነዶችን አንብብ','Read full imported documents')}</button></div>
 <div class="v11box"><h2>${text('የዳይሬክተር ዋና ኃላፊነቶች','Director responsibilities')}</h2><div class="nexusresponsibilities">${responsibilities.map(([title,k])=>`<button type="button" class="nexusaction" data-v="openKind" data-kind="${k}">${escape(title)} <span>›</span></button>`).join('')}</div></div>
 <div class="v11box"><h2>${text('የማዕከላት ጉብኝት ዝርዝር','Center visit compliance')}</h2><p class="v11muted">${text('አዲስ አበባ በየወሩ፤ ቢሾፍቱ በሁለት ወር። ማዕከሉ በCenter Registry መመዝገብ አለበት።','Addis Ababa monthly; Bishoftu every two months. Centers must first be entered in the registry.')}</p>${visits.map(x=>`<article class="v11record"><b>${escape(x.name)}</b> · ${x.frequency?x.frequency+' month(s)':text('የጉብኝት ጊዜ አልተወሰነም','Frequency unspecified')}<p>${text('ሁኔታ','Status')}: ${escape(x.status.replaceAll('_',' '))} · ${text('የመጨረሻው ጉብኝት','Last visit')}: ${escape(x.latest||'No data')} · ${text('የቀጣዩ ጊዜ','Due')}: ${escape(x.due||'—')}</p></article>`).join('')||`<p>${text('ማዕከላት ገና አልተመዘገቡም','No center registry data')}</p>`}<button type="button" class="btn" data-v="openKind" data-kind="visits">${text('ጉብኝት መዝግብ','Record visit')}</button></div>
 <div class="v11box"><h2>${text('የአማካሪ ቦርድ ክትትል','Advisory engagement')}</h2><p>${text('የወርሃዊ የአንድ አባል ግንኙነት','Individual monthly contacts')}: ${personalContacts.length}; ${text('መደበኛ የቦርድ ስብሰባዎች','Formal meetings recorded')}: ${formal.length}</p><button type="button" class="btn" data-v="openKind" data-kind="advisoryMeetings">${text('የስብሰባ መዝገብ','Manage meetings')}</button></div>`);
}
function analyticsScreen(){
 if(!caps().director&&!caps().oversight){section='overview';dashboard();return;}
 const all=records();const filter=analysisFilters;
 const base=all.filter(r=>r.kind==='monthly'&&r.status!=='archived');
 const m=base.filter(r=>(!filter.month||r.data.month===filter.month)&&(!filter.center||r.scopeId===filter.center)&&(!filter.department||r.data?.departmentType===filter.department)&&(!filter.ethiopianYear||r.data.ethiopianYear===filter.ethiopianYear)&&(!filter.ethiopianMonth||r.data.ethiopianMonth===filter.ethiopianMonth)&&(!filter.startDate||r.data.activityDate>=filter.startDate)&&(!filter.endDate||r.data.activityDate<=filter.endDate)&&(!filter.focus||r.data.focus===filter.focus)&&(!filter.status||r.status===filter.status));
 const f=all.filter(r=>r.kind==='followups'&&r.status==='approved'&&(!filter.center||r.scopeId===filter.center)&&(!filter.month||r.data.week?.slice(0,7)===filter.month));
 const centers=all.filter(r=>r.kind==='centers').map(x=>x.data.name).filter(Boolean), uniq=[...new Set([...centers,...base.filter(x=>x.scopeType==='center').map(x=>x.scopeId)])].sort();
 const stats=indicators([...m,...f]);
 const comparable=compatiblePlannedActual(m,filter.unit).filter(x=>!filter.center||x.center===filter.center);
 const approved=m.filter(r=>r.status==='approved');
 const targets=comparable.filter(x=>x.ratio!==null);
 const values=stats.byCenter;
 const statuses=[['Draft',m.filter(x=>x.status==='draft').length],['Submitted',m.filter(x=>x.status==='submitted').length],['Approved',approved.length],['Changes requested',m.filter(x=>x.status==='revision_requested').length]];
 const yearOptions=[...new Set(base.map(x=>x.data.ethiopianYear).filter(Boolean))].sort();
 const ethMonthOptions=[...new Set(base.map(x=>x.data.ethiopianMonth).filter(Boolean))].sort();
 const filterSelect=(key,options)=>`<label class="v11field"><span>${escape(key)}</span><select data-analytics-filter="${key}">${opts(options,filter[key]||'')}</select></label>`;
 // Use stable machine field keys to avoid language-dependent filter bindings.
 const select=(key,label,options)=>`<label class="v11field"><span>${escape(label)}</span><select data-analytics-filter="${key}">${opts(options,filter[key]||'')}</select></label>`;
 frame(`<div class="v11guide">${text('ገብተው ከጸደቁ መረጃዎች ብቻ ቻርቶች ይዘጋጃሉ። መረጃ ከሌለ «No Data» ይታያል።','Charts are built only from entered, approved evidence; absent values show No Data.')}</div>
 <div class="v11box"><h2>${text('የመረጃ ማጣሪያ','Analytics filters')}</h2><div class="v11fields">${select('month',text('ወር','Month'),[['',text('ሁሉም','All')],...[...new Set(base.map(x=>x.data.month).filter(Boolean))].sort().reverse().map(x=>[x,x])])}${select('center',text('ማዕከል','Center'),[['',text('ሁሉም','All')],...uniq.map(x=>[x,x])])}${select('department',text('HQ ክፍል','HQ Department'),[['',text('ሁሉም','All')],...HQ_UNITS.map(x=>[x.id,text(x.am,x.en)])])}${select('ethiopianYear',text('የኢትዮጵያ ዓመት','Ethiopian year'),[['',text('ሁሉም','All')],...yearOptions.map(x=>[x,x])])}${select('ethiopianMonth',text('የኢትዮጵያ ወር','Ethiopian month'),[['',text('ሁሉም','All')],...ethMonthOptions.map(x=>[x,x])])}${`<label class="v11field"><span>${text('ከዚህ ቀን','From activity date')}</span><input type="date" data-analytics-filter="startDate" value="${escape(filter.startDate)}"></label><label class="v11field"><span>${text('እስከዚህ ቀን','To activity date')}</span><input type="date" data-analytics-filter="endDate" value="${escape(filter.endDate)}"></label>`}${select('focus',text('የስልታዊ ትኩረት','Focus'),[['',text('ሁሉም','All')],...FOCUS.map(x=>[x[0],text(x[1],x[2])])])}${select('status',text('ሁኔታ','Status'),[['',text('ሁሉም','All')],['draft','Draft'],['submitted','Submitted'],['approved','Approved'],['revision_requested','Changes requested']])}${select('unit',text('ተመሳሳይ የመለኪያ ክፍል','Comparable indicator unit'),[['',text('ምረጥ','Select unit')],...[...new Set(base.map(r=>r.data.indicatorUnit).filter(Boolean))].map(x=>[x,x])])}</div></div>
 <div class="v11tiles">${tile(text('የተመዘገቡ ሪፖርቶች','Reports'),m.length)}${tile(text('የጸደቁ ሪፖርቶች','Approved reports'),approved.length)}${tile(text('ማጽደቅ የሚጠብቁ','Pending approval'),m.filter(r=>r.status==='submitted').length)}${tile(text('ያልተጠቀሰ እቅድ ያላቸው','Approved reports lacking targets'),approved.filter(r=>!r.data.planned&&r.data.planned!==0).length)}</div>
 <div class="v11box"><h2>${text('በእሁድ ተሳትፎ የማዕከላት ንጽጽር','Center Sunday attendance (reported sum)')}</h2>${barList(values)}</div>
 <div class="v11box"><h2>${text('የእሁድ ተሳትፎ የሳምንት አዝማሚያ','Weekly Sunday attendance trend')}</h2>${sundayLine(stats.weekly)}</div>
 <div class="v11box"><h2>${text('ተመሳሳይ የመለኪያ ክፍል፦ እቅድ እና አፈጻጸም','Same-unit plan versus achievement')}</h2>${targets.length?targets.map(x=>`<div class="v11record"><b>${escape(x.activity)}</b><p>${escape(x.center)} · ${x.ratio.toFixed(1)}%</p><div class="nexusdual"><small>${text('የታቀደ','Planned')}: ${fmt(x.planned)}</small><div class="nexusbartrack"><div class="nexusbarfill" style="width:100%;background:#96bca5"></div></div><small>${text('የተከናወነ','Achieved')}: ${fmt(x.achieved)}</small><div class="nexusbartrack"><div class="nexusbarfill" style="width:${Math.min(100,x.ratio)}%"></div></div></div></div>`).join(''):`<p>${text('ተመሳሳይ መለኪያ ምረጥ፤ የሚነጻጸር የጸደቀ መረጃ የለም','Select a comparable indicator unit; no verified matched data.')}</p>`}</div>
 <div class="v11box"><h2>${text('የሪፖርት ሁኔታ','Report statuses')}</h2>${statuses.map(([label,n])=>`<p><b>${escape(label)}</b>: ${fmt(n)}</p>`).join('')}</div>
 ${selectedCenter?`<div class="v11box"><h2>${text('የተመረጠ ማዕከል','Selected center')}: ${escape(selectedCenter)}</h2>${all.filter(r=>r.scopeType==='center'&&r.scopeId===selectedCenter&&['monthly','followups'].includes(r.kind)&&r.status==='approved').map(card).join('')||'<p>No Data</p>'}</div>`:''}`);
}
async function render(){if(!active)return;
 root.dataset.connection=state.offlineOnly?'offline':'online';
 if(state.offlineOnly){state=vault.offlineState(my().id)||{me:{id:my().id},offlineOnly:true,v11:{records:[],files:[],capabilities:{}}};}
 const appNow=localLang();launch.textContent='✦ '+(isCenterAccount(my())?text('የማዕከል ሥራ','Center workspace'):(appNow==='am'?'ጋይዮስ ኔክሰስ':'Gaius Nexus'));
 window.dispatchEvent(new Event('gaius:nexus-governance-close'));
 if(!availableSections().includes(section)){section=state.offlineOnly?'offline':availableSections().includes('overview')?'overview':availableSections()[0];editing=null;}
 if(editing){const fresh=records().find(r=>r.id===editing.id);if(!fresh||!fresh.actions?.edit||fresh._v!==editing._v)editing=null;}
 if(state.offlineOnly&&section==='files')await offlineFilesScreen();else if(state.offlineOnly&&['governance','delegation'].includes(section))onlineRequiredScreen();else if(section==='cachedLegacy')cachedLegacyScreen();else if(section==='governance'||section==='delegation'){frame('<div id="v11GovernanceMount"></div>');window.dispatchEvent(new CustomEvent('gaius:nexus-governance-open',{detail:{tab:section==='delegation'?'grants':requestedGovernanceTab}}));}else if(section==='director')directorScreen();else if(section==='analytics')analyticsScreen();else if(section==='overview')dashboard();else if(section==='records')recordsScreen();else if(section==='files')filesScreen();else if(section==='offline')await offlineScreen();else reference();
 requestedGovernanceTab=null;
 if(state.offlineOnly&&!state.extended)alertMsg(text('ያለ ኢንተርኔት የረቂቅ ሁኔታ ብቻ ነው።','Offline draft-only mode; enable extended workspace online for cached records.'));
 void loadMediaPreviews();}
async function loadMediaPreviews(){
 const images=Array.from(root.querySelectorAll('img[data-v11-media]'));
 // Limit concurrent private downloads; don't block the page or retain old blob URLs.
 const epoch=viewEpoch;
 async function next(){while(images.length&&active&&epoch===viewEpoch){const img=images.shift();if(!img.isConnected)continue;
 const f=state?.v11?.files?.find(f=>f.id===img.dataset.v11Media);if(!f||!f.type.startsWith('image/'))continue;
 try{const blob=await store.downloadFile(f.id);if(!img.isConnected||epoch!==viewEpoch||!active)continue;
 const url=URL.createObjectURL(blob);img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url;img.hidden=false;setTimeout(()=>URL.revokeObjectURL(url),120000);}catch{}}}
 await Promise.all([next(),next(),next()]);
}
async function update(reuse=false){const epoch=viewEpoch;await load(reuse);if(epoch!==viewEpoch||!active)return;await render();}
async function withBusy(fn){if(queueBusy)return;queueBusy=true;root.inert=true;root.setAttribute('aria-busy','true');try{await fn();}catch(e){alertMsg(e.message,true);}finally{queueBusy=false;root.inert=false;root.removeAttribute('aria-busy');}}
function serializedForm(){const form=$('v11form');if(!form.reportValidity())return null;
 const selected=$('v11AuthorizedScope');const target=selected&&!editing?caps().createScopes?.[kind]?.[Number(selected.value)]:null;
 const payload={kind,scopeType:target?.scopeType||$('v11Scope').value,scopeId:target?.scopeId||$('v11ScopeId').value.trim(),data:state.offlineOnly&&editing?{...editing.data}:{}};
 for(const el of form.querySelectorAll('[data-field]'))payload.data[el.dataset.field]=el.value;
 if(editing){payload.id=editing.id;payload.version=editing._v;}
 return payload;
}
async function saveRecord(){
 const data=serializedForm();if(!data)return;
 const requestId=crypto.randomUUID(),owner=my().id;
 async function queue(){await vault.queueDraft(owner,data,requestId);if(!active||owner!==my().id)return;state=vault.offlineState(owner)||{me:{id:owner},offlineOnly:true,v11:{records:[],files:[],capabilities:{}}};editing=null;section='offline';await render();alertMsg(text('በመሣሪያው በጥበቃ ተቀምጧል።','Encrypted draft saved on this device; not submitted.'));}
 if(store.shared&&(state.offlineOnly||!navigator.onLine)){await queue();return;}
 try{await store.command('v11.save',data,requestId);editing=null;reportModeSelection='';await update();alertMsg(text('ረቂቅ ተቀምጧል','Draft saved'));}
 catch(e){if(e.message==='offline'&&store.shared){await queue();return;}throw e;}
}

async function transition(id,decision){const item=records().find(r=>r.id===id);if(!item)throw Error('missing');
 let note='';if(decision==='revision_requested')note=prompt(text('የማሻሻያ ምክንያት ጻፍ','Describe required changes'))||'';
 if(decision==='archive'&&!confirm(text('ወደ ማህደር ልታስገባ?','Archive this record?')))return;
 if(state.offlineOnly||!navigator.onLine){await vault.queueDraft(my().id,{kind:item.kind,id,version:item._v,intent:'transition',decision,note});section='offline';await render();alertMsg(text('ውሳኔው የServer ማረጋገጫ ይጠብቃል።','Decision queued; server confirmation required.'));return;}
 const result=await store.command('v11.transition',{id,version:item._v,decision,note});await update();
 if(decision==='revise'){kind=item.kind;editing=records().find(r=>r.id===result.id);section='records';render();}
 else alertMsg(text('ሁኔታው ተቀይሯል','Status updated'));
}
function exportRecord(id,format){const item=records().find(x=>x.id===id);if(!item)throw Error('missing');
 const def=V11_KINDS[item.kind];const title=item.data.title||item.data.activity||def.en;
 const rows=[[text('የሪፖርት ዓይነት','Type'),text(def.am,def.en)],[text('ሁኔታ','Status'),statusText(item.status)],[text('የክፍል/ማዕከል መረጃ','Unit'),item.scopeType+' / '+item.scopeId],[text('አቅራቢ','Submitted by'),item.ownerName],...def.fields.map(f=>[text(f[1],f[2]),item.data[f[0]]])];
 const name=validFileName(title)+'.'+format;saveDownload(format==='pdf'?makePdf(title,rows):makeDocx(title,rows),name);
}
function exportBatch(format){
  const month=$('v11ExportMonth')?.value||'',source=$('v11ExportSource')?.value||'all',department=$('v11ExportDepartment')?.value||'',center=$('v11ExportCenter')?.value||'',mode=$('v11ExportMode')?.value||'all';
  const items=records().filter(r=>r.kind==='monthly'&&r.status!=='archived'&&(!month||r.data?.month===month)&&(source==='all'||r.scopeType===source)&&(!department||departmentKey(r.data?.departmentType||r.scopeId)===department)&&(!center||r.scopeType==='center'&&r.scopeId===center)&&(mode==='all'||(r.data?.reportMode||(r.scopeType==='center'?'center_submission':'department_performance'))===mode)).sort((a,b)=>String(a.scopeId).localeCompare(String(b.scopeId))||String(a.data?.month||'').localeCompare(String(b.data?.month||'')));
 if(!items.length)throw Error(text('አውርድ የሚቻል ሪፖርት የለም','No authorized reports to export'));
 const rows=[];
 for(const item of items){const def=V11_KINDS.monthly;rows.push([text('ሪፖርት','Report'),item.data.title||item.data.activity||'—'],[text('ሪፖርት ወር','Reporting month'),item.data.month||'—'],[text('HQ ክፍል','HQ department'),item.data.departmentType||item.scopeId],[text('የመረጃ ምንጭ','Source'),item.scopeType+' / '+item.scopeId],[text('ሁኔታ','Status'),statusText(item.status)],...def.fields.filter(f=>!['title','month','departmentType','reportMode'].includes(f[0])).map(f=>[text(f[1],f[2]),item.data?.[f[0]]??'—']),['—','—']);}
 const title=text('የተፈቀዱ ወርሃዊ ሪፖርቶች','Authorized monthly reports');
 saveDownload(format==='pdf'?makePdf(title,rows):makeDocx(title,rows),'GAIUS-monthly-reports.'+format);
}
function exportLegacy(i,format){const item=window.GAIUS_V10.originals[i];if(!item)return;
 const title=localLang()==='am'?item.amTitle:item.enTitle;
 const rows=[['Original reporting period','October 2026'],['Source','GAIUS v10 archived original'],['Full original report',localLang()==='am'?item.am:item.en]];
 saveDownload(format==='pdf'?makePdf(title,rows):makeDocx(title,rows),validFileName(title)+'.'+format);
}
let syncing=false;
async function sync(){
 if(syncing||!navigator.onLine||!store.shared||!vault.vaultUnlocked(my().id))return;
 if(!store.hasSession()){alertMsg(text('ለማመሳሰል እንደገና ይግቡ። ረቂቆቹ ተጠብቀዋል።','Sign in again to sync. Your encrypted drafts are retained.'),true);return;}
 syncing=true;const owner=my().id;let count=0,blocked=0;
 try{
  const live=await store.state();if(live.me.id!==owner||live.onboarding)throw Error('forbidden');
  await vault.refreshVault(live);
  for(const draft of await vault.listDrafts(owner)){
   if(!store.hasSession()||!vault.vaultUnlocked(owner))break;
   try{const p=draft.payload;
    if(p.kind?.startsWith('legacy')){
     const route={legacyReport:'report.save',legacyPlan:'plan.save',legacyProject:'record.save',legacyAnnouncement:'record.save',legacyDocument:'record.save',legacyComment:'comment.save',legacyReview:'review'}[p.kind];if(!route)throw Error('unknown');
     const payload={...p.data,...(p.id?{id:p.id,version:p.version,...(['legacyReport','legacyPlan'].includes(p.kind)?{reviewVersion:p.reviewVersion}:{})}:{}),...(route==='record.save'?{bucket:legacyBucket[p.kind]}:{})};
     await store.command(route,payload,draft.requestId);await vault.deleteDraft(owner,draft.id);count++;continue;
    }
    await store.command(p.intent==='transition'?'v11.transition':p.kind==='mondayAttendance'?'record.save':'v11.save',p.intent==='transition'?{id:p.id,version:p.version,decision:p.decision,note:p.note}:p.kind==='mondayAttendance'?{bucket:'attendance',...p.data,...(p.id?{id:p.id,version:p.version}:{})}:p,draft.requestId);await vault.deleteDraft(owner,draft.id);count++;}
   catch(e){let err=e,fields=[];if(e.message==='conflict'&&draft.base&&draft.payload.id&&!draft.payload.intent&&!draft.payload.kind?.startsWith('legacy')){
    try{const fresh=await store.state();if(fresh.me.id!==owner||!vault.vaultUnlocked(owner))throw Error('forbidden');
     const merged=vault.mergeOfflineEdit(draft,fresh.v11?.records?.find(r=>r.id===draft.payload.id));fields=merged?.conflicts||[];
     if(merged?.payload){await store.command('v11.save',merged.payload,draft.requestId);await vault.deleteDraft(owner,draft.id);count++;continue;}
    }catch(mergeError){err=mergeError;}
   }
   blocked++;await vault.markDraftError(owner,draft.id,err.message,fields);if(['offline','expired','pending','removed'].includes(err.message))break;}
  }
  if(active&&my().id===owner){await update();alertMsg(text('የተመሳሰሉ','Synced')+': '+count+' · '+text('የቀሩ','Retained for review')+': '+blocked,blocked>0);}
 }finally{syncing=false;}
}
async function syncLegacy(){
 if(!navigator.onLine||state.offlineOnly||!store.hasSession())throw Error('offline');
 const owner=my().id,live=await store.state();if(live.me.id!==owner)throw Error('forbidden');
 for(const draft of await pending()){const {id,ownerId,createdAt,isLocal,...payload}=draft;await store.command('v11.save',payload,id);await draftDelete(id);}
 await update();
}
window.addEventListener('online',()=>{if(!active)return;if(root.querySelector('#v11form:focus-within,.legacyOfflineForm:focus-within,.legacyOfflineReview:focus-within,.legacyOfflineComment:focus-within')){alertMsg(text('በመጀመሪያ የሚሞሉትን ቅጽ ያስቀምጡ።','Connection restored; save your current form before syncing.'));return;}if(!store.hasSession()){section='offline';void render();return;}void (async()=>{await update();if(vault.vaultUnlocked(my().id))await sync();})().catch(e=>alertMsg(e.message,true));});
function enforceOfflineExpiry(){if(!active||!state?.offlineOnly)return;const current=vault.offlineState(my().id);if(!current&&state.snapshotAt||current&&(current.v11.records.length!==records().length||Object.keys(current.v11.capabilities.createScopes).length!==Object.keys(caps().createScopes||{}).length||current.offlineFiles.length!==(state.offlineFiles||[]).length||current.directory.length!==(state.directory||[]).length||current.mondayRecords.length!==(state.mondayRecords||[]).length)){editing=null;mondayEdit=null;void render();}}
setInterval(enforceOfflineExpiry,30000);
document.addEventListener('visibilitychange',()=>{if(document.hidden||!active||!store.shared)return;enforceOfflineExpiry();if(root.querySelector('#v11form,.legacyOfflineForm,.legacyOfflineReview,.legacyOfflineComment'))return;if(state?.offlineOnly&&!navigator.onLine){void render();return;}if(navigator.onLine&&store.hasSession()&&!syncing&&vault.vaultUnlocked(my().id))void sync().catch(e=>alertMsg(e.message,true));});
window.addEventListener('offline',()=>{if(active&&store.shared){if(root.querySelector('#v11form,.legacyOfflineForm,.legacyOfflineReview,.legacyOfflineComment')){alertMsg(text('ግንኙነት ተቋርጧል፤ Offline ከነቃ ረቂቅዎን ያስቀምጡ።','Connection lost. Save your current form if offline storage is enabled.'));return;}void update().catch(e=>alertMsg(e.message,true));}});
window.addEventListener('gaius:nexus-session-cleared',()=>vault.lockVault());

root.addEventListener('submit',e=>{e.preventDefault();withBusy(async()=>{
 if(e.target.matches('.legacyOfflineForm,.legacyOfflineReview,.legacyOfflineComment')){
  const form=e.target,d=Object.fromEntries(new FormData(form)),meta=form.dataset;
  let payload;
  if(form.matches('.legacyOfflineReview'))payload={kind:'legacyReview',data:{...d,kind:meta.kind,id:meta.id,version:Number(meta.version),reviewVersion:Number(meta.reviewVersion)}};
  else if(form.matches('.legacyOfflineComment'))payload={kind:'legacyComment',data:{...d,reportId:meta.id,visible:true}};
  else payload={kind:meta.kind,data:d,...(meta.id?{id:meta.id,version:Number(meta.version),...(['legacyReport','legacyPlan'].includes(meta.kind)?{reviewVersion:Number(meta.reviewVersion)}:{})}:{})};
  await vault.queueDraft(my().id,payload);legacyEdit=null;await render();alertMsg(text('በመሣሪያው ላይ ረቂቁ ተቀምጧል።','Encrypted draft saved; pending sync.'));return;
 }
 if(e.target.id==='offlineReauth'){const owner=my().id;const d=Object.fromEntries(new FormData(e.target));await store.login(d,{expectedOwner:owner});await update();window.dispatchEvent(new Event('gaius:online-restored'));if(vault.vaultUnlocked(owner))await sync();else alertMsg(text('የOffline ማከማቻዎን ክፈቱና ረቂቆቹን ያመሳስሉ።','Unlock the offline vault to sync saved drafts.'));return;}
 if(e.target.id==='offlinePolicyForm'){if(state.offlineOnly||!caps().director)throw Error('forbidden');const values=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,Number(v)]));await store.command('offline.policy.save',{values,version:Number(e.target.dataset.version)});await update();alertMsg(text('ቅንብሩ ተቀምጧል','Offline policy saved'));return;}
 if(e.target.id==='offlineMonday'){const data=Object.fromEntries(new FormData(e.target));await vault.queueDraft(my().id,{kind:'mondayAttendance',data:{...data,programType:'regular'},...(mondayEdit?{id:mondayEdit.id,version:mondayEdit._v}:{})});mondayEdit=null;await render();if(navigator.onLine&&!state.offlineOnly)await sync();return;}
 if(e.target.id==='offlineUnlock'){const owner=my().id,pass=$('offlinePassphrase').value;const live=state.offlineOnly?null:await store.state();if(live&&live.me.id!==owner)throw Error('Session changed');await vault.unlockVault(owner,pass,live);if(live)localStorage.setItem('gaius.offline.device',JSON.stringify({at:Date.now(),me:{id:owner}}));if(state.offlineOnly){state=vault.offlineState(owner)||state;}if(!state.offlineOnly&&(await vault.listDrafts(owner)).length)await sync();else await render();return;}
 if(e.target.id==='v11form')await saveRecord();
 if(e.target.id==='nexusSourceImport'){
  if(my().role!=='country_director'||!store.shared)throw Error('directorPrivateImportRequired');
  const file=$('nexusSourceFile')?.files?.[0];
  if(!file||file.size>300000)throw Error('sourceDocumentBundleInvalid');
  const bundle=JSON.parse(await file.text());
  if(bundle?.schema!=='gaius-private-source-documents-v1'||!Array.isArray(bundle.documents)||bundle.documents.length!==3)throw Error('invalidSource');
  if(!confirm(text('ሦስቱን የWord ሰነዶች ጽሑፍ ወደ የተጠበቀ መዝገብ ልጫን?','Import three extracted source documents into the protected workspace?')))return;
  const result=await store.command('v11.importSourceDocs',{bundle});
  kind='manuals';editing=null;section='records';
  await update();
  alertMsg(text('አዲስ የተጫኑ','Imported')+': '+result.count+' · '+text('ቀድሞ የነበሩ','Already present')+': '+result.skipped.length);
 }
 if(e.target.id==='nexusPlanImport'){
  if(!store.shared)throw Error(text('የግል ዕቅድ ለማስገባት የተጠበቀ Backend ያስፈልጋል','Secure backend is required for private import'));
  const file=$('nexusPlanFile')?.files?.[0];if(!file||file.size>150000)throw Error('Invalid private plan file');
  const plan=JSON.parse(await file.text());
  if(!confirm(text('16ቱን ዕቅዶች ወደ የግል መዝገብህ ልጫን?','Import 16 goals into your personal workspace?')))return;
  const result=await store.command('v11.importDirectorPlan',{plan});await update();alertMsg(text('የተጫኑ ግቦች','Imported objectives')+': '+result.count);
 }
 if(e.target.matches('form.v11FileGrants')){
  if(!caps().director)throw Error('forbidden');
  const id=e.target.dataset.fileId;
  const allowedUserIds=[...e.target.querySelectorAll('input[name="allowedUser"]:checked')].map(x=>x.value);
  await store.command('v11.filePermissions',{id,allowedUserIds});
  await update();alertMsg(text('የሰነዱ ፈቃድ ተቀምጧል','Document access saved'));return;
 }
 if(e.target.id==='v11Upload'){
  if(state.services?.mediaUploads!==true)throw Error(text('Cloudflare R2 ማከማቻ አልተዋቀረም','Private media storage is unavailable'));
  const file=$('v11File')?.files?.[0];if(!file)throw Error(text('መጀመሪያ ፋይል ምረጥ','Choose a file first'));if(file.size>(state.services.maxFileBytes||10485760))throw Error(text('የፋይሉ መጠን ከገደቡ በላይ ነው','File exceeds the storage size limit'));const selected=$('v11UploadTarget');const target=selected?caps().uploadScopes?.[Number(selected.value)]:null;const result=await store.uploadFile(file,target?.scopeType||$('v11FileScope').value,target?.scopeId||$('v11FileUnit').value);
  await update();alertMsg(text('ፋይሉ ማጽደቅ ይጠብቃል','Upload pending approval')+' #'+result.id);
 }
});});
root.addEventListener('change',e=>{
 if(e.target.id==='legacyOfflineMonth'){legacyMonth=e.target.value;void render();return;}
 if(e.target?.matches?.('input[type="file"]')){
  const file=e.target.files?.[0],notice=root.querySelector('[data-file-status="'+e.target.id+'"]');
  if(notice){
   const json=e.target.id==='nexusSourceFile'||e.target.id==='nexusPlanFile';
   const wrong=!!file&&json&&!/\.json$/i.test(file.name);
   notice.textContent=!file?text('ፋይል አልተመረጠም','No file selected'):wrong?text('JSON ብቻ ምረጥ፦ ','Choose a .json file: ')+file.name:text('የተመረጠ፦ ','Selected: ')+file.name+' ('+Math.ceil(file.size/1024)+' KB)';
   notice.classList.toggle('v11pickerError',wrong);
  }
  return;
 }
 if(e.target.dataset.analyticsFilter){analysisFilters[e.target.dataset.analyticsFilter]=e.target.value;selectedCenter='';render();return;}
 if(e.target.id==='v11FileScope'){const unit=$('v11FileUnit');if(unit)unit.value=e.target.value==='personal'?my().id:e.target.value==='organization'?'org':'';return;}
 if(e.target.id==='v11DepartmentType'){const group=$('v11DeptExtras');if(group){group.innerHTML=(NEXUS_DEPARTMENT_FIELDS[e.target.value]||[]).map(f=>field(f,editing?.data?.[f[0]]??'')).join('');}return;}
  if(e.target.id==='v11ReportMode'){reportModeSelection=e.target.value;render();return;}
 if(e.target.id==='v11Kind'){kind=e.target.value;editing=null;render();}else if(e.target.id==='v11Scope'){const x=$('v11ScopeId');if(x)x.value=e.target.value==='personal'?my().id:e.target.value==='hq'?my().department||'':e.target.value==='center'?my().center||'':'org';}});
root.addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;
 withBusy(async()=>{const op=b.dataset.v,id=b.dataset.id;
 if(op==='reconnect'){if(!navigator.onLine)throw Error('offline');if(!store.hasSession()){section='offline';await render();alertMsg(text('ለማመሳሰል Online ይግቡ።','Sign in online to sync; drafts are retained.'));return;}await update();if(vault.vaultUnlocked(my().id))await sync();return;}
 if(op==='extended'){if(state.offlineOnly||!store.hasSession())throw Error('offline');const live=await store.state();if(live.me.id!==my().id)throw Error('forbidden');if(b.dataset.enable==='yes'&&!confirm(text('ይህ የግል የታመነ መሣሪያ ነው?','Enable encrypted offline records on this trusted device?')))return;await vault.setExtendedWorkspace(live,b.dataset.enable==='yes');await render();return;}
 if(op==='editMonday'){mondayEdit=state.mondayRecords?.find(r=>r.id===id);if(!mondayEdit)throw Error('missing');section='offline';await render();return;}
 if(op==='legacyTab'&&section==='cachedLegacy'){legacyTab=b.dataset.page;legacyEdit=null;await render();return;}
 if(op==='legacyEdit'){legacyEdit={kind:b.dataset.kind,id};await render();root.querySelector('.legacyOfflineForm[data-kind="'+b.dataset.kind+'"]')?.scrollIntoView({block:'start'});return;}
 if(op==='legacyCancel'){legacyEdit=null;await render();return;}
 if(op==='close'&&state.offlineOnly){
  legacyTab='dashboard';legacyMonth='';
  if(availableSections().includes('cachedLegacy')){
   editing=null;
   section='cachedLegacy';
   await render();
  }else{
   section='offline';
   editing=null;
   await render();
   alertMsg(text('ነባር ገጾችን ለመክፈት Online ይግቡ። የተፈቀዱ መዝገቦችን Offline ለማየት ሙሉ Offline የሥራ ቦታውን Online ሳሉ ያንቁ።','Sign in online to open existing pages. To see eligible saved records offline, enable the extended workspace while online.'));
  }
  return;
 }
 if(op==='close'){close();return;}
 if(op==='showCenter'){selectedCenter=b.dataset.center;section='analytics';render();return;}
 if(op==='openKind'){reportModeSelection='';if(state.offlineOnly&&!myAvailableKinds().includes(b.dataset.kind)&&!state.onlineKinds?.includes(b.dataset.kind))throw Error(text('ይህ ክፍል Online ይፈልጋል','This module requires online access'));kind=b.dataset.kind;editing=null;section='records';await render();return;}
 if(op==='completeVisit'){if(state.offlineOnly)throw Error('offline');const item=records().find(r=>r.id===id);if(!item)throw Error('missing');if(!item.data.actualDate||!item.data.observations)throw Error(text('መጀመሪያ የተጎበኘበትን ቀንና የታዩትን ነገሮች በEdit ሙላ','Edit visit to enter actual date and observations first'));await store.command('v11.completeVisit',{id,version:item._v,actualDate:item.data.actualDate,observations:item.data.observations});await update();return;}
 if(op==='section'){if(!availableSections().includes(b.dataset.section))return;section=b.dataset.section;editing=null;if(state.offlineOnly){await render();return;}await update(true);return;}
 if(op==='cancel'){editing=null;reportModeSelection='';render();return;}
 if(op==='edit'){reportModeSelection='';const obj=records().find(r=>r.id===id);if(!obj)throw Error('missing');if(!obj.actions?.edit)throw Error('forbidden');kind=obj.kind;editing=obj;section='records';render();root.querySelector('#v11form')?.scrollIntoView({block:'start'});return;}
 if(op==='transition'){await transition(id,b.dataset.decision);return;}
 if(op==='export'){exportRecord(id,b.dataset.as);return;}
  if(op==='exportBatch'){exportBatch(b.dataset.as);return;}
 if(op==='legacy-export'){exportLegacy(Number(b.dataset.legacy),b.dataset.as);return;}
 if(op==='offlineSignIn'){section='offline';await render();return;}
 if(op==='sync'){await sync();return;}
 if(op==='syncLegacy'){await syncLegacy();return;}
 if(op==='lockOffline'){mondayEdit=null;legacyEdit=null;vault.lockVault();if(state.offlineOnly){state={me:{id:my().id},offlineOnly:true,v11:{records:[],files:[],capabilities:{}}};}await render();return;}
 if(op==='dropEncrypted'){if(confirm(text('ረቂቁን ልሰርዝ?','Discard this unsynced draft?'))){await vault.deleteDraft(my().id,id);await render();}return;}
 if(op==='dropDraft'){if(confirm(text('ያልተላከ ረቂቅ ልሰርዝ?','Delete the unsynced local draft?'))){await draftDelete(id);await render();}return;}
 if(op==='fileReview'){if(b.dataset.decision==='removed'&&!confirm(text('ፋይሉ ከR2 ማከማቻ ይሰረዛል። ለመቀጠል እርግጠኛ ነህ?','The file will be deleted from storage. Continue?')))return;await store.command('v11.fileReview',{id,decision:b.dataset.decision});await update();alertMsg('Updated');return;}
 if(op==='previewFile'){
   const f=state.v11.files.find(x=>x.id===id);if(!f)throw Error('missing');
   const host=$('v11filepreview');if(!host)return;
   if(previewUrl)URL.revokeObjectURL(previewUrl);
   const blob=await store.downloadFile(id);
   previewUrl=URL.createObjectURL(blob);
   host.hidden=false;host.replaceChildren();
   const title=document.createElement('h2');title.textContent=f.name;host.append(title);
   const close=document.createElement('button');close.className='btn ghost';close.type='button';close.textContent=text('ቅድመ እይታ ዝጋ','Close preview');
   close.onclick=()=>{host.replaceChildren();host.hidden=true;if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}};
   host.append(close);
   if(f.type.startsWith('image/')){const img=document.createElement('img');img.src=previewUrl;img.alt=f.name;img.className='v11previewImage';host.append(img);}
   else{const frame=document.createElement('iframe');frame.src=previewUrl;frame.title=f.name;frame.className='v11previewFrame';frame.setAttribute('sandbox','');host.append(frame);}
   host.scrollIntoView({block:'start',behavior:'smooth'});return;
  }
 if(op==='fileOfflinePolicy'){if(state.offlineOnly||!caps().director)throw Error('forbidden');const f=state.v11.files.find(f=>f.id===id);if(!f)throw Error('missing');if(!f.offlineAllowed&&!confirm(text('ይህ ሰነድ ሚስጥራዊ የግል መረጃ፣ የልጆች መረጃ ወይም የምክር መረጃ አልያዘም?','Confirm this document contains no confidential personal, child or counseling information.')) )return;await store.command('v11.fileOfflinePolicy',{id,enabled:!f.offlineAllowed,version:f.updatedAt||f.createdAt});await update();return;}
 if(op==='cacheFile'){if(state.offlineOnly||!store.hasSession())throw Error('offline');const owner=my().id,live=await store.state();if(live.me.id!==owner||!live.v11.files.some(f=>f.id===id&&f.offlineAllowed))throw Error('forbidden');await vault.refreshVault(live);const blob=await store.downloadFile(id);await vault.cacheFile(owner,id,blob);alertMsg(text('በEncryption ተቀምጧል','Encrypted offline copy saved'));return;}
 if(op==='readCachedFile'){if(!confirm(text('ከVault ውጭ ያልተመሰጠረ ቅጂ ይፈጠራል። ልቀጥል?','Download creates an unencrypted copy outside the vault. Continue?')))return;const f=await vault.readCachedFile(my().id,id);saveDownload(f.blob,f.name);return;}
 if(op==='removeCachedFile'){await vault.removeCachedFile(my().id,id);await render();return;}
 if(op==='download'){const file=state.v11.files.find(f=>f.id===id);const blob=await store.downloadFile(id);saveDownload(blob,file?.name||'GAIUS-file');return;}
 });});
