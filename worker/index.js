import {withFacets} from "../frontend/facets.js";
import {collect,feedSources} from "./feeds.js";
import {correlate,dedupe} from "./intelligence.js";
import {synthesize,synthesizeWithWorkersAI} from "./gemini.js";
import {enrich} from "./enrichment.js";
import {archiveSnapshot,archiveDates,backfillArchives,dayKey} from "./archive.js";
import {sourceDigest} from "./brief.js";
import {classifyWithAI} from "./classification.js";
const headers={"content-type":"application/json; charset=utf-8","x-content-type-options":"nosniff","cache-control":"no-store","x-frame-options":"DENY","content-security-policy":"default-src 'none'; frame-ancestors 'none'","referrer-policy":"no-referrer"};
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,...extra}});
export function validSnapshot(x){return !!x&&Number.isFinite(Date.parse(x.updatedAt))&&Array.isArray(x.items)&&Array.isArray(x.failed)&&Array.isArray(x.correlations);}
function currentSynthesis(synthesis,items,updatedAt){
 const evidence=synthesis?.global?.evidence;
 if(synthesis?.generatedAt!==updatedAt||
    !(synthesis.openSourcesOnly||["workers_ai","gemini","source_digest"].includes(synthesis.provider))||
    !Array.isArray(evidence)||!evidence.length)return sourceDigest(items,updatedAt);
 const urls=new Set(items.map(item=>item.url));
 return evidence.every(url=>urls.has(url))?synthesis:sourceDigest(items,updatedAt);
}
export async function refresh(env,{collectFn=collect,synthesizeFn=synthesize,now=Date.now(),diagnostics={}}={}){
 diagnostics.stage="storage_check";
 if(!env.NEWS_KV)throw Error("NEWS_KV missing");
 diagnostics.stage="collection";
 const {items,failed,sources=[]}=await collectFn();
 diagnostics.sources=sources;
 diagnostics.collected=items.length;
 if(!items.length)throw Error("No feed results; preserving cache");
 diagnostics.stage="kv_read";
 const previous=await env.NEWS_KV.get("snapshot","json");
 diagnostics.stage="processing";
 const retained=validSnapshot(previous)?previous.items.filter(x=>failed.includes(x.source)&&Date.parse(x.published)>=now-7*86400000).map(x=>({...x,retained:true})):[];
 const previousByUrl=new Map((validSnapshot(previous)?previous.items:[]).map(item=>[item.url,item]));
 const classified=dedupe([...items,...retained]).filter(x=>feedSources.has(x.source))
  .sort((a,b)=>b.published.localeCompare(a.published)).slice(0,150).map(item=>withFacets(enrich(item),previousByUrl.get(item.url)));
 if(!classified.length)throw Error("No feed results; preserving cache");
 diagnostics.stage="classification";
 const combined=await classifyWithAI(classified,env.AI);
 diagnostics.stage="synthesis";
 const geminiKey=env.GEMINI_API_KEY||env.Gemini_API_key;
 const synthesisEnv=geminiKey===env.GEMINI_API_KEY?env:{...env,GEMINI_API_KEY:geminiKey};
 let synthesis=null;
 let provider="workers_ai";
 diagnostics.gemini=geminiKey?"not_used":"not_configured";
 if(env.AI){
  try{synthesis=await synthesizeWithWorkersAI(combined,env.AI);}catch{console.warn("Workers AI synthesis failed");}
 }
 if(!synthesis&&geminiKey){
  provider="gemini";
  try{synthesis=await synthesizeFn(combined,synthesisEnv);}catch{console.warn("Gemini synthesis failed");}
  diagnostics.gemini=synthesis?"ready":"unavailable";
 }
 const updatedAt=new Date(now).toISOString();
 synthesis=currentSynthesis(synthesis&&{...synthesis,generatedAt:updatedAt,provider},combined,updatedAt);
 diagnostics.synthesisProvider=synthesis.provider;
 diagnostics.stage="processing";
 const correlations=correlate(combined);
 const snapshot={updatedAt,items:combined,failed,sources:sources.map(({source,count,reason})=>({source,count,reason})),correlations,synthesis};
 diagnostics.stage="kv_write";
 await env.NEWS_KV.put("snapshot",JSON.stringify(snapshot));
 try{await archiveSnapshot(env.NEWS_KV,snapshot,now);}catch{console.warn("Archive write unavailable");}
 try{diagnostics.backfill=await backfillArchives(env.NEWS_KV,now);}catch{console.warn("Archive backfill unavailable");}
 diagnostics.stage="complete";
 return snapshot;
}
// A separate high-entropy Worker secret is required even behind Cloudflare Access.
async function authorized(request,env){
 const secret=env.ADMIN_REFRESH_TOKEN;
 const supplied=request.headers.get("authorization")||"";
 if(typeof secret!=="string"||secret.length<32||supplied.length>1024)return false;
 const enc=new TextEncoder();
 const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(supplied)),crypto.subtle.digest("SHA-256",enc.encode("Bearer "+secret))]);
 const x=new Uint8Array(a),y=new Uint8Array(b);let diff=0;
 for(let i=0;i<x.length;i++)diff|=x[i]^y[i];
 return diff===0;
}
let activeRefresh;
async function runRefresh(env,trigger){
 if(activeRefresh)return activeRefresh;
 activeRefresh=(async()=>{
  const start=Date.now(),diagnostics={};
  try{
   const snapshot=await refresh(env,{diagnostics});
   console.log(JSON.stringify({event:"refresh_success",trigger,updatedAt:snapshot.updatedAt,items:snapshot.items.length,failed:snapshot.failed,gemini:diagnostics.gemini}));
   diagnostics.elapsedMs=Date.now()-start;
   console.log(JSON.stringify({event:"refresh_diagnostics",trigger,...diagnostics}));
   return {snapshot,diagnostics};
  }catch(e){
   diagnostics.elapsedMs=Date.now()-start;
   diagnostics.reason=e.message==="NEWS_KV missing"?"storage_missing":e.message==="No feed results; preserving cache"?"no_feed_results":diagnostics.stage+"_error";
   console.error(JSON.stringify({event:"refresh_failed",trigger,...diagnostics}));
   const failure=new Error("Refresh failed");failure.diagnostics=diagnostics;throw failure;
  }
 })();
 try{return await activeRefresh;}finally{activeRefresh=undefined;}
}
export default {
 async fetch(request,env){
 const path=new URL(request.url).pathname;
 if(!path.startsWith("/api/"))return env.ASSETS.fetch(request);
 if(path==="/api/admin/refresh"){
  if(request.method!=="POST")return json({error:"Method not allowed"},405,{allow:"POST"});
  if(!await authorized(request,env))return json({error:"Unauthorized"},401,{"www-authenticate":"Bearer"});
  if(!env.NEWS_KV)return json({error:"Intelligence storage not configured"},503);
  try{
   const {snapshot,diagnostics}=await runRefresh(env,"manual");
   return json({status:snapshot.failed.length||snapshot.synthesis.provider==="source_digest"?"degraded":"ready",updatedAt:snapshot.updatedAt,items:snapshot.items.length,failed:snapshot.failed,gemini:diagnostics.gemini,diagnostics});
  }catch(e){return json({error:"Refresh failed; previous snapshot preserved",diagnostics:e.diagnostics??{reason:"refresh_error"}},503);}
 }
 if(request.method!=="GET")return json({error:"Method not allowed"},405,{allow:"GET"});
 if(path!=="/api/health"&&path!=="/api/intel"&&path!=="/api/archive")return json({error:"Not found"},404);
 if(!env.NEWS_KV)return json({error:"Intelligence storage not configured"},503);
 try{
 const params=new URL(request.url).searchParams;
 if(path==="/api/archive"){const day=params.get("day");if(!day)return json({days:archiveDates()});const key=dayKey(day);if(!key||!archiveDates().includes(day))return json({error:"Invalid archive date"},400);const record=await env.NEWS_KV.get(key,"json");return record?json({...record,items:(record.items??[]).filter(item=>feedSources.has(item.source)).map(item=>withFacets(item))}):json({day,items:[]});}
 const snapshot=await env.NEWS_KV.get("snapshot","json");
 if(!validSnapshot(snapshot))return json({error:"Awaiting first valid scheduled refresh"},503);
 const stale=Date.now()-Date.parse(snapshot.updatedAt)>3*3600000;
 const failed=snapshot.failed.filter(source=>feedSources.has(source));
 if(path==="/api/health")return json({status:stale?"stale":failed.length?"degraded":"ready",updatedAt:snapshot.updatedAt,failed},stale?503:200);
 // Older snapshots may still contain private cached briefs.
 const {briefs,...publicSnapshot}=snapshot;
 const items=snapshot.items.filter(item=>feedSources.has(item.source)).map(item=>withFacets(item));
 return json({...publicSnapshot,items,failed,sources:snapshot.sources?.filter(entry=>feedSources.has(entry.source)),
  correlations:correlate(items),synthesis:currentSynthesis(snapshot.synthesis,items,snapshot.updatedAt),stale});
 }catch{return json({error:"Intelligence temporarily unavailable"},503);}
 },
 async scheduled(controller,env,ctx){ctx.waitUntil(runRefresh(env,"scheduled"));}
};
