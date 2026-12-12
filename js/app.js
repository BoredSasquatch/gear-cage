/* Gear Cage screens and interactions. */
(function(){
"use strict";
const St=window.GCStore, S=St.S, G=window.GC, CSV=window.GCCsv, CFG=window.GC_CONFIG||{};
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LSx={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d;}catch(e){return d;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};

/* ---------- formatting ---------- */
/* money(n): a value already in the display currency. moneyIn(v,cur): a stored price in its own currency, with the converted amount after it. */
function fmtCur(n,cur){if(n===null||n===undefined||n===""||isNaN(n))return"—";n=Number(n);if(cur==="LKR")n=Math.round(n);else n=Math.round(n*100)/100;const whole=Math.round(n)===n;
  try{return new Intl.NumberFormat(undefined,{style:"currency",currency:cur,currencyDisplay:cur==="LKR"?"code":"symbol",minimumFractionDigits:whole?0:2,maximumFractionDigits:whole?0:2}).format(n);}
  catch(e){return cur+" "+n.toFixed(whole?0:2);}}
function money(n){return fmtCur(n,G.dispCur());}
/* Summary tiles: the full amount on wide screens, a short form (LKR 53.9M) on phones so big totals fit. */
function shortCur(n,cur){if(n===null||n===undefined||isNaN(n))return"—";n=Number(n);const a=Math.abs(n);if(a<100000)return fmtCur(n,cur);
  try{return new Intl.NumberFormat("en-US",{style:"currency",currency:cur,currencyDisplay:cur==="LKR"?"code":"symbol",notation:"compact",maximumFractionDigits:1}).format(n);}
  catch(e){const u=a>=1e9?["B",1e9]:a>=1e6?["M",1e6]:["K",1e3];return cur+" "+(n/u[1]).toFixed(1).replace(/\.0$/,"")+u[0];}}
function kpiMoney(n){const cur=G.dispCur(),full=fmtCur(n,cur),short=shortCur(n,cur);
  return full===short?full:`<span class="v-full">${full}</span><span class="v-short" title="${esc(full)}">${short}</span>`;}
function moneyIn(v,cur){if(v===null||v===undefined||v==="")return"—";cur=cur==="USD"?"USD":"LKR";const s=fmtCur(v,cur);
  if(cur===G.dispCur())return s;const c=G.toDisp(v,cur);return c?`${s} (≈ ${money(c)})`:`${s} (set an exchange rate to convert)`;}
function fmtDate(s){if(!s)return"—";const d=G.parseD(s);if(!d||isNaN(d))return"—";return d.toLocaleDateString(undefined,{weekday:undefined,day:"numeric",month:"short",year:d.getFullYear()===new Date().getFullYear()?undefined:"numeric"});}
function fmtWhen(s){if(!s)return"";const d=new Date(s);const mins=Math.round((Date.now()-d)/6e4);
  if(mins<1)return"just now";if(mins<60)return mins+" min ago";if(mins<1440&&d.getDate()===new Date().getDate())return d.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
  return d.toLocaleDateString(undefined,{day:"numeric",month:"short"})+" "+d.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});}
function toast(msg,kind){const t=document.createElement("div");t.className="toast "+(kind||"");t.textContent=msg;$("#toasts").appendChild(t);while($("#toasts").children.length>3)$("#toasts").firstChild.remove();setTimeout(()=>t.remove(),kind==="bad"?4500:2800);}
const chip=(txt,k)=>`<span class="chip ${k||""}">${esc(txt)}</span>`;
const statusChip=s=>{const x=G.STATUS[s]||G.STATUS.available;return chip(x[0],x[1]);};
const jobChip=j=>{const x=G.JOB_STATUS[j.status]||["",""];return chip(isOverdue(j)?`${G.diffDays(j.due_on,G.today())}d overdue`:x[0],isOverdue(j)?"bad":x[1]);};
const tagHTML=i=>i?`<span class="tag ${i.is_case?"case":""}">${esc(i.tag)}</span>`:"";
/* item name, plus "bag of 6" for a counted bag or box */
const nameHTML=i=>i?`<b>${esc(i.name)}</b>${G.qtyOf(i)>1?` <span class="chip">bag of ${G.qtyOf(i)}</span>`:""}`:"";
/* Equipment photos: a small square thumbnail beside the item wherever it's listed; tap for the full photo. */
const photoUrl=(i,thumb)=>St.photoUrl(i,thumb);
function thumbHTML(i,placeholder){if(!i)return"";
  if(i.photo_path)return `<img class="thumb" src="${esc(photoUrl(i,true))}" alt="" loading="lazy" data-act="photo" data-id="${i.id}">`;
  if(!placeholder)return"";
  return canWrite()?`<button type="button" class="thumb ph add" data-act="photo-add" data-id="${i.id}" aria-label="Add a photo of ${esc(i.name)}" title="Add photo">${IC.cam}</button>`:`<span class="thumb ph" aria-hidden="true">${IC.cam}</span>`;}
const isOverdue=j=>(j.status==="out"||j.status==="wrapped")&&j.due_on&&G.diffDays(j.due_on,G.today())>0;
const canWrite=()=>S.me&&(S.me.role==="admin"||S.me.role==="crew");
/* Admins see costs, ownership, import/export and people. "View as crew" lets an admin see the app exactly as crew do.
   The database enforces the same split (update 4): crew never receive costs or ownership, and can't delete. */
const realAdmin=()=>!!(S.me&&S.me.role==="admin");
const isAdmin=()=>realAdmin()&&!UI.viewAsCrew;
const showFin=()=>isAdmin();
const CHECK='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3.2 3L13 4.5"/></svg>';
const IC={
  play:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
  home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
  jobs:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h18v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 9l2-5 16 0-2 5M8 4l-2 5M13 4l-2 5M18 4l-2 5"/></svg>',
  scan:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M7 12h10"/></svg>',
  gear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 12h18"/></svg>',
  more:'<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  cam:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><rect x="8" y="8" width="8" height="8" rx="1"/></svg>'
};

/* ---------- UI state and routing ---------- */
const UI={viewAsCrew:LSx.get("gc-view-as-crew",false),v:"home",id:null,inputs:{},jobFilter:"active",gearCat:"",gearStatus:"",mFilter:"open",jobMode:{},wrapCase:LSx.get("gc-wrapcase",{}),ack:{},labelSel:new Set(),labelLayout:LSx.get("gc-label-layout","medium"),labelSkip:0,labelFilter:"",audit:null,auditTicks:new Set(),auditFound:[],paAll:false};
const M={};
const VIEWS={home:vHome,jobs:vJobs,job:vJob,gear:vGear,item:vItem,kits:vKits,maint:vMaint,labels:vLabels,people:vPeople,more:vMore,settings:vSettings,audit:vAudit};
function route(){const h=(location.hash||"").slice(1);const m=h.match(/^(job|item)-(.+)$/);
  if(m){UI.v=m[1];UI.id=m[2];}else{UI.v=VIEWS[h]?h:"home";UI.id=null;}
  if(UI.v==="job"&&UI.id&&S.jobs.get(UI.id)&&S.jobs.get(UI.id).status==="closed"&&!G.linesOf(UI.id).length)St.loadJobLines(UI.id);
  render();}
window.addEventListener("hashchange",()=>{route();window.scrollTo(0,0);});
function go(h){if(location.hash==="#"+h)route();else location.hash=h;}
let rq=false;function schedule(){if(rq)return;rq=true;requestAnimationFrame(()=>{rq=false;render();});}
St.on(schedule);
const val=(id,d)=>UI.inputs[id]!==undefined?UI.inputs[id]:(d||"");

/* ---------- shell ---------- */
let chromeBuilt=false;
function render(){
  const app=$("#app");
  if(!S.loaded){return;}
  if(S.mode==="live"&&!S.me){chromeBuilt=false;app.innerHTML=signInHTML();return;}
  if(S.me&&(S.me.role==="pending"||S.me.role==="disabled")){chromeBuilt=false;app.innerHTML=pendingHTML();return;}
  if(!chromeBuilt){app.innerHTML=chromeHTML();chromeBuilt=true;}
  document.body.classList.toggle("ro",!canWrite());
  const ae=document.activeElement;let fid=null,sel=null;
  if(ae&&ae.id&&ae.closest&&ae.closest("#view")){fid=ae.id;try{sel=[ae.selectionStart,ae.selectionEnd];}catch(e){}}
  const nav=UI.v==="job"?"jobs":UI.v==="item"?"gear":["kits","maint","labels","people","settings","audit"].includes(UI.v)?"more":UI.v;
  document.querySelectorAll("[data-nav]").forEach(a=>a.classList.toggle("on",a.dataset.nav===nav));
  updateSync();
  const studio=$("#studio"),sname=S.settings.studio||"Equipment check-out";if(studio.textContent!==sname)studio.textContent=sname;
  setHTML($("#banners"),bannersHTML());
  let html="";try{html=VIEWS[UI.v]();}catch(e){console.error(e);html=`<div class="panel empty">Something went wrong showing this page. ${esc(e.message)}</div>`;}
  // Only touch the page when something on it changed: background syncs then leave buttons, scroll and focus alone.
  if(!setHTML($("#view"),html))return;
  if(fid){const el=document.getElementById(fid);if(el){el.focus({preventScroll:true});if(sel&&el.setSelectionRange&&sel[0]!=null){try{el.setSelectionRange(sel[0],sel[1]);}catch(e){}}}}
}
/* replace an element's contents only when they differ from what was last drawn; true if it was redrawn */
function setHTML(el,html){if(!el||el._drawn===html)return false;el.innerHTML=html;el._drawn=html;return true;}
function chromeHTML(){
  const tab=(h,ic,t)=>`<a href="#${h}" data-nav="${h}">${IC[ic]}<span>${t}</span></a>`;
  return `<header class="top"><div class="wrap"><div class="top-row">
    <a class="brand" href="#home"><img class="logo-colour" src="assets/logo-colour.png" alt="Kehelmala, inspired storytelling"><img class="logo-white" src="assets/logo-white.png" alt="Kehelmala, inspired storytelling">
      <div class="app"><b>Gear Cage</b><span id="studio"></span></div></a>
    <nav class="desk">${["home:Overview","jobs:Jobs","gear:Gear","kits:Kit assembly","maint:Maintenance","labels:Labels"].map(x=>{const[h,t]=x.split(":");return`<a href="#${h}" data-nav="${h}">${t}</a>`;}).join("")}
      <a href="#more" data-nav="more">More</a></nav>
    <span id="sync" class="sync" data-act="sync" role="status"></span>
    <button class="btn primary small" data-act="scan" style="min-height:38px">${IC.cam} Scan</button>
  </div></div></header>
  <div class="wrap" id="banners"></div>
  <main class="wrap" id="view"></main>
  <nav class="tabbar">${tab("home","home","Home")}${tab("jobs","jobs","Jobs")}
    <button class="scanbtn" data-act="scan" aria-label="Scan a QR label"><span class="c">${IC.scan}</span></button>
    ${tab("gear","gear","Gear")}${tab("more","more","More")}</nav>`;
}
/* Sync light: a short fixed-width label so the header never shifts as it changes; the details are in its tooltip. */
function syncState(){
  const n=St.pending();
  if(S.mode==="demo")return{cls:"wait",label:"Demo",title:"Demo mode: saved on this device only"};
  if(!S.online)return{cls:"off",label:n?`Offline · ${n}`:"Offline",title:n?`Offline. ${n} change${n>1?"s":""} waiting to sync`:"Offline"};
  if(S.syncing)return{cls:"wait",label:"Syncing",title:"Syncing…"};
  if(n)return{cls:"wait",label:`${n} waiting`,title:`${n} change${n>1?"s":""} waiting to sync`};
  return{cls:"",label:"Synced",title:S.lastSync?"Synced "+fmtWhen(S.lastSync):"Synced"};}
function updateSync(){const el=$("#sync");if(!el)return;const s=syncState();const key=s.cls+"|"+s.label+"|"+s.title;if(el._state===key)return;el._state=key;
  el.className="sync "+s.cls;el.title=s.title;el.innerHTML=`<i></i><span class="t">${esc(s.label)}</span>`;}
function bannersHTML(){let h="";
  if(S.mode==="demo")h+=`<div class="banner"><div class="grow"><b>Demo mode.</b> Example gear, saved on this device only. Follow the setup guide to connect Supabase and share it with your crew.</div></div>`;
  if(S.error)h+=`<div class="banner bad"><div class="grow">${esc(S.error)}</div></div>`;
  if(realAdmin()&&UI.viewAsCrew)h+=`<div class="banner"><div class="grow"><b>Viewing as crew.</b> Costs, ownership and admin tools are hidden, exactly as crew see the app.</div><button class="btn small" data-act="view-as-crew" data-v="off">Back to admin view</button></div>`;
  if(showFin()&&G.needsRate())h+=`<div class="banner"><div class="grow"><b>Some prices are in ${G.dispCur()==="LKR"?"US dollars":"rupees"}.</b> Set an exchange rate so totals include them.</div><a class="btn small" href="#settings">Set rate</a></div>`;
  if(isAdmin()&&S.mode==="live"&&S.loaded&&!S.hasFinance&&navigator.onLine)h+=`<div class="banner bad"><div class="grow"><b>Costs are still visible to crew.</b> Run database update 4 in Supabase to make costs and ownership admin-only.</div></div>`;
  if(isAdmin()&&S.mode==="live"&&S.loaded&&!S.hasV5&&navigator.onLine)h+=`<div class="banner"><div class="grow"><b>New check-in tools are waiting.</b> Run database update 5 in Supabase to turn on drop-off by case, the morning check, kit packing plans, audits and counted bags.</div></div>`;
  if(isAdmin()&&S.mode==="live"&&S.loaded&&S.kits.size&&!G.videosOn()&&navigator.onLine)h+=`<div class="banner"><div class="grow"><b>Kit videos are waiting.</b> Run database update 7 in Supabase to link assembly videos to kits.</div></div>`;
  if(S.failed.length)h+=`<div class="banner bad"><div class="grow">${S.failed.length} change${S.failed.length>1?"s":""} couldn't be saved to the server.</div><a class="btn small" href="#settings">See details</a></div>`;
  if(G.items().some(i=>i.example)&&S.mode!=="demo")h+=`<div class="banner"><div class="grow">Example data is loaded. Remove it once your own gear is in.</div><a class="btn small" href="#settings">Remove examples</a></div>`;
  return h;}
function signInHTML(){return `<div class="signin"><div class="card">
  <img class="logo-colour" src="assets/logo-colour.png" alt="Kehelmala, inspired storytelling" style="display:var(--logo-colour)"><img class="logo-white" src="assets/logo-white.png" alt="" style="display:var(--logo-white)">
  <h1>Gear Cage</h1><div class="muted">Sign in with your Kehelmala Microsoft 365 account.</div>
  <button class="btn primary big" data-act="signin-ms">Sign in with Microsoft</button>
  ${CFG.showEmailSignIn?`<details><summary class="muted small" style="cursor:pointer">No Microsoft account? Get a sign-in link by email</summary>
   <form data-form="email-signin" style="display:grid;gap:8px;margin-top:10px"><input class="input" type="email" name="email" required placeholder="you@example.com" autocomplete="email"><button class="btn">Email me a link</button></form></details>`:""}
  ${S.error?`<div class="small" style="color:var(--bad)">${esc(S.error)}</div>`:""}</div></div>`;}
function pendingHTML(){return `<div class="signin"><div class="card"><img src="assets/logo-colour.png" alt="Kehelmala" style="display:var(--logo-colour)"><img src="assets/logo-white.png" alt="" style="display:var(--logo-white)">
  <h1>${S.me.role==="disabled"?"Access removed":"Waiting for approval"}</h1>
  <div class="muted">${S.me.role==="disabled"?"Your access to Gear Cage has been turned off. Ask the studio admin if this is a mistake.":`You're signed in as ${esc(S.me.email||S.me.name)}. An admin needs to approve you before you can use Gear Cage. Ask them to open More, then People.`}</div>
  <button class="btn" data-act="recheck">Check again</button><button class="btn" data-act="signout">Sign out</button></div></div>`;}

/* ---------- home ---------- */
function stageFor(j){return j.status==="booked"?{t:"Pull",m:"pull"}:j.status==="out"?{t:"Wrap",m:"wrap"}:j.status==="wrapped"?{t:"Drop off",m:"studio"}:{t:"Open",m:""};}
function jobProgress(j){const ls=G.linesOf(j.id).filter(l=>l.state!=="left");const n=ls.length||0;
  if(j.status==="booked")return[ls.filter(l=>l.state==="pulled").length,n,"pulled"];
  if(j.status==="out")return[ls.filter(l=>["packed","loose","damaged","missing"].includes(l.state)).length,n,"packed"];
  if(j.status==="wrapped")return[ls.filter(l=>l.back_at).length,n,"back"];return[n,n,"done"];}
function jobCard(j){const[a,b,w]=jobProgress(j);const st=stageFor(j);const who=G.personName(j.responsible_id);
  return `<div class="row click" data-act="open-job" data-id="${j.id}"><div class="grow" style="display:grid;gap:5px">
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>${esc(j.name)}</b>${jobChip(j)}</div>
    <div class="small muted">${fmtDate(j.starts_on)}${j.due_on&&j.due_on!==j.starts_on?" to "+fmtDate(j.due_on):""}${who?" · "+esc(who):""} · ${a}/${b} ${w}</div>
    <div class="bar ${a===b&&b?"ok":""}"><i style="width:${b?a/b*100:0}%"></i></div></div>
    <span class="btn small primary">${st.t}</span></div>`;}
function vHome(){
  const all=G.items(),live=all.filter(i=>i.status!=="retired");
  const jobs=G.activeJobs().sort((a,b)=>String(a.starts_on||"").localeCompare(String(b.starts_on||"")));
  const mine=jobs.filter(j=>j.responsible_id===(S.me&&S.me.id)),others=jobs.filter(j=>!mine.includes(j));
  const out=live.filter(i=>i.status==="out"),lost=live.filter(i=>i.status==="lost"),repair=live.filter(i=>i.status==="maintenance"),due=G.serviceDue();
  const clashes=jobs.filter(j=>j.status==="booked").map(j=>({j,n:G.linesOf(j.id).filter(l=>l.state!=="left"&&G.issueFor(j,G.item(l.item_id))).length})).filter(x=>x.n);
  const overdue=jobs.filter(isOverdue);
  const first=(S.me&&S.me.name||"").split(" ")[0];
  if(!all.length)return `<div class="head"><div class="sp"><span class="eyebrow">Welcome${first?", "+esc(first):""}</span><h1>The cage is empty</h1></div></div>
    <div class="panel pad stack"><div>Add your gear first: each item and each case gets a QR label. The quickest way is a spreadsheet import.</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">${isAdmin()?`<button class="btn primary" data-write data-act="import">Import from a spreadsheet</button>`:""}<button class="btn" data-write data-act="add-item">Add one item</button></div></div>`;
  return `<div class="head"><div class="sp"><span class="eyebrow">${fmtDate(G.today())}${first?" · Hi "+esc(first):""}</span><h1>${esc(S.settings.studio||"Studio")}</h1></div>
    <button class="btn primary" data-write data-act="new-job">New job</button></div>
  <div class="stack">
  ${homeChecksHTML()}
  ${mine.length?`<div class="panel"><div class="ptitle"><h2>Your jobs</h2></div>${mine.map(jobCard).join("")}</div>`:""}
  <div class="panel"><div class="ptitle"><h2>${mine.length?"Other jobs":"Jobs on now and coming up"}</h2><a class="btn small" href="#jobs">All jobs</a></div>
    ${others.length?others.map(jobCard).join(""):`<div class="empty">${mine.length?"No other jobs.":"No jobs booked. Start one when a shoot is planned."}</div>`}</div>
  ${showFin()?`<div class="kpis">
    <div class="kpi"><span class="eyebrow">Out now</span><span class="v">${out.length}</span><span class="s">${money(G.sum(out,G.repl))} of gear</span></div>
    <div class="kpi ${lost.length?"alert":""}"><span class="eyebrow">Missing</span><span class="v">${lost.length}</span><span class="s">${money(G.sum(lost,G.repl))} to replace</span></div>
    <div class="kpi hero"><span class="eyebrow">Cost to replace</span><span class="v">${kpiMoney(G.sum(live.filter(i=>i.status!=="lost"),G.repl))}</span><span class="s">Everything in the cage</span></div>
    <div class="kpi"><span class="eyebrow">Invested</span><span class="v">${kpiMoney(G.sum(live,G.buy))}</span><span class="s">${live.length} items</span></div></div>`
  :`<div class="kpis">
    <div class="kpi"><span class="eyebrow">Out now</span><span class="v">${out.length}</span><span class="s">items on jobs</span></div>
    <div class="kpi ${lost.length?"alert":""}"><span class="eyebrow">Missing</span><span class="v">${lost.length}</span><span class="s">items to find</span></div>
    <div class="kpi"><span class="eyebrow">In repair</span><span class="v">${repair.length}</span><span class="s">out of service</span></div>
    <div class="kpi"><span class="eyebrow">In the cage</span><span class="v">${live.length}</span><span class="s">items</span></div></div>`}
  <div class="panel"><div class="ptitle"><h2>Needs attention</h2></div>
    ${[...(isAdmin()?all.filter(i=>i.removal_requested_at).map(i=>`<div class="row click" data-act="item" data-id="${i.id}">${chip("Removal requested","warn")}${tagHTML(i)}<div class="grow">${esc(i.name)} <span class="small muted">by ${esc(G.personName(i.removal_requested_by)||"crew")}${i.removal_reason?" · "+esc(i.removal_reason):""}</span></div></div>`):[]),
      ...overdue.map(j=>`<div class="row click" data-act="open-job" data-id="${j.id}">${chip("Overdue","bad")}<div class="grow">${esc(j.name)} <span class="small muted">due ${fmtDate(j.due_on)}</span></div></div>`),
      ...clashes.map(x=>`<div class="row click" data-act="open-job" data-id="${x.j.id}">${chip("Clash","warn")}<div class="grow">${esc(x.j.name)} <span class="small muted">${x.n} item${x.n>1?"s":""} not available</span></div></div>`),
      ...lost.map(i=>`<div class="row click" data-act="item" data-id="${i.id}">${chip("Missing","bad")}${tagHTML(i)}<div class="grow">${esc(i.name)}</div></div>`),
      ...repair.map(i=>`<div class="row click" data-act="item" data-id="${i.id}">${chip("In repair","warn")}${tagHTML(i)}<div class="grow">${esc(i.name)}</div></div>`),
      ...due.map(d=>`<div class="row click" data-act="item" data-id="${d.item.id}">${chip(d.left<0?"Service overdue":d.left===0?"Service today":"Service in "+d.left+"d",d.left<=0?"warn":"")}${tagHTML(d.item)}<div class="grow">${esc(d.item.name)}</div></div>`)
    ].join("")||`<div class="empty">Nothing overdue, missing, clashing or due for service.</div>`}</div>
  ${G.v5()?putAwayHTML(G.putAwayList(),6):""}
  </div>`;
}
/* Home: morning checks waiting, and (for admins) the monthly audit when it's due */
function homeChecksHTML(){if(!G.v5())return"";let h="";
  const cj=G.checkJobs();
  if(cj.length)h+=`<div class="panel"><div class="ptitle"><h2>Morning check</h2><span class="small muted">Cases that came back unchecked</span></div>${cj.map(j=>{const p=G.pendingLines(j.id);const cases=new Set(p.map(l=>(G.item(l.item_id)||{}).in_case_id).filter(Boolean)).size;
    const old=p.some(l=>l.back_at&&String(l.back_at).slice(0,10)<G.today());
    return `<div class="row click" data-act="open-job" data-id="${j.id}"><div class="grow"><b>${esc(j.name)}</b><div class="small muted">${p.length} item${p.length>1?"s":""}${cases?` in ${cases} case${cases>1?"s":""}`:""} to check${j.responsible_id?" · "+esc(G.personName(j.responsible_id)):""}</div></div>${old?chip("Waiting since "+fmtDate(String(p.reduce((m,l)=>l.back_at&&l.back_at<m?l.back_at:m,"9")).slice(0,10)),"warn"):""}<span class="btn small primary">Check</span></div>`;}).join("")}</div>`;
  const a=G.auditProgress();
  if(isAdmin()&&a.isDue&&a.pct<100)h+=`<div class="banner"><div class="grow"><b>Monthly audit ${G.today()>a.due?"was due":"due today,"} ${G.today()>a.due?fmtDate(a.due):""}.</b> ${a.done} of ${a.total} items checked this month (${a.pct}%).</div><a class="btn small primary" href="#audit">${a.done?"Continue audit":"Start audit"}</a></div>`;
  return h;}

