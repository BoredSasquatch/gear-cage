/* Gear Cage rules: locations, bookings, and the job steps (plan, pull, wrap on set, studio check-in).
   Screens call these; these call the store. Nothing here touches the page. */
(function(){
"use strict";
const St=window.GCStore, S=St.S;

const CATS=[["Camera","CAM"],["Lens","LNS"],["Monitor","MON"],["Wireless video","WVD"],["Power","PWR"],["Media","MED"],["Cable","CBL"],["Follow focus","FIZ"],["Support","SUP"],["Grip","GRP"],["Filter","FLT"],["Audio","AUD"],["Lighting","LGT"],["Case","CSE"],["Accessory","ACC"]];
const PREFIX=Object.fromEntries(CATS);
const STATUS={available:["In studio","ok"],out:["Out","acc"],maintenance:["In repair","warn"],lost:["Missing","bad"],retired:["Retired",""]};
const JOB_STATUS={booked:["Booked",""],out:["Out on shoot","acc"],wrapped:["Wrapped, coming back","warn"],closed:["Closed","ok"],cancelled:["Cancelled",""]};
const LEAVE_REASONS=["Not needed on this job","Unavailable","Packed separately","Client supplying"];

/* ---------- small helpers ---------- */
const num=v=>(v===null||v===undefined||v===""||isNaN(Number(v)))?0:Number(v);
/* Money: each item stores prices in the currency paid (LKR or USD). Totals are shown in the display currency
   (settings.currency), converted with settings.usd_rate (rupees per US dollar). */
const dispCur=()=>S.settings.currency==="USD"?"USD":"LKR";
const rate=()=>num(S.settings.usd_rate);
/* Costs and ownership: after database update 4 they live in the admin-only item_finance table (one row per item, same id).
   Crew never receive those rows. fin(i) is the item with its finance row laid over it; before the update the costs are still on the item. */
const FIN_KEYS=["purchase_cost","replacement_cost","cost_currency","owner"];
function fin(i){if(!i)return i;const f=S.item_finance&&S.item_finance.get(i.id);if(!f)return i;const o=Object.assign({},i);
  FIN_KEYS.forEach(k=>{if(k in f)o[k]=f[k];});if(!o.cost_currency)o.cost_currency=i.cost_currency||"LKR";return o;}
function needsRate(){const d=dispCur();return !rate()&&(items().some(x=>{const i=fin(x);return (i.cost_currency||"LKR")!==d&&(num(i.purchase_cost)||num(i.replacement_cost));})||[...S.maintenance.values()].some(r=>(r.cost_currency||"LKR")!==d&&num(r.cost)));}
function toDisp(v,cur){v=num(v);if(!v)return 0;const d=dispCur();cur=cur==="USD"?"USD":"LKR";if(cur===d)return v;const r=rate();if(!r)return 0;
  return cur==="USD"?v*r:v/r;}
const repl=x=>{if(!x)return 0;const i=fin(x);return toDisp(i.replacement_cost!=null&&i.replacement_cost!==""?i.replacement_cost:i.purchase_cost,i.cost_currency);};
const buy=x=>{if(!x)return 0;const i=fin(x);return toDisp(i.purchase_cost,i.cost_currency);};
const owners=()=>[...new Set(items().map(x=>fin(x).owner).filter(Boolean))].sort();
const mcost=r=>r?toDisp(r.cost,r.cost_currency):0;
const sum=(a,f)=>a.reduce((t,x)=>t+f(x),0);
const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const today=()=>iso(new Date());
const parseD=s=>{if(!s)return null;const p=String(s).slice(0,10).split("-").map(Number);return new Date(p[0],p[1]-1,p[2]);};
const diffDays=(a,b)=>Math.round((parseD(b)-parseD(a))/864e5);
const addDays=(s,n)=>{const d=parseD(s);d.setDate(d.getDate()+n);return iso(d);};
const byTag=(a,b)=>String(a.tag||"").localeCompare(String(b.tag||""),undefined,{numeric:true});
const items=()=>[...S.items.values()];
const item=id=>S.items.get(id);
const person=id=>S.profiles.get(id);
const personName=id=>{const p=person(id);return p?(p.name||p.email||"Crew member"):"";};
const me=()=>S.me&&S.me.id;
const linesOf=jobId=>[...S.job_lines.values()].filter(l=>l.job_id===jobId);
const caseContents=caseId=>items().filter(i=>i.home_case_id===caseId&&i.status!=="retired").sort(byTag);
const packedIn=caseId=>items().filter(i=>i.in_case_id===caseId).sort(byTag);
const activeJobs=()=>[...S.jobs.values()].filter(j=>j.status==="booked"||j.status==="out"||j.status==="wrapped");
function lineFor(jobId,itemId){for(const l of S.job_lines.values())if(l.job_id===jobId&&l.item_id===itemId)return l;return null;}
function jobHolding(itemId){ // the job that physically has this item right now
  for(const l of S.job_lines.values()){
    if(l.item_id!==itemId)continue;const j=S.jobs.get(l.job_id);if(!j)continue;
    if((j.status==="out"||j.status==="wrapped")&&["out","packed","loose","damaged"].includes(l.state)&&!l.back_at)return j;
  }return null;}

/* ---------- codes and lookup ---------- */
function cleanCode(c){return String(c||"").trim().replace(/^GC:/i,"").trim().toUpperCase();}
function findCode(code){const c=cleanCode(code);if(!c)return null;
  for(const i of S.items.values())if(String(i.tag||"").toUpperCase()===c||(i.serial&&String(i.serial).toUpperCase()===c))return{type:"item",obj:i};
  for(const k of S.kits.values())if(String(k.tag||"").toUpperCase()===c)return{type:"kit",obj:k};
  return null;}
/* Search matching used everywhere: ignores capitals, spaces and punctuation, so "fx 6", "FX6" and "fx-6" match,
   and "cf express" finds "CFexpress". Several words match in any order. */
const norm=s=>String(s==null?"":s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g,"");
function matches(fields,q){const qs=String(q==null?"":q).trim();if(!qs)return true;
  const hn=norm(Array.isArray(fields)?fields.join(" "):fields);const qn=norm(qs);if(!qn)return true;
  if(hn.includes(qn))return true;
  const toks=qs.split(/[\s,;\/|]+/).map(norm).filter(Boolean);return toks.length>1&&toks.every(t=>hn.includes(t));}
function searchItems(q,limit){if(!norm(q))return[];
  return items().filter(i=>matches([i.tag,i.name,i.brand,i.model,i.serial,i.category],q)).sort(byTag).slice(0,limit||8);}
function nextTag(cat,extra){const p=PREFIX[cat]||"ACC";let max=0;items().forEach(i=>{const m=String(i.tag||"").match(new RegExp("^"+p+"-(\\d+)$"));if(m)max=Math.max(max,+m[1]);});return p+"-"+String(max+1+(extra||0)).padStart(4,"0");}
function nextKitTag(){let max=0;[...S.kits.values()].forEach(k=>{const m=String(k.tag||"").match(/^KIT-(\d+)$/);if(m)max=Math.max(max,+m[1]);});return"KIT-"+String(max+1).padStart(3,"0");}

/* ---------- where is it ---------- */
function whereIs(i){
  if(!i)return{text:"Unknown",kind:""};
  const j=jobHolding(i.id);const c=i.in_case_id&&item(i.in_case_id);
  if(j){const l=lineFor(j.id,i.id);const who=personName(j.responsible_id);
    const inCase=l&&l.packed_case_id&&item(l.packed_case_id);
    return{text:(inCase?`Packed in ${inCase.tag} ${inCase.name}, `:"")+`on ${j.name}`+(who?` (${who})`:""),kind:"acc",job:j};}
  if(i.status==="lost")return{text:"Missing",kind:"bad"};
  if(i.status==="maintenance")return{text:"In repair",kind:"warn"};
  if(i.status==="retired")return{text:"Retired",kind:""};
  if(c)return{text:`In ${c.tag} ${c.name}`+(c.room?` · ${[c.room,c.shelf].filter(Boolean).join(" · ")}`:""),kind:"ok"};
  return{text:[i.room,i.shelf].filter(Boolean).join(" · ")||"In studio, no shelf set",kind:"ok"};
}

/* ---------- bookings and clashes ---------- */
function range(j){const s=j.starts_on||today();const e=j.due_on||s;return[s,e<s?s:e];}
function overlaps(a,b){const[as,ae]=range(a),[bs,be]=range(b);return as<=be&&bs<=ae;}
function clashesFor(job,itemId){
  return activeJobs().filter(o=>o.id!==job.id&&overlaps(job,o)&&linesOf(o.id).some(l=>l.item_id===itemId&&l.state!=="left"&&!l.back_at));}
function issueFor(job,i){ // why this item can't go out on this job right now
  if(!i)return"Deleted from inventory";
  const holder=jobHolding(i.id);if(holder&&holder.id!==job.id)return`Out on ${holder.name}`;
  if(i.status==="maintenance")return"In repair";if(i.status==="lost")return"Missing";if(i.status==="retired")return"Retired";
  return null;}

/* ---------- planning ---------- */
/* Saved pulls: reuse a job's gear. Only the gear chosen directly (kits, items added or scanned) is copied;
   addLine brings back each item's companions and each case's contents by itself. Items left behind are skipped. */
function jobGearLines(job){return linesOf(job.id).filter(l=>l.state!=="left"&&l.via!=="companion"&&l.via!=="case");}
function jobGearIds(job){return [...new Set(jobGearLines(job).map(l=>l.item_id))].filter(id=>item(id));}
function copyJobGear(from,to){let n=0;const seen=new Set();
  jobGearLines(from).forEach(l=>{n+=addLine(to,l.item_id,{kitId:l.kit_id&&S.kits.get(l.kit_id)?l.kit_id:null,via:l.kit_id?"kit":"added"},seen);});
  const kits=(from.kit_ids||[]).filter(k=>S.kits.get(k));if(kits.length)St.patch("jobs",to.id,{kit_ids:[...new Set([...(to.kit_ids||[]),...kits])]});
  return n;}
function addLine(job,itemId,opts,seen){opts=opts||{};seen=seen||new Set();if(seen.has(itemId))return 0;seen.add(itemId);
  const it=item(itemId);if(!it)return 0;let n=0;
  if(!lineFor(job.id,itemId)){St.insert("job_lines",{job_id:job.id,item_id:itemId,kit_id:opts.kitId||null,via:opts.via||"added",parent_id:opts.parentId||null,state:opts.state||"planned"});n++;}
  (it.companions||[]).forEach(cid=>{n+=addLine(job,cid,{kitId:opts.kitId,via:"companion",parentId:itemId,state:opts.childState},seen);});
  if(it.is_case)caseContents(it.id).forEach(c=>{n+=addLine(job,c.id,{kitId:opts.kitId,via:"case",parentId:it.id,state:opts.childState},seen);});
  return n;}
function addKit(job,k){const ids=new Set(job.kit_ids||[]);ids.add(k.id);St.patch("jobs",job.id,{kit_ids:[...ids]});
  let n=0;const seen=new Set();(k.item_ids||[]).forEach(id=>{n+=addLine(job,id,{kitId:k.id,via:"kit"},seen);});return n;}
function removeKit(job,k){St.patch("jobs",job.id,{kit_ids:(job.kit_ids||[]).filter(x=>x!==k.id)});
  linesOf(job.id).filter(l=>l.kit_id===k.id&&["planned","pulled","left"].includes(l.state)).forEach(l=>St.remove("job_lines",l.id));}
function removeLine(l){const kids=linesOf(l.job_id).filter(x=>x.parent_id===l.item_id&&!x.kit_id&&["planned","pulled","left"].includes(x.state));
  kids.forEach(x=>St.remove("job_lines",x.id));St.remove("job_lines",l.id);}

/* ---------- pull (check-out) ---------- */
function pullScan(job,code){ // returns {ok,msg,kind}
  const f=findCode(code);if(!f)return{ok:false,msg:`No gear matches "${cleanCode(code)}"`};
  if(f.type==="kit"){const n=addKit(job,f.obj);return{ok:true,msg:`${f.obj.name}: ${n} items added. Now scan each one as you pull it.`};}
  const i=f.obj;let l=lineFor(job.id,i.id);let added=0;
  if(!l){added=addLine(job,i.id,{via:"scan",state:"pulled"});l=lineFor(job.id,i.id);}
  else if(l.state!=="pulled"){St.patch("job_lines",l.id,{state:"pulled",reason:""});}
  else return{ok:true,msg:`${i.tag} already pulled`,kind:"info"};
  St.log("pulled",{item_id:i.id,job_id:job.id});
  const issue=issueFor(job,i);
  let msg=`Pulled ${i.tag} ${i.name}`+(added>1?`. ${added-1} item${added>2?"s":""} that go with it added`:"");
  if(i.is_case){const n=caseContents(i.id).length;if(n)msg+=`. Scan the ${n} item${n>1?"s":""} that live in this case too`;}
  return{ok:true,msg,kind:issue?"bad":"ok",warn:issue?`${i.tag}: ${issue}`:null};
}
function pullSummary(job){
  const ls=linesOf(job.id);const going=ls.filter(l=>l.state!=="left");
  const pulled=going.filter(l=>l.state==="pulled"||l.state==="out").length;
  const pending=going.filter(l=>l.state==="planned").length;
  const blocked=going.filter(l=>issueFor(job,item(l.item_id))).length;
  const critLeft=ls.filter(l=>l.state==="left"&&item(l.item_id)&&item(l.item_id).critical).length;
  return{ls,going,pulled,pending,blocked,critLeft,value:sum(going,l=>repl(item(l.item_id)))};
}
function confirmOut(job){
  const sm=pullSummary(job);if(!sm.going.length||sm.pending||sm.blocked)return false;
  const at=St.nowISO();
  sm.going.forEach(l=>{const i=item(l.item_id);if(!i)return;
    St.patch("job_lines",l.id,{state:"out",out_by:me(),out_at:at});
    const onJobCase=i.home_case_id&&sm.going.some(x=>x.item_id===i.home_case_id);
    St.patch("items",i.id,{status:"out",in_case_id:onJobCase?i.home_case_id:null});
    St.log("out",{item_id:i.id,job_id:job.id,case_id:onJobCase?i.home_case_id:null});
    if(v5())settlePending(i.id,"Seen at the next pull");});
  St.patch("jobs",job.id,{status:"out",out_at:at});
  return true;
}

/* ---------- wrap on set ---------- */
const OUTSTANDING_AT_WRAP=["out"];
/* A case that wasn't pulled for the job but is used at wrap (a spare bag, say): it joins the job as travelling,
   goes out of stock, and comes back through studio check-in like everything else. */
function caseUsable(job,c){if(!c||!c.is_case)return"Not a case";const h=jobHolding(c.id);if(h&&h.id!==job.id)return`Out on ${h.name}`;
  if(c.status==="lost")return"Marked missing";if(c.status==="retired")return"Retired";return null;}
function addCaseAtWrap(job,c){const why=caseUsable(job,c);if(why)return{ok:false,msg:`Can't use ${c.tag}: ${why.charAt(0).toLowerCase()+why.slice(1)}`};
  if(lineFor(job.id,c.id))return{ok:true};const at=St.nowISO();
  St.insert("job_lines",{job_id:job.id,item_id:c.id,kit_id:null,via:"wrap",parent_id:null,state:"loose",out_by:me(),out_at:at,wrap_by:me(),wrap_at:at,note:"Added at wrap"});
  St.patch("items",c.id,{status:"out",in_case_id:null});St.log("added at wrap",{item_id:c.id,job_id:job.id});return{ok:true,added:true};}
/* Case check: for a case with fixed contents, tick off what lives in it in one go instead of scanning each item.
   Only items whose home is this case are offered; critical ones are ticked one by one in the app; studio check-in stays item by item. */
const CASE_CHECK_NOTE="Confirmed by case check";
function caseCheckLines(job,caseId){return linesOf(job.id).filter(l=>{const i=item(l.item_id);return i&&travelCase(job,i)===caseId&&(l.state==="out"||(l.state==="packed"&&l.packed_case_id===caseId));})
  .sort((a,b)=>byTag(item(a.item_id),item(b.item_id)));}
function confirmCase(job,caseId,lineIds){const c=item(caseId);if(!c||!c.is_case)return{ok:false,msg:"Not a case"};
  const ok=(lineIds||[]).map(id=>S.job_lines.get(id)).filter(l=>l&&l.job_id===job.id&&l.state==="out"&&item(l.item_id)&&travelCase(job,item(l.item_id))===caseId);
  if(!ok.length)return{ok:true,n:0};
  const cl=lineFor(job.id,caseId);
  if(!cl){const r=addCaseAtWrap(job,c);if(!r.ok)return r;}
  else if(cl.state==="out"){St.patch("job_lines",cl.id,{state:"loose",wrap_by:me(),wrap_at:St.nowISO(),packed_case_id:null});St.log("loose",{item_id:c.id,job_id:job.id});}
  const at=St.nowISO();let n=0;
  ok.forEach(l=>{const i=item(l.item_id);
    St.patch("job_lines",l.id,{state:"packed",packed_case_id:caseId,wrap_by:me(),wrap_at:at,note:CASE_CHECK_NOTE});
    St.patch("items",i.id,{in_case_id:caseId});St.log("packed",{item_id:i.id,job_id:job.id,case_id:caseId,note:CASE_CHECK_NOTE});n++;});
  return{ok:true,n};}
function wrapScan(job,code,currentCaseId){ // returns {ok,msg,kind,setCase}
  const f=findCode(code);if(!f)return{ok:false,msg:`No gear matches "${cleanCode(code)}"`};
  if(f.type==="kit")return{ok:false,msg:"That's a kit label. Scan the case, then each item you put in it."};
  const i=f.obj;const l=lineFor(job.id,i.id);
  if(i.is_case){
    if(!l){const r=addCaseAtWrap(job,i);if(!r.ok)return r;}
    else if(l.state==="out"){St.patch("job_lines",l.id,{state:"loose",wrap_by:me(),wrap_at:St.nowISO(),packed_case_id:null});St.log("loose",{item_id:i.id,job_id:job.id});}
    const n=packedIn(i.id).filter(x=>{const xl=lineFor(job.id,x.id);return xl&&xl.state==="packed";}).length;
    const todo=caseCheckLines(job,i.id).filter(x=>x.state==="out").length;
    return{ok:true,setCase:i.id,msg:`Packing into ${i.tag} ${i.name}${n?` (${n} already in it)`:""}. `+(todo?`Scan each item as it goes in, or tap Check contents to tick off the ${todo} that live in it.`:"Scan each item as it goes in."),kind:"ok"};}
  if(!l){const other=jobHolding(i.id);return{ok:false,msg:other?`${i.tag} belongs to ${other.name}`:`${i.tag} isn't on this job`};}
  if(!currentCaseId)return{ok:false,msg:"Scan the case you're packing into first, or mark this item as travelling loose.",needCase:true};
  const c=item(currentCaseId);
  St.patch("job_lines",l.id,{state:"packed",packed_case_id:currentCaseId,wrap_by:me(),wrap_at:St.nowISO()});
  St.patch("items",i.id,{in_case_id:currentCaseId});
  St.log("packed",{item_id:i.id,job_id:job.id,case_id:currentCaseId});
  const wrong=i.home_case_id&&!rightCase(job,i,currentCaseId)?item(i.home_case_id):null;
  return{ok:true,kind:wrong?"bad":"ok",msg:`${i.tag} ${i.name} packed in ${c?c.tag:"case"}`,warn:wrong?`${i.tag} normally lives in ${wrong.tag} ${wrong.name}`:null};
}
function wrapMark(job,l,state,note){ // loose, damaged, missing, or back to out (undo)
  const i=item(l.item_id);const patch={state,wrap_by:state==="out"?null:me(),wrap_at:state==="out"?null:St.nowISO(),note:note||""};
  if(state!=="packed")patch.packed_case_id=null;
  St.patch("job_lines",l.id,patch);if(i&&state!=="packed")St.patch("items",i.id,{in_case_id:null});
  if(state!=="out")St.log(state,{item_id:l.item_id,job_id:job.id,note:note||""});
}
function wrapSummary(job){const ls=linesOf(job.id);const left=ls.filter(l=>OUTSTANDING_AT_WRAP.includes(l.state));
  return{ls,left,packed:ls.filter(l=>l.state==="packed").length,loose:ls.filter(l=>l.state==="loose").length,damaged:ls.filter(l=>l.state==="damaged").length,missing:ls.filter(l=>l.state==="missing").length};}
function finishWrap(job){St.patch("jobs",job.id,{status:"wrapped",wrapped_at:St.nowISO()});}

/* ---------- studio check-in ---------- */
function studioScan(job,code){
  const f=findCode(code);if(!f)return{ok:false,msg:`No gear matches "${cleanCode(code)}"`};
  if(f.type==="kit")return{ok:false,msg:"That's a kit label. Scan the items one by one."};
  const i=f.obj;const l=lineFor(job.id,i.id);
  if(!l){const other=jobHolding(i.id);return{ok:false,msg:other?`${i.tag} belongs to ${other.name}`:`${i.tag} isn't on this job`};}
  if(i.is_case){ // drop-off: the case brings back everything in it
    if(l.back_at&&!casePackedLines(job,i.id).length&&!(v5()&&caseExpectedLines(job,i.id).length))return{ok:true,kind:"info",msg:`${i.tag} is already checked in`};
    const r=dropOffCase(job,i);const inside=r.back-(l.back_at&&r.back?0:1);
    return{ok:true,kind:"ok",msg:`Back in: ${i.tag} ${i.name}`+(inside>0?` with ${inside} item${inside>1?"s":""} inside`:"")+(r.verify?`. ${r.verify} weren't checked at wrap, so they're on tomorrow's morning check`:"")};}
  if(l.back_at)return{ok:true,kind:"info",msg:`${i.tag} is already checked in`};
  checkInLine(job,l,l.state==="damaged"?"damaged":"returned",l.note);
  const msg=`Back in: ${i.tag} ${i.name}`;
  return{ok:true,kind:l.state==="damaged"?"bad":"ok",msg:msg+(l.state==="damaged"?" (reported damaged at wrap)":"")};
}
/* opts.inCase: where the item physically is now (default: its home case). opts.verify: "pending" when nobody looked inside the case yet. */
function checkInLine(job,l,state,note,opts){opts=opts||{};
  const i=item(l.item_id);const at=St.nowISO();
  const patch={state,back_by:me(),back_at:state==="missing"?null:at,note:note||l.note||""};
  if(opts.verify&&v5())patch.verify=opts.verify;
  if(state==="damaged"&&i&&!l.maint_id){const m=St.insert("maintenance",{item_id:i.id,date:today(),type:"Repair",description:note||l.note||("Came back damaged from "+job.name),status:"open",job_id:job.id});patch.maint_id=m.id;}
  St.patch("job_lines",l.id,patch);
  if(i){const status={returned:"available",damaged:"maintenance",missing:"lost"}[state];
    const where=state==="missing"?null:("inCase" in opts?opts.inCase:(i.home_case_id||null));
    St.patch("items",i.id,{status,in_case_id:where});
    St.log(state==="returned"?"returned":state,{item_id:i.id,job_id:job.id,case_id:opts.inCase||null,note:opts.logNote||note||""});}
}

/* ---------- database update 5: drop-off, morning check, packing plans, audit, counted bags ----------
   Before update 5 the new fields can't be saved, so the app keeps item-by-item check-in for cases nobody packed at wrap. */
/* ---------- kit assembly videos ---------- */
/* One link per kit (kits.video_url), from Microsoft 365 (a video in OneDrive or SharePoint; Stream is now part of Clipchamp) or Google Drive. Only those two are accepted, checked both when a
   link is saved and every time it's shown. Returns {ok,source,url,embed} or {ok:false,msg}.
   embed is the player address when the video can play inside the app; Microsoft only gives one through its embed code. */
function videoInfo(raw){let s=String(raw||"").trim();if(!s)return{ok:false,msg:""};
  const fr=s.match(/<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);if(fr)s=fr[1];
  s=s.replace(/&amp;/g,"&").trim();
  const m=s.match(/^https:\/\/([a-z0-9.-]+)(\/[^\s"'<>\\]*)?$/i);
  if(!m)return{ok:false,msg:"That doesn't look like a video link. It should start with https://"};
  const host=m[1].toLowerCase(),path=m[2]||"/";
  if(host==="drive.google.com"||host==="docs.google.com"){
    if(/\/folders\//.test(path))return{ok:false,msg:"That link opens a Google Drive folder. Open the video itself and copy its link."};
    const id=(path.match(/\/file\/d\/([\w-]{10,})/)||path.match(/^\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]{10,})/)||[])[1];
    if(!id)return{ok:false,msg:"That Google link isn't a video file. In Google Drive, right-click the video, then Share, then Copy link."};
    const rk=(path.match(/[?&]resourcekey=([\w-]+)/)||[])[1];const q=rk?"?resourcekey="+rk:"";
    return{ok:true,source:"Google Drive",url:"https://drive.google.com/file/d/"+id+"/view"+q,embed:"https://drive.google.com/file/d/"+id+"/preview"+q};}
  if(/^[a-z0-9-]+\.sharepoint\.com$/.test(host)){const url="https://"+host+path;
    if(/\/_layouts\/15\/embed\.aspx\?/i.test(path))return{ok:true,source:"Microsoft 365",url,embed:url};
    if(/^\/:v:\//i.test(path)||/\/_layouts\/15\/stream\.aspx\?/i.test(path)||/\.(mp4|mov|m4v|webm)(\?|$)/i.test(path))return{ok:true,source:"Microsoft 365",url,embed:""};
    return{ok:false,msg:"That SharePoint link isn't a video. In OneDrive or SharePoint, select the video, then Share, then Copy link."};}
  if(/(^|\.)microsoftstream\.com$/.test(host))return{ok:false,msg:"That's an old Stream (Classic) link, which Microsoft has retired. Use the video's link from OneDrive or SharePoint."};
  if(/(^|\.)clipchamp\.com$/.test(host)||/(^|\.)(cloud\.microsoft|office\.com|microsoft365\.com)$/.test(host))return{ok:false,msg:"That link opens Clipchamp, not the video. Export the video, then find it in OneDrive or SharePoint and copy its link from there."};
  return{ok:false,msg:"Use a video from OneDrive, SharePoint or Google Drive."};}
const kitVideo=k=>{const v=k&&videoInfo(k.video_url);return v&&v.ok?v:null;};
/* Database update 7 adds kits.video_url. Until it has been run, the field is missing from every kit the server sends. */
const videosOn=()=>S.mode==="demo"||[...S.kits.values()].some(k=>"video_url" in k);
const v5=()=>S.mode==="demo"||!!S.hasV5;
const qtyOf=i=>i&&num(i.qty)>1?num(i.qty):1;

/* Kit packing plan: the case each kit item travels back in (a rigged lens goes in the camera case, say).
   "loose" = travels loose. No plan = its home case. */
function planFor(job,itemId){for(const kid of (job&&job.kit_ids)||[]){const k=S.kits.get(kid);const p=k&&k.pack_plan&&k.pack_plan[itemId];if(p)return p;}return null;}
function travelCase(job,i){if(!i)return null;const p=planFor(job,i.id);if(p)return p==="loose"?null:(item(p)?p:i.home_case_id||null);return i.home_case_id||null;}
function rightCase(job,i,caseId){return caseId===i.home_case_id||caseId===travelCase(job,i);}

/* Drop-off: scan a crate and everything in it comes back with it.
   Packed at wrap = someone already looked, so it's checked in. Not packed at wrap = checked in "to verify" for the morning check. */
function casePackedLines(job,caseId){return linesOf(job.id).filter(l=>l.packed_case_id===caseId&&l.state==="packed"&&!l.back_at);}
function caseExpectedLines(job,caseId){return linesOf(job.id).filter(l=>{const i=item(l.item_id);return i&&!l.back_at&&l.state==="out"&&!i.is_case&&travelCase(job,i)===caseId;});}
function dropOffCase(job,c,seen){seen=seen||new Set();if(seen.has(c.id))return{back:0,verify:0};seen.add(c.id);let back=0,verify=0;
  const cl=lineFor(job.id,c.id);if(cl&&!cl.back_at){checkInLine(job,cl,cl.state==="damaged"?"damaged":"returned",cl.note,{inCase:c.home_case_id||null});back++;}
  casePackedLines(job,c.id).forEach(l=>{const i=item(l.item_id);if(!i)return;
    checkInLine(job,l,"returned",l.note,{inCase:c.id,logNote:"Checked in with "+c.tag});back++;
    if(i.is_case){const r=dropOffCase(job,i,seen);back+=r.back;verify+=r.verify;}});
  if(v5())caseExpectedLines(job,c.id).forEach(l=>{checkInLine(job,l,"returned",l.note,{inCase:c.id,verify:"pending",logNote:"Came back in "+c.tag+", not checked at wrap"});back++;verify++;});
  return{back,verify};}

/* Morning check: open each case that came back unchecked and confirm what's inside. */
function pendingLines(jobId){return [...S.job_lines.values()].filter(l=>l.verify==="pending"&&(!jobId||l.job_id===jobId));}
function checkJobs(){const ids=new Set(pendingLines().map(l=>l.job_id));return [...ids].map(id=>S.jobs.get(id)).filter(Boolean);}
function verifyLine(job,l,result,note,count){const i=item(l.item_id);const at=St.nowISO();
  const patch={verify:result,verify_by:me(),verify_at:at};
  if(result==="missing"){patch.state="missing";patch.back_at=null;if(i){St.patch("items",i.id,{status:"lost",in_case_id:null});}
    St.log("missing",{item_id:l.item_id,job_id:job.id,note:note||"Not in its case at the morning check"});}
  else if(result==="damaged"){patch.state="damaged";if(i&&!l.maint_id){const m=St.insert("maintenance",{item_id:i.id,date:today(),type:"Repair",description:note||("Found damaged after "+job.name),status:"open",job_id:job.id});patch.maint_id=m.id;}
    if(i)St.patch("items",i.id,{status:"maintenance"});St.log("damaged",{item_id:l.item_id,job_id:job.id,note:note||"Found at the morning check"});}
  else{St.log("checked",{item_id:l.item_id,job_id:job.id,note:"Morning check"});if(i)countBag(i,count,job);}
  St.patch("job_lines",l.id,patch);}
/* gear seen again (pulled for the next job, or found in an audit) settles any check still waiting */
function settlePending(itemId,how){pendingLines().filter(l=>l.item_id===itemId).forEach(l=>St.patch("job_lines",l.id,{verify:"ok",verify_by:me(),verify_at:St.nowISO(),note:(l.note?l.note+". ":"")+how}));}

/* Put away: gear back in the studio but not in its own place (a rigged part in the camera case, a cable in the wrong bag). */
function putAwayList(){return items().filter(i=>i.status==="available"&&!jobHolding(i.id)&&i.in_case_id&&i.in_case_id!==(i.home_case_id||null)).sort(byTag);}
function putAway(i){if(!i)return;const home=i.home_case_id||null;St.patch("items",i.id,{in_case_id:home});
  St.log("put away",{item_id:i.id,case_id:home,note:home?"Back in "+(item(home)||{}).tag:"Back on its shelf"});}

/* Counted bags and boxes: one label for a bag of identical small parts. qty is how many are in it. */
function countBag(i,count,job){if(!i||num(i.qty)<=1||count==null||count==="")return;const c=Math.max(0,Math.floor(num(count)));if(c===num(i.qty))return;
  St.patch("items",i.id,{qty:c});St.log(c<num(i.qty)?"count short":"count changed",{item_id:i.id,job_id:job?job.id:null,note:`${num(i.qty)} → ${c} in the bag`});}
function bagSiblings(i){if(!i)return[];const base=String(i.tag).replace(/-\d+$/,"");
  return items().filter(x=>x.id!==i.id&&x.status!=="retired"&&norm(x.name)===norm(i.name)&&String(x.tag).replace(/-\d+$/,"")===base).sort(byTag);}
function combineIntoBag(i,ids){if(!i)return{ok:false,msg:"Item not found"};const others=ids.map(item).filter(x=>x&&x.id!==i.id);
  const busy=[i,...others].find(x=>jobHolding(x.id)||x.status!=="available");if(busy)return{ok:false,msg:`${busy.tag} isn't in the studio. Combine once everything is back.`};
  const qty=qtyOf(i)+sum(others,qtyOf);const base=String(i.tag).replace(/-\d+$/,"");const tagFree=!items().some(x=>x.id!==i.id&&!others.includes(x)&&String(x.tag).toUpperCase()===base.toUpperCase());
  St.patch("items",i.id,Object.assign({qty},tagFree&&base!==i.tag?{tag:base}:{}));
  const gone=new Set(others.map(x=>x.id));
  others.forEach(x=>{St.patch("items",x.id,{status:"retired",notes:((x.notes||"")+(x.notes?". ":"")+"Combined into "+(tagFree?base:i.tag)).trim()});St.log("combined",{item_id:x.id,note:"Into "+(tagFree?base:i.tag)});});
  [...S.kits.values()].forEach(k=>{if((k.item_ids||[]).some(id=>gone.has(id))){const ids2=[...new Set(k.item_ids.map(id=>gone.has(id)?i.id:id))];St.patch("kits",k.id,{item_ids:ids2});}});
  items().forEach(x=>{if((x.companions||[]).some(id=>gone.has(id))){St.patch("items",x.id,{companions:[...new Set(x.companions.map(id=>gone.has(id)?i.id:id))].filter(id=>id!==x.id)});}});
  St.log("combined",{item_id:i.id,note:`Bag of ${qty}`});return{ok:true,qty,tag:tagFree?base:i.tag};}

/* Monthly audit, due on the first Friday of each month. Audited = someone saw it in its place this month. */
function firstFriday(y,m){const d=new Date(y,m,1);while(d.getDay()!==5)d.setDate(d.getDate()+1);return iso(d);}
function auditMonth(){const t=parseD(today());return{start:iso(new Date(t.getFullYear(),t.getMonth(),1)),due:firstFriday(t.getFullYear(),t.getMonth())};}
function auditable(){return items().filter(i=>i.status!=="retired"&&i.status!=="lost");}
function auditProgress(){const m=auditMonth();const all=auditable();const done=all.filter(i=>i.audited_at&&String(i.audited_at).slice(0,10)>=m.start);
  return{total:all.length,done:done.length,pct:all.length?Math.round(done.length/all.length*100):100,due:m.due,start:m.start,isDue:today()>=m.due};}
function auditItem(i,result,count,where){if(!i)return;const at=St.nowISO();
  if(result==="missing"){St.patch("items",i.id,{status:"lost",in_case_id:null,audited_at:at,audited_by:me()});St.log("missing",{item_id:i.id,note:"Not found in the audit"});return;}
  const p={audited_at:at,audited_by:me()};if(where!==undefined)p.in_case_id=where;St.patch("items",i.id,p);countBag(i,count,null);
  St.log("audited",{item_id:i.id,case_id:where||i.in_case_id||null});settlePending(i.id,"Seen in the audit");}
function caseAuditList(c){if(!c)return[];return items().filter(i=>i.id!==c.id&&i.status!=="retired"&&(i.in_case_id===c.id||(i.home_case_id===c.id&&!i.in_case_id))).sort(byTag);}
function shelfKey(i){return [i.room,i.shelf].filter(Boolean).join(" · ")||"No shelf set";}
function shelves(){const m=new Map();items().filter(i=>i.status!=="retired"&&!i.in_case_id&&!(i.home_case_id&&item(i.home_case_id))).forEach(i=>{const k=shelfKey(i);m.set(k,(m.get(k)||0)+1);});
  return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0],undefined,{numeric:true}));}
function shelfAuditList(key){return items().filter(i=>i.status!=="retired"&&!i.in_case_id&&!(i.home_case_id&&item(i.home_case_id))&&shelfKey(i)===key).sort(byTag);}
function undoCheckIn(job,l){const i=item(l.item_id);
  if(l.maint_id)St.remove("maintenance",l.maint_id);
  St.patch("job_lines",l.id,{state:l.wrap_at?(l.packed_case_id?"packed":"loose"):"out",back_by:null,back_at:null,maint_id:null});
  if(i)St.patch("items",i.id,{status:"out",in_case_id:l.packed_case_id||null});}
function studioSummary(job){const ls=linesOf(job.id).filter(l=>l.state!=="left");
  const done=ls.filter(l=>l.back_at||(l.state==="missing"&&l.back_by));
  return{ls,done,left:ls.filter(l=>!done.includes(l)),missing:ls.filter(l=>l.state==="missing"),damaged:ls.filter(l=>l.state==="damaged")};}
function closeJob(job){const sm=studioSummary(job);if(sm.left.length)return false;St.patch("jobs",job.id,{status:"closed",closed_at:St.nowISO()});return true;}

/* ---------- maintenance ---------- */
const SERVICE_TYPES=["Service","Cleaning","Sensor clean","Calibration","Inspection","Firmware"];
function finishMaint(r){St.patch("maintenance",r.id,{status:"done",completed_at:today()});
  const it=item(r.item_id);if(!it)return null;const upd={};
  if(SERVICE_TYPES.includes(r.type))upd.last_serviced=r.date||today();
  const others=[...S.maintenance.values()].some(x=>x.id!==r.id&&x.item_id===it.id&&x.status==="open");
  if(it.status==="maintenance"&&!others)upd.status="available";
  if(Object.keys(upd).length)St.patch("items",it.id,upd);return upd.status==="available";}
function serviceDue(){const r=[];items().forEach(i=>{if(!num(i.service_days)||i.status==="lost"||i.status==="retired")return;
  const last=i.last_serviced||i.purchase_date;const due=last?addDays(last,num(i.service_days)):today();const left=diffDays(today(),due);
  if(left<=14)r.push({item:i,due,left});});return r.sort((a,b)=>a.left-b.left);}

window.GC={fin,owners,norm,matches,jobGearIds,copyJobGear,CATS,PREFIX,STATUS,JOB_STATUS,LEAVE_REASONS,SERVICE_TYPES,num,repl,buy,mcost,toDisp,dispCur,rate,needsRate,sum,iso,today,parseD,diffDays,addDays,byTag,items,item,person,personName,
  linesOf,lineFor,caseContents,packedIn,activeJobs,jobHolding,cleanCode,findCode,searchItems,nextTag,nextKitTag,whereIs,clashesFor,issueFor,overlaps,
  addLine,addKit,removeKit,removeLine,pullScan,pullSummary,confirmOut,caseUsable,addCaseAtWrap,caseCheckLines,confirmCase,wrapScan,wrapMark,wrapSummary,finishWrap,studioScan,checkInLine,undoCheckIn,studioSummary,closeJob,
  finishMaint,serviceDue,
  v5,videoInfo,kitVideo,videosOn,qtyOf,planFor,travelCase,rightCase,casePackedLines,caseExpectedLines,dropOffCase,pendingLines,checkJobs,verifyLine,settlePending,putAwayList,putAway,
  countBag,bagSiblings,combineIntoBag,firstFriday,auditMonth,auditProgress,auditItem,caseAuditList,shelfKey,shelves,shelfAuditList};
})();
