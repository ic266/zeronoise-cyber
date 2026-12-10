import {withFacets} from "../frontend/facets.js";
import {classificationVersion} from "../frontend/topics.js";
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
 await kv.put(key,JSON.stringify({day,updatedAt:snapshot.updatedAt,items}),{expirationTtl:archiveDays*86400,metadata:{classificationVersion}});
}

export async function backfillArchives(kv,now=Date.now()) {
 const days=new Set(archiveDates(now).slice(1).map(dayKey));
 if (!days.size || typeof kv.list!=="function") return 0;
 const {keys}=await kv.list({prefix:"archive:",limit:1000});
 const pending=keys.filter(({name,metadata,expiration})=>days.has(name) &&
  metadata?.classificationVersion!==classificationVersion &&
  (!expiration || expiration>Math.floor(now/1000)+60)).slice(0,4);
 let migrated=0;
 for (const {name,metadata,expiration} of pending) {
  const record=await kv.get(name,"json");
  if (!Array.isArray(record?.items)) continue;
  const items=record.items.map(item=>withFacets(item));
  await kv.put(name,JSON.stringify({...record,items}),{
   ...(expiration?{expiration}:{}),metadata:{...metadata,classificationVersion},
  });
  migrated++;
 }
 return migrated;
}