/* ---------- jobs list ---------- */
function vJobs(){
  const f=UI.jobFilter;const all=[...S.jobs.values()];
  const sets={active:all.filter(j=>["booked","out","wrapped"].includes(j.status)),closed:all.filter(j=>j.status==="closed"||j.status==="cancelled")};
  const list=(sets[f]||[]).sort((a,b)=>f==="closed"?String(b.closed_at||b.due_on).localeCompare(String(a.closed_at||a.due_on)):String(a.starts_on||"").localeCompare(String(b.starts_on||"")));
  return `<div class="head"><div class="sp"><span class="eyebrow">Jobs</span><h1>Shoots</h1></div><button class="btn primary" data-write data-act="new-job">New job</button></div>
  <div class="toolbar"><div class="seg">${[["active","Booked and out"],["closed","Finished"]].map(o=>`<button class="${f===o[0]?"on":""}" data-act="jobfilter" data-v="${o[0]}">${o[1]}</button>`).join("")}</div></div>
  <div class="panel">${list.length?list.slice(0,80).map(jobCard).join(""):`<div class="empty">${f==="closed"?"No finished jobs yet.":"No jobs booked. Make one for your next shoot."}</div>`}</div>`;}

/* ---------- job page ---------- */
function modeFor(j){const m=UI.jobMode[j.id];if(j.status==="booked")return"pull";if(j.status==="closed"||j.status==="cancelled")return"done";
  if(j.status==="wrapped")return"studio";return m==="studio"?"studio":"wrap";}
function vJob(){
  const j=S.jobs.get(UI.id);if(!j)return `<div class="panel empty">This job isn't here. It may have been deleted. <a href="#jobs">Back to jobs</a></div>`;
  const mode=modeFor(j);const who=G.personName(j.responsible_id);
  const steps=[["pull","Pull"],["wrap","Wrap on set"],["studio","Drop-off at studio"],["done","Closed"]];const idx=steps.findIndex(s=>s[0]===mode);
  let body="";
  if(mode==="pull")body=pullView(j);else if(mode==="wrap")body=wrapView(j);else if(mode==="studio")body=studioView(j);else body=doneView(j);
  return `<div class="head"><div class="sp"><span class="eyebrow"><a href="#jobs" style="color:inherit">Jobs</a> · ${fmtDate(j.starts_on)}${j.due_on&&j.due_on!==j.starts_on?" to "+fmtDate(j.due_on):""}</span>
    <h1>${esc(j.name)}</h1><div class="small muted">Responsible: <b style="color:var(--ink)">${esc(who||"nobody set")}</b>${j.notes?" · "+esc(j.notes):""}</div></div>
    ${jobChip(j)}<button class="btn small" data-write data-act="edit-job" data-id="${j.id}">Edit</button>
    <button class="btn small" data-write data-act="pull-again" data-id="${j.id}" title="Start a new job with this gear">Pull again</button>
    <button class="btn small" data-write data-act="job-to-kit" data-id="${j.id}" title="Save this gear as a reusable kit">Save as kit</button>
    ${["out","wrapped","closed"].includes(j.status)&&window.GCChecklist?`<button class="btn small" data-act="checklist" data-id="${j.id}" title="A black-and-white paper checklist to take on the shoot and file">Checklist PDF</button>`:""}</div>
  <div class="stepper">${steps.map((s,i)=>`<span class="${i<idx?"done":i===idx?"on":""}">${s[1]}</span>`).join("")}</div>${mode==="done"?"":jobVideosHTML(j)}${body}`;}
/* on a job, the assembly videos of its kits, so crew can check a build without leaving the pull or wrap */
function jobVideosHTML(j){const ks=(j.kit_ids||[]).map(id=>S.kits.get(id)).filter(k=>G.kitVideo(k));
  return ks.length?`<div class="job-videos">${ks.map(k=>`<button type="button" class="btn small" data-act="kit-video" data-id="${k.id}">${IC.play} How to assemble ${esc(k.name)}</button>`).join("")}</div>`:"";}
function scanBarHTML(id,ph){const q=val(id);let sg="";
  if(q&&!G.findCode(q)){const r=[...[...S.kits.values()].filter(k=>G.matches([k.name,k.tag],q)).slice(0,3).map(k=>`<button type="button" data-act="pick-code" data-code="${esc(k.tag)}" data-for="${id}">${chip("Kit","acc")}<b>${esc(k.name)}</b></button>`),
    ...G.searchItems(q,8).map(i=>`<button type="button" data-act="pick-code" data-code="${esc(i.tag)}" data-for="${id}">${tagHTML(i)}<span>${esc(i.name)}</span></button>`)];
    if(r.length)sg=`<div class="sugg">${r.join("")}</div>`;}
  return `<form class="scanbar" data-form="scan" data-for="${id}" autocomplete="off"><input class="input" id="${id}" data-keep placeholder="${esc(ph)}" value="${esc(q)}" aria-label="${esc(ph)}" enterkeyhint="go">
    <button class="btn primary" type="button" data-act="scan" aria-label="Scan with camera">${IC.cam}</button>${sg}</form>`;}
function lineGroups(lines,keyFn){const g=new Map();lines.forEach(l=>{const k=keyFn(l);if(!g.has(k))g.set(k,[]);g.get(k).push(l);});return g;}
function itemMeta(i,l){const kit=l&&l.kit_id&&S.kits.get(l.kit_id);const parent=l&&l.parent_id&&G.item(l.parent_id);
  return [[i.brand,i.model].filter(Boolean).join(" "),kit?kit.name:"",parent&&l.via==="companion"?"goes with "+parent.tag:"",l&&l.via==="scan"?"added by scan":""].filter(Boolean).map(esc).join(" · ");}

/* pull */
function pullView(j){
  const sm=G.pullSummary(j);const ls=sm.ls.map(l=>Object.assign({},l,{it:G.item(l.item_id)})).filter(l=>l.it);
  const onJob=new Set(ls.map(l=>l.item_id));
  const key=l=>{const h=l.it.home_case_id;const c=h&&G.item(h);if(c&&onJob.has(h))return"1|In "+c.tag+" "+c.name;
    if(c)return"2|Take from "+c.tag+" "+c.name+([c.room,c.shelf].filter(Boolean).length?" · "+[c.room,c.shelf].filter(Boolean).join(" · "):""); // a rigged part pulled out of its usual case
    return"3|"+([l.it.room,l.it.shelf].filter(Boolean).join(" · ")||"No shelf set");};
  const groups=lineGroups(ls,key);const kits=[...S.kits.values()].sort((a,b)=>a.name.localeCompare(b.name));
  const ack=UI.ack[j.id];const canGo=canWrite()&&sm.going.length&&!sm.pending&&!sm.blocked&&(!sm.critLeft||ack);
  const why=!sm.going.length?"Add a kit or scan gear to build the pull sheet.":sm.pending?`${sm.pending} item${sm.pending>1?"s":""} still to scan or leave behind.`:sm.blocked?`${sm.blocked} item${sm.blocked>1?"s are":" is"} not available. Swap or leave them.`:sm.critLeft&&!ack?"Confirm you're leaving critical items behind.":"Everything is pulled. Ready to go.";
  return `<div class="panel pad stack">
    ${kits.length?`<div style="display:grid;gap:8px"><span class="eyebrow">Add a kit</span><div class="kitpick">${kits.map(k=>{const on=(j.kit_ids||[]).includes(k.id);
      const ph=(k.photos||[])[0];
      return`<button data-write data-act="job-kit" data-id="${k.id}" class="${on?"on":""} ${ph?"withphoto":""}" aria-pressed="${on}">${ph?`<img class="kit-pick-img" src="${esc(St.kitPhotoUrl(ph,true))}" alt="" data-act="kit-gallery" data-id="${k.id}" data-idx="0" title="See what this kit looks like">`:""}<span style="display:grid;gap:2px"><b>${esc(k.name)}</b><span class="small muted">${(k.item_ids||[]).length} items${on?" · added":""}${ph?` · ${(k.photos||[]).length} photo${(k.photos||[]).length>1?"s":""}`:""}</span></span></button>`;}).join("")}</div></div>`:""}
    <div style="display:grid;gap:6px"><span class="eyebrow">Scan every item as you pull it</span>${scanBarHTML("scan-pull","Scan a QR label or type a tag")}
      <span class="small muted">Scanning an item already on the sheet ticks it. Anything else is added. Scanning a case adds the items that live in it, and each of those still needs its own scan.</span></div></div>
  ${ls.length?`<div class="panel" style="margin-top:14px">${[...groups.keys()].sort().map(k=>{const g=groups.get(k);
    return `<div class="loc"><span>${esc(k.slice(2))}</span><span class="muted" style="margin-left:auto">${g.filter(l=>l.state!=="planned").length}/${g.length}</span></div>${g.sort((a,b)=>G.byTag(a.it,b.it)).map(l=>pullLine(j,l)).join("")}`;}).join("")}</div>
   <div class="footer"><div class="grow"><div class="small"><b>${sm.pulled}</b> of ${sm.going.length} pulled${sm.ls.length-sm.going.length?` · ${sm.ls.length-sm.going.length} left behind`:""}${showFin()?` · ${money(sm.value)} going out`:""}</div>
     <div class="bar ${sm.pulled===sm.going.length&&sm.going.length?"ok":""}"><i style="width:${sm.going.length?sm.pulled/sm.going.length*100:0}%"></i></div>
     <div class="small ${canGo?"":"muted"}">${esc(why)}</div>
     ${sm.critLeft?`<label class="chk small"><input type="checkbox" data-act="ack" data-id="${j.id}" ${ack?"checked":""}> I'm leaving ${sm.critLeft} critical item${sm.critLeft>1?"s":""} behind on purpose</label>`:""}</div>
     <button class="btn primary big" data-act="confirm-out" data-id="${j.id}" ${canGo?"":"disabled"}>Check out ${sm.going.length}</button></div>`
  :`<div class="panel empty" style="margin-top:14px">The pull sheet is empty. Add a kit or scan gear.</div>`}`;}
function pullLine(j,l){const i=l.it;const left=l.state==="left";const issue=!left&&G.issueFor(j,i);const clashes=left?[]:G.clashesFor(j,i.id).filter(o=>!issue||!issue.includes(o.name));
  const swaps=issue?G.items().filter(x=>x.id!==i.id&&x.category===i.category&&x.status==="available"&&!G.jobHolding(x.id)&&!G.lineFor(j.id,x.id)).sort((a,b)=>((b.model===i.model)-(a.model===i.model))||G.byTag(a,b)).slice(0,8):[];
  const pulled=l.state==="pulled";
  return `<div class="line ${left?"left":pulled?"done":""} ${issue?"prob":""}">
    <button class="tick" data-write data-act="pull-tick" data-id="${l.id}" aria-pressed="${pulled}" aria-label="Pulled ${esc(i.name)}" ${left?"disabled":""}>${CHECK}</button>
    ${thumbHTML(i)}<div class="grow"><div class="t">${tagHTML(i)}${nameHTML(i)}${i.critical?`<span class="crit">Critical</span>`:""}</div>
      <div class="small muted">${itemMeta(i,l)}</div>
      ${issue?`<div class="warnline"><b>${esc(issue)}.</b>${swaps.length?`<select class="input" style="width:auto;min-height:36px" data-swap="${l.id}" aria-label="Swap for"><option value="">Swap for…</option>${swaps.map(s=>`<option value="${s.id}">${esc(s.tag)} · ${esc(s.name)}</option>`).join("")}</select>`:"No spare available."}</div>`:""}
      ${clashes.length?`<div class="small" style="color:var(--warn)">Also booked on ${clashes.map(o=>`${esc(o.name)} (${fmtDate(o.starts_on)})`).join(", ")}</div>`:""}
      ${left?`<div class="small">Left behind: <select class="input" style="width:auto;min-height:34px" data-reason="${l.id}">${G.LEAVE_REASONS.map(r=>`<option ${r===l.reason?"selected":""}>${r}</option>`).join("")}</select></div>`:""}</div>
    <div class="acts" data-write>${left?`<button class="btn small" data-act="unleave" data-id="${l.id}">Undo</button>`:`<button class="btn small" data-act="leave" data-id="${l.id}">Leave</button>`}
      ${!l.kit_id&&l.via!=="case"?`<button class="btn small" data-act="rm-line" data-id="${l.id}">Remove</button>`:""}</div></div>`;}

