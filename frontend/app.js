import {withFacets,matchesFacets,countries} from "./facets.js";
import {initFilters,dateBounds} from "./filters.js";
import {feeds} from "../worker/sources.js";
import {correlate} from "../worker/intelligence.js";
import {initGlobe} from "./globe.js";
import {reportEvidence} from "./report-evidence.js";
import {excerptText} from "./excerpts.js";
import {decodeHTMLStrict as articleTitle} from "entities/decode";
import {reportTopics} from "./topics.js";
const by=id=>document.getElementById(id), make=(tag,value,parent,cls)=>{const el=document.createElement(tag);el.textContent=value;if(cls)el.className=cls;parent.append(el);return el;};
const link=(url,label,parent)=>{try{const u=new URL(url);if(u.protocol!=="https:"||u.username||u.password)return;const a=make("a",label,parent);a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";}catch{}};
const topics=["All",...reportTopics];
let snapshot,evidenceByUrl,selected="All";
const countryNames = new Map(countries);
const metadataCache = new WeakMap();
const metadataFor = article => {
  if (!metadataCache.has(article)) metadataCache.set(article,withFacets(article));
  return metadataCache.get(article);
};
const configuredSources = feeds.map(([name]) => name);
const sidebar = initFilters(render,loadRange);
sidebar.setSources(configuredSources);
const category = article => metadataFor(article).topic;
const facetsFor = article => metadataFor(article).facets;
function buttons(id,values,current,select){const root=by(id);for(const v of values){const b=make("button",id==="topics"?v.toUpperCase():v,root);b.type="button";b.setAttribute("aria-pressed",String(v===current));b.onclick=()=>{select(v);for(const el of root.children)el.setAttribute("aria-pressed",String(el===b));render();};}}
buttons("topics",topics,selected,v=>{
 if(v!==selected)by("items").scrollTop=0;
 selected=v;
});
function filtered() {
  const query = by("search").value.trim().toLowerCase();
  const [start,end] = activeBounds();
  const active = sidebar.values;
  return snapshot.items.filter(article => {
    const timestamp = Date.parse(article.published);
    return timestamp >= start && timestamp < end &&
      (selected === "All" || metadataFor(article).classification.sections.includes(selected)) &&
      (!active.sources.size || active.sources.has(article.source)) &&
      (!by("report-evidence").value || evidenceByUrl.get(article.url).label === by("report-evidence").value) &&
      (!by("filter").value || article.status === by("filter").value) &&
      matchesFacets(facetsFor(article),active) &&
      [articleTitle(article.title),article.source,excerptText(article.excerpt),...metadataFor(article).classification.sections].join(" ").toLowerCase().includes(query);
  }).sort((a,b) => Date.parse(b.published) - Date.parse(a.published));
}

function positionCorrelations() {
  const feed = by("intelligence-feed");
  const correlations = by("correlations-panel");
  const topics = sidebar.values.topics;
  const vulnerabilityView = selected === "Vulnerabilities" ||
    (selected === "All" && topics.size === 1 && topics.has("Vulnerabilities"));
  if (vulnerabilityView && feed.previousElementSibling !== correlations) feed.before(correlations);
  if (!vulnerabilityView && feed.nextElementSibling !== correlations) feed.after(correlations);
}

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
 const articles=new Map((live?.items??snapshot.items).map(item=>[item.url,item]));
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
 sidebar.updateCounts();
 positionCorrelations();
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
  for(const {code,role,certainty} of facetsFor(x).countries) {
   make("span",countryNames.get(code)+" · "+role+(certainty==="uncertain"&&role!=="Suspected origin"?" (uncertain)":""),meta,"chip");
  }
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
function options(id,values,sorted=true){const el=by(id),old=el.value;while(el.options.length>1)el.remove(1);for(const v of (sorted?[...new Set(values)].sort():[...new Set(values)])){const o=make("option",v,el);o.value=v;}el.value=[...el.options].some(o=>o.value===old)?old:"";}
function setSnapshot(data) {
  snapshot = data;
  evidenceByUrl = reportEvidence(data.items);
  sidebar.setSources([...configuredSources,...data.items.map(item => item.source)]);
  options("report-evidence",[...evidenceByUrl.values()].map(entry => entry.label));
}

let live;
let archiveDays;
let archiveIndexDay;
let rangeRevision = 0;
const archiveCache = new Map();
const liveView = () => !by("archive-day").value;
const activeBounds = () => dateBounds(by("time-frame").value,by("date-start").value,by("date-end").value);

async function getJson(url) {
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Intelligence unavailable");
  return data;
}

async function load() {
  try {
    live = await getJson("/api/intel");
    if (!liveView()) return;
    by("status").textContent = (live.stale ? "STALE · " : "") +
      "Synced " + new Date(live.updatedAt).toISOString().slice(0,16).replace("T"," ") + " UTC" +
      (live.failed.length ? " · Unavailable feeds: " + live.failed.join(", ") : "");
    await loadRange();
  } catch (error) {
    if (liveView()) by("status").textContent = error.message + (snapshot ? " · Showing previous results" : "");
  }
}

async function getArchiveDays() {
  const {days} = await getJson("/api/archive");
  archiveDays = days || [];
  archiveIndexDay = new Date().toISOString().slice(0,10);
  options("archive-day",archiveDays.slice().sort().reverse(),false);
  return archiveDays;
}

function getArchive(day) {
  const today = new Date().toISOString().slice(0,10);
  if (!archiveCache.has(day)) {
    const request = getJson("/api/archive?" + new URLSearchParams({day})).then(record => {
      const items = (record.items || []).map(article => withFacets(article));
      if (day === today) archiveCache.delete(day);
      return items;
    }).catch(error => {
      archiveCache.delete(day);
      throw error;
    });
    archiveCache.set(day,request);
  }
  return archiveCache.get(day);
}

async function loadRange() {
  const revision = ++rangeRevision;
  const status = by("range-status");
  status.textContent = "";
  if (!liveView() || !live) return;
  const frame = by("time-frame").value;
  if (!frame || !snapshot?.range) setSnapshot(live);
  render();
  if (!frame) return;
  const [start,end] = activeBounds();
  if (start >= end) {
    status.textContent = "Choose an end date on or after the start date.";
    return;
  }
  status.textContent = "Loading available archive coverage…";
  let days;
  try {
    days = archiveIndexDay === new Date().toISOString().slice(0,10) ? archiveDays : await getArchiveDays();
  } catch {
    if (revision === rangeRevision) status.textContent = "Archive unavailable. Showing live reports in this range.";
    return;
  }
  // Archive days identify collection snapshots, so later snapshots may contain earlier articles.
  const targetDays = days.filter(day => Date.parse(day + "T00:00:00Z") + 86400000 > start);
  const reports = new Map(live.items.map(article => [article.url,article]));
  let failures = 0;
  for (let i = 0; i < targetDays.length; i += 4) {
    if (revision !== rangeRevision) return;
    const results = await Promise.allSettled(targetDays.slice(i,i+4).map(getArchive));
    for (const result of results) {
      if (result.status === "rejected") failures++;
      else for (const article of result.value) if (!reports.has(article.url)) reports.set(article.url,article);
    }
  }
  if (revision !== rangeRevision) return;
  const items = [...reports.values()].filter(article => {
    const stamp = Date.parse(article.published);
    return stamp >= start && stamp < end;
  });
  setSnapshot({...live,range:true,items,correlations:correlate(items)});
  status.textContent = failures ? "Some archive days could not be loaded." : "Coverage includes available live and archived reports.";
  render();
}

for (const id of ["report-evidence","filter"]) by(id).addEventListener("change",render);
by("search").addEventListener("input",render);
by("reset").onclick = () => {
  for (const id of ["search","report-evidence","filter"]) by(id).value = "";
  sidebar.clear();
  by("topics").firstElementChild.click();
  loadRange();
};
by("archive-day").onchange = async () => {
  const day = by("archive-day").value;
  if (!day) {load();return;}
  const revision = ++rangeRevision;
  by("range-status").textContent = "";
  try {
    const items = await getArchive(day);
    if (revision !== rangeRevision) return;
    setSnapshot({items,correlations:correlate(items),synthesis:null});
    by("status").textContent = "Archive · " + day + " UTC · " + items.length + " reports";
    render();
  } catch {
    if (revision === rangeRevision) by("status").textContent = "Archive unavailable";
  }
};
initGlobe(by("signal-globe"));
getArchiveDays().catch(() => {});
load();
setInterval(() => {
  if (liveView()) load();
},120000);
