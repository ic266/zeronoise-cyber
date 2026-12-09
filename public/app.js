const by=id=>document.getElementById(id);let snapshot;
const make=(tag,value,parent)=>{const el=document.createElement(tag);el.textContent=value;parent.append(el);return el;};
const link=(url,label,parent)=>{try{const u=new URL(url);if(u.protocol!=="https:"||u.username||u.password)return;const a=make("a",label,parent);a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";}catch{}};
function render(){const q=by("search").value.toLowerCase(),f=by("filter").value;const out=by("items");out.replaceChildren();
 for(const x of snapshot.items.filter(x=>(!f||x.status===f)&&[x.title,x.topic,x.source,x.excerpt].join(" ").toLowerCase().includes(q))){
 const card=make("article","",out);const h=make("h3","",card);link(x.url,x.title,h);make("small",[x.source,new Date(x.published).toLocaleString(),x.topic,x.status,x.retained?"Previous snapshot":"Current collection","Confidence: "+x.confidence,"Paywall: "+x.paywall].join(" • "),card);
 const d=make("details","",card);make("summary","Source excerpt / deep dive",d);make("p",x.excerpt||"No excerpt supplied.",d);link(x.url,"Original reporting",d);
 }if(!out.children.length)make("p","No matching reports.",out);}
async function load(){try{const res=await fetch("/api/intel");const data=await res.json();if(!res.ok)throw Error(data.error);snapshot=data;by("status").textContent=(data.stale?"STALE • ":"")+"Updated "+new Date(data.updatedAt).toLocaleString()+(data.failed.length?" • Unavailable feeds: "+data.failed.join(", "):"");
 const s=by("synthesis");if(data.synthesis?.global||data.synthesis?.topics?.length){make("h2","So what? — AI-assisted",s);for(const x of [data.synthesis.global,...data.synthesis.topics].filter(Boolean)){const c=make("div","",s);c.className="brief";if(x.topic)make("h3",x.topic,c);make("p",x.summary,c);for(const u of x.evidence)link(u,new URL(u).hostname+" • ",c);}}else make("p","AI synthesis unavailable; source reporting remains accessible.",s);
 for(const x of data.correlations){const c=make("article","",by("correlations"));make("h3",x.identifier,c);make("p",x.strength,c);for(const e of x.evidence){link(e.url,e.source+": "+e.title,c);make("br","",c);}}
 if(!data.correlations.length)make("p","No cross-source CVE matches in this snapshot.",by("correlations"));render();
 }catch(e){by("status").textContent=e.message;}}
by("search").addEventListener("input",()=>snapshot&&render());by("filter").addEventListener("change",()=>snapshot&&render());load();