/* wrap on set */
function wrapView(j){
  const sm=G.wrapSummary(j);const cur=UI.wrapCase[j.id]&&G.item(UI.wrapCase[j.id]);
  const ls=sm.ls.filter(l=>l.state!=="left").map(l=>Object.assign({},l,{it:G.item(l.item_id)})).filter(l=>l.it);
  const todo=ls.filter(l=>l.state==="out");const packed=lineGroups(ls.filter(l=>l.state==="packed"),l=>l.packed_case_id);
  const sec=(title,arr,extra)=>arr.length?`<div class="loc"><span>${title}</span><span class="muted" style="margin-left:auto">${arr.length}</span>${extra||""}</div>${arr.sort((a,b)=>G.byTag(a.it,b.it)).map(l=>wrapLine(j,l)).join("")}`:"";
  return `<div class="panel pad stack">
    <div class="casebar ${cur?"":"none"}">${cur?`<div class="grow"><span class="small" style="opacity:.8">Packing into</span><br><b>${esc(cur.tag)} · ${esc(cur.name)}</b></div>${ccBtn(j,cur)}<button class="btn small" data-act="wrap-case-clear" data-id="${j.id}">Done with this case</button>`
      :`<div class="grow"><b>Scan a case to start packing it.</b><div class="small">Then scan every item as it goes in. Items that don't go in a case can be marked Loose.</div></div>`}</div>
    ${scanBarHTML("scan-wrap",cur?"Scan the next item, or another case":"Scan a case QR label")}
    <div class="small muted">Works without signal. Scans are kept on this phone and sync when you're back online. Label won't scan? Tick the box next to the item instead.</div></div>
  <div class="panel" style="margin-top:14px">
    ${sec("Still to pack",todo)}
    ${[...packed.keys()].map(cid=>{const c=G.item(cid);return sec("In "+esc(c?c.tag+" "+c.name:"a case"),packed.get(cid));}).join("")}
    ${sec("Travelling loose",ls.filter(l=>l.state==="loose"))}${sec("Damaged",ls.filter(l=>l.state==="damaged"))}${sec("Missing",ls.filter(l=>l.state==="missing"))}
  </div>
  <div class="footer"><div class="grow"><div class="small"><b>${ls.length-todo.length}</b> of ${ls.length} accounted for${sm.damaged?` · ${sm.damaged} damaged`:""}${sm.missing?` · ${sm.missing} missing`:""}</div>
    <div class="bar ${todo.length?"":"ok"}"><i style="width:${ls.length?(ls.length-todo.length)/ls.length*100:0}%"></i></div>
    <div class="small muted">${todo.length?`${todo.length} still to pack. Every item must be packed, marked loose, damaged or missing before you finish.`:"Everything is accounted for."}</div></div>
    <div style="display:grid;gap:6px"><button class="btn primary big" data-write data-act="finish-wrap" data-id="${j.id}" ${todo.length?"disabled":""}>Finish wrap</button>
    <button class="btn small" data-act="skip-wrap" data-id="${j.id}">Skip to studio check-in</button></div></div>`;}
function wrapLine(j,l){const i=l.it;const wrongHome=l.state==="packed"&&i.home_case_id&&!G.rightCase(j,i,l.packed_case_id)?G.item(i.home_case_id):null;
  const tc=G.travelCase(j,i),plan=G.planFor(j,i.id);const travel=plan&&l.state==="out"?(plan==="loose"?"Travels loose (kit plan)":tc&&G.item(tc)?"Packs into "+G.item(tc).tag+" (kit plan)":""):"";
  const done=l.state==="packed"||l.state==="loose";
  return `<div class="line ${l.state==="out"?"":l.state==="damaged"||l.state==="missing"?"prob":"done"}">
    <button class="tick" data-write data-act="wrap-tick" data-id="${l.id}" aria-pressed="${done}" aria-label="${done?"Packed":"Mark as packed"}: ${esc(i.name)}" title="Tick if you can't scan the label">${CHECK}</button>
    ${thumbHTML(i)}<div class="grow"><div class="t">${tagHTML(i)}${nameHTML(i)}${i.critical?`<span class="crit">Critical</span>`:""}</div>
      <div class="small muted">${travel?esc(travel):i.home_case_id&&l.state==="out"?"Lives in "+esc((G.item(i.home_case_id)||{}).tag||""):itemMeta(i,l)}${l.wrap_by?" · "+esc(G.personName(l.wrap_by))+" "+fmtWhen(l.wrap_at):""}${l.note?" · "+esc(l.note):""}</div>
      ${wrongHome?`<div class="warnline">Normally lives in ${esc(wrongHome.tag)} ${esc(wrongHome.name)}</div>`:""}</div>
    <div class="acts" data-write>${i.is_case&&l.state!=="missing"?ccBtn(j,i):""}${l.state==="out"?(i.is_case?`<button class="btn small" data-act="wrap-case" data-jid="${j.id}" data-id="${i.id}">Pack into this</button>`:"")+
      `<button class="btn small" data-act="wrap-mark" data-id="${l.id}" data-s="loose">Loose</button><button class="btn small" data-act="wrap-mark" data-id="${l.id}" data-s="damaged">Damaged</button><button class="btn small danger" data-act="wrap-mark" data-id="${l.id}" data-s="missing">Missing</button>`
      :`<button class="btn small" data-act="wrap-mark" data-id="${l.id}" data-s="out">Undo</button>`}</div></div>`;}

/* studio check-in */
/* Drop-off at the studio: scan each case and anything loose. A case brings back what was packed in it at wrap;
   what nobody packed at wrap comes back "to verify" for the morning check. Items not in any case are scanned one by one. */
function studioView(j){
  const sm=G.studioSummary(j);const ls=sm.ls.map(l=>Object.assign({},l,{it:G.item(l.item_id)})).filter(l=>l.it);
  const onJob=id=>!!G.lineFor(j.id,id);
  const keyOf=l=>{if(l.it.is_case)return"c"+l.it.id;if(l.packed_case_id&&onJob(l.packed_case_id))return"c"+l.packed_case_id;
    const tc=l.state==="out"&&G.travelCase(j,l.it);if(tc&&onJob(tc))return"c"+tc;return l.state==="loose"?"loose":"none";};
  const g=lineGroups(ls,keyOf);
  const caseKeys=[...g.keys()].filter(k=>k[0]==="c").sort((a,b)=>G.byTag(G.item(a.slice(1))||{},G.item(b.slice(1))||{}));
  const caseGroup=k=>{const cid=k.slice(1);const c=G.item(cid);const arr=g.get(k);const cl=arr.find(l=>l.item_id===cid);const inner=arr.filter(l=>l.item_id!==cid);
    const left=inner.filter(l=>!l.back_at&&!(l.state==="missing"&&l.back_by));const packed=inner.filter(l=>l.state==="packed").length;
    const unchecked=inner.filter(l=>l.state==="out"&&!l.back_at).length;const pend=inner.filter(l=>l.verify==="pending").length;
    const done=(!cl||cl.back_at)&&!left.length;
    return `<div class="line ${done?"done":""}" style="align-items:center">${thumbHTML(c)}<div class="grow"><div class="t">${tagHTML(c)}${nameHTML(c)}${done?chip("Back","ok"):""}</div>
      <div class="small muted">${inner.length} item${inner.length===1?"":"s"}${packed?` · ${packed} packed at wrap`:""}${unchecked?` · ${unchecked} not checked at wrap`+(G.v5()?", so they go to the morning check":", scan each one"):""}${pend?` · ${pend} for the morning check`:""}</div></div>
      ${!done?`<button class="btn small primary" data-write data-act="dropoff-case" data-id="${cid}">Check in case</button>`:""}</div>
      ${inner.length?`<details class="case-items" ${left.length&&!done&&!(packed+unchecked===left.length)?"open":""}><summary class="small muted">${done?"See what came back":"See what's inside"} (${inner.length})</summary>${inner.sort((a,b)=>G.byTag(a.it,b.it)).map(l=>studioLine(j,l)).join("")}</details>`:""}`;};
  const loose=g.get("loose")||[],none=g.get("none")||[];
  return `${morningCheckHTML(j)}<div class="panel pad stack">${scanBarHTML("scan-studio","Scan each case, then anything loose")}
    <div class="small muted">Scan each case or crate: everything packed in it at wrap is checked in with it. Cases nobody packed at wrap come back too, and their contents go on the morning check. Gear that isn't in a case still needs its own scan. Label won't scan? Use Check in case, or tick the item. The job stays with ${esc(G.personName(j.responsible_id)||"the responsible person")}.</div></div>
  ${caseKeys.length?`<div class="panel" style="margin-top:14px"><div class="loc"><span>Cases</span><span class="muted" style="margin-left:auto">${caseKeys.filter(k=>{const arr=g.get(k);return arr.every(l=>l.back_at||(l.state==="missing"&&l.back_by));}).length}/${caseKeys.length}</span></div>${caseKeys.map(caseGroup).join("")}</div>`:""}
  ${loose.length||none.length?`<div class="panel" style="margin-top:14px">${[["Travelled loose",loose],["Not in a case: scan each",none]].filter(x=>x[1].length).map(([t,arr])=>`<div class="loc"><span>${t}</span><span class="muted" style="margin-left:auto">${arr.filter(l=>l.back_at).length}/${arr.length}</span></div>${arr.sort((a,b)=>G.byTag(a.it,b.it)).map(l=>studioLine(j,l)).join("")}`).join("")}</div>`:""}
  <div class="footer"><div class="grow"><div class="small"><b>${sm.done.length}</b> of ${sm.ls.length} checked in${sm.damaged.length?` · ${sm.damaged.length} damaged`:""}${sm.missing.length?` · ${sm.missing.length} missing${showFin()?` (${money(G.sum(sm.missing,l=>G.repl(G.item(l.item_id))))})`:""}`:""}</div>
    <div class="bar ${sm.left.length?"":"ok"}"><i style="width:${sm.ls.length?sm.done.length/sm.ls.length*100:0}%"></i></div>
    <div class="small muted">${sm.left.length?`${sm.left.length} still to check in. Items go back into stock as you scan them.`:"Every item is accounted for."}</div></div>
    <button class="btn primary big" data-write data-act="close-job" data-id="${j.id}" ${sm.left.length?"disabled":""}>Close job</button></div>`;}
function studioLine(j,l){const i=l.it;const back=!!l.back_at;const st=l.state;const conf=st==="missing"&&l.back_by;
  return `<div class="line ${back&&st==="returned"?"done":(st==="damaged"||st==="missing")?"prob":""}">
    <button class="tick" data-write data-act="studio-back" data-id="${l.id}" aria-pressed="${back}" aria-label="${back?"Checked in":"Mark as checked in"}: ${esc(i.name)}" title="Tick if you can't scan the label">${CHECK}</button>
    ${thumbHTML(i)}<div class="grow"><div class="t">${tagHTML(i)}${nameHTML(i)}${i.critical?`<span class="crit">Critical</span>`:""}${st==="damaged"?chip("Damaged","warn"):""}${st==="missing"?chip(conf?"Missing":"Missing at wrap","bad"):""}</div>
      <div class="small muted">${back?"Back "+fmtWhen(l.back_at)+(l.back_by?" · "+esc(G.personName(l.back_by)):""):esc([i.room,i.shelf].filter(Boolean).join(" · ")||"")}${l.note?" · "+esc(l.note):""}${st==="missing"&&showFin()?" · replace for "+money(G.repl(i)):""}</div></div>
    <div class="acts" data-write>${back||conf?`<button class="btn small" data-act="studio-undo" data-id="${l.id}">Undo</button>`:
      `<button class="btn small" data-act="studio-dmg" data-id="${l.id}">Damaged</button><button class="btn small danger" data-act="studio-miss" data-id="${l.id}">Missing</button>`}</div></div>`;}
/* Morning check: the cases that came back unchecked. Open each one and confirm what's inside. */
function morningCheckHTML(j){const pend=G.pendingLines(j.id).map(l=>Object.assign({},l,{it:G.item(l.item_id)})).filter(l=>l.it);if(!pend.length)return"";
  const g=lineGroups(pend,l=>l.it.in_case_id||"none");const age=pend.reduce((m,l)=>l.back_at&&l.back_at<m?l.back_at:m,"9");const late=age!=="9"&&String(age).slice(0,10)<G.today();
  return `<div class="panel" style="margin-bottom:14px"><div class="ptitle"><div><h2>Morning check</h2><div class="small muted">These came back in cases nobody checked at wrap. Open each case and confirm what's inside, or scan each item.</div></div>${chip(pend.length+" to check",late?"warn":"acc")}</div>
    ${modeFor(j)==="done"?`<div class="pad" style="padding-bottom:0">${scanBarHTML("scan-check","Scan items to confirm they're here")}</div>`:""}
    ${[...g.keys()].map(cid=>{const arr=g.get(cid).sort((a,b)=>G.byTag(a.it,b.it));const c=cid!=="none"&&G.item(cid);const easy=arr.filter(l=>!l.it.critical).length;
      return `<div class="loc"><span>${c?"In "+esc(c.tag+" "+c.name):"Not in a case"}</span>${easy>1?`<button class="btn small" style="margin-left:auto" data-write data-act="mc-all" data-jid="${j.id}" data-case="${esc(cid)}">All here${easy<arr.length?" except critical":""} (${easy})</button>`:""}</div>
      ${arr.map(l=>{const i=l.it;return `<div class="line">${thumbHTML(i)}<div class="grow"><div class="t">${tagHTML(i)}${nameHTML(i)}${i.critical?`<span class="crit">Critical</span>`:""}</div>
        <div class="small muted">${G.qtyOf(i)>1?`Count the bag: <input class="input count" type="number" min="0" id="mc-count-${l.id}" value="${G.qtyOf(i)}" aria-label="How many are in the bag"> of ${G.qtyOf(i)}`:"Is it in the case?"}</div></div>
        <div class="acts" data-write><button class="btn small primary" data-act="mc-ok" data-id="${l.id}">Here</button><button class="btn small" data-act="mc-dmg" data-id="${l.id}">Damaged</button><button class="btn small danger" data-act="mc-miss" data-id="${l.id}">Missing</button></div></div>`;}).join("")}`;}).join("")}</div>`;}
/* Put away: gear that's back but not in its own place. */
function putAwayHTML(list,limit){if(!list.length)return"";const g=lineGroups(list,i=>i.in_case_id);const show=limit&&!UI.paAll?limit:9999;let n=0;
  return `<div class="panel"><div class="ptitle"><div><h2>Put away</h2><div class="small muted">Back in the studio but not in their own place, like rigged parts packed in the camera case.</div></div>${chip(list.length+" item"+(list.length>1?"s":""),"acc")}</div>
    ${[...g.keys()].map(cid=>{const c=G.item(cid);const arr=g.get(cid);if(n>=show)return"";
      return `<div class="loc"><span>Now in ${esc(c?c.tag+" "+c.name:"a case")}</span>${arr.length>1?`<button class="btn small" style="margin-left:auto" data-write data-act="put-away-all" data-case="${cid}">All put away (${arr.length})</button>`:""}</div>
      ${arr.map(i=>{if(n++>=show)return"";const h=i.home_case_id&&G.item(i.home_case_id);return `<div class="line" style="align-items:center">${thumbHTML(i)}<div class="grow"><div class="t">${tagHTML(i)}${nameHTML(i)}</div>
        <div class="small muted">Move to ${h?esc(h.tag+" "+h.name):esc([i.room,i.shelf].filter(Boolean).join(" · ")||"its shelf")}</div></div><button class="btn small" data-write data-act="put-away" data-id="${i.id}">Done</button></div>`;}).join("")}`;}).join("")}
    ${n>show?`<div class="row"><button class="btn small" data-act="pa-all">Show all ${list.length}</button></div>`:""}</div>`;}
function doneView(j){const ls=G.linesOf(j.id).filter(l=>l.state!=="left");const miss=ls.filter(l=>l.state==="missing"),dmg=ls.filter(l=>l.state==="damaged");
  return `${morningCheckHTML(j)}<div class="panel"><div class="ptitle"><h2>${j.status==="cancelled"?"Cancelled":"Closed "+fmtDate(j.closed_at)}</h2><span class="small muted">${ls.length} items${miss.length?(showFin()?` · ${money(G.sum(miss,l=>G.repl(G.item(l.item_id))))} lost`:` · ${miss.length} lost`):""}</span></div>
    ${ls.map(l=>{const i=G.item(l.item_id);if(!i)return"";return `<div class="row click" data-act="item" data-id="${i.id}">${tagHTML(i)}<div class="grow">${esc(i.name)}<div class="small muted">${l.out_by?"Out: "+esc(G.personName(l.out_by))+" · ":""}${l.wrap_by?"Wrap: "+esc(G.personName(l.wrap_by))+" · ":""}${l.back_by?"Back: "+esc(G.personName(l.back_by)):""}</div></div>${chip(l.state==="returned"?"Returned":l.state==="damaged"?"Damaged":l.state==="missing"?"Missing":l.state,l.state==="returned"?"ok":l.state==="damaged"?"warn":"bad")}</div>`;}).join("")||`<div class="empty">${S.online?"Loading…":"Connect to load this job's items."}</div>`}</div>`;}

/* ---------- gear ---------- */
function vGear(){
  const q=val("gear-q");
  let rows=G.items().filter(i=>(!UI.gearCat||(UI.gearCat==="__cases"?i.is_case:i.category===UI.gearCat))&&(!UI.gearStatus||(UI.gearStatus==="__nophoto"?!i.photo_path:i.status===UI.gearStatus))&&
    G.matches([i.tag,i.name,i.brand,i.model,i.serial,i.room,i.shelf,i.category],q)).sort(G.byTag);
  const live=G.items().filter(i=>i.status!=="retired");
  return `<div class="head"><div class="sp"><span class="eyebrow">Gear · ${live.length} items</span><h1>Everything in the cage</h1></div>
    ${isAdmin()?`<button class="btn" data-act="export">Export</button><button class="btn" data-write data-act="import">Import</button>`:""}<button class="btn primary" data-write data-act="add-item">Add gear</button></div>
  ${showFin()?`<div class="kpis"><div class="kpi"><span class="eyebrow">Invested</span><span class="v">${kpiMoney(G.sum(live,G.buy))}</span><span class="s">What you paid</span></div>
    <div class="kpi hero"><span class="eyebrow">Replacement value</span><span class="v">${kpiMoney(G.sum(live.filter(i=>i.status!=="lost"),G.repl))}</span><span class="s">To rebuy today</span></div>
    <div class="kpi"><span class="eyebrow">Showing</span><span class="v">${rows.length}</span><span class="s">${money(G.sum(rows,G.repl))}</span></div></div>`
  :`<div class="kpis"><div class="kpi"><span class="eyebrow">In the cage</span><span class="v">${live.length}</span><span class="s">items</span></div><div class="kpi"><span class="eyebrow">Out now</span><span class="v">${live.filter(i=>i.status==="out").length}</span><span class="s">on jobs</span></div><div class="kpi"><span class="eyebrow">Showing</span><span class="v">${rows.length}</span><span class="s">items</span></div></div>`}
  <div class="toolbar"><input class="input" id="gear-q" data-keep placeholder="Search tag, name, serial, shelf" value="${esc(q)}" aria-label="Search gear">
    <select class="input" data-ui="gearCat" aria-label="Category" style="flex:0 1 170px"><option value="">All categories</option><option value="__cases" ${UI.gearCat==="__cases"?"selected":""}>Cases only</option>${G.CATS.map(c=>`<option ${UI.gearCat===c[0]?"selected":""}>${c[0]}</option>`).join("")}</select>
    <select class="input" data-ui="gearStatus" aria-label="Status" style="flex:0 1 150px"><option value="">Any status</option>${Object.entries(G.STATUS).map(([k,v])=>`<option value="${k}" ${UI.gearStatus===k?"selected":""}>${v[0]}</option>`).join("")}<option value="__nophoto" ${UI.gearStatus==="__nophoto"?"selected":""}>No photo yet (${G.items().filter(i=>!i.photo_path).length})</option></select></div>
  <div class="panel">${rows.length?rows.slice(0,400).map(i=>{const w=G.whereIs(i);return `<div class="row click" data-act="item" data-id="${i.id}">${thumbHTML(i,true)}<div class="grow" style="display:grid;gap:2px"><div class="t" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${tagHTML(i)}${nameHTML(i)}${i.critical?`<span class="crit">Critical</span>`:""}</div>
      <div class="small muted">${esc(w.text)}</div></div><div style="display:grid;justify-items:end;gap:3px">${statusChip(i.status)}${showFin()?`<span class="small num muted">${money(G.repl(i))}</span>`:""}</div></div>`;}).join("")
    :`<div class="empty">${G.items().length?"Nothing matches.":"No gear yet."}</div>`}</div>`;}
let histCache={};
function vItem(){
  const i=G.item(UI.id);if(!i)return `<div class="panel empty">This item isn't here. <a href="#gear">Back to gear</a></div>`;
  const w=G.whereIs(i);const kits=[...S.kits.values()].filter(k=>(k.item_ids||[]).includes(i.id));
  const recs=[...S.maintenance.values()].filter(r=>r.item_id===i.id).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const comps=(i.companions||[]).map(G.item).filter(Boolean);const home=i.home_case_id&&G.item(i.home_case_id);
  if(!histCache[i.id]){histCache[i.id]={loading:true,rows:[]};St.itemEvents(i.id).then(r=>{histCache[i.id]={rows:r};schedule();});}
  const hist=histCache[i.id];
  const list=arr=>arr.map(x=>`<div class="row click" data-act="item" data-id="${x.id}">${tagHTML(x)}<div class="grow">${esc(x.name)}${x.critical?` <span class="crit">Critical</span>`:""}</div>${statusChip(x.status)}</div>`).join("");
  return `<div class="head"><div class="sp"><span class="eyebrow"><a href="#gear" style="color:inherit">Gear</a> · ${esc(i.category)}${i.is_case?" · Case":""}</span><h1>${esc(i.name)}</h1>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${tagHTML(i)}${statusChip(i.status)}${i.critical?`<span class="crit">Critical</span>`:""}${i.example?chip("Example"):""}</div></div>
    <button class="btn" data-act="print-one" data-id="${i.id}">Print label</button><button class="btn primary" data-write data-act="edit-item" data-id="${i.id}">Edit</button></div>
  <div class="stack">
  <div class="photo-row"><div class="photo-big">${i.photo_path?`<img src="${esc(photoUrl(i,false))}" alt="Photo of ${esc(i.name)}" data-act="photo" data-id="${i.id}">`:(canWrite()?`<button type="button" class="photo-empty add" data-act="photo-add" data-id="${i.id}">${IC.cam}<span><b>Tap to add a photo</b></span><span class="small">Take one or choose from your library</span></button>`:`<div class="photo-empty">${IC.cam}<span>No photo yet</span></div>`)}
      <div class="photo-acts" data-write>${i.photo_path?`<button class="btn small" data-act="photo-add" data-id="${i.id}">Replace photo</button>`:""}${i.photo_path?`<button class="btn small danger" data-act="photo-rm" data-id="${i.id}" data-confirm="Remove photo?">Remove</button>`:""}</div></div>
    <div class="photo-qr"><div class="qr">${window.qrcode?window.GCLabels.qrSVG("GC:"+i.tag):""}</div><span class="tag ${i.is_case?"case":""}">${esc(i.tag)}</span><span class="small muted">Scan to find this item</span></div></div>
  ${i.removal_requested_at?`<div class="banner"><div class="grow"><b>Removal requested</b> by ${esc(G.personName(i.removal_requested_by)||"crew")} · ${fmtWhen(i.removal_requested_at)}${i.removal_reason?`<br><span class="small">${esc(i.removal_reason)}</span>`:""}</div>${isAdmin()?`<button class="btn small danger" data-act="del-item" data-id="${i.id}" data-confirm="Delete for good?">Approve and delete</button><button class="btn small" data-act="removal-keep" data-id="${i.id}">Keep item</button>`:`<button class="btn small" data-write data-act="removal-keep" data-id="${i.id}">Withdraw request</button>`}</div>`:""}
  <div class="where">${chip("Where",w.kind)}<b>${esc(w.text)}</b></div>
  ${bagPanelHTML(i)}
  ${i.is_case?`<div class="grid2"><div class="panel"><div class="ptitle"><h2>Lives in this case</h2>${isAdmin()?`<button class="btn small" data-write data-act="case-contents" data-id="${i.id}">Edit</button>`:`<span class="small muted">Fixed contents</span>`}</div>${list(G.caseContents(i.id))||`<div class="empty">No fixed contents.${isAdmin()?" Tap Edit to choose what lives in this case.":""}</div>`}</div>
    <div class="panel"><div class="ptitle"><h2>Packed in it now</h2></div>${list(G.packedIn(i.id))||`<div class="empty">Empty.</div>`}</div></div>`:""}
  <div class="panel pad"><dl class="facts">${[["Brand and model",[i.brand,i.model].filter(Boolean).join(" ")],["Serial",i.serial],["Shelf",[i.room,i.shelf].filter(Boolean).join(" · ")],["Home case",home?home.tag+" "+home.name:""],
    ["Purchased",fmtDate(i.purchase_date)],["Supplier",i.supplier],...(showFin()?[["Owner",G.fin(i).owner||""],["Purchase cost",moneyIn(G.fin(i).purchase_cost,G.fin(i).cost_currency)],["Replacement cost",money(G.repl(i))]]:[]),["Service every",G.num(i.service_days)?i.service_days+" days":""],["Last serviced",fmtDate(i.last_serviced)]]
    .map(f=>`<div><dt>${f[0]}</dt><dd>${esc(f[1]||"—")}</dd></div>`).join("")}</dl>${i.notes?`<p style="margin:12px 0 0">${esc(i.notes)}</p>`:""}</div>
  ${comps.length?`<div class="panel"><div class="ptitle"><h2>Always goes out with</h2></div>${list(comps)}</div>`:""}
  ${kits.length?`<div class="panel pad"><span class="eyebrow">In kits</span><div>${kits.map(k=>esc(k.name)).join(", ")}</div></div>`:""}
  <div class="panel"><div class="ptitle"><h2>Maintenance</h2><button class="btn small" data-write data-act="add-maint" data-item="${i.id}">Log</button></div>
    ${recs.map(r=>`<div class="row click" data-act="edit-maint" data-id="${r.id}"><div class="grow">${fmtDate(r.date)} · ${esc(r.type)}<div class="small muted">${esc(r.description)}</div></div>${r.status==="open"?chip("Open","warn"):""}<span class="num small">${money(G.mcost(r))}</span></div>`).join("")||`<div class="empty">Nothing logged.</div>`}</div>
  <div class="panel"><div class="ptitle"><h2>History</h2></div>${hist.loading?`<div class="empty">Loading…</div>`:hist.rows.slice(0,40).map(e=>{const j=e.job_id&&S.jobs.get(e.job_id);const c=e.case_id&&G.item(e.case_id);
    return `<div class="row"><div class="grow"><b style="text-transform:capitalize">${esc(e.action)}</b>${j?" · "+esc(j.name):""}${c?" · in "+esc(c.tag):""}${e.note?" · "+esc(e.note):""}<div class="small muted">${fmtWhen(e.at)}${e.by?" · "+esc(G.personName(e.by)):""}</div></div></div>`;}).join("")||`<div class="empty">No scans yet.</div>`}</div>
  <div style="display:flex;gap:8px;flex-wrap:wrap" data-write><button class="btn" data-act="dup-item" data-id="${i.id}">Duplicate</button>${isAdmin()?`<button class="btn danger" data-act="del-item" data-id="${i.id}" data-confirm="Delete for good?">Delete</button>`:(i.removal_requested_at||!(S.mode==="demo"||S.hasFinance)?"":`<button class="btn danger" data-act="removal-request" data-id="${i.id}">Request removal</button>`)}</div>
  </div>`;}

