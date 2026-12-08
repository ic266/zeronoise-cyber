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
export default {
 async fetch(request,env){
 const path=new URL(request.url).pathname;
 if(!path.startsWith("/api/"))return env.ASSETS.fetch(request);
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
 async scheduled(controller,env,ctx){ctx.waitUntil(refresh(env));}
};
