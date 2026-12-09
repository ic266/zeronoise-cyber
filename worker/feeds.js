import {XMLParser, XMLValidator} from "fast-xml-parser";
import {clean,safeUrl,topic,classify,dedupe} from "./intelligence.js";

const wsjPro = "WSJ Pro Cybersecurity";
const politicoPro = "POLITICO Pro Cybersecurity";
const media404 = "404 Media";
const indexedSources = {
 [wsjPro]: {host:"www.wsj.com", name:"WSJ", query:"site:wsj.com/pro/cybersecurity when:14d"},
 [politicoPro]: {host:"subscriber.politicopro.com", name:"POLITICO Pro", query:"site:subscriber.politicopro.com/article cybersecurity when:14d",
  topicPattern:/\b(?:cyber\w*|CISA|ransomware|encrypt\w*|hack\w*|data breach\w*)\b/i},
};
const newsFeed = source => "https://news.google.com/rss/search?" + new URLSearchParams({
 q:indexedSources[source].query, hl:"en-US", gl:"US", ceid:"US:en",
});
export const indexedFeeds=Object.keys(indexedSources).map(source=>[source,newsFeed(source)]);
export const indexedFeedKey=source=>"headline-feed:"+source.toLowerCase().replaceAll(" ","-");
export const feeds=[
 ["CISA","https://www.cisa.gov/cybersecurity-advisories/all.xml"],
 ["SecurityWeek","https://www.securityweek.com/feed/"],
 ["The Hacker News","https://feeds.feedburner.com/TheHackersNews"],
 ["KrebsOnSecurity","https://krebsonsecurity.com/feed/"],
 ["Dark Reading","https://www.darkreading.com/rss.xml"],
 ["WIRED","https://www.wired.com/feed/category/security/latest/rss"],
 ["BleepingComputer","https://www.bleepingcomputer.com/feed/"],
 ["The Record","https://therecord.media/feed"],
 ["CyberScoop","https://cyberscoop.com/feed/"],
 ["Microsoft Security","https://www.microsoft.com/en-us/security/blog/feed/"],
 ["Cisco Talos","https://blog.talosintelligence.com/rss/"],
 ["SANS Internet Storm Center","https://isc.sans.edu/rssfeed.xml"],
 ["UK NCSC","https://www.ncsc.gov.uk/api/1/services/v1/all-rss-feed.xml"],
 ["Schneier on Security","https://www.schneier.com/feed/atom/"],
 ["AWS Security","https://aws.amazon.com/blogs/security/feed/"],
 ...indexedFeeds,
 [media404,"https://www.404media.co/rss/"],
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
 let title=clean(scalar(x.title),250);
 const links=list(x.link);
 const alt=links.find(l=>l?.["@_href"]&&(!l["@_rel"]||l["@_rel"]==="alternate"));
 const link=safeUrl(alt?.["@_href"]??scalar(links[0]));
 const date=new Date(scalar(x.pubDate??x.published??x.updated));
 if(!title||!link||!Number.isFinite(date.getTime())||date.getTime()>now+300000)return null;
 const rights=x["schema:isAccessibleForFree"];const access=scalar(rights).trim().toLowerCase();
 let publisherAccess=access==="true"?"FREE":access==="false"?"PAYWALLED":"UNKNOWN";
 let excerpt=clean(scalar(x.description??x.summary),700);
 let publisherAccessReason;
 const indexed=Object.hasOwn(indexedSources,source)?indexedSources[source]:null;
 if(indexed){
  const articleUrl=new URL(link);
  const origin=x.source?.["@_url"];
  if(![`https://${indexed.host}`,`http://${indexed.host}`].includes(origin)||
     articleUrl.origin!=="https://news.google.com"||!articleUrl.pathname.startsWith("/rss/articles/")||
     date.getTime()<now-14*86400000)return null;
  const suffix=" - "+indexed.name;
  if(title.endsWith(suffix))title=title.slice(0,-suffix.length);
  title=title.replace(/^Article \|\s*/,"").trim();
  if(!title||indexed.topicPattern&&!indexed.topicPattern.test(title))return null;
  // The index repeats the headline as its description. Use only the headline and source link.
  excerpt="";
  if(publisherAccess==="UNKNOWN"){
   publisherAccess="PAYWALLED";
   publisherAccessReason="Subscription publication. Article access is inferred from the source and can vary.";
  }
 }
 return {publisherAccess,...(publisherAccessReason?{publisherAccessReason}:{}),source,title,url:link,published:date.toISOString(),excerpt,topic:topic(title),status:classify(title),confidence:"UNVERIFIED",paywall:"UNKNOWN"};
 }).filter(Boolean);
 if(!items.length)throw Error("No valid entries");
 return items.sort((a,b)=>b.published.localeCompare(a.published)).slice(0,25);
}
async function classify404Access(item,fetcher){
 if(item.publisherAccess!=="UNKNOWN"||new URL(item.url).origin!=="https://www.404media.co")return;
 try{
  const response=await fetcher(item.url,{signal:AbortSignal.timeout(5000),redirect:"manual"});
  if(!response.ok){await response.body?.cancel();return;}
  const html=await boundedText(response,512000);
  const classes=html.match(/<article\b[^>]*\bclass=(["'])([^"']*)\1/i)?.[2].split(/\s+/)??[];
  const visibility=classes.find(value=>["post-access-public","post-access-members","post-access-paid"].includes(value));
  if(!visibility)return;
  item.publisherAccess=visibility==="post-access-paid"?"PAYWALLED":"FREE";
  item.publisherAccessReason=visibility==="post-access-members"
   ?"Publisher lists this article as available with free registration."
   :"Publisher-declared visibility on the article page.";
 }catch{/* Keep access unknown when the publisher page cannot be checked. */}
}
export async function collect(fetcher=fetch,cache){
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
 const fetchWithCache=async feed=>{
  const result=await fetchFeed(feed);
  if(result.reason==="ok"||!cache||!Object.hasOwn(indexedSources,result.source))return result;
  try{
   const raw=await cache.get(indexedFeedKey(result.source));
   if(raw)return {...result,stage:"cache",reason:"ok",items:parseFeed(raw,result.source)};
  }catch{/* Preserve the upstream failure when the cache is unavailable or stale. */}
  return result;
 };
 const diagnostics=[];
 for(let i=0;i<feeds.length;i+=5)diagnostics.push(...await Promise.all(feeds.slice(i,i+5).map(fetchWithCache)));
 const mediaItems=diagnostics.find(d=>d.source===media404).items.slice(0,15);
 for(let i=0;i<mediaItems.length;i+=5)await Promise.all(mediaItems.slice(i,i+5).map(item=>classify404Access(item,fetcher)));
 const sources=diagnostics.map(({items,...d})=>({...d,count:items.length}));
 return {items:dedupe(diagnostics.flatMap(d=>d.items)).sort((a,b)=>b.published.localeCompare(a.published)).slice(0,150),failed:diagnostics.filter(d=>d.reason!=="ok").map(d=>d.source),sources};
}
