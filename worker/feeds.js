import {XMLParser, XMLValidator} from "fast-xml-parser";
import {clean,safeUrl,topic,classify,dedupe} from "./intelligence.js";
export const feeds=[
 ["CISA","https://www.cisa.gov/cybersecurity-advisories/all.xml"],
 ["BleepingComputer","https://www.bleepingcomputer.com/feed/"],
 ["The Hacker News","https://feeds.feedburner.com/TheHackersNews"],
 ["KrebsOnSecurity","https://krebsonsecurity.com/feed/"],
 ["Dark Reading","https://www.darkreading.com/rss.xml"],
 ["WIRED","https://www.wired.com/feed/category/security/latest/rss"]
];
const parser=new XMLParser({ignoreAttributes:false,processEntities:false,parseTagValue:false});
const list=x=>Array.isArray(x)?x:x?[x]:[];
const scalar=x=>typeof x==="string"?x:typeof x?.["#text"]==="string"?x["#text"]:"";
export async function boundedText(response,limit=2000000){
 if(Number(response.headers.get("content-length"))>limit)throw Error("Feed too large");
 if(!response.body)throw Error("Missing body");
 const reader=response.body.getReader(), decoder=new TextDecoder();
 let bytes=0,raw="";
 try{while(true){const {done,value}=await reader.read();if(done)break;
 bytes+=value.byteLength;if(bytes>limit)throw Error("Feed too large");
 raw+=decoder.decode(value,{stream:true});}return raw+decoder.decode();}
 catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
}
export function parseFeed(raw,source,now=Date.now()){
 if(raw.length>2000000||/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error("Invalid feed");
 // Cap nesting and tag count before invoking the XML parser.
 let depth=0,count=0;
 for(const m of raw.matchAll(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<\/?[A-Za-z_][^>]*>/g)){
 const t=m[0];if(++count>40000)throw Error("Too many XML tags");
 if(t.startsWith("<!")||t.startsWith("<?"))continue;
 if(t.startsWith("</"))depth--;else if(!t.endsWith("/>"))depth++;
 if(depth>48||depth<0)throw Error("Invalid XML nesting");
 }
 if(XMLValidator.validate(raw)!==true)throw Error("Malformed XML");
 const doc=parser.parse(raw);
 if(!doc.rss?.channel&&!doc.feed)throw Error("Unsupported feed");
 const rows=list(doc.rss?.channel?.item??doc.feed?.entry);
 const items=rows.slice(0,100).map(x=>{
 const title=clean(scalar(x.title),250);
 const links=list(x.link);
 const alt=links.find(l=>l?.["@_href"]&&(!l["@_rel"]||l["@_rel"]==="alternate"));
 const link=safeUrl(alt?.["@_href"]??scalar(links[0]));
 const date=new Date(scalar(x.pubDate??x.published??x.updated));
 if(!title||!link||!Number.isFinite(date.getTime())||date.getTime()>now+300000)return null;
 return {source,title,url:link,published:date.toISOString(),excerpt:clean(scalar(x.description??x.summary),700),topic:topic(title),status:classify(title),confidence:"UNVERIFIED",paywall:"UNKNOWN"};
 }).filter(Boolean);
 if(!items.length)throw Error("No valid entries");
 return items.sort((a,b)=>b.published.localeCompare(a.published)).slice(0,25);
}
export async function collect(fetcher=fetch){
 const results=await Promise.allSettled(feeds.map(async ([source,url])=>{
 const response=await fetcher(url,{signal:AbortSignal.timeout(12000),redirect:"error"});
 if(!response.ok)throw Error("Feed HTTP "+response.status);
 return parseFeed(await boundedText(response),source);
 }));
 return {items:dedupe(results.flatMap(x=>x.status==="fulfilled"?x.value:[])).sort((a,b)=>b.published.localeCompare(a.published)).slice(0,60),failed:feeds.filter((_,i)=>results[i].status==="rejected").map(x=>x[0])};
}