/* ---------- kits ---------- */
function vKits(){const kits=[...S.kits.values()].sort((a,b)=>a.name.localeCompare(b.name));
  return `<div class="head"><div class="sp"><span class="eyebrow">${kits.length} kit${kits.length===1?"":"s"}</span><h1>Kit assembly</h1></div><button class="btn primary" data-write data-act="add-kit">New kit</button></div>
  ${kits.length?`<div class="grid2">${kits.map(k=>{const its=(k.item_ids||[]).map(G.item).filter(Boolean);const bad=its.filter(i=>i.status!=="available");
    const inCases=G.sum(its.filter(i=>i.is_case),c=>G.caseContents(c.id).length);
    return `<div class="panel pad stack" style="gap:8px"><div style="display:flex;gap:8px;justify-content:space-between;align-items:center"><h2>${esc(k.name)}</h2><span class="tag">${esc(k.tag||"")}</span></div>
      ${kitStrip(k)}
      ${kitVideoBtn(k)}
      ${k.description?`<div class="small muted">${esc(k.description)}</div>`:""}
      <div style="display:flex;gap:6px;flex-wrap:wrap">${bad.length?chip(bad.length+" unavailable","warn"):chip("Ready","ok")}${chip(its.length+" items"+(inCases?` + ${inCases} in cases`:""))}</div>
      ${showFin()?`<div class="small">Replacement value <b class="num">${money(G.sum(its,G.repl)+G.sum(its.filter(i=>i.is_case),c=>G.sum(G.caseContents(c.id),G.repl)))}</b></div>`:""}
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn small" data-act="kit-gallery" data-id="${k.id}" data-idx="0">Photos (${(k.photos||[]).length}/${St.KIT_PHOTO_MAX})</button>${G.videosOn()&&!G.kitVideo(k)?`<button class="btn small" data-write data-act="kit-video-edit" data-id="${k.id}">Add video</button>`:""}<button class="btn small" data-write data-act="edit-kit" data-id="${k.id}">Edit</button><button class="btn small primary" data-write data-act="kit-job" data-id="${k.id}">Start a job</button></div></div>`;}).join("")}</div>`
  :`<div class="panel empty">Kits are gear that travels together, like an A-camera build. Add cases to a kit and everything that lives in them comes along.</div>`}`;}

/* ---------- maintenance ---------- */
function vMaint(){const recs=[...S.maintenance.values()].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const q=val("maint-q");const toks=G.norm(q)?[q]:[];
  const hay=r=>{const i=G.item(r.item_id)||{};return [i.tag,i.name,i.brand,i.serial,r.type,r.description,r.vendor];};
  const shown=recs.filter(r=>(toks.length?true:(UI.mFilter==="all"||r.status===UI.mFilter))&&(!toks.length||G.matches(hay(r),q)));
  const gearHits=toks.length?G.searchItems(q,6):[];const due=G.serviceDue();
  const yr=String(new Date().getFullYear());
  return `<div class="head"><div class="sp"><span class="eyebrow">Maintenance</span><h1>Service and repairs</h1></div><button class="btn primary" data-write data-act="add-maint">Log</button></div>
  <div class="kpis"><div class="kpi"><span class="eyebrow">Open</span><span class="v">${recs.filter(r=>r.status==="open").length}</span><span class="s">Repairs and services</span></div>
    <div class="kpi"><span class="eyebrow">Service due</span><span class="v">${due.filter(d=>d.left<=0).length}</span><span class="s">${due.filter(d=>d.left>0).length} more within 14 days</span></div>
    <div class="kpi"><span class="eyebrow">Spent in ${yr}</span><span class="v">${kpiMoney(G.sum(recs.filter(r=>String(r.date).startsWith(yr)),G.mcost))}</span><span class="s">${money(G.sum(recs,G.mcost))} all time</span></div></div>
  ${due.length?`<div class="panel" style="margin-bottom:14px"><div class="ptitle"><h2>Service schedule</h2></div>${due.map(d=>`<div class="row">${tagHTML(d.item)}<div class="grow"><b>${esc(d.item.name)}</b><div class="small muted">Every ${d.item.service_days} days · last ${fmtDate(d.item.last_serviced||d.item.purchase_date)}</div></div>
    ${chip(d.left<0?-d.left+"d overdue":d.left===0?"Due today":"Due "+fmtDate(d.due),d.left<0?"bad":d.left===0?"warn":"")}<button class="btn small" data-write data-act="add-maint" data-item="${d.item.id}" data-type="Service">Log</button></div>`).join("")}</div>`:""}
  <div class="toolbar"><input class="input" id="maint-q" data-keep placeholder="Search gear or records: tag, name, serial, repair notes" value="${esc(q)}" aria-label="Search gear or maintenance records">
    ${q?`<button class="btn small" data-act="maint-clear">Clear</button>`:""}</div>
  ${gearHits.length?`<div class="panel" style="margin-bottom:14px"><div class="ptitle"><h2>Gear</h2><span class="small muted">Tap Log to add a service or repair</span></div>${gearHits.map(i=>{const n=recs.filter(r=>r.item_id===i.id).length;
    return `<div class="row">${thumbHTML(i,true)}${tagHTML(i)}<div class="grow click" data-act="item" data-id="${i.id}"><b>${esc(i.name)}</b><div class="small muted">${n?n+" record"+(n>1?"s":""):"No records yet"} · ${esc(G.whereIs(i).text)}</div></div>
      <button class="btn small primary" data-write data-act="add-maint" data-item="${i.id}">Log</button></div>`;}).join("")}</div>`:""}
  <div class="panel"><div class="ptitle"><h2>${toks.length?"Matching records":"Log"}</h2>${toks.length?`<span class="small muted">${shown.length} found</span>`:`<div class="seg">${[["open","Open"],["done","Done"],["all","All"]].map(o=>`<button class="${UI.mFilter===o[0]?"on":""}" data-act="mfilter" data-v="${o[0]}">${o[1]}</button>`).join("")}</div>`}</div>
    ${shown.map(r=>{const i=G.item(r.item_id);return `<div class="row click" data-act="edit-maint" data-id="${r.id}">${thumbHTML(i)}${tagHTML(i)}<div class="grow"><b>${esc(i?i.name:"Deleted item")}</b><div class="small muted">${fmtDate(r.date)} · ${esc(r.type)} · ${esc(r.description)}</div></div>
      <span class="num small">${money(G.mcost(r))}</span>${r.status==="open"?`<button class="btn small" data-write data-act="done-maint" data-id="${r.id}">Done</button>`:chip("Done","ok")}</div>`;}).join("")||`<div class="empty">${toks.length?"No records match. Use Log next to a gear result to add one.":UI.mFilter==="open"?"No open maintenance.":"Nothing logged yet."}</div>`}</div>`;}

/* ---------- labels ---------- */
function labelPool(){const f=UI.labelFilter;const q=val("label-q");
  return G.items().filter(i=>i.status!=="retired"&&(!f||(f==="__cases"?i.is_case:i.category===f))&&G.matches([i.tag,i.name,i.brand,i.model,i.room,i.shelf],q)).sort(G.byTag);}
function vLabels(){const pool=labelPool();const sel=G.items().filter(i=>UI.labelSel.has(i.id)).sort(G.byTag);const L=window.GCLabels.LAYOUTS;
  return `<div class="head"><div class="sp"><span class="eyebrow">QR labels</span><h1>Print labels</h1></div><button class="btn primary" data-act="print-labels" ${sel.length?"":"disabled"}>Print ${sel.length} label${sel.length===1?"":"s"}</button></div>
  <div class="panel pad stack">
    <div class="fg"><label class="f">Label sheet<select class="input" data-ui="labelLayout">${Object.entries(L).map(([k,v])=>`<option value="${k}" ${UI.labelLayout===k?"selected":""}>${esc(v.name)}</option>`).join("")}</select></label>
      <label class="f">Skip used spaces at the start<input class="input" type="number" min="0" max="64" id="label-skip" value="${UI.labelSkip}"><span class="hint">For a part-used sticker sheet</span></label></div>
    <div class="small muted">Labels show a QR code, the tag and the name. Use small labels for cables and cards, medium for bodies and lenses, and large ones on cases. In the print dialog set scale to 100% and margins to none.</div></div>
  <div class="toolbar" style="margin-top:14px"><input class="input" id="label-q" data-keep placeholder="Filter by tag, name or shelf" value="${esc(val("label-q"))}">
    <select class="input" data-ui="labelFilter" style="flex:0 1 170px"><option value="">All gear</option><option value="__cases" ${UI.labelFilter==="__cases"?"selected":""}>Cases only</option>${G.CATS.map(c=>`<option ${UI.labelFilter===c[0]?"selected":""}>${c[0]}</option>`).join("")}</select>
    <button class="btn small" data-act="label-all">Select all ${pool.length}</button><button class="btn small" data-act="label-none">Clear</button></div>
  <div class="panel">${pool.slice(0,500).map(i=>`<label class="row click" style="cursor:pointer"><input type="checkbox" data-label="${i.id}" ${UI.labelSel.has(i.id)?"checked":""} style="width:20px;height:20px">${tagHTML(i)}<div class="grow">${esc(i.name)}<div class="small muted">${esc([i.room,i.shelf].filter(Boolean).join(" · "))}</div></div></label>`).join("")||`<div class="empty">No gear matches.</div>`}</div>
  ${sel.length?`<h2 style="margin:18px 0 8px">Preview, first sheet</h2><div class="lbl-preview" id="lbl-prev"></div>`:""}`;}
/* photos: read the picked image, make a 1600 px photo and a 320 px square thumbnail, then upload both */
async function loadImage(file){
  if(window.createImageBitmap){try{return await createImageBitmap(file,{imageOrientation:"from-image"});}catch(e){}}
  return await new Promise((res,rej)=>{const img=new Image();img.onload=()=>res(img);img.onerror=()=>rej(new Error("This browser can't read that file. Use a JPEG or PNG photo."));img.src=URL.createObjectURL(file);});}
function drawTo(img,max,square){const w=img.width,h=img.height;let sx=0,sy=0,sw=w,sh=h;if(square){const s=Math.min(w,h);sx=(w-s)/2;sy=(h-s)/2;sw=sh=s;}
  const k=Math.min(1,max/Math.max(sw,sh));const c=document.createElement("canvas");c.width=Math.round(sw*k);c.height=Math.round(sh*k);
  const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,sx,sy,sw,sh,0,0,c.width,c.height);return c;}
