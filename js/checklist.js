/* Paper checklist for a job: a plain black-and-white PDF to take on the shoot and file.
   It's the fallback when checking in on a phone isn't possible. Gear is grouped by kit, with each case's contents
   indented under the case, identical items on one line with a quantity, and items left behind struck through.
   rows(job) builds the table (no page needed, so it can be tested); pdf(job) loads the PDF library and saves the file. */
(function(){
"use strict";
const St=window.GCStore, S=St.S, G=window.GC;
const PDF_LIBS=["https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js","https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js"];
const CAT_ORDER=G.CATS.map(c=>c[0]);

/* one row per piece of gear on the sheet; identical items at the same level share a row */
function rows(job){
  const ls=G.linesOf(job.id).map(l=>({l,i:G.item(l.item_id)})).filter(x=>x.i);
  const byItem=new Map(ls.map(x=>[x.i.id,x]));
  const used=new Set();const out=[];
  // what sits under what on the sheet: a case's contents under the case, companions under their item
  const kidsOf=parentId=>ls.filter(x=>!used.has(x.i.id)&&x.l.parent_id===parentId&&(x.l.via==="case"||x.l.via==="companion"));
  const emit=(group,list,depth)=>{
    // merge identical items (same name, same state) into one line
    const merged=[];list.forEach(x=>{if(used.has(x.i.id))return;used.add(x.i.id);
      const left=x.l.state==="left";
      const m=merged.find(r=>!x.i.is_case&&!r.isCase&&r.name===x.i.name&&r.left===left&&r.depth===depth);
      if(m){m.tags.push(x.i.tag);m.qty+=G.qtyOf(x.i);m.ids.push(x.i.id);return;}
      merged.push({group,depth,name:x.i.name,tags:[x.i.tag],qty:G.qtyOf(x.i),bag:G.qtyOf(x.i)>1,isCase:!!x.i.is_case,left,critical:!!x.i.critical,
        note:left?(x.l.reason||"Left behind"):x.l.state==="missing"?"Missing":x.l.state==="damaged"?"Damaged":"",ids:[x.i.id],first:x});});
    merged.forEach(r=>{out.push(r);
      const kids=[].concat(...r.ids.map(id=>kidsOf(id))).sort((a,b)=>G.byTag(a.i,b.i));
      if(r.isCase&&kids.length&&!r.left)r.full=true;
      if(kids.length)emit(group,kids,depth+1);});};
  const top=x=>!(x.l.parent_id&&byItem.has(x.l.parent_id)&&(x.l.via==="case"||x.l.via==="companion"));
  const sortTop=(a,b)=>(b.i.is_case?1:0)-(a.i.is_case?1:0)||CAT_ORDER.indexOf(a.i.category)-CAT_ORDER.indexOf(b.i.category)||String(a.i.name).localeCompare(String(b.i.name))||G.byTag(a.i,b.i);
  // 1. each kit on the job, as its own group
  (job.kit_ids||[]).map(id=>S.kits.get(id)).filter(Boolean).forEach(k=>{
    const mine=ls.filter(x=>x.l.kit_id===k.id&&top(x)).sort(sortTop);if(mine.length)emit(k.name,mine,0);});
  // 2. everything else, grouped by type like the paper sheet
  const rest=ls.filter(x=>!used.has(x.i.id)&&top(x));
  CAT_ORDER.forEach(cat=>{const g=rest.filter(x=>!used.has(x.i.id)&&x.i.category===cat).sort(sortTop);if(g.length)emit(cat==="Case"?"Cases":cat,g,0);});
  const odd=ls.filter(x=>!used.has(x.i.id)).sort(sortTop);if(odd.length)emit("Other",odd,0);
  return out;}

function info(job){const lines=G.linesOf(job.id);const outLine=lines.find(l=>l.out_at);
  const who=outLine&&outLine.out_by?G.personName(outLine.out_by):"";
  const d=s=>{if(!s)return"";const x=G.parseD(String(s).slice(0,10));return x?x.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}):"";};
  return{name:job.name||"",dates:job.starts_on&&job.due_on&&job.due_on!==job.starts_on?`${d(job.starts_on)} to ${d(job.due_on)}`:d(job.starts_on||job.due_on),
    due:d(job.due_on),responsible:G.personName(job.responsible_id)||"",outBy:who,outAt:job.out_at?new Date(job.out_at).toLocaleString("en-GB",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):"",
    notes:job.notes||"",studio:S.settings.studio||"Kehelmala Productions",ref:String(job.id).slice(0,8).toUpperCase(),
    items:lines.filter(l=>l.state!=="left").length};}
