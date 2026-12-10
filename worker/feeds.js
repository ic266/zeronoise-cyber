import {XMLParser, XMLValidator} from "fast-xml-parser";
import {clean,safeUrl,classify,dedupe} from "./intelligence.js";

import {feeds} from "./sources.js";
import {publisherTags} from "../frontend/topics.js";
export {feeds,feedSources} from "./sources.js";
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
 const rights=x["schema:isAccessibleForFree"];const access=scalar(rights).trim().toLowerCase();
 const publisherAccess=access==="true"?"FREE":access==="false"?"PAYWALLED":"UNKNOWN";
 const excerpt=clean(scalar(x.description??x.summary),700);
 const tags=publisherTags([x.category,x["dc:subject"],x["media:category"]].flatMap(list).slice(0,30)
  .map(value=>value?.["@_term"]??scalar(value)));
 return {publisherAccess,publisherTags:tags,source,title,url:link,published:date.toISOString(),excerpt,
  status:classify(title),confidence:"UNVERIFIED",paywall:"UNKNOWN"};
 }).filter(Boolean);
 if(!items.length)throw Error("No valid entries");
 return items.sort((a,b)=>b.published.localeCompare(a.published)).slice(0,25);
}
export async function collect(fetcher=fetch){
 const fetchFeed=async ([source,url])=>{
  const start=Date.now();let stage="fetch",httpStatus=null;
  const finish=(reason,items=[])=>({source,stage,reason,httpStatus,items,elapsedMs:Date.now()-start});
  try{
   const response=await fetcher(url,{signal:AbortSignal.timeout(12000),redirect:"manual"});
   httpStatus=response.status;
   if(response.status>=300&&response.status<400){await response.body?.cancel();return finish("redirect_blocked");}
   if(!response.ok){await response.body?.cancel();return finish("http_error");}
   stage="body";
   const raw=await boundedText(response);
   stage="parse";
   const items=parseFeed(raw,source);
   stage="complete";
   return finish("ok",items);
  }catch(e){
   const known={"Feed too large":"feed_too_large","Missing body":"missing_body","Invalid feed":"invalid_feed","Too many XML tags":"too_many_tags","Invalid XML nesting":"invalid_xml_nesting","Malformed XML":"malformed_xml","Unsupported feed":"unsupported_feed","No valid entries":"no_valid_entries"};
   const reason=e?.name==="TimeoutError"||e?.name==="AbortError"?"timeout":Object.hasOwn(known,e?.message)?known[e.message]:stage+"_error";
   return finish(reason);
  }
 };
 const diagnostics=[];
 for(let i=0;i<feeds.length;i+=5)diagnostics.push(...await Promise.all(feeds.slice(i,i+5).map(fetchFeed)));
 const sources=diagnostics.map(({items,...d})=>({...d,count:items.length}));
 return {items:dedupe(diagnostics.flatMap(d=>d.items)).sort((a,b)=>b.published.localeCompare(a.published)).slice(0,150),failed:diagnostics.filter(d=>d.reason!=="ok").map(d=>d.source),sources};
}
