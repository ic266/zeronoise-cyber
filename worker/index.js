import {collect} from "./feeds.js";
import {correlate,dedupe} from "./intelligence.js";
import {synthesize} from "./gemini.js";
const headers={"content-type":"application/json; charset=utf-8","x-content-type-options":"nosniff","cache-control":"no-store","x-frame-options":"DENY","content-security-policy":"default-src 'none'; frame-ancestors 'none'","referrer-policy":"no-referrer"};
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,...extra}});
export function validSnapshot(x){return !!x&&Number.isFinite(Date.parse(x.updatedAt))&&Array.isArray(x.items)&&Array.isArray(x.failed)&&Array.isArray(x.correlations);}
export async function refresh(env,{collectFn=collect,synthesizeFn=synthesize,now=Date.now()}={}){
 if(!env.NEWS_KV)throw Error("NEWS_KV missing");
 const {items,failed}=await collectFn();
 if(!items.length)throw Error("No feed results; preserving cache");
 const previous=await env.NEWS_KV.get("snapshot","json");
 const retained=validSnapshot(previous)?previous.items.filter(x=>failed.includes(x.source)&&Date.parse(x.published)>=now-7*86400000).map(x=>({...x,retained:true})):[];
 const combined=dedupe([...items,...retained]).sort((a,b)=>b.published.localeCompare(a.published)).slice(0,60);
 let synthesis=null;try{synthesis=await synthesizeFn(items,env);}catch(e){console.error("Synthesis failed",e.message);}
 const snapshot={updatedAt:new Date(now).toISOString(),items:combined,failed,correlations:correlate(items),synthesis};
 await env.NEWS_KV.put("snapshot",JSON.stringify(snapshot));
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
  try{
   const snapshot=await refresh(env);
   console.log(JSON.stringify({event:"refresh_success",trigger,updatedAt:snapshot.updatedAt,items:snapshot.items.length,failed:snapshot.failed,gemini:snapshot.synthesis?"ready":env.GEMINI_API_KEY?"unavailable":"not_configured"}));
   return snapshot;
  }catch(e){
   console.error(JSON.stringify({event:"refresh_failed",trigger,reason:e.message==="NEWS_KV missing"?"storage_missing":e.message==="No feed results; preserving cache"?"no_feed_results":"refresh_error"}));
   throw e;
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
   const snapshot=await runRefresh(env,"manual");
   return json({status:snapshot.failed.length||!snapshot.synthesis?"degraded":"ready",updatedAt:snapshot.updatedAt,items:snapshot.items.length,failed:snapshot.failed,gemini:snapshot.synthesis?"ready":env.GEMINI_API_KEY?"unavailable":"not_configured"});
  }catch{return json({error:"Refresh failed; previous snapshot preserved"},503);}
 }
 if(request.method!=="GET")return json({error:"Method not allowed"},405,{allow:"GET"});
 if(path!=="/api/health"&&path!=="/api/intel")return json({error:"Not found"},404);
 if(!env.NEWS_KV)return json({error:"Intelligence storage not configured"},503);
 try{
 const snapshot=await env.NEWS_KV.get("snapshot","json");
 if(!validSnapshot(snapshot))return json({error:"Awaiting first valid scheduled refresh"},503);
 const stale=Date.now()-Date.parse(snapshot.updatedAt)>3*3600000;
 if(path==="/api/health")return json({status:stale?"stale":snapshot.failed.length?"degraded":"ready",updatedAt:snapshot.updatedAt,failed:snapshot.failed},stale?503:200);
 return json({...snapshot,stale});
 }catch{return json({error:"Intelligence temporarily unavailable"},503);}
 },
 async scheduled(controller,env,ctx){ctx.waitUntil(runRefresh(env,"scheduled"));}
};
