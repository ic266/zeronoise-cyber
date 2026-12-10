import {initGlobe} from "./globe.js";
import {reportEvidence} from "./report-evidence.js";
import {excerptText} from "./excerpts.js";
import {decodeHTMLStrict as articleTitle} from "entities/decode";
import {reportTopics,topic as classifyTopic} from "./topics.js";
const by=id=>document.getElementById(id), make=(tag,value,parent,cls)=>{const el=document.createElement(tag);el.textContent=value;if(cls)el.className=cls;parent.append(el);return el;};
const link=(url,label,parent)=>{try{const u=new URL(url);if(u.protocol!=="https:"||u.username||u.password)return;const a=make("a",label,parent);a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";}catch{}};
const topics=["All",...reportTopics];
let snapshot,evidenceByUrl,selected="All";
const category=x=>topics.includes(x.topic)&&x.topic!=="All"&&x.topic!=="Other"?x.topic:classifyTopic(x.title+" "+excerptText(x.excerpt));
function buttons(id,values,current,select){const root=by(id);for(const v of values){const b=make("button",id==="topics"?v.toUpperCase():v,root);b.type="button";b.setAttribute("aria-pressed",String(v===current));b.onclick=()=>{select(v);for(const el of root.children)el.setAttribute("aria-pressed",String(el===b));render();};}}
buttons("topics",topics,selected,v=>{
 const feed=by("intelligence-feed"),correlations=by("correlations-panel");
 if(v==="Vulnerabilities"&&feed.previousElementSibling!==correlations)feed.before(correlations);
 if(v!=="Vulnerabilities"&&feed.nextElementSibling!==correlations)feed.after(correlations);
 if(v!==selected)by("items").scrollTop=0;
 selected=v;
});
function filtered(){const q=by("search").value.trim().toLowerCase();return snapshot.items.filter(x=>(selected==="All"||category(x)===selected)&&(!by("source").value||x.source===by("source").value)&&(!by("report-evidence").value||evidenceByUrl.get(x.url).label===by("report-evidence").value)&&(!by("filter").value||x.status===by("filter").value)&&[articleTitle(x.title),x.source,excerptText(x.excerpt),category(x)].join(" ").toLowerCase().includes(q)).sort((a,b)=>Date.parse(b.published)-Date.parse(a.published));}
function renderSynthesis(){
 const root=by("synthesis");
 root.replaceChildren();
 root.hidden=selected!=="All"||Boolean(by("archive-day").value);
 if(root.hidden)return;
 make("div","SO WHAT? // GLOBAL THREAT SYNTHESIS",root,"synthesis-head");
 const body=make("div","",root,"synthesis-body");
 const brief=snapshot.synthesis;
 if(!brief?.global){
  make("p","No reports are available for the threat brief.",body);
  return;
 }
 const digest=brief.provider==="source_digest";
 const {developments,implications,watch,evidence}=brief.global;
 const articles=new Map(snapshot.items.map(item=>[item.url,item]));
 const entries=developments??[...new Set(evidence)].slice(0,3).map(url=>({url}));
 make("strong","Key developments.",body);
 const list=make("ul","",body,"synthesis-developments");
 for(const {url,text} of entries){
  const article=articles.get(url);
  if(!article)continue;
  const bullet=make("li","",list);
  link(url,article.source,bullet);
  bullet.append(": "+(text??articleTitle(article.title)));
 }
 for(const [label,value] of [["Defender priorities",implications],["What to watch",watch]]){
  if(!value)continue;
  const paragraph=make("p","",body);
  make("strong",label+". ",paragraph);
  paragraph.append(value);
 }
 make("small",digest?"Source digest · AI brief unavailable":"AI-assisted · Based on the current snapshot",body,"date");
}

function render(){
 if(!snapshot)return;
 renderSynthesis();
 const rows=filtered();
 const out=by("items");
 out.replaceChildren();
 by("count").textContent=rows.length+" reports · Newest first";
 for(const x of rows){
  const card=make("article","",out,"story");
  const meta=make("div","",card,"meta");
  make("span","Topic: "+category(x),meta);
  make("h3",articleTitle(x.title),card);
  make("div","Source excerpt: "+(excerptText(x.excerpt)||"No excerpt supplied."),card,"excerpt");
  const evidence=evidenceByUrl.get(x.url);
  const basis=make("div","",card,"report-evidence");
  make("strong",evidence.label,basis);
  basis.append(" · "+evidence.detail);
  make("div",new Date(x.published).toLocaleString()+(x.retained?" · Previous snapshot":""),card,"date");
  const actions=make("div","",card,"actions");
  make("span",x.source,actions,"source");
  link(x.url,"Source ↗",actions);
 }
 if(!rows.length)make("p","No matching reports. Adjust your filters.",out);
 const correlations=by("correlations");
 correlations.replaceChildren();
 const urls=new Set(rows.map(x=>x.url));
 for(const match of snapshot.correlations||[]){
  if(!match.evidence.some(link=>urls.has(link.url)))continue;
  const article=make("article","",correlations);
  make("h3",match.identifier,article);
  make("p",match.strength,article);
  for(const source of match.evidence){
   link(source.url,source.source+": "+articleTitle(source.title),article);
   make("br","",article);
  }
 }
 if(!correlations.children.length)make("p","No cross-source identifier matches for the displayed reports.",correlations);
}
function options(id,values){const el=by(id),old=el.value;while(el.options.length>1)el.remove(1);for(const v of [...new Set(values)].sort()){const o=make("option",v,el);o.value=v;}el.value=[...el.options].some(o=>o.value===old)?old:"";}
function setSnapshot(data){snapshot=data;evidenceByUrl=reportEvidence(data.items);options("source",data.items.map(x=>x.source));options("report-evidence",[...evidenceByUrl.values()].map(x=>x.label));}
async function load(){try{const res=await fetch("/api/intel");const data=await res.json();if(!res.ok)throw Error(data.error||"Intelligence unavailable");if(by("archive-day").value)return;setSnapshot(data);by("status").textContent=(data.stale?"STALE · ":"")+"Synced "+new Date(data.updatedAt).toISOString().slice(0,16).replace("T"," ")+" UTC"+(data.failed.length?" · Unavailable feeds: "+data.failed.join(", "):"");render();}catch(e){by("status").textContent=e.message+(snapshot?" · Showing previous results":"");}}
for(const id of ["source","report-evidence","filter"])by(id).addEventListener("change",render);by("search").addEventListener("input",render);by("reset").onclick=()=>{for(const id of ["search","source","report-evidence","filter"])by(id).value="";by("topics").firstElementChild.click();};load();setInterval(()=>{if(!by("archive-day").value)load();},120000);
initArchive();
initGlobe(by("signal-globe"));

async function initArchive(){const el=by("archive-day");try{const r=await fetch("/api/archive");if(!r.ok)return;const d=await r.json();for(const day of d.days||[]){const o=make("option",day+" UTC",el);o.value=day;}}catch{}el.onchange=async()=>{const day=el.value;if(!day){load();return;}try{const r=await fetch("/api/archive?"+new URLSearchParams({day}));const d=await r.json();if(el.value!==day)return;if(!r.ok)throw Error(d.error);setSnapshot({items:d.items||[],correlations:[],synthesis:null});by("status").textContent="Archive · "+day+" UTC · "+snapshot.items.length+" reports";render();}catch{by("status").textContent="Archive unavailable";}};}