const toBlob=(c,q)=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error("Couldn't process that photo")),"image/jpeg",q));
async function addKitPhoto(id,file){const k=S.kits.get(id);if(!k)return;
  if(S.mode==="live"&&!navigator.onLine){toast("Adding a photo needs a connection. Try again when you're online.","bad");return;}
  if(!/^image\//.test(file.type||"image/")){toast("That isn't a photo. Choose a JPEG or PNG.","bad");return;}
  toast("Saving photo…");
  try{const img=await loadImage(file);const full=await toBlob(drawTo(img,1600,false),0.82);const thumb=await toBlob(drawTo(img,320,true),0.8);
    const r=await St.uploadKitPhoto(k,full,thumb);toast(r.ok?`Photo added to ${k.name}`:"Couldn't save the photo: "+r.message,r.ok?"ok":"bad");
    if(r.ok&&M.gal&&M.gal.id===id)kitGallery(id,(S.kits.get(id).photos||[]).length-1);}
  catch(e){toast(e.message||"Couldn't read that photo","bad");}}
function pickImage(cb){const inp=document.createElement("input");inp.type="file";inp.accept="image/*";inp.style.display="none";document.body.appendChild(inp);
  inp.addEventListener("change",()=>{const f=inp.files&&inp.files[0];inp.remove();if(f)cb(f);});inp.click();}
async function addPhoto(id,file){const i=G.item(id);if(!i)return;
  if(S.mode==="live"&&!navigator.onLine){toast("Adding a photo needs a connection. Try again when you're online.","bad");return;}
  if(!/^image\//.test(file.type||"image/")){toast("That isn't a photo. Choose a JPEG or PNG.","bad");return;}
  toast("Saving photo…");
  try{const img=await loadImage(file);const full=await toBlob(drawTo(img,1600,false),0.82);const thumb=await toBlob(drawTo(img,320,true),0.8);
    const r=await St.uploadPhoto(i,full,thumb);toast(r.ok?`Photo saved for ${i.tag}`:"Couldn't save the photo: "+r.message,r.ok?"ok":"bad");}
  catch(e){toast(e.message||"Couldn't read that photo","bad");}}
function printLabels(list){const html=window.GCLabels.sheetHTML(list,UI.labelLayout,UI.labelSkip);$("#print-area").innerHTML=html;setTimeout(()=>window.print(),80);}
function fillPreview(){const el=$("#lbl-prev");if(!el)return;const sel=G.items().filter(i=>UI.labelSel.has(i.id)).sort(G.byTag);const L=window.GCLabels.LAYOUTS[UI.labelLayout];
  el.innerHTML=window.GCLabels.sheetHTML(sel.slice(0,Math.max(1,L.cols*L.rows-UI.labelSkip)),UI.labelLayout,UI.labelSkip);
  const pg=el.querySelector(".lbl-page");if(pg){const w=el.clientWidth-20;const s=Math.min(1,w/pg.offsetWidth);pg.style.transform=`scale(${s})`;el.style.height=(pg.offsetHeight*s+24)+"px";}}

/* ---------- people, more, settings ---------- */
function vPeople(){if(!isAdmin())return `<div class="panel empty">Only admins can manage people.</div>`;
  const ps=[...S.profiles.values()].sort((a,b)=>(a.role==="pending"?0:1)-(b.role==="pending"?0:1)||String(a.name).localeCompare(String(b.name)));
  return `<div class="head"><div class="sp"><span class="eyebrow">People</span><h1>Crew access</h1></div></div>
  <div class="panel">${ps.map(p=>`<div class="row"><div class="grow"><b>${esc(p.name||p.email)}</b>${p.id===S.me.id?" (you)":""}<div class="small muted">${esc(p.email||"")}</div></div>
    <select class="input" style="width:auto" data-role="${p.id}" ${p.id===S.me.id?"disabled":""}>${[["pending","Waiting"],["crew","Crew"],["admin","Admin"],["disabled","No access"]].map(r=>`<option value="${r[0]}" ${p.role===r[0]?"selected":""}>${r[1]}</option>`).join("")}</select></div>`).join("")}</div>
  <form class="panel pad stack" data-form="access" style="margin-top:14px"><h2>Automatic approval</h2>
    <label class="f">Company email domain<input class="input" name="allowed_domain" value="${esc(S.settings.allowed_domain||"")}" placeholder="kehelmala.com"><span class="hint">People who sign in with an email at this domain become crew straight away. Everyone else waits for you to approve them here.</span></label>
    <div><button class="btn primary">Save</button></div></form>`;}
/* Counted bags on the item page: the count, and (admins) combining separately tagged identical units into one bag */
function bagPanelHTML(i){if(!G.v5())return"";const sib=isAdmin()?G.bagSiblings(i):[];const q=G.qtyOf(i);
  if(q<=1&&!sib.length)return"";
  return `<div class="panel pad" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div class="grow" style="flex:1 1 240px">
    ${q>1?`<b>Bag of ${q}.</b> One label for the bag; checks confirm the count.`:""}
    ${sib.length?`<div class="${q>1?"small muted":""}">${q>1?"":"<b>Bag them up?</b> "}${sib.length} more ${esc(i.name)} ${sib.length>1?"are":"is"} tagged separately (${sib.slice(0,4).map(x=>esc(x.tag)).join(", ")}${sib.length>4?"…":""}). Combine them into one labelled bag or box.</div>`:""}</div>
    ${sib.length?`<button class="btn" data-write data-act="combine-open" data-id="${i.id}">Combine into a bag</button>`:""}</div>`;}
function combineModal(){const p=M.comb;const i=G.item(p.id);if(!i){closeModal();return;}const sib=G.bagSiblings(i);const total=G.qtyOf(i)+G.sum(sib.filter(x=>p.sel.has(x.id)),G.qtyOf);
  openModal(`${mh("Combine into one bag")}<div class="mb"><div>Put these in one bag or box with one label. The other tags are retired, kits that used them now use the bag, and the history stays.</div>
    <div class="panel"><div class="row">${thumbHTML(i)}${tagHTML(i)}<div class="grow"><b>${esc(i.name)}</b><div class="small muted">Keeps this one${String(i.tag).match(/-\d+$/)?` as ${esc(String(i.tag).replace(/-\d+$/,""))}`:""}</div></div></div>
      ${sib.map(x=>`<label class="row click" style="cursor:pointer"><input type="checkbox" data-comb="${x.id}" ${p.sel.has(x.id)?"checked":""} style="width:20px;height:20px">${tagHTML(x)}<div class="grow">${esc(x.name)}<div class="small muted">${esc(G.whereIs(x).text)}</div></div></label>`).join("")}</div>
    <div>Bag of <b>${total}</b>. Print a new label for the bag afterwards.</div></div>
    <div class="mf"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-write data-act="combine-save" ${p.sel.size?"":"disabled"}>Combine ${p.sel.size+1}</button></div>`);}
/* ---------- monthly audit ----------
   Go case by case or shelf by shelf. Tick what you can see (or All here), mark what's gone, and anything you find
   that belongs elsewhere is moved here and shows up on the put-away list. */
const thisMonth=i=>i&&i.audited_at&&String(i.audited_at).slice(0,10)>=G.auditMonth().start;
function vAudit(){
  if(!G.v5())return `<div class="head"><div class="sp"><span class="eyebrow">Audit</span><h1>Monthly audit</h1></div></div><div class="panel empty">The audit needs database update 5. ${isAdmin()?"Run it in Supabase, then reload.":"Ask an admin to run it."}</div>`;
  if(UI.audit)return auditSheetHTML();
  const a=G.auditProgress();const mon=G.parseD(a.start).toLocaleDateString(undefined,{month:"long"});
  const cases=G.items().filter(i=>i.is_case&&i.status!=="retired").sort(G.byTag);
  const caseDone=c=>{const l=G.caseAuditList(c).filter(i=>!G.jobHolding(i.id));return thisMonth(c)&&l.every(thisMonth);};
  return `<div class="head"><div class="sp"><span class="eyebrow">Audit · ${esc(mon)}</span><h1>Monthly audit</h1>
      <div class="small muted">${G.today()>a.due?"Was due on the first Friday, "+fmtDate(a.due):a.isDue?"Due today":"Due on the first Friday, "+fmtDate(a.due)}. Open each case and shelf, tick what's there, and fix anything in the wrong place.</div></div></div>
  <div class="panel pad stack"><div style="display:flex;justify-content:space-between;gap:10px"><b>${a.done} of ${a.total} items checked this month</b><span class="num">${a.pct}%</span></div>
    <div class="bar ${a.pct>=100?"ok":""}"><i style="width:${a.pct}%"></i></div>
    ${scanBarHTML("scan-audit","Scan a case to audit it")}</div>
  ${G.v5()?putAwayHTML(G.putAwayList(),6):""}
  <div class="panel" style="margin-top:14px"><div class="ptitle"><h2>Cases</h2><span class="small muted">${cases.filter(caseDone).length}/${cases.length} done</span></div>
    ${cases.map(c=>{const n=G.caseAuditList(c).length;const done=caseDone(c);const out=G.jobHolding(c.id);
      return `<div class="row click" data-act="audit-open" data-type="case" data-id="${c.id}">${thumbHTML(c,true)}<div class="grow"><div class="t" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${tagHTML(c)}${nameHTML(c)}</div>
        <div class="small muted">${n} item${n===1?"":"s"}${c.room||c.shelf?" · "+esc([c.room,c.shelf].filter(Boolean).join(" · ")):""}${out?" · out on "+esc(out.name):""}</div></div>${done?chip("Done","ok"):""}</div>`;}).join("")||`<div class="empty">No cases yet.</div>`}</div>
  <div class="panel" style="margin-top:14px"><div class="ptitle"><h2>Shelves</h2><span class="small muted">Gear that isn't kept in a case</span></div>
    ${G.shelves().map(([k,n])=>{const l=G.shelfAuditList(k);const d=l.filter(thisMonth).length;
      return `<div class="row click" data-act="audit-open" data-type="shelf" data-key="${esc(k)}"><div class="grow"><b>${esc(k)}</b><div class="small muted">${n} item${n===1?"":"s"}</div></div>${d===l.length&&l.length?chip("Done","ok"):d?chip(d+"/"+l.length):""}</div>`;}).join("")||`<div class="empty">Everything is kept in cases.</div>`}</div>`;}
function auditTargetList(){const t=UI.audit;if(!t)return[];const base=t.type==="case"?G.caseAuditList(G.item(t.id)):G.shelfAuditList(t.key);
  const extra=UI.auditFound.map(G.item).filter(x=>x&&!base.some(b=>b.id===x.id));return [...base,...extra];}
function auditSheetHTML(){const t=UI.audit;const c=t.type==="case"&&G.item(t.id);if(t.type==="case"&&!c){UI.audit=null;return vAudit();}
  const list=auditTargetList();const found=new Set(UI.auditFound);
  const usable=list.filter(i=>!G.jobHolding(i.id)&&i.status!=="lost");const ticked=usable.filter(i=>UI.auditTicks.has(i.id)).length;
  const row=i=>{const out=G.jobHolding(i.id);const on=UI.auditTicks.has(i.id);const isFound=found.has(i.id);
    const where=isFound?(i.home_case_id&&G.item(i.home_case_id)?"Normally in "+G.item(i.home_case_id).tag:i.in_case_id&&G.item(i.in_case_id)?"Recorded in "+G.item(i.in_case_id).tag:"Recorded on "+G.shelfKey(i)):"";
    return `<div class="line ${on?"done":""} ${out||i.status==="lost"?"left":""}">${out||i.status==="lost"?`<span class="tick" aria-hidden="true"></span>`
      :`<button class="tick" data-write data-act="audit-tick" data-id="${i.id}" aria-pressed="${on}" aria-label="${on?"Seen":"Tick if you can see it"}: ${esc(i.name)}">${CHECK}</button>`}
      ${thumbHTML(i)}<div class="grow"><div class="t">${tagHTML(i)}${nameHTML(i)}${i.critical?`<span class="crit">Critical</span>`:""}${thisMonth(i)&&!on?chip("Checked "+fmtDate(String(i.audited_at).slice(0,10)),"ok"):""}${isFound?chip("Found here","warn"):""}</div>
        <div class="small muted">${out?"Out on "+esc(out.name):i.status==="lost"?"Marked missing":where?esc(where)+". Saving moves it here":i.status==="maintenance"?"In repair":""}
        ${G.qtyOf(i)>1&&!out?` Count: <input class="input count" type="number" min="0" id="au-count-${i.id}" value="${G.qtyOf(i)}" aria-label="How many are in the bag"> of ${G.qtyOf(i)}`:""}</div></div>
      ${!out&&i.status!=="lost"?`<div class="acts" data-write><button class="btn small danger" data-act="audit-miss" data-id="${i.id}" data-confirm="Mark missing?">Missing</button></div>`:""}</div>`;};
  const easy=usable.filter(i=>!i.critical&&!UI.auditTicks.has(i.id)).length;
  return `<div class="head"><div class="sp"><span class="eyebrow"><a href="#audit" data-act="audit-close" style="color:inherit">Audit</a> · ${t.type==="case"?"Case":"Shelf"}</span>
      <h1>${t.type==="case"?esc(c.tag+" · "+c.name):esc(t.key)}</h1><div class="small muted">Tick everything you can see. Scan anything else you find here: it's moved here and goes on the put-away list.</div></div>
    <button class="btn small" data-act="audit-close">Back to audit</button></div>
  <div class="panel pad stack">${scanBarHTML("scan-audit","Scan items to tick them, or anything that shouldn't be here")}
    ${easy>1?`<div><button class="btn" data-write data-act="audit-all">All here${usable.some(i=>i.critical)?" except critical":""} (${easy})</button></div>`:""}</div>
  <div class="panel" style="margin-top:14px">${list.map(row).join("")||`<div class="empty">Nothing is recorded here. Scan what you find.</div>`}</div>
  <div class="footer"><div class="grow"><div class="small"><b>${ticked}</b> of ${usable.length} ticked</div><div class="bar ${ticked===usable.length&&usable.length?"ok":""}"><i style="width:${usable.length?ticked/usable.length*100:0}%"></i></div>
    <div class="small muted">Anything not ticked stays unchecked for this month, so you can come back to it.</div></div>
    <button class="btn primary big" data-write data-act="audit-save" ${ticked||(t.type==="case"&&!usable.length)?"":"disabled"}>Save ${ticked||""}</button></div>`;}
function vMore(){const link=(h,t,s)=>`<a class="row click" href="#${h}" style="text-decoration:none;color:inherit"><div class="grow"><b>${t}</b><div class="small muted">${s}</div></div><span class="muted">›</span></a>`;
  return `<div class="head"><div class="sp"><span class="eyebrow">More</span><h1>${esc(S.me&&S.me.name||"Menu")}</h1></div></div>
  <div class="panel">${link("kits","Kit assembly","Kits that go out together, with reference photos")}${link("maint","Maintenance","Service schedule and repairs")}${link("audit","Monthly audit","Check cases and shelves; due the first Friday of each month")}${link("labels","Print QR labels","Sticker sheets and label printer rolls")}
    ${isAdmin()?link("people","People","Approve crew and set who's an admin"):""}${link("settings","Settings","Studio name, currency, sync and sign out")}</div>`;}
function vSettings(){const n=St.pending();
  return `<div class="head"><div class="sp"><span class="eyebrow">Settings</span><h1>Settings</h1></div></div>
  <div class="stack">
  ${realAdmin()?`<div class="panel pad stack"><h2>Admin view</h2><div>Costs, ownership, spreadsheet import and export, deleting gear and People are only shown to admins. Switch to crew view to check exactly what crew see.</div><div><button class="btn" data-act="view-as-crew" data-v="${UI.viewAsCrew?"off":"on"}">${UI.viewAsCrew?"Back to admin view":"View as crew"}</button></div></div>`:""}
  <form class="panel pad stack" data-form="me"><h2>You</h2><label class="f">Your name, as the crew sees it<input class="input" name="name" value="${esc(S.me&&S.me.name||"")}"></label><div><button class="btn primary">Save</button></div></form>
  ${isAdmin()?`<form class="panel pad stack" data-form="studio"><h2>Studio</h2><div class="fg"><label class="f">Studio name<input class="input" name="studio" value="${esc(S.settings.studio||"")}"></label>
    <label class="f">Show prices in<select class="input" name="currency"><option value="LKR" ${G.dispCur()==="LKR"?"selected":""}>Sri Lankan rupees (LKR)</option><option value="USD" ${G.dispCur()==="USD"?"selected":""}>US dollars (USD)</option></select><span class="hint">Each item keeps the price you paid in its own currency. Totals are converted with the rate below.</span></label></div>
    <div class="fg"><label class="f">Exchange rate: rupees per 1 US dollar<input class="input" name="usd_rate" id="usd-rate" type="number" step="0.01" min="0" value="${esc(S.settings.usd_rate??"")}" placeholder="e.g. 300.50"></label>
      <label class="f">Rate date<input class="input" type="date" name="rate_date" id="rate-date" value="${esc(S.settings.rate_date||"")}"></label>
      <label class="f">Source<input class="input" name="rate_source" id="rate-source" value="${esc(S.settings.rate_source||"")}" placeholder="CBSL indicative rate"></label></div>
    <div class="small muted">For the official rate, copy today's indicative USD rate from the <a href="https://www.cbsl.gov.lk/en/rates-and-indicators/exchange-rates/usd-lkr-Indicative-rate-chart" target="_blank" rel="noopener">Central Bank of Sri Lanka</a>. Or fetch the current market rate, which is close to the CBSL rate but not the same.</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary">Save</button><button type="button" class="btn" data-act="fetch-rate">Get today's market rate</button></div></form>`:""}
  <div class="panel pad stack"><h2>Sync</h2><div>${S.mode==="demo"?"Demo mode: everything stays on this device.":`${S.online?"Online":"Offline"} · ${n?`${n} change${n>1?"s":""} waiting to sync`:"all changes synced"}${S.lastSync?" · last synced "+fmtWhen(S.lastSync):""}`}</div>
    ${S.failed.length?`<div class="banner bad"><div class="grow">${S.failed.length} change${S.failed.length>1?"s were":" was"} refused by the server: ${esc(S.failed.slice(-3).map(f=>f.message).join("; "))}</div><button class="btn small" data-act="clear-failed">Dismiss</button></div>`:""}
    <div style="display:flex;gap:8px;flex-wrap:wrap">${S.mode!=="demo"?`<button class="btn" data-act="sync">Sync now</button>`:""}${isAdmin()?`<button class="btn" data-act="export">Export gear as CSV</button>`:""}</div></div>
  ${G.items().some(i=>i.example)&&isAdmin()?`<div class="panel pad stack"><h2>Example data</h2><div>Removes every item, kit, job and record marked as an example. Your own gear stays.</div><div><button class="btn danger" data-act="rm-examples" data-confirm="Remove all examples?">Remove example data</button></div></div>`:""}
  ${S.mode==="demo"?`<div class="panel pad stack"><h2>Demo</h2><div><button class="btn danger" data-act="reset-demo" data-confirm="Reset the demo?">Reset demo data</button></div></div>`:
    `<div><button class="btn" data-act="signout">Sign out</button></div>`}</div>`;}

/* ---------- modals ---------- */
function openModal(html){const m=$("#modal");m.innerHTML=`<div class="modal" role="dialog" aria-modal="true">${html}</div>`;m.hidden=false;const f=m.querySelector("[autofocus]");if(f)f.focus();}
function closeModal(){$("#modal").hidden=true;$("#modal").innerHTML="";for(const k in M)delete M[k];}
const mh=t=>`<div class="mh"><h2>${t}</h2><button class="btn small" data-act="close-modal">Close</button></div>`;
const crewOptions=sel=>[...S.profiles.values()].filter(p=>p.role==="admin"||p.role==="crew").sort((a,b)=>String(a.name).localeCompare(String(b.name)))
  .map(p=>`<option value="${p.id}" ${p.id===sel?"selected":""}>${esc(p.name||p.email)}</option>`).join("");
/* A new job can start from a saved kit or a past job's gear ("saved pulls"). */
function startFromHTML(sel){const kits=[...S.kits.values()].sort((a,b)=>a.name.localeCompare(b.name));
  const jobs=[...S.jobs.values()].filter(x=>x.status!=="cancelled").sort((a,b)=>String(b.starts_on||b.created_at||"").localeCompare(String(a.starts_on||a.created_at||""))).slice(0,30);
  return `<label class="f">Start from<select class="input" name="start_from"><option value="">An empty pull sheet</option>
    ${kits.length?`<optgroup label="Saved kits">${kits.map(k=>`<option value="kit:${k.id}" ${sel==="kit:"+k.id?"selected":""}>${esc(k.name)}</option>`).join("")}</optgroup>`:""}
    ${jobs.length?`<optgroup label="Past jobs: same gear again">${jobs.map(x=>`<option value="job:${x.id}" ${sel==="job:"+x.id?"selected":""}>${esc(x.name)}${x.starts_on?" · "+fmtDate(x.starts_on):""}</option>`).join("")}</optgroup>`:""}
    </select><span class="hint">Loads that gear onto the pull sheet. You can still add or remove items before checking out.</span></label>`;}
function jobForm(id,opts){opts=opts||{};const src=opts.fromJob&&S.jobs.get(opts.fromJob);
  const j=id?S.jobs.get(id):{name:src?src.name:"",starts_on:G.today(),due_on:G.addDays(G.today(),1),responsible_id:src&&src.responsible_id||S.me&&S.me.id,notes:src?src.notes||"":""};M.id=id||null;
  if(src&&!G.linesOf(src.id).length)St.loadJobLines(src.id);
  openModal(`${mh(id?"Edit job":src?"Pull again":"New job")}<form data-form="job"><div class="mb">
    <label class="f">Job or production *<input class="input" name="name" required value="${esc(j.name)}" placeholder="e.g. Harbour Coffee commercial" autofocus></label>
    ${id?"":startFromHTML(src?"job:"+src.id:opts.fromKit?"kit:"+opts.fromKit:"")}
    <div class="fg"><label class="f">Gear goes out<input class="input" type="date" name="starts_on" value="${esc(j.starts_on||"")}"></label><label class="f">Due back<input class="input" type="date" name="due_on" value="${esc(j.due_on||"")}"></label></div>
    <label class="f">Responsible crew member<select class="input" name="responsible_id">${crewOptions(j.responsible_id)}</select><span class="hint">They answer for this gear until the job closes, even if someone else brings it back.</span></label>
    <label class="f">Notes<input class="input" name="notes" value="${esc(j.notes||"")}" placeholder="Location, call time, anything to remember"></label><div class="err small" id="f-err" style="color:var(--bad)"></div></div>
    <div class="mf">${id&&j.status==="booked"?`<button type="button" class="btn danger" data-act="cancel-job" data-id="${id}" data-confirm="Cancel this job?">Cancel job</button><span style="flex:1"></span>`:""}
      <button type="button" class="btn" data-act="close-modal">Close</button><button class="btn primary">${id?"Save":"Create job"}</button></div></form>`);}
function itemForm(id,base){const i=id?G.fin(G.item(id)):Object.assign({category:"Camera",status:"available"},base||{});const isNew=!id;M.kind="item";M.id=id||null;M.picker={ids:(i.companions||[]).slice(),q:"",exclude:id};
  const rooms=[...new Set(G.items().map(x=>x.room).filter(Boolean))],shelves=[...new Set(G.items().map(x=>x.shelf).filter(Boolean))];
  const cases=G.items().filter(x=>x.is_case&&x.id!==id).sort(G.byTag);
  openModal(`${mh(isNew?"Add gear":"Edit "+esc(i.tag))}<form data-form="item" autocomplete="off"><div class="mb">
    <div class="fg"><label class="f">Name *<input class="input" name="name" required value="${esc(i.name)}" placeholder="e.g. SDI cable 3 ft" autofocus></label>
      <label class="f">Category<select class="input" name="category" id="f-cat">${G.CATS.map(c=>`<option ${c[0]===i.category?"selected":""}>${c[0]}</option>`).join("")}</select></label>
      <label class="f">Asset tag<input class="input" name="tag" id="f-tag" value="${esc(i.tag||G.nextTag(i.category))}" style="font-family:var(--f-tag);font-weight:700"><span class="hint">Printed on its QR label</span></label></div>
    <label class="chk"><input type="checkbox" name="is_case" ${i.is_case||(!id&&i.category==="Case")?"checked":""}><span><b>This is a case, bag or crate</b><br><span class="hint">Cases hold other gear. Scan a case at wrap, then scan what goes in it.</span></span></label>
    <div class="fg"><label class="f">Home case<select class="input" name="home_case_id"><option value="">None, lives on a shelf</option>${cases.map(c=>`<option value="${c.id}" ${c.id===i.home_case_id?"selected":""}>${esc(c.tag)} · ${esc(c.name)}</option>`).join("")}</select><span class="hint">For gear with a fixed place in a case. Packing it elsewhere at wrap is flagged.</span></label>
      <label class="f">Room<input class="input" name="room" list="dl-rooms" value="${esc(i.room)}" placeholder="e.g. Cage A"></label><label class="f">Shelf<input class="input" name="shelf" list="dl-shelves" value="${esc(i.shelf)}" placeholder="e.g. Shelf 2"></label></div>
    <datalist id="dl-rooms">${rooms.map(r=>`<option value="${esc(r)}">`).join("")}</datalist><datalist id="dl-shelves">${shelves.map(r=>`<option value="${esc(r)}">`).join("")}</datalist>
    <div class="fg"><label class="f">Brand<input class="input" name="brand" value="${esc(i.brand)}"></label><label class="f">Model<input class="input" name="model" value="${esc(i.model)}"></label><label class="f">Serial number<input class="input" name="serial" value="${esc(i.serial)}"></label></div>
    <label class="chk"><input type="checkbox" name="critical" ${i.critical?"checked":""}><span><b>Critical or easy to forget</b><br><span class="hint">Small parts and cables a shoot can't run without. Flagged on every pull sheet and check-in.</span></span></label>
    ${isAdmin()&&G.v5()?`<label class="f">Bag or box of identical parts<input class="input" name="qty" type="number" min="1" max="999" value="${esc(G.qtyOf(i)>1?i.qty:"")}" placeholder="Leave blank for a single item" style="max-width:260px"><span class="hint">For a labelled bag of small parts (antennas, hot shoe mounts): how many are in it. Checks then confirm the count instead of scanning each one.</span></label>`:""}
    <div class="fg">${showFin()?`<label class="f">Prices in<select class="input" name="cost_currency"><option value="LKR" ${(i.cost_currency||G.dispCur())==="LKR"?"selected":""}>Rupees (LKR)</option><option value="USD" ${(i.cost_currency||G.dispCur())==="USD"?"selected":""}>US dollars (USD)</option></select><span class="hint">The currency you paid in</span></label>
      <label class="f">Purchase cost<input class="input" name="purchase_cost" type="number" step="0.01" min="0" value="${esc(i.purchase_cost)}"></label>`:""}<label class="f">Purchase date<input class="input" name="purchase_date" type="date" value="${esc(i.purchase_date)}"></label>
      ${showFin()?`<label class="f">Replacement cost<input class="input" name="replacement_cost" type="number" step="0.01" min="0" value="${esc(i.replacement_cost)}"></label>`:""}<label class="f">Supplier<input class="input" name="supplier" value="${esc(i.supplier)}"></label></div>
    ${showFin()?`<div class="fg"><label class="f">Owner<input class="input" name="owner" list="dl-owners" value="${esc(i.owner||"")}" placeholder="e.g. KPPL"><span class="hint">Who owns this item. Only admins see this.</span></label></div><datalist id="dl-owners">${G.owners().map(o=>`<option value="${esc(o)}">`).join("")}</datalist>`:""}
    <div class="fg"><label class="f">Service every (days)<input class="input" name="service_days" type="number" min="0" value="${esc(i.service_days)}"></label><label class="f">Last serviced<input class="input" name="last_serviced" type="date" value="${esc(i.last_serviced)}"></label>
      ${isNew?`<label class="f">How many identical units?<input class="input" name="copies" type="number" min="1" max="50" value="1"><span class="hint">Each gets its own tag</span></label>`:`<label class="f">Status<select class="input" name="status">${Object.entries(G.STATUS).map(([k,v])=>`<option value="${k}" ${k===i.status?"selected":""}>${v[0]}</option>`).join("")}</select></label>`}</div>
    <div style="display:grid;gap:6px"><span class="eyebrow">Always goes out with</span><span class="hint">Cables, plates and chargers this item needs. They're added to the pull sheet automatically.</span><div id="picker">${pickerHTML()}</div></div>
    <label class="f">Notes<textarea class="input" name="notes" rows="2">${esc(i.notes)}</textarea></label><div class="small" id="f-err" style="color:var(--bad)"></div></div>
    <div class="mf"><button type="button" class="btn" data-act="close-modal">Cancel</button><button class="btn primary">${isNew?"Add to inventory":"Save"}</button></div></form>`);}
function pickerHTML(){const p=M.picker;const picked=p.ids.map(G.item).filter(Boolean);const res=p.q?G.searchItems(p.q,8).filter(i=>i.id!==p.exclude&&!p.ids.includes(i.id)):[];
  return `${picked.length?`<div class="panel">${picked.map(i=>`<div class="row">${tagHTML(i)}<div class="grow">${esc(i.name)}</div><button type="button" class="btn small" data-act="pick-rm" data-id="${i.id}">Remove</button></div>`).join("")}</div>`:""}
    <div class="scanbar"><input class="input" id="pick-q" placeholder="Search gear to add" value="${esc(p.q)}" aria-label="Search gear to add" style="font-size:15px;border-width:1px">
    ${res.length?`<div class="sugg">${res.map(i=>`<button type="button" data-act="pick-add" data-id="${i.id}">${tagHTML(i)}<span>${esc(i.name)}</span>${M.kind==="case"&&i.home_case_id&&i.home_case_id!==M.id&&G.item(i.home_case_id)?`<span class="small muted">moves from ${esc(G.item(i.home_case_id).tag)}</span>`:""}</button>`).join("")}</div>`:""}</div>`;}
function rerenderPicker(){const el=$("#picker");if(!el)return;const had=document.activeElement&&document.activeElement.id==="pick-q";el.innerHTML=pickerHTML();if(had){const i=$("#pick-q");i.focus();i.setSelectionRange(i.value.length,i.value.length);}}
function submitItem(f){const fd=new FormData(f);const g=k=>String(fd.get(k)??"").trim();const n=k=>g(k)===""?null:Number(g(k));
  const d={name:g("name"),category:g("category"),tag:g("tag").toUpperCase(),brand:g("brand"),model:g("model"),serial:g("serial"),room:g("room"),shelf:g("shelf"),is_case:fd.get("is_case")==="on",home_case_id:g("home_case_id")||null,
    critical:fd.get("critical")==="on",purchase_date:g("purchase_date")||null,supplier:g("supplier"),service_days:n("service_days"),last_serviced:g("last_serviced")||null,notes:g("notes"),companions:M.picker.ids.slice()};
  const err=$("#f-err");if(!d.name){err.textContent="Give the item a name.";return;}if(!d.tag){err.textContent="Give the item a tag.";return;}
  if(isAdmin()&&G.v5()){const q=n("qty");d.qty=q&&q>1?Math.floor(q):null;}
  // Costs and owner: admins only. With database update 4 they go to the admin-only table; before it (or in demo mode) they stay on the item.
  const finance=showFin()?{cost_currency:g("cost_currency")==="USD"?"USD":"LKR",purchase_cost:n("purchase_cost"),replacement_cost:n("replacement_cost"),owner:g("owner")}:null;
  const toFinTable=finance&&S.mode==="live"&&S.hasFinance;
  if(finance&&!toFinTable){const f=Object.assign({},finance);if(S.mode==="live")delete f.owner;Object.assign(d,f);}
  const saveFin=itemId=>{if(toFinTable)St.insert("item_finance",Object.assign({id:itemId},finance));};
  if(M.id){if(G.items().some(i=>i.id!==M.id&&String(i.tag).toUpperCase()===d.tag)){err.textContent=`Tag ${d.tag} is already used.`;return;}
    const old=G.item(M.id);d.status=g("status")||old.status;if(d.home_case_id!==old.home_case_id&&old.status==="available")d.in_case_id=d.home_case_id;
    St.patch("items",M.id,d);saveFin(M.id);St.log("edited",{item_id:M.id});toast(`Saved ${d.tag}`,"ok");closeModal();return;}
  const copies=Math.max(1,Math.min(50,Number(g("copies"))||1));const m=d.tag.match(/^(.*?)(\d+)$/);const tags=[];
  for(let c=0;c<copies;c++)tags.push(c&&m?m[1]+String(Number(m[2])+c).padStart(m[2].length,"0"):c?d.tag+"-"+(c+1):d.tag);
  const clash=tags.find(t=>G.items().some(i=>String(i.tag).toUpperCase()===t));if(clash){err.textContent=`Tag ${clash} is already used.`;return;}
  tags.forEach((tag,ix)=>{const r=St.insert("items",Object.assign({},d,{tag,serial:ix?"":d.serial,status:"available",in_case_id:d.home_case_id}));saveFin(r.id);St.log("created",{item_id:r.id});});
  toast(copies>1?`Added ${copies} × ${d.name}`:`Added ${d.tag}`,"ok");closeModal();}
/* Kit packing plan: where each rigged part travels back after the shoot (a lens that's on the camera goes in the camera case).
   Only the cases in the kit are offered; "its home case" is the default and needs no setting. */
function packPlanHTML(){if(!G.v5())return"";const ids=M.picker.ids.map(G.item).filter(Boolean);const cases=ids.filter(i=>i.is_case);const parts=ids.filter(i=>!i.is_case);
  if(!parts.length)return"";
  if(!cases.length)return `<div class="hint">Packing plan: add the case the rig travels back in (for example the camera case) to choose where each part goes after the shoot.</div>`;
  return `<div style="display:grid;gap:6px"><span class="eyebrow">Packing plan</span><span class="hint">Where each part goes when the rig is packed down. Packing it there at wrap isn't flagged as the wrong case, and the put-away list sends it home afterwards.</span>
    <div class="panel">${parts.map(i=>{const h=i.home_case_id&&G.item(i.home_case_id);const v=M.plan[i.id]||"";
      return `<div class="row">${thumbHTML(i)}${tagHTML(i)}<div class="grow">${esc(i.name)}</div><select class="input" style="width:auto;max-width:52%" data-plan="${i.id}" aria-label="Packs into">
        <option value="">${h?"Its home case ("+esc(h.tag)+")":"Its usual place"}</option>${cases.filter(c=>c.id!==i.home_case_id).map(c=>`<option value="${c.id}" ${v===c.id?"selected":""}>Packs into ${esc(c.tag)} ${esc(c.name)}</option>`).join("")}
        <option value="loose" ${v==="loose"?"selected":""}>Travels loose</option></select></div>`;}).join("")}</div></div>`;}
function rerenderPackPlan(){const el=$("#packplan");if(el)el.innerHTML=packPlanHTML();}
function kitForm(id,base){const k=id?S.kits.get(id):Object.assign({name:"",tag:G.nextKitTag(),description:"",item_ids:[]},base||{});M.kind="kit";M.id=id||null;M.picker={ids:(k.item_ids||[]).slice(),q:""};M.plan=Object.assign({},k.pack_plan||{});
  openModal(`${mh(id?"Edit kit":"New kit")}<form data-form="kit" autocomplete="off"><div class="mb">
    <div class="fg"><label class="f">Kit name *<input class="input" name="name" required value="${esc(k.name)}" placeholder="e.g. A-cam FX6 documentary" autofocus></label><label class="f">Kit tag<input class="input" name="tag" value="${esc(k.tag||"")}"></label></div>
    <label class="f">What it's for<input class="input" name="description" value="${esc(k.description)}"></label>
    <div style="display:grid;gap:6px"><span class="eyebrow">Contents</span><span class="hint">Add cases to bring everything that lives in them. Each item's "always goes out with" gear comes too.</span><div id="picker">${pickerHTML()}</div></div>
    <div id="packplan">${packPlanHTML()}</div><div class="small" id="f-err" style="color:var(--bad)"></div></div>
    <div class="mf">${id&&isAdmin()?`<button type="button" class="btn danger" data-act="del-kit" data-id="${id}" data-confirm="Delete this kit?">Delete</button><span style="flex:1"></span>`:""}<button type="button" class="btn" data-act="close-modal">Cancel</button><button class="btn primary">Save kit</button></div></form>`);}
/* Item picker for maintenance: type a tag, name or serial (or scan a label into the box), then tap the match. */
function mpickHTML(){const p=M.mpick;const sel=p.id&&G.item(p.id);
  if(sel)return `<div class="row" style="border:1px solid var(--line);border-radius:12px">${thumbHTML(sel,true)}${tagHTML(sel)}<div class="grow"><b>${esc(sel.name)}</b><div class="small muted">${esc(G.whereIs(sel).text)}</div></div>
    <button type="button" class="btn small" data-act="mpick-clear">Change</button><input type="hidden" name="item_id" value="${sel.id}"></div>`;
  const exact=p.q&&G.findCode(p.q);const res=exact&&exact.type==="item"?[exact.obj]:p.q?G.searchItems(p.q,8):[];
  return `<div class="scanbar"><input class="input" id="mpick-q" placeholder="Search tag, name or serial, or scan a label" value="${esc(p.q)}" aria-label="Find the gear" autocomplete="off" style="font-size:15px;border-width:1px">
    ${res.length?`<div class="sugg">${res.map(i=>`<button type="button" data-act="mpick" data-id="${i.id}">${thumbHTML(i)}${tagHTML(i)}<span>${esc(i.name)}</span></button>`).join("")}</div>`:p.q?`<div class="sugg"><div class="empty small">No gear matches "${esc(p.q)}"</div></div>`:""}</div>`;}
function rerenderMpick(){const el=$("#mpick");if(!el)return;const had=document.activeElement&&document.activeElement.id==="mpick-q";el.innerHTML=mpickHTML();
  if(had){const i=$("#mpick-q");if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}}}
function maintForm(id,itemId,type){const r=id?S.maintenance.get(id):{item_id:itemId||"",date:G.today(),type:type||"Service",description:"",cost:null,vendor:"",status:type==="Service"?"done":"open"};M.id=id||null;
  M.mpick={id:r.item_id||"",q:""};
  openModal(`${mh(id?"Maintenance record":"Log maintenance")}<form data-form="maint" autocomplete="off"><div class="mb">
    <div style="display:grid;gap:5px"><span class="small" style="font-weight:600;color:var(--ink-2)">Item</span><div id="mpick">${mpickHTML()}</div></div>
    <div class="fg"><label class="f">Date<input class="input" type="date" name="date" value="${esc(r.date)}"></label><label class="f">Type<select class="input" name="type">${["Service","Repair","Cleaning","Sensor clean","Firmware","Calibration","Inspection"].map(t=>`<option ${t===r.type?"selected":""}>${t}</option>`).join("")}</select></label>
      <label class="f">Status<select class="input" name="status"><option value="open" ${r.status==="open"?"selected":""}>Open</option><option value="done" ${r.status==="done"?"selected":""}>Done</option></select></label></div>
    <label class="f">Work done or problem<textarea class="input" name="description" rows="3">${esc(r.description)}</textarea></label>
    <div class="fg"><label class="f">Cost<input class="input" type="number" step="0.01" min="0" name="cost" value="${esc(r.cost)}"></label>
      <label class="f">Currency<select class="input" name="cost_currency"><option value="LKR" ${(r.cost_currency||"LKR")==="LKR"?"selected":""}>Rupees (LKR)</option><option value="USD" ${r.cost_currency==="USD"?"selected":""}>US dollars (USD)</option></select></label><label class="f">Done by<input class="input" name="vendor" value="${esc(r.vendor)}"></label></div>
    ${!id?`<label class="chk"><input type="checkbox" name="oos"><span>Take this item out of service until the record is done</span></label>`:""}</div>
    <div class="mf">${id&&isAdmin()?`<button type="button" class="btn danger" data-act="del-maint" data-id="${id}" data-confirm="Delete this record?">Delete</button><span style="flex:1"></span>`:""}<button type="button" class="btn" data-act="close-modal">Cancel</button><button class="btn primary">Save</button></div></form>`);}
/* Kit assembly video: a lesson for anyone new to the kit, with its photos and contents underneath.
   The button to open the video in Microsoft 365 or Drive is always shown, because Safari and iPhones often block embedded players. */
function kitVideoBtn(k){const v=G.kitVideo(k);return v?`<button type="button" class="kit-video-btn" data-act="kit-video" data-id="${k.id}">${IC.play}<span><b>How to assemble</b><span class="small muted">Video on ${v.source}</span></span></button>`:"";}
function kitVideoView(id){const k=S.kits.get(id),v=G.kitVideo(k);if(!v)return;const on=navigator.onLine;const its=(k.item_ids||[]).map(G.item).filter(Boolean);
  openModal(`${mh(esc(k.name))}<div class="mb">
    ${!on?`<div class="photo-empty">${IC.play}<span>The video needs a connection.</span><span class="small">The photos and contents below still work offline.</span></div>`
      :v.embed?`<div class="kit-player"><iframe src="${esc(v.embed)}" title="How to assemble ${esc(k.name)}" allow="autoplay; fullscreen; encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`:""}
    ${on?`<a class="btn ${v.embed?"":"primary"}" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${v.embed?"Open in":"Watch in"} ${v.source}</a>
      <div class="small muted">${v.embed?"If the player is blank or asks you to sign in, use the button above. ":""}${v.source==="Microsoft 365"?"Sign in with your Kehelmala Microsoft 365 account if asked.":""}</div>`:""}
    ${k.description?`<div>${esc(k.description)}</div>`:""}
    ${(k.photos||[]).length?`<div style="display:grid;gap:6px"><span class="eyebrow">Photos</span>${kitStrip(k)}</div>`:""}
    ${its.length?`<div style="display:grid;gap:6px"><span class="eyebrow">What's in the kit</span><div class="panel">${its.map(i=>`<div class="row click" data-act="item" data-id="${i.id}">${thumbHTML(i)}${tagHTML(i)}<div class="grow">${esc(i.name)}</div></div>`).join("")}</div></div>`:""}</div>
    <div class="mf"><button class="btn" data-write data-act="kit-video-edit" data-id="${k.id}">Change video</button><button class="btn" data-act="close-modal">Done</button></div>`);}
function kitVideoMsg(raw){const v=G.videoInfo(raw);if(!v.ok)return v.msg?`<span style="color:var(--bad)">${esc(v.msg)}</span>`:"";
  return v.embed?`${v.source} video. It will play inside Gear Cage.`:"Microsoft 365 video. It will open in a new tab. To play it inside Gear Cage, paste the embed code instead.";}
function kitVideoForm(id){const k=S.kits.get(id);if(!k)return;
  openModal(`${mh("Assembly video")}<form data-form="kit-video" data-id="${id}" autocomplete="off"><div class="mb">
    <div>A short video that shows someone new how to put <b>${esc(k.name)}</b> together.</div>
    <label class="f">Video link or embed code<textarea class="input" id="vid-q" name="video" rows="3" autofocus placeholder="Paste from OneDrive, SharePoint or Google Drive">${esc(k.video_url||"")}</textarea></label>
    <div class="small" id="vid-msg" aria-live="polite">${kitVideoMsg(k.video_url)}</div>
    <div class="small muted" style="display:grid;gap:8px">
      <div><b>Microsoft 365:</b> find the video in OneDrive or SharePoint (Clipchamp saves exports there). Select it, then Share, then Copy link, and allow people in Kehelmala to view. The video opens in a new tab. If the open video offers Embed or Embed code in its menu, paste that instead to play it inside Gear Cage.</div>
      <div><b>Google Drive:</b> right-click the video, then Share, then Copy link. Set access to Anyone with the link, so crew don't need a Google account.</div></div></div>
    <div class="mf">${k.video_url?`<button type="button" class="btn danger" data-act="kit-video-rm" data-id="${id}" data-confirm="Remove this video?">Remove</button><span style="flex:1"></span>`:""}<button type="button" class="btn" data-act="close-modal">Cancel</button><button class="btn primary">Save video</button></div></form>`);}
/* Kit reference photos: a strip on the kit card, and a gallery to page through, add (up to 5) and remove. */
function kitStrip(k){const ps=k.photos||[];
  if(!ps.length)return `<button type="button" class="kit-strip-empty" data-act="kit-gallery" data-id="${k.id}" data-idx="0">${IC.cam}<span>No photos yet. Add up to ${St.KIT_PHOTO_MAX} so crew can see the assembled kit.</span></button>`;
  return `<div class="kit-strip">${ps.map((p,ix)=>`<img src="${esc(St.kitPhotoUrl(p,true))}" alt="${esc(k.name)} photo ${ix+1}" loading="lazy" data-act="kit-gallery" data-id="${k.id}" data-idx="${ix}">`).join("")}</div>`;}
function kitGallery(kitId,idx){const k=S.kits.get(kitId);if(!k)return;const ps=k.photos||[];idx=Math.max(0,Math.min(idx||0,ps.length-1));M.gal={id:kitId,idx};
  const cur=ps[idx];const full=ps.length>=St.KIT_PHOTO_MAX;
  openModal(`${mh(esc(k.name))}<div class="mb">
    ${cur?`<div class="gal-main"><img src="${esc(St.kitPhotoUrl(cur,false))}" alt="${esc(k.name)} photo ${idx+1} of ${ps.length}">
      ${ps.length>1?`<button type="button" class="gal-nav prev" data-act="gal-go" data-idx="${(idx-1+ps.length)%ps.length}" aria-label="Previous photo">‹</button><button type="button" class="gal-nav next" data-act="gal-go" data-idx="${(idx+1)%ps.length}" aria-label="Next photo">›</button>`:""}</div>
      <div class="small muted" style="text-align:center">Photo ${idx+1} of ${ps.length}</div>
      <div class="kit-strip" style="justify-content:center">${ps.map((p,ix)=>`<img src="${esc(St.kitPhotoUrl(p,true))}" alt="" data-act="gal-go" data-idx="${ix}" class="${ix===idx?"on":""}">`).join("")}</div>`
     :`<div class="photo-empty">${IC.cam}<span>No photos of this kit yet.</span><span class="small">Add up to ${St.KIT_PHOTO_MAX}: the kit packed, assembled on the camera, and close-ups of anything easy to get wrong.</span></div>`}
    ${k.description?`<div class="small">${esc(k.description)}</div>`:""}</div>
    <div class="mf" data-write>${cur?`<button class="btn danger" data-act="kit-photo-rm" data-id="${k.id}" data-idx="${idx}" data-confirm="Remove this photo?">Remove this photo</button><span style="flex:1"></span>`:""}
      <button class="btn ${cur?"":"primary"}" data-act="kit-photo-add" data-id="${k.id}" ${full?"disabled":""}>${full?`${St.KIT_PHOTO_MAX} photos (the most)`:"Add photo"}</button><button class="btn primary" data-act="close-modal">Done</button></div>`);}
/* Wrap without a scan: ask which case the item went into (its home case first), whether it travels loose,
   or which other case in the cage it went into (that case then joins the job). */
const caseBtn=(l,c,extra)=>`<button type="button" class="row click" style="width:100%;background:none;border:0;border-top:1px solid var(--line);text-align:left" data-act="wrap-pick" data-line="${l.id}" data-case="${c.id}">${thumbHTML(c,true)}${tagHTML(c)}<span class="grow">${esc(c.name)}${extra||""}</span></button>`;
function wrapPickOthersHTML(){const p=M.wpick;const job=S.jobs.get(p.job);const l=S.job_lines.get(p.line);if(!job||!l)return"";
  const onJob=new Set(G.linesOf(job.id).map(x=>x.item_id));const toks=G.norm(p.q)?[p.q]:[];
  const pool=G.items().filter(c=>c.is_case&&!onJob.has(c.id)&&c.status!=="retired");
  const hits=toks.length?pool.filter(c=>G.matches([c.tag,c.name,c.room,c.shelf],p.q)).sort(G.byTag).slice(0,8):[];
  return `<div class="scanbar"><input class="input" id="wpick-q" placeholder="Search all ${pool.length} cases: tag or name" value="${esc(p.q)}" autocomplete="off" style="font-size:15px;border-width:1px"></div>
    ${toks.length?(hits.length?`<div class="panel" style="margin-top:6px">${hits.map(c=>{const why=G.caseUsable(job,c);
      return why?`<div class="row muted">${thumbHTML(c,true)}${tagHTML(c)}<span class="grow">${esc(c.name)}<div class="small">${esc(why)}</div></span></div>`:caseBtn(l,c,`<div class="small muted">Not on this job yet. Picking it adds it.</div>`);}).join("")}</div>`
      :`<div class="small muted" style="padding:6px 2px">No case matches "${esc(p.q)}". To add a new case, use Add gear and choose the Case category.</div>`):""}`;}
function rerenderWpick(){const el=$("#wpick");if(!el)return;const had=document.activeElement&&document.activeElement.id==="wpick-q";el.innerHTML=wrapPickOthersHTML();
  if(had){const i=$("#wpick-q");if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}}}
function wrapCasePicker(job,l){const it=G.item(l.item_id);M.wpick={job:job.id,line:l.id,q:""};
  const cases=G.linesOf(job.id).filter(x=>x.state!=="left").map(x=>G.item(x.item_id)).filter(c=>c&&c.is_case)
    .sort((a,b)=>(b.id===it.home_case_id)-(a.id===it.home_case_id)||G.byTag(a,b));
  openModal(`${mh("Where did "+esc(it.tag)+" go?")}<div class="mb"><div class="row" style="padding:0;border:0">${thumbHTML(it)}<div class="grow"><b>${esc(it.name)}</b><div class="small muted">Ticked by hand. Choose the case it's packed in.</div></div></div>
    <div><span class="eyebrow">Cases on this job</span><div class="panel" style="margin-top:6px">${cases.map(c=>caseBtn(l,c,c.id===it.home_case_id?` ${chip("Its home case","ok")}`:"")).join("")||`<div class="empty small">No cases went out on this job.</div>`}
      <button type="button" class="row click" style="width:100%;background:none;border:0;border-top:1px solid var(--line);text-align:left" data-act="wrap-pick" data-line="${l.id}" data-case="loose"><span class="grow"><b>Travelling loose</b><div class="small muted">Not in a case, for example a tripod or stand</div></span></button></div></div>
    <div><span class="eyebrow">Another case</span><div class="small muted" style="margin:4px 0 6px">Packed into a case that wasn't on the pull sheet, like a spare bag? Find it here.</div><div id="wpick">${wrapPickOthersHTML()}</div></div></div>
    <div class="mf"><button class="btn" data-act="close-modal">Cancel</button></div>`);}
/* Case check: tick off what lives in a fixed-contents case without scanning each item. Someone still has to look:
   nothing starts ticked, "All here" leaves critical items for their own tick, and the history says it was a case check. */
const ccTodo=(job,caseId)=>G.caseCheckLines(job,caseId).filter(l=>l.state==="out").length;
const ccBtn=(job,c)=>{const n=ccTodo(job,c.id);return n?`<button class="btn small" data-write data-act="case-check" data-jid="${job.id}" data-id="${c.id}">Check contents (${n})</button>`:"";};
function caseCheckModal(){const p=M.ccheck;const job=S.jobs.get(p.job);const c=G.item(p.case);if(!job||!c){closeModal();return;}
  const ls=G.caseCheckLines(job,c.id);const todo=ls.filter(l=>l.state==="out");
  const crit=todo.filter(l=>G.item(l.item_id).critical);const n=todo.filter(l=>p.ticked.has(l.id)).length;
  const row=l=>{const i=G.item(l.item_id);const done=l.state==="packed";const on=done||p.ticked.has(l.id);
    return `<div class="line ${on?"done":""}">${done?`<span class="tick" aria-pressed="true" title="Already packed">${CHECK}</span>`
      :`<button type="button" class="tick" data-act="cc-tick" data-id="${l.id}" aria-pressed="${on}" aria-label="${on?"Ticked":"Tick"}: ${esc(i.name)}">${CHECK}</button>`}
      ${thumbHTML(i)}<div class="grow"><div class="t">${tagHTML(i)}${nameHTML(i)}${i.critical?`<span class="crit">Critical</span>`:""}</div>
      <div class="small muted">${done?"Already packed"+(l.note===CASE_NOTE?" by case check":" (scanned)"):i.critical?"Critical: look for it and tick it yourself":"Lives in this case"}</div></div></div>`;};
  openModal(`${mh("Check what's in "+esc(c.tag))}<div class="mb">
    <div class="row" style="padding:0;border:0">${thumbHTML(c)}<div class="grow"><b>${esc(c.name)}</b><div class="small muted">Open the case and look. Tick each item you can see, or tap All here once you've checked everything is in. Anything not here stays on Still to pack, so you can find it or mark it missing.</div></div></div>
    ${todo.length>1?`<button type="button" class="btn" data-act="cc-all">All here${crit.length?` except critical (${todo.length-crit.length})`:` (${todo.length})`}</button>`:""}
    ${crit.length&&todo.length>1?`<div class="small muted">Critical items aren't included in All here. Find each one and tick it yourself.</div>`:""}
    <div class="panel">${ls.map(row).join("")}</div></div>
    <div class="mf"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-write data-act="cc-save" ${n?"":"disabled"}>${n?`Confirm ${n} packed`:"Tick what's in the case"}</button></div>`);}
const CASE_NOTE="Confirmed by case check";
function noteForm(title,hint,formKey,data){openModal(`${mh(esc(title))}<form data-form="${formKey}" ${Object.entries(data).map(([k,v])=>`data-${k}="${esc(v)}"`).join(" ")}><div class="mb"><div>${esc(hint)}</div>
  <label class="f">What happened<textarea class="input" name="note" rows="3" autofocus></textarea></label></div><div class="mf"><button type="button" class="btn" data-act="close-modal">Cancel</button><button class="btn primary">Save</button></div></form>`);}

/* import */
function importModal(){const I=M.imp;
  if(I.step==="done"){openModal(`${mh("Import finished")}<div class="mb">${esc(I.msg)}</div><div class="mf"><button class="btn" data-act="import">Import another file</button><a class="btn primary" href="#gear" data-act="close-modal">See gear</a></div>`);return;}
  const P=I.plan;const s=P&&!P.fatal?CSV.summary(P):null;
  const res=e=>e.action==="new"?chip("New"+(e.tags.length>1?" × "+e.tags.length:""),"ok"):e.action==="update"?chip("Update","acc"):e.action==="skip"?chip("Skip"):chip("Error","bad");
  openModal(`${mh("Import gear from a spreadsheet")}<div class="mb">
    <div class="stack" style="gap:6px"><div><b>1.</b> Download the template and fill it in, one row per item. <button class="btn small" data-act="dl-template">Download template</button></div>
      <div class="small muted">Mark cases with <b>Is case: Yes</b>. Put a case's tag in <b>Home case</b> for gear that lives in it. <b>Quantity</b> makes identical units with their own tags. Leave <b>Tag</b> blank to number automatically.</div>
      <div><b>2.</b> Save as CSV and choose the file.</div></div>
    <label class="panel pad" style="display:grid;gap:4px;justify-items:center;border-style:dashed;cursor:pointer;text-align:center"><b>${I.fileName?esc(I.fileName):"Choose a CSV file"}</b><span class="small muted">Tap to pick a file</span>
      <input type="file" id="imp-file" accept=".csv,text/csv,.txt" style="position:absolute;opacity:0;width:1px;height:1px"></label>
    <div class="fg"><label class="chk"><input type="checkbox" id="imp-update" ${I.opts.update?"checked":""}><span>Update items whose tag already exists</span></label>
      <label class="f">A date like 03/04/2025 means<select class="input" id="imp-dates"><option value="d" ${I.opts.dayFirst?"selected":""}>3 April</option><option value="m" ${!I.opts.dayFirst?"selected":""}>March 4</option></select></label></div>
    ${I.error?`<div style="color:var(--bad)">${esc(I.error)}</div>`:""}${P&&P.fatal?`<div style="color:var(--bad)">${esc(P.fatal)}</div>`:""}
    ${s?`<div style="display:flex;gap:6px;flex-wrap:wrap">${chip(s.units+" new","ok")}${chip(s.updates+" updates","acc")}${s.skips?chip(s.skips+" skipped"):""}${s.errors?chip(s.errors+" with errors","bad"):""}</div>
      <div class="panel tablewrap" style="max-height:300px;overflow:auto"><table><thead><tr><th>Row</th><th>Tag</th><th>Name</th><th>Result</th><th>Notes</th></tr></thead><tbody>
      ${P.entries.slice().sort((a,b)=>(b.action==="error")-(a.action==="error")||a.line-b.line).slice(0,300).map(e=>`<tr><td>${e.line}</td><td>${e.tags&&e.tags.length?`<span class="tag">${esc(e.tags[0])}</span>${e.tags.length>1?` <span class="small muted">to ${esc(e.tags[e.tags.length-1])}</span>`:""}`:esc(e.tag||"")}</td><td>${esc(e.raw.name||"")}</td><td>${res(e)}</td>
        <td class="small">${[...e.errors.map(x=>`<span style="color:var(--bad)">${esc(x)}</span>`),...e.warns.map(esc)].join("<br>")}</td></tr>`).join("")}</tbody></table></div>`:""}</div>
    <div class="mf"><button type="button" class="btn" data-act="close-modal">Cancel</button>${s?`<button class="btn primary" data-act="imp-run" ${s.units+s.updates?"":"disabled"}>Import ${s.units+s.updates}</button>`:""}</div>`);}

/* ---------- scanner overlay ---------- */
let scanCtx=null;
/* morning check by scanning: an item waiting for its check is confirmed as here */
function checkScan(j,c){const f=G.findCode(c);const l=f&&f.type==="item"&&G.pendingLines(j.id).find(x=>x.item_id===f.obj.id);
  if(!l)return null;G.verifyLine(j,l,"ok","",countFrom("mc-count-",l.id));return{ok:true,kind:"ok",msg:`Checked: ${f.obj.tag} ${f.obj.name} is here`};}
/* audit by scanning: a case opens its audit; an item is ticked, or added as found here */
function auditScan(c){const f=G.findCode(c);if(!f||f.type!=="item")return{ok:false,msg:f?"That's a kit label. Scan a case or an item.":`No gear matches "${G.cleanCode(c)}"`};const i=f.obj;
  if(!UI.audit){if(i.is_case){UI.audit={type:"case",id:i.id};UI.auditTicks=new Set();UI.auditFound=[];return{ok:true,kind:"ok",msg:`Auditing ${i.tag}. Tick or scan what's inside`};}
    const home=i.in_case_id||i.home_case_id;UI.audit=home&&G.item(home)?{type:"case",id:home}:{type:"shelf",key:G.shelfKey(i)};UI.auditTicks=new Set([i.id]);UI.auditFound=[];
    return{ok:true,kind:"ok",msg:`${i.tag} ticked. Auditing ${UI.audit.type==="case"?G.item(home).tag:UI.audit.key}`};}
  if(UI.audit.type==="case"&&i.id===UI.audit.id)return{ok:true,kind:"info",msg:"That's this case"};
  if(G.jobHolding(i.id))return{ok:false,msg:`${i.tag} is out on ${G.jobHolding(i.id).name}`};
  const inList=auditTargetList().some(x=>x.id===i.id);if(!inList)UI.auditFound.push(i.id);UI.auditTicks.add(i.id);
  return{ok:true,kind:inList?"ok":"bad",msg:inList?`${i.tag} ticked`:`${i.tag} found here. It's recorded somewhere else; saving moves it here`};}
function contextScan(){
  if(UI.v==="audit"&&canWrite()&&G.v5())return{title:UI.audit?"Audit: "+(UI.audit.type==="case"?(G.item(UI.audit.id)||{}).tag:UI.audit.key):"Audit",fn:c=>{const r=auditScan(c);schedule();return r;}};
  if(UI.v==="job"){const j=S.jobs.get(UI.id);if(j&&canWrite()&&G.pendingLines(j.id).length&&modeFor(j)==="done")return{title:"Morning check: "+j.name,fn:c=>checkScan(j,c)||{ok:false,msg:`${G.cleanCode(c)} isn't waiting for a check on this job`}};}
  if(UI.v==="job"){const j=S.jobs.get(UI.id);if(j&&canWrite()){const m=modeFor(j);
    if(m==="pull")return{title:"Pull: "+j.name,fn:c=>{const r=G.pullScan(j,c);return r;}};
    if(m==="wrap")return{title:"Wrap: "+j.name,fn:c=>{const r=G.wrapScan(j,c,UI.wrapCase[j.id]);if(r.setCase){UI.wrapCase[j.id]=r.setCase;LSx.set("gc-wrapcase",UI.wrapCase);}return r;}};
    if(m==="studio")return{title:"Drop-off: "+j.name,fn:c=>checkScan(j,c)||G.studioScan(j,c)};}}
  return{title:"Find gear",fn:c=>{const f=G.findCode(c);if(!f)return{ok:false,msg:`No gear matches "${G.cleanCode(c)}"`};
    if(f.type==="kit")return{ok:true,msg:"Kit: "+f.obj.name,kind:"ok",close:()=>go("kits")};
    const w=G.whereIs(f.obj);return{ok:true,kind:"ok",msg:`${f.obj.tag} ${f.obj.name}: ${w.text}`,close:()=>go("item-"+f.obj.id)};}};}
function handleCode(code,fromCamera){
  const ctx=scanCtx||contextScan();const r=ctx.fn(code)||{};
  window.GCScan.beep(r.ok&&r.kind!=="bad");
  if(fromCamera){const m=$("#scan-msg");if(m){m.className="msg "+(r.ok?(r.kind==="bad"?"bad":"ok"):"bad");m.textContent=r.msg+(r.warn?". "+r.warn:"");}
    if(r.close){stopScanner();r.close();}}
  else{toast(r.msg,r.ok?(r.kind==="bad"?"bad":r.kind==="info"?"":"ok"):"bad");if(r.warn)toast(r.warn,"bad");if(r.close)r.close();}
  if(r.needCase&&!fromCamera)toast("Tip: scan a case first","");
}
async function openScanner(){scanCtx=contextScan();const el=$("#scanner");
  el.innerHTML=`<div class="sh"><div class="grow">${esc(scanCtx.title)}</div><button class="btn small" data-act="scan-close">Done</button></div>
    <div class="vf"><video id="scan-video" playsinline muted></video><div class="reticle"></div></div>
    <div class="sf"><div class="msg" id="scan-msg">Point the camera at a QR label.</div>
      <form class="scanbar" data-form="scan-manual" autocomplete="off"><input class="input" id="scan-manual" placeholder="Or type a tag" enterkeyhint="go"><button class="btn primary">Go</button></form></div>`;
  el.hidden=false;
  try{await window.GCScan.start($("#scan-video"),code=>handleCode(code,true));}
  catch(e){$("#scan-msg").className="msg bad";$("#scan-msg").textContent=(e&&e.name==="NotAllowedError")?"Camera access is blocked. Allow the camera for this site in your browser settings, or type the tag below.":(e.message||"The camera isn't available. Type the tag below.");}}
function stopScanner(){window.GCScan.stop();$("#scanner").hidden=true;$("#scanner").innerHTML="";scanCtx=null;render();}

/* ---------- actions ---------- */
async function removeExamples(){["job_lines","jobs","maintenance","kits"].forEach(t=>[...S[t].values()].filter(x=>x.example||(t==="job_lines"&&S.jobs.get(x.job_id)&&S.jobs.get(x.job_id).example)).forEach(x=>St.remove(t,x.id)));
  G.items().filter(i=>i.example).sort((a,b)=>(a.is_case?1:0)-(b.is_case?1:0)).forEach(i=>St.remove("items",i.id));toast("Example data removed","ok");}
function download(name,text){const blob=new Blob([text],{type:"text/csv;charset=utf-8"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}
function lineById(id){return S.job_lines.get(id);}
/* the count typed for a bag of parts, if there is one on screen */
function countFrom(prefix,id){const el=document.getElementById(prefix+id);return el&&el.value!==""&&el.value!=null?el.value:null;}
document.addEventListener("click",e=>{
  const t=e.target.closest("[data-act]");if(!t)return;const a=t.dataset.act,id=t.dataset.id;
  if(t.dataset.confirm&&!t.classList.contains("armed")){e.preventDefault();const txt=t.textContent;t.classList.add("armed");t.textContent=t.dataset.confirm+" Tap again";setTimeout(()=>{if(t.isConnected){t.classList.remove("armed");t.textContent=txt;}},4000);return;}
  const job=UI.v==="job"?S.jobs.get(UI.id):null;
  switch(a){
    case"signin-ms":St.signInMicrosoft();return;
    case"signout":St.signOut();return;
    case"recheck":location.reload();return;
    case"sync":St.refresh();toast("Syncing…");return;
    case"scan":openScanner();return;
    case"scan-close":stopScanner();return;
    case"close-modal":closeModal();return;
    case"open-job":go("job-"+id);return;
    case"item":closeModal();go("item-"+id);return;
    case"jobfilter":UI.jobFilter=t.dataset.v;break;
    case"new-job":jobForm();return;
    case"edit-job":jobForm(id);return;
    case"pull-again":jobForm(null,{fromJob:id});return;
    case"kit-job":jobForm(null,{fromKit:id});return;
    case"job-to-kit":{const j=S.jobs.get(id);if(!j)return;const ids=G.jobGearIds(j);
      if(!ids.length){toast(G.linesOf(id).length?"Everything on this job was left behind, so there's nothing to save.":"This job has no gear yet.","bad");return;}
      kitForm(null,{name:j.name,description:"Saved from the job "+j.name,item_ids:ids});return;}
    case"cancel-job":{St.patch("jobs",id,{status:"cancelled"});G.linesOf(id).forEach(l=>{if(["planned","pulled","left"].includes(l.state))St.remove("job_lines",l.id);});closeModal();toast("Job cancelled");break;}
    case"job-kit":{const k=S.kits.get(id);if(!k||!job)break;if((job.kit_ids||[]).includes(id)){G.removeKit(job,k);toast(k.name+" removed");}else{const n=G.addKit(job,k);toast(`${k.name}: ${n} items added`,"ok");}break;}
    case"pick-code":{const inp=t.dataset.for;UI.inputs[inp]="";handleCode(t.dataset.code,false);break;}
    case"pull-tick":{const l=lineById(id);if(!l)break;St.patch("job_lines",id,{state:l.state==="pulled"?"planned":"pulled"});if(l.state!=="pulled")St.log("pulled",{item_id:l.item_id,job_id:l.job_id});break;}
    case"leave":{const l=lineById(id);if(l)St.patch("job_lines",id,{state:"left",reason:job&&G.issueFor(job,G.item(l.item_id))?"Unavailable":G.LEAVE_REASONS[0]});break;}
    case"unleave":St.patch("job_lines",id,{state:"planned",reason:""});break;
    case"rm-line":{const l=lineById(id);if(l)G.removeLine(l);break;}
    case"confirm-out":{if(job&&G.confirmOut(job)){toast(`${job.name} checked out. Download the paper checklist with Checklist PDF.`,"ok");}break;}
    case"checklist":{const j2=S.jobs.get(id);if(!j2||!window.GCChecklist)return;toast("Making the checklist…");
      const make=()=>window.GCChecklist.pdf(S.jobs.get(id)).then(r=>toast(`Saved ${r.file}`,"ok")).catch(err=>toast(err.message||"Couldn't make the checklist","bad"));
      if(!G.linesOf(id).length)St.loadJobLines(id).then(make);else make();return;}
    case"wrap-case":{UI.wrapCase[t.dataset.jid]=id;LSx.set("gc-wrapcase",UI.wrapCase);const j=S.jobs.get(t.dataset.jid);if(j)G.wrapScan(j,G.item(id).tag,null);toast("Packing into "+G.item(id).tag,"ok");break;}
    case"wrap-case-clear":delete UI.wrapCase[id];LSx.set("gc-wrapcase",UI.wrapCase);break;
    case"wrap-mark":{const l=lineById(id);if(!l||!job)break;const s=t.dataset.s;if(s==="damaged"){noteForm("What's damaged?","It stays on the job and comes back to the studio. A repair record opens at check-in.","wrap-dmg",{id});return;}G.wrapMark(job,l,s);break;}
    case"finish-wrap":if(job){G.finishWrap(job);toast("Wrap finished. Check it in at the studio.","ok");}break;
    case"skip-wrap":UI.jobMode[id]="studio";break;
    case"studio-back":{const l=lineById(id);if(!l||!job)break;if(l.back_at)G.undoCheckIn(job,l);else{G.checkInLine(job,l,l.state==="damaged"?"damaged":"returned",l.note);St.log("ticked by hand",{item_id:l.item_id,job_id:job.id,note:"Studio check-in, label not scanned"});}break;}
    case"wrap-tick":{const l=lineById(id);if(!l||!job)break;const it=G.item(l.item_id);if(!it)break;
      if(l.state==="packed"||l.state==="loose"){G.wrapMark(job,l,"out");break;}
      if(it.is_case){G.wrapMark(job,l,"loose");St.log("ticked by hand",{item_id:it.id,job_id:job.id,note:"Wrap, label not scanned"});break;}
      const cur=UI.wrapCase[job.id];
      if(cur&&G.item(cur)){const r=G.wrapScan(job,it.tag,cur);St.log("ticked by hand",{item_id:it.id,job_id:job.id,case_id:cur,note:"Wrap, label not scanned"});toast(r.msg,r.kind==="bad"?"bad":"ok");if(r.warn)toast(r.warn,"bad");break;}
      wrapCasePicker(job,l);return;}
    case"case-check":{const j2=S.jobs.get(t.dataset.jid);if(!j2||!G.item(id))break;closeModal();M.ccheck={job:j2.id,case:id,ticked:new Set()};caseCheckModal();return;}
    case"cc-tick":{if(!M.ccheck)return;const s=M.ccheck.ticked;s.has(id)?s.delete(id):s.add(id);caseCheckModal();return;}
    case"cc-all":{const p=M.ccheck;if(!p)return;const j2=S.jobs.get(p.job);if(!j2)return;
      G.caseCheckLines(j2,p.case).forEach(l=>{if(l.state==="out"&&!G.item(l.item_id).critical)p.ticked.add(l.id);});caseCheckModal();return;}
    case"cc-save":{const p=M.ccheck;if(!p)return;const j2=S.jobs.get(p.job);const c=G.item(p.case);if(!j2||!c){closeModal();break;}
      const left=G.caseCheckLines(j2,c.id).filter(l=>l.state==="out"&&!p.ticked.has(l.id)).length;
      const r=G.confirmCase(j2,c.id,[...p.ticked]);closeModal();if(!r.ok){toast(r.msg,"bad");break;}
      UI.wrapCase[j2.id]=c.id;LSx.set("gc-wrapcase",UI.wrapCase);
      toast(`${r.n} packed in ${c.tag}`+(left?`. ${left} not ticked, still to pack`:""),left?"bad":"ok");break;}
    case"wrap-pick":{const l=lineById(t.dataset.line);const j2=l&&S.jobs.get(l.job_id);const it=l&&G.item(l.item_id);if(!l||!j2||!it){closeModal();break;}
      const c=t.dataset.case;closeModal();
      if(c==="loose"){G.wrapMark(j2,l,"loose");St.log("ticked by hand",{item_id:it.id,job_id:j2.id,note:"Wrap, travelling loose, label not scanned"});toast(`${it.tag} marked as travelling loose`,"ok");break;}
      if(!G.lineFor(j2.id,c)){const a=G.addCaseAtWrap(j2,G.item(c));if(!a.ok){toast(a.msg,"bad");break;}toast(`${G.item(c).tag} added to this job`,"ok");}
      const r=G.wrapScan(j2,it.tag,c);UI.wrapCase[j2.id]=c;LSx.set("gc-wrapcase",UI.wrapCase);St.log("ticked by hand",{item_id:it.id,job_id:j2.id,case_id:c,note:"Wrap, label not scanned"});
      toast(r.msg+". Next ticks pack into this case too.","ok");if(r.warn)toast(r.warn,"bad");break;}
    case"studio-undo":{const l=lineById(id);if(l&&job)G.undoCheckIn(job,l);break;}
    case"studio-dmg":noteForm("What's damaged?","It goes out of service and a repair record opens in Maintenance.","studio-dmg",{id});return;
    case"studio-miss":{const l=lineById(id);if(l&&job)G.checkInLine(job,l,"missing");break;}
    case"close-job":if(job&&G.closeJob(job)){const miss=G.linesOf(job.id).filter(l=>l.state==="missing");toast(miss.length?(showFin()?`Closed. ${miss.length} missing, ${money(G.sum(miss,l=>G.repl(G.item(l.item_id))))} to replace.`:`Closed. ${miss.length} missing.`):"Closed. Everything came back.",miss.length?"bad":"ok");}break;
    /* drop-off, morning check, put-away */
    case"dropoff-case":{const c=G.item(id);if(!c||!job)break;const r=G.dropOffCase(job,c);St.log("ticked by hand",{item_id:c.id,job_id:job.id,note:"Drop-off, case label not scanned"});
      toast(`Back in: ${c.tag}`+(r.back>1?` with ${r.back-1} item${r.back>2?"s":""} inside`:"")+(r.verify?`. ${r.verify} go on the morning check`:""),"ok");break;}
    case"mc-ok":{const l=lineById(id);const j2=l&&S.jobs.get(l.job_id);if(!l||!j2)break;G.verifyLine(j2,l,"ok","",countFrom("mc-count-",id));break;}
    case"mc-miss":{const l=lineById(id);const j2=l&&S.jobs.get(l.job_id);if(!l||!j2)break;G.verifyLine(j2,l,"missing");toast(`${(G.item(l.item_id)||{}).tag} marked missing, against ${j2.name}`,"bad");break;}
    case"mc-dmg":noteForm("What's damaged?","It goes out of service and a repair record opens in Maintenance.","mc-dmg",{id});return;
    case"mc-all":{const j2=S.jobs.get(t.dataset.jid);if(!j2)break;const cid=t.dataset.case;let n=0;
      G.pendingLines(j2.id).forEach(l=>{const i=G.item(l.item_id);if(!i||i.critical||(i.in_case_id||"none")!==cid)return;G.verifyLine(j2,l,"ok","",countFrom("mc-count-",l.id));n++;});
      toast(`${n} confirmed`+(G.pendingLines(j2.id).some(l=>(G.item(l.item_id)||{}).in_case_id===cid||cid==="none")?". Critical items still need their own tap":""),"ok");break;}
    case"put-away":{G.putAway(G.item(id));break;}
    case"put-away-all":{const list=G.putAwayList().filter(i=>i.in_case_id===t.dataset.case);list.forEach(G.putAway);toast(`${list.length} put away`,"ok");break;}
    case"pa-all":UI.paAll=true;break;
    /* audit */
    case"audit-open":{UI.audit=t.dataset.type==="case"?{type:"case",id}:{type:"shelf",key:t.dataset.key};UI.auditTicks=new Set();UI.auditFound=[];UI.inputs["scan-audit"]="";if(UI.v!=="audit"){go("audit");return;}window.scrollTo(0,0);break;}
    case"audit-close":{e.preventDefault&&e.preventDefault();UI.audit=null;UI.auditTicks=new Set();UI.auditFound=[];if(UI.v!=="audit"){go("audit");return;}break;}
    case"audit-tick":{const s=UI.auditTicks;s.has(id)?s.delete(id):s.add(id);break;}
    case"audit-all":{auditTargetList().forEach(i=>{if(!i.critical&&!G.jobHolding(i.id)&&i.status!=="lost")UI.auditTicks.add(i.id);});break;}
    case"audit-miss":{const i=G.item(id);if(i){G.auditItem(i,"missing");UI.auditTicks.delete(id);toast(`${i.tag} marked missing`,"bad");}break;}
    case"audit-save":{const a=UI.audit;if(!a)break;const c=a.type==="case"&&G.item(a.id);const found=new Set(UI.auditFound);let n=0,moved=0;
      auditTargetList().forEach(i=>{if(!UI.auditTicks.has(i.id))return;const move=found.has(i.id);
        G.auditItem(i,"ok",countFrom("au-count-",i.id),move?(c?c.id:null):undefined);n++;if(move)moved++;});
      if(c&&!G.jobHolding(c.id))G.auditItem(c,"ok");
      UI.audit=null;UI.auditTicks=new Set();UI.auditFound=[];toast(`${n} checked`+(moved?`. ${moved} moved here; they're on the put-away list`:""),"ok");break;}
    /* counted bags */
    case"combine-open":{if(!isAdmin())return;const i=G.item(id);if(!i)return;M.comb={id,sel:new Set(G.bagSiblings(i).map(x=>x.id))};combineModal();return;}
    case"combine-save":{if(!isAdmin()||!M.comb)return;const i=G.item(M.comb.id);const r=G.combineIntoBag(i,[...M.comb.sel]);closeModal();
      toast(r.ok?`Combined: ${r.tag} is now a bag of ${r.qty}. Print a new label for it.`:r.msg,r.ok?"ok":"bad");break;}
    case"add-item":itemForm();return;
    case"edit-item":itemForm(id);return;
    case"dup-item":{const s=showFin()?G.fin(G.item(id)):G.item(id);const b=Object.assign({},s);["id","tag","serial","example","created_at","updated_at","in_case_id","status"].forEach(k=>delete b[k]);b.tag=G.nextTag(s.category);itemForm(null,b);return;}
    case"del-item":{St.remove("items",id);[...S.kits.values()].filter(k=>(k.item_ids||[]).includes(id)).forEach(k=>St.patch("kits",k.id,{item_ids:k.item_ids.filter(x=>x!==id)}));go("gear");toast("Deleted");return;}
    case"print-one":{const i=G.item(id);if(i){UI.labelSel=new Set([id]);if(i.is_case)UI.labelLayout="case";go("labels");}return;}
    case"add-kit":kitForm();return;
    case"edit-kit":kitForm(id);return;
    case"del-kit":St.remove("kits",id);closeModal();toast("Kit deleted");break;
    case"case-contents":{if(!isAdmin())return;const c=G.item(id);if(!c)return;M.kind="case";M.id=id;M.picker={ids:G.caseContents(id).map(x=>x.id),q:"",exclude:id};
      openModal(`${mh("What lives in "+esc(c.tag))}<form data-form="case-contents" autocomplete="off"><div class="mb"><div>${esc(c.name)}. Items here are its fixed contents: scanning the case on a pull sheet adds them, and packing them anywhere else at wrap is flagged.</div>
        <div style="display:grid;gap:6px"><span class="eyebrow">Contents</span><span class="hint">Search by tag or name, or scan a label into the box. Adding an item that lives in another case moves it here.</span><div id="picker">${pickerHTML()}</div></div></div>
        <div class="mf"><button type="button" class="btn" data-act="close-modal">Cancel</button><button class="btn primary">Save contents</button></div></form>`);return;}
    case"pick-add":M.picker.ids.push(id);M.picker.q="";rerenderPicker();if(M.kind==="kit")rerenderPackPlan();return;
    case"pick-rm":M.picker.ids=M.picker.ids.filter(x=>x!==id);if(M.plan)delete M.plan[id];rerenderPicker();if(M.kind==="kit")rerenderPackPlan();return;
    case"add-maint":closeModal();maintForm(null,t.dataset.item,t.dataset.type);return;
    case"edit-maint":if(e.target.closest("[data-act='done-maint']"))return;maintForm(id);return;
    case"done-maint":{e.stopPropagation();const r=S.maintenance.get(id);if(r){const back=G.finishMaint(r);toast(back?"Done. Back in stock.":"Marked done","ok");}break;}
    case"del-maint":St.remove("maintenance",id);closeModal();break;
    case"mfilter":UI.mFilter=t.dataset.v;break;
    case"maint-clear":UI.inputs["maint-q"]="";break;
    case"mpick":if(M.mpick){M.mpick.id=id;M.mpick.q="";rerenderMpick();}return;
    case"mpick-clear":if(M.mpick){M.mpick.id="";rerenderMpick();const el=$("#mpick-q");if(el)el.focus();}return;
    case"photo":{e.stopPropagation();const i=G.item(id);if(!i||!i.photo_path)return;
      openModal(`${mh(esc(i.tag)+" · "+esc(i.name))}<div class="mb"><img class="photo-full" src="${esc(photoUrl(i,false))}" alt="Photo of ${esc(i.name)}">
        <div class="small muted">${esc(G.whereIs(i).text)}</div></div><div class="mf"><button class="btn" data-act="item" data-id="${i.id}">Open item</button><button class="btn primary" data-act="close-modal">Close</button></div>`);return;}
    case"photo-add":{const inp=document.createElement("input");inp.type="file";inp.accept="image/*";inp.style.display="none";document.body.appendChild(inp);
      inp.addEventListener("change",()=>{const f=inp.files&&inp.files[0];inp.remove();if(f)addPhoto(id,f);});inp.click();return;}
    case"kit-video":{e.stopPropagation();kitVideoView(id);return;}
    case"kit-video-edit":kitVideoForm(id);return;
    case"kit-video-rm":St.patch("kits",id,{video_url:null});closeModal();toast("Video removed. The video file itself is not deleted.");break;
    case"kit-gallery":{e.stopPropagation();kitGallery(id,+t.dataset.idx||0);return;}
    case"gal-go":if(M.gal)kitGallery(M.gal.id,+t.dataset.idx||0);return;
    case"kit-photo-add":pickImage(f=>addKitPhoto(id,f));return;
    case"kit-photo-rm":{const k=S.kits.get(id);if(!k)return;const ix=+t.dataset.idx||0;St.removeKitPhoto(k,ix).then(r=>{toast(r.ok?"Photo removed":"Couldn't remove the photo: "+r.message,r.ok?"ok":"bad");if(r.ok)kitGallery(id,Math.max(0,ix-1));});return;}
    case"photo-rm":{St.removePhoto(G.item(id)).then(r=>toast(r.ok?"Photo removed":"Couldn't remove the photo: "+r.message,r.ok?"ok":"bad"));return;}
    case"export":if(!isAdmin())return;download(`gear-${G.today()}.csv`,CSV.toCSV(CSV.exportRows()));return;
    case"fetch-rate":{t.disabled=true;fetch("https://open.er-api.com/v6/latest/USD").then(r=>r.json()).then(j=>{const v=j&&j.rates&&j.rates.LKR;if(!v)throw new Error("no rate");
        $("#usd-rate").value=Math.round(v*100)/100;$("#rate-date").value=G.today();$("#rate-source").value="Market rate (open.er-api.com)";toast(`1 USD = ${Math.round(v*100)/100} LKR. Press Save to use it.`,"ok");})
      .catch(()=>toast("Couldn't fetch a rate. Enter the CBSL rate by hand.","bad")).finally(()=>{t.disabled=false;});return;}
    case"dl-template":download("gear-import-template.csv",CSV.toCSV(CSV.templateRows()));return;
    case"import":if(!isAdmin())return;M.imp={opts:{update:true,dayFirst:true}};importModal();return;
    case"imp-run":{const jobs=CSV.run(M.imp.plan);jobs.forEach(f=>f());const s=CSV.summary(M.imp.plan);M.imp.step="done";M.imp.msg=`Added ${s.units}, updated ${s.updates}${s.errors?`, ${s.errors} rows with errors left out`:""}. ${S.mode==="live"?"They sync to the server in the background.":""}`;importModal();break;}
    case"label-all":labelPool().forEach(i=>UI.labelSel.add(i.id));break;
    case"label-none":UI.labelSel.clear();break;
    case"print-labels":printLabels(G.items().filter(i=>UI.labelSel.has(i.id)).sort(G.byTag));return;
    case"clear-failed":S.failed=[];LSx.set("gc-failed",[]);break;
    case"rm-examples":removeExamples();break;
    case"view-as-crew":if(!realAdmin())return;UI.viewAsCrew=t.dataset.v==="on";LSx.set("gc-view-as-crew",UI.viewAsCrew);toast(UI.viewAsCrew?"Viewing as crew":"Back to admin view","ok");break;
    case"removal-request":{const i=G.item(id);if(!i)return;openModal(`${mh("Request removal of "+esc(i.tag))}<form data-form="removal" data-id="${i.id}"><div class="mb"><div>${esc(i.name)} stays in the inventory until an admin approves the removal.</div><label class="f">Why should it be removed?<textarea class="input" name="reason" rows="3" autofocus placeholder="e.g. Broken beyond repair, sold, duplicate entry"></textarea></label></div><div class="mf"><button type="button" class="btn" data-act="close-modal">Cancel</button><button class="btn primary">Send request</button></div></form>`);return;}
    case"removal-keep":St.patch("items",id,{removal_requested_by:null,removal_requested_at:null,removal_reason:""});toast(isAdmin()?"Kept. The request is cleared.":"Request withdrawn","ok");break;
    case"reset-demo":try{localStorage.removeItem("gc-demo-data");}catch(e){}location.reload();return;
    case"ack":return;
  }
  render();
});
document.addEventListener("click",e=>{if(e.target.id==="modal")closeModal();});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(!$("#scanner").hidden)stopScanner();else if(!$("#modal").hidden)closeModal();}});
/* kit gallery: arrow keys and swipe to page through photos */
document.addEventListener("keydown",e=>{if(!M.gal||$("#modal").hidden)return;const k=S.kits.get(M.gal.id);const n=k&&(k.photos||[]).length;if(!n)return;
  if(e.key==="ArrowRight")kitGallery(M.gal.id,(M.gal.idx+1)%n);if(e.key==="ArrowLeft")kitGallery(M.gal.id,(M.gal.idx-1+n)%n);});
