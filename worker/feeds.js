import {XMLParser} from "fast-xml-parser";
import {clean,safeUrl,topic,classify,dedupe} from "./intelligence.js";
export const feeds=[
 ["CISA","https://www.cisa.gov/cybersecurity-advisories/all.xml"],
 ["BleepingComputer","https://www.bleepingcomputer.com/feed/"],
 ["The Hacker News","https://feeds.feedburner.com/TheHackersNews"],
 ["KrebsOnSecurity","https://krebsonsecurity.com/feed/"],
 ["Dark Reading","https://www.darkreading.com/rss.xml"],
 ["WIRED","https://www.wired.com/feed/category/security/latest/rss"]
];
const parser=new XMLParser({ignoreAttributes:false,processEntities:false});
export async function collect(fetcher=fetch) {
 const results=await Promise.allSettled(feeds.map(async ([source,url])=>{
 const response=await fetcher(url,{signal:AbortSignal.timeout(12000),redirect:"error"});
 if(!response.ok)throw Error("Feed HTTP "+response.status);
 const raw=await response.text();if(raw.length>2000000 || /<!DOCTYPE|<!ENTITY/i.test(raw))throw Error("Invalid feed");
 const doc=parser.parse(raw);const rows=doc.rss?.channel?.item??doc.feed?.entry??[];
 return (Array.isArray(rows)?rows:[rows]).slice(0,25).map(x=>{
 const title=clean(x.title?.["#text"]??x.title,250), link=safeUrl(x.link?.["@_href"]??x.link);
 const date=new Date(x.pubDate??x.published??x.updated??"");
 if(!title||!link||!Number.isFinite(date.getTime()))return null;
 return {source,title,url:link,published:date.toISOString(),excerpt:clean(x.description??x.summary?.["#text"]??x.summary,700),topic:topic(title),status:classify(title),confidence:"UNVERIFIED",paywall:"UNKNOWN"};
 }).filter(Boolean);
 }));
 return {items:dedupe(results.flatMap(x=>x.status==="fulfilled"?x.value:[])).sort((a,b)=>b.published.localeCompare(a.published)).slice(0,60),failed:feeds.filter((_,i)=>results[i].status==="rejected").map(x=>x[0])};
}