function fileName(job){const safe=String(job.name||"Job").replace(/[\\/:*?"<>|]+/g," ").replace(/\s+/g," ").trim().slice(0,60);
  return `Checklist - ${safe} - ${job.starts_on||G.today()}.pdf`;}

/* ---------- the PDF ---------- */
let libs=null;
function loadScript(src){return new Promise((res,rej)=>{if([...document.scripts].some(s=>s.src===src))return res();const s=document.createElement("script");s.src=src;s.onload=()=>res();s.onerror=()=>rej(new Error("Couldn't load the PDF maker. Connect once while online so the app can keep it for offline use."));document.head.appendChild(s);});}
function ensureLibs(){if(window.jspdf&&window.jspdf.jsPDF&&window.jspdf.jsPDF.API.autoTable)return Promise.resolve();
  libs=libs||PDF_LIBS.reduce((p,src)=>p.then(()=>loadScript(src)),Promise.resolve());return libs;}
async function pdf(job){
  await ensureLibs();
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:"mm",format:"a4"});
  const I=info(job),R=rows(job);const W=210,M=14;
  doc.setFont("helvetica","bold");doc.setFontSize(15);doc.text("EQUIPMENT CHECKLIST",W/2,18,{align:"center"});
  doc.setFont("helvetica","normal");doc.setFontSize(8.5);doc.text(`${I.studio} · Gear Cage · Job ${I.ref}`,W/2,23,{align:"center"});
  // header block, like the paper sheet
  doc.autoTable({startY:27,theme:"grid",margin:{left:M,right:M},styles:{font:"helvetica",fontSize:9,textColor:0,lineColor:0,lineWidth:.2,cellPadding:1.6},
    columnStyles:{0:{fontStyle:"bold",cellWidth:34},2:{fontStyle:"bold",cellWidth:34}},
    body:[["SHOOT NAME",{content:I.name,colSpan:3}],["DATES",I.dates,"DUE BACK",I.due],["RESPONSIBLE",I.responsible,"CHECKED OUT BY",I.outBy],["CHECKED OUT",I.outAt,"ITEMS",String(I.items)],
      ["LOCATION / NOTES",{content:I.notes||" ",colSpan:3}]]});
  const body=[];let prevGroup=null;
  R.forEach((r,ix)=>{const span=R.slice(ix).findIndex(x=>x.group!==r.group);const n=span<0?R.length-ix:span;
    const qty=r.full?"Full kit":r.bag?`Bag of ${r.qty}`:String(r.qty);
    const name=(r.isCase?r.name+" (case)":r.name);
    const row=[];if(r.group!==prevGroup){row.push({content:r.group,rowSpan:n,styles:{valign:"middle",halign:"center",fontStyle:"bold"}});prevGroup=r.group;}
    row.push({content:name,_depth:r.depth,_left:r.left,styles:{cellPadding:{top:1.4,bottom:1.4,right:1.5,left:1.5+r.depth*5},fontStyle:r.depth===0&&(r.isCase||r.full)?"bold":"normal"}},
      {content:r.tags.join(", "),styles:{fontSize:7}},{content:qty,styles:{halign:"center"}},"","",{content:[r.note,r.critical&&!r.left?"Critical":""].filter(Boolean).join(" · "),styles:{fontSize:7.5}});
    body.push(row);});
  for(let k=0;k<6;k++)body.push([" "," ","","","","",""]);
  const boxCols=[4,5];
  doc.autoTable({startY:doc.lastAutoTable.finalY+5,theme:"grid",margin:{left:M,right:M,top:16},showHead:"everyPage",
    styles:{font:"helvetica",fontSize:9,textColor:0,lineColor:0,lineWidth:.2,cellPadding:1.4,valign:"middle",overflow:"linebreak"},
    headStyles:{fillColor:255,textColor:0,fontStyle:"bold",halign:"center",valign:"middle",fontSize:8,lineWidth:.2,lineColor:0},
    columnStyles:{0:{cellWidth:27},1:{cellWidth:58},2:{cellWidth:26},3:{cellWidth:15,halign:"center"},4:{cellWidth:16},5:{cellWidth:16},6:{cellWidth:"auto"}},
    head:[["TYPE","EQUIPMENT","TAG","QTY","PRE\nCHECK","POST\nCHECK","NOTES"]],body,
    didDrawCell:d=>{if(d.section!=="body")return;const raw=d.cell.raw;
      if(boxCols.includes(d.column.index)){const s=3.4;doc.setLineWidth(.25);doc.rect(d.cell.x+(d.cell.width-s)/2,d.cell.y+(d.cell.height-s)/2,s,s);}
      if(raw&&raw._left){const tw=Math.min(doc.getTextWidth(String(raw.content)),d.cell.width-3);const x=d.cell.x+d.cell.padding("left");const y=d.cell.y+d.cell.height/2;doc.setLineWidth(.25);doc.line(x,y,x+tw,y);}}});
  // signatures
  let y=doc.lastAutoTable.finalY+9;if(y>268){doc.addPage();y=24;}
  doc.setFontSize(9);doc.setFont("helvetica","bold");
  [["Checked out by",M],["Returned by",M+64],["Checked by",M+128]].forEach(([t,x])=>{doc.text(t,x,y);doc.setLineWidth(.2);doc.line(x,y+10,x+54,y+10);doc.setFont("helvetica","normal");doc.text("Name, signature, date",x,y+14);doc.setFont("helvetica","bold");});
  // page footer
  const pages=doc.getNumberOfPages();for(let p=1;p<=pages;p++){doc.setPage(p);doc.setFont("helvetica","normal");doc.setFontSize(7.5);
    doc.text(`${I.name}  ·  Printed ${new Date().toLocaleString("en-GB",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})}`,M,290);
    doc.text(`Page ${p} of ${pages}`,W-M,290,{align:"right"});}
  doc.save(fileName(job));
  return{ok:true,file:fileName(job),rows:R.length};}

window.GCChecklist={rows,info,fileName,pdf,PDF_LIBS};
})();