let swipeX=null;document.addEventListener("touchstart",e=>{swipeX=e.target.closest&&e.target.closest(".gal-main")?e.touches[0].clientX:null;},{passive:true});
document.addEventListener("touchend",e=>{if(swipeX===null||!M.gal)return;const dx=e.changedTouches[0].clientX-swipeX;swipeX=null;const k=S.kits.get(M.gal.id);const n=k&&(k.photos||[]).length;
  if(n>1&&Math.abs(dx)>40)kitGallery(M.gal.id,(M.gal.idx+(dx<0?1:-1)+n)%n);},{passive:true});
document.addEventListener("input",e=>{const t=e.target;
  if(t.id==="pick-q"){M.picker.q=t.value;rerenderPicker();return;}
  if(t.id==="vid-q"){$("#vid-msg").innerHTML=kitVideoMsg(t.value);return;}
  if(t.id==="mpick-q"&&M.mpick){M.mpick.q=t.value;rerenderMpick();return;}
  if(t.id==="wpick-q"&&M.wpick){M.wpick.q=t.value;rerenderWpick();return;}
  if(t.id==="label-skip"){UI.labelSkip=Math.max(0,parseInt(t.value,10)||0);fillPreviewSoon();return;}
  if(t.hasAttribute("data-keep")){UI.inputs[t.id]=t.value;render();}});
