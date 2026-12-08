import {collect} from "./feeds.js";
import {correlate} from "./intelligence.js";
import {synthesize} from "./gemini.js";
const headers={"content-type":"application/json; charset=utf-8","x-content-type-options":"nosniff","cache-control":"no-store"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
export async function refresh(env){
 if(!env.NEWS_KV)throw Error("NEWS_KV missing");
 const {items,failed}=await collect();
 if(!items.length)throw Error("No feed results; preserving cache");
 let synthesis=null;try{synthesis=await synthesize(items,env);}catch(e){console.error("Synthesis failed",e.message);}
 const snapshot={updatedAt:new Date().toISOString(),items,failed,correlations:correlate(items),synthesis};
 await env.NEWS_KV.put("snapshot",JSON.stringify(snapshot));
 return snapshot;
}
export default {
 async fetch(request,env){
 const path=new URL(request.url).pathname;
 if(!path.startsWith("/api/"))return env.ASSETS.fetch(request);
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 if(path==="/api/health")return json({status:env.NEWS_KV?"configured":"configuration required"});
 if(path!=="/api/intel")return json({error:"Not found"},404);
 if(!env.NEWS_KV)return json({error:"Intelligence storage not configured"},503);
 try{
 const snapshot=await env.NEWS_KV.get("snapshot","json");
 if(!snapshot)return json({error:"Awaiting first scheduled refresh"},503);
 return json({...snapshot,stale:Date.now()-Date.parse(snapshot.updatedAt)>3*3600000});
 }catch{return json({error:"Intelligence temporarily unavailable"},503);}
 },
 async scheduled(controller,env,ctx){ctx.waitUntil(refresh(env));}
};
