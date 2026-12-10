import {withFacets} from "../frontend/facets.js";
export const archiveDays=30;
const firstArchiveDay="2026-12-09";
export function dayKey(day){return typeof day==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+"T00:00:00Z"))&&new Date(day+"T00:00:00Z").toISOString().slice(0,10)===day?"archive:"+day:null;}
export function archiveDates(now=Date.now()){
 return Array.from({length:archiveDays},(_,i)=>new Date(now-i*86400000).toISOString().slice(0,10))
  .filter(day=>day>=firstArchiveDay);
}
export async function archiveSnapshot(kv,snapshot,now=Date.now()){
 const day=new Date(now).toISOString().slice(0,10),key=dayKey(day);
 const prior=await kv.get(key,"json");const map=new Map();
 for(const x of [...(Array.isArray(prior?.items)?prior.items:[]),...snapshot.items])if(x.url)map.set(x.url,x);
 const items=[...map.values()].sort((a,b)=>Date.parse(b.published)-Date.parse(a.published)).slice(0,600).map(item=>withFacets(item));
 await kv.put(key,JSON.stringify({day,updatedAt:snapshot.updatedAt,items}),{expirationTtl:archiveDays*86400});
}