let pv=0;function fillPreviewSoon(){clearTimeout(pv);pv=setTimeout(fillPreview,150);}
document.addEventListener("change",e=>{const t=e.target;
  if(t.dataset.ui){UI[t.dataset.ui]=t.value;if(t.dataset.ui==="labelLayout")LSx.set("gc-label-layout",t.value);render();return;}
  if(t.dataset.act==="ack"){UI.ack[t.dataset.id]=t.checked;render();return;}
  if(t.dataset.label){if(t.checked)UI.labelSel.add(t.dataset.label);else UI.labelSel.delete(t.dataset.label);render();return;}
  if(t.dataset.swap&&t.value){const l=lineById(t.dataset.swap);const n=G.item(t.value);if(l&&n){const old=G.item(l.item_id);St.patch("job_lines",l.id,{item_id:n.id,state:"planned"});toast(`Swapped ${old.tag} for ${n.tag}`,"ok");}return;}
  if(t.dataset.reason){St.patch("job_lines",t.dataset.reason,{reason:t.value});return;}
  if(t.dataset.plan&&M.plan){if(t.value)M.plan[t.dataset.plan]=t.value;else delete M.plan[t.dataset.plan];return;}
  if(t.dataset.comb&&M.comb){if(t.checked)M.comb.sel.add(t.dataset.comb);else M.comb.sel.delete(t.dataset.comb);combineModal();return;}
  if(t.dataset.role){St.setRole(t.dataset.role,t.value).then(r=>toast(r.ok?"Access updated":"Couldn't change access: "+r.message,r.ok?"ok":"bad"));return;}
  if(t.id==="f-cat"&&M.kind==="item"&&!M.id){const tg=$("#f-tag");if(tg)tg.value=G.nextTag(t.value);const cs=document.querySelector("[name=is_case]");if(cs&&t.value==="Case")cs.checked=true;return;}
  if(t.id==="imp-file"&&t.files&&t.files[0]){const file=t.files[0];const I=M.imp;
    if(/\.(xlsx|xls|numbers)$/i.test(file.name)){I.error="That's a spreadsheet file. Save it as CSV first.";I.fileName=file.name;importModal();return;}
    const r=new FileReader();r.onload=()=>{I.fileName=file.name;I.error="";I.rows=CSV.parseCSV(r.result);I.plan=CSV.plan(I.rows,I.opts);importModal();};r.readAsText(file);return;}
  if(t.id==="imp-update"&&M.imp){M.imp.opts.update=t.checked;if(M.imp.rows)M.imp.plan=CSV.plan(M.imp.rows,M.imp.opts);importModal();return;}
  if(t.id==="imp-dates"&&M.imp){M.imp.opts.dayFirst=t.value==="d";if(M.imp.rows)M.imp.plan=CSV.plan(M.imp.rows,M.imp.opts);importModal();return;}
});
document.addEventListener("submit",e=>{const f=e.target;const k=f.dataset.form;if(!k)return;e.preventDefault();const fd=new FormData(f);const g=n=>String(fd.get(n)??"").trim();
  if(k==="scan"){const id=f.dataset.for;const v=($("#"+id).value||"").trim();UI.inputs[id]="";if(v)handleCode(v,false);render();const el=$("#"+id);if(el)el.focus();return;}
  if(k==="scan-manual"){const v=($("#scan-manual").value||"").trim();$("#scan-manual").value="";if(v)handleCode(v,true);return;}
  if(k==="email-signin"){St.signInEmail(g("email")).then(r=>toast(r.ok?"Check your email for the sign-in link":"Couldn't send the link: "+r.message,r.ok?"ok":"bad"));return;}
  if(k==="job"){if(!g("name")){$("#f-err").textContent="Name the job.";return;}
    const d={name:g("name"),starts_on:g("starts_on")||null,due_on:g("due_on")||g("starts_on")||null,responsible_id:g("responsible_id")||null,notes:g("notes")};
    if(M.id){St.patch("jobs",M.id,d);closeModal();toast("Saved","ok");}
    else{const j=St.insert("jobs",Object.assign({status:"booked",kit_ids:[],created_by:S.me&&S.me.id},d));const sf=g("start_from");closeModal();
      if(sf.startsWith("kit:")){const k=S.kits.get(sf.slice(4));if(k){const n=G.addKit(S.jobs.get(j.id),k);toast(`${k.name}: ${n} items on the pull sheet`,"ok");}}
      else if(sf.startsWith("job:")){const from=S.jobs.get(sf.slice(4));
        const copy=()=>{const n=G.copyJobGear(from,S.jobs.get(j.id));toast(n?`${n} items from ${from.name} on the pull sheet`:`${from.name} had no gear to copy`,n?"ok":"bad");};
        if(from&&!G.linesOf(from.id).length)St.loadJobLines(from.id).then(copy);else if(from)copy();}
      go("job-"+j.id);return;}
  }
  if(k==="removal"){St.patch("items",f.dataset.id,{removal_requested_by:S.me&&S.me.id,removal_requested_at:St.nowISO(),removal_reason:g("reason")});closeModal();toast("Removal requested. An admin will review it.","ok");}
  if(k==="case-contents"){if(!isAdmin()||M.kind!=="case")return;
    if(M.picker.q){ // Enter in the search box (or a scanner) adds the match instead of saving
      const fc=G.findCode(M.picker.q);const hits=G.searchItems(M.picker.q,2).filter(x=>x.id!==M.id);const hit=fc&&fc.type==="item"&&fc.obj.id!==M.id?fc.obj:hits.length===1?hits[0]:null;
      if(hit&&!M.picker.ids.includes(hit.id))M.picker.ids.push(hit.id);if(hit){M.picker.q="";rerenderPicker();}else toast("Tap the item you want in the list","bad");return;}
    const caseId=M.id,before=new Set(G.caseContents(caseId).map(x=>x.id)),after=new Set(M.picker.ids);
    const inStudio=x=>x.status==="available"&&!G.jobHolding(x.id);let added=0,removed=0;
    after.forEach(id=>{if(before.has(id))return;const x=G.item(id);if(!x)return;const pa={home_case_id:caseId};if(inStudio(x))pa.in_case_id=caseId;St.patch("items",id,pa);St.log("edited",{item_id:id,case_id:caseId,note:"home case set"});added++;});
    before.forEach(id=>{if(after.has(id))return;const x=G.item(id);if(!x)return;const pa={home_case_id:null};if(inStudio(x)&&x.in_case_id===caseId)pa.in_case_id=null;St.patch("items",id,pa);St.log("edited",{item_id:id,note:"removed from home case"});removed++;});
    closeModal();toast(added||removed?`Saved: ${added} added, ${removed} removed`:"No changes","ok");}
  if(k==="item")submitItem(f);
  if(k==="kit-video"){const v=G.videoInfo(g("video"));if(!v.ok){$("#vid-msg").innerHTML=kitVideoMsg(g("video"))||"Paste a video link first.";return;}
    St.patch("kits",f.dataset.id,{video_url:v.url});closeModal();toast("Video saved","ok");}
  if(k==="kit"){if(!g("name")){$("#f-err").textContent="Name the kit.";return;}const d={name:g("name"),tag:g("tag").toUpperCase()||null,description:g("description"),item_ids:M.picker.ids.slice()};
    if(G.v5()){const pp={};Object.entries(M.plan||{}).forEach(([iid,v])=>{if(v&&d.item_ids.includes(iid))pp[iid]=v;});d.pack_plan=pp;}
    if(d.tag&&[...S.kits.values()].some(x=>x.id!==M.id&&x.tag===d.tag)){$("#f-err").textContent=`Tag ${d.tag} is already used.`;return;}
    if(M.id)St.patch("kits",M.id,d);else St.insert("kits",d);closeModal();toast("Kit saved","ok");}
  if(k==="maint"){if(!g("item_id")){ // Enter in the search box (or a USB scanner) picks the match instead of saving
      const p=M.mpick;const f2=p&&p.q&&G.findCode(p.q);const hits=p&&p.q?G.searchItems(p.q,2):[];
      if(f2&&f2.type==="item"){p.id=f2.obj.id;rerenderMpick();}else if(hits.length===1){p.id=hits[0].id;rerenderMpick();}else toast("Choose the gear this record is for","bad");return;}const d={item_id:g("item_id"),date:g("date")||G.today(),type:g("type"),status:g("status"),description:g("description"),cost:g("cost")===""?null:Number(g("cost")),cost_currency:g("cost_currency")==="USD"?"USD":"LKR",vendor:g("vendor")};
    if(M.id){const old=S.maintenance.get(M.id);St.patch("maintenance",M.id,d);if(old.status==="open"&&d.status==="done")G.finishMaint(Object.assign({},old,d));}
    else{const r=St.insert("maintenance",Object.assign({},d,{status:"open"}));if(d.status==="done")G.finishMaint(r);else if(fd.get("oos")==="on"){const it=G.item(d.item_id);if(it&&it.status==="available")St.patch("items",it.id,{status:"maintenance"});}}
    closeModal();toast("Saved","ok");}
  if(k==="wrap-dmg"){const l=lineById(f.dataset.id);const j=l&&S.jobs.get(l.job_id);if(l&&j)G.wrapMark(j,l,"damaged",g("note"));closeModal();toast("Marked damaged","bad");}
  if(k==="mc-dmg"){const l=lineById(f.dataset.id);const j=l&&S.jobs.get(l.job_id);if(l&&j)G.verifyLine(j,l,"damaged",g("note"));closeModal();toast("Repair record opened","bad");}
  if(k==="studio-dmg"){const l=lineById(f.dataset.id);const j=l&&S.jobs.get(l.job_id);if(l&&j)G.checkInLine(j,l,"damaged",g("note"));closeModal();toast("Repair record opened","bad");}
  if(k==="me"){St.renameMe(g("name"));toast("Saved","ok");}
  if(k==="studio"){const rt=g("usd_rate");if(rt&&!(Number(rt)>0)){toast("The exchange rate must be a number above 0","bad");return;}
    St.saveSettings({studio:g("studio"),currency:g("currency")==="USD"?"USD":"LKR",usd_rate:rt?Number(rt):null,rate_date:g("rate_date")||null,rate_source:g("rate_source")}).then(r=>toast(r.ok?"Saved":"Couldn't save: "+r.message,r.ok?"ok":"bad"));}
  if(k==="access"){St.saveSettings({allowed_domain:g("allowed_domain").replace(/^@/,"").toLowerCase()}).then(r=>toast(r.ok?"Saved":"Couldn't save: "+r.message,r.ok?"ok":"bad"));}
  render();
});
St.setSignOutGuard(()=>{toast("Some changes haven't synced yet. Connect to the internet and wait for them to sync before signing out.","bad");return false;});
window.addEventListener("afterprint",()=>{$("#print-area").innerHTML="";});
/* label preview needs layout after the page is drawn */
St.on(()=>{if(UI.v==="labels")fillPreviewSoon();});
window.addEventListener("hashchange",()=>{if(UI.v==="labels")fillPreviewSoon();});
document.addEventListener("change",e=>{if(UI.v==="labels")fillPreviewSoon();});
document.addEventListener("click",e=>{if(UI.v==="labels")fillPreviewSoon();});

route();
St.boot();
})();
