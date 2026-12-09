import {DomUtils,parseDocument} from "htmlparser2";
import {boundedText} from "../worker/feeds.js";

const publishers = {
 "AWS Security": {host:"aws.amazon.com", publicSection:/^\/blogs\/security\/[^/]+\/?$/},
 "BleepingComputer": {host:"www.bleepingcomputer.com", body:"class:articleBody"},
 "CISA": {host:"www.cisa.gov", publicSection:/^\/news-events\/(?:ics-advisories|cybersecurity-advisories)\/[^/]+\/?$/},
 "Cisco Talos": {host:"blog.talosintelligence.com", body:"class:gh-content"},
 "CyberScoop": {host:"cyberscoop.com", body:"class:single-article__content-inner"},
 "Dark Reading": {host:"www.darkreading.com"},
 "KrebsOnSecurity": {host:"krebsonsecurity.com", body:"class:entry-content"},
 "Microsoft Security": {host:"www.microsoft.com", body:"class:MSTTSPlayerContentSource"},
 "SANS Internet Storm Center": {host:"isc.sans.edu", body:"class:diarybody"},
 "Schneier on Security": {host:"www.schneier.com", body:"class:article"},
 "SecurityWeek": {host:"www.securityweek.com", body:"class:zox-post-body"},
 "The Hacker News": {host:"thehackernews.com", body:"id:articlebody"},
 "The Record": {host:"therecord.media", body:"class:article__content"},
 "UK NCSC": {host:"www.ncsc.gov.uk", body:"class:c-wysiwyg"},
 "WIRED": {host:"www.wired.com"},
};

const articleType=/^(?:https?:\/\/schema\.org\/)?(?:Article|\w+Article|BlogPosting|LiveBlogPosting|Report)$/i;
const values=value=>Array.isArray(value)?value:[value];
const accessValue=value=>value===true||value==="true"?"FREE":value===false||value==="false"?"PAYWALLED":null;
const reason = {
 metadata:"Publisher declares the article's access in its page metadata.",
 publicSection:"The publisher provides this article in its public security publications.",
 publicBody:"Article body is available on the publisher page without signing in.",
};

function articleMetadata(node,result){
 if(!node||typeof node!=="object")return;
 if(Array.isArray(node)){
  for(const entry of node)articleMetadata(entry,result);
  return;
 }
 if(values(node["@type"]).some(type=>typeof type==="string"&&articleType.test(type))){
  const access=accessValue(node.isAccessibleForFree);
  if(access)result.push(access);
  for(const part of values(node.hasPart)){
   if(accessValue(part?.isAccessibleForFree)==="PAYWALLED")result.push("PAYWALLED");
  }
 }
 articleMetadata(node["@graph"],result);
}

function isVisible(node){
 for(let parent=node;parent;parent=parent.parent){
  const attrs=parent.attribs??{};
  if(["script","noscript","template","aside","nav","footer"].includes(parent.name)||
     Object.hasOwn(attrs,"hidden")||attrs["aria-hidden"]==="true"||
     /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attrs.style??""))return false;
 }
 return true;
}

const gateText=/\b(?:subscribe|sign in|log in|register) to (?:continue reading|read (?:the|this) (?:full )?article)|\b(?:this article is|this content is) (?:for subscribers|subscriber.only)\b/i;

export function classifyArticlePage(html,publisher){
 const document=parseDocument(html);
 const find=(predicate,nodes=document.children)=>DomUtils.findAll(predicate,nodes);
 const declarations=[];
 const metadata=find(node=>node.name==="meta"||node.name==="script"&&node.attribs.type==="application/ld+json");
 for(const node of metadata){
  if(node.name==="script"){
   try{articleMetadata(JSON.parse(DomUtils.textContent(node.children)),declarations);}catch{/* Invalid publisher metadata. */}
  }else if(node.attribs.itemprop==="isAccessibleForFree"){
   const access=accessValue(node.attribs.content);
   if(access)declarations.push(access);
  }else if(node.attribs.property==="article:content_tier"){
   const tier=node.attribs.content?.toLowerCase();
   if(tier==="free")declarations.push("FREE");
   if(["paid","premium","subscriber-only","metered"].includes(tier))declarations.push("PAYWALLED");
  }
 }
 if(declarations.includes("PAYWALLED"))return {access:"PAYWALLED",reason:reason.metadata};
 if(declarations.includes("FREE"))return {access:"FREE",reason:reason.metadata};
 if(!publisher.body)return null;
 const hasGate=find(node=>node.attribs["data-paywall"]==="true"||
  node.attribs.class?.split(/\s+/).some(value=>["paywall","paywall-overlay","subscriber-only"].includes(value))||
  ["p","h2","button","a"].includes(node.name)&&gateText.test(DomUtils.textContent(node))&&isVisible(node)).length>0;
 if(hasGate)return null;
 const [attribute,value]=publisher.body.split(":");
 for(const body of find(node=>node.attribs[attribute]?.split(/\s+/).includes(value))){
  const text=find(node=>node.name==="p"&&isVisible(node),body.children)
   .map(node=>DomUtils.textContent(node).trim());
  const paragraphs=text.filter(text=>text.length>=60);
  if(paragraphs.length>=3&&paragraphs.join(" ").length>=500)return {access:"FREE",reason:reason.publicBody};
 }
 return null;
}

export async function checkArticleAccess(item,fetcher=fetch){
 const publisher=Object.hasOwn(publishers,item.source)?publishers[item.source]:null;
 if(!publisher)return null;
 try{
  const url=new URL(item.url);
  if(url.origin!=="https://"+publisher.host||url.username||url.password)return null;
  if(publisher.publicSection?.test(url.pathname))return {access:"FREE",reason:reason.publicSection};
  const response=await fetcher(url.href,{redirect:"manual",signal:AbortSignal.timeout(12000)});
  if(!response.ok||!response.headers.get("content-type")?.toLowerCase().includes("text/html")){
   await response.body?.cancel();
   return null;
  }
  return classifyArticlePage(await boundedText(response,3000000),publisher);
 }catch{
  return null;
 }
}

export async function collectArticleAccess(items,fetcher=fetch){
 const checks=Object.create(null);
 for(let i=0;i<items.length;i+=8){
  await Promise.all(items.slice(i,i+8).map(async item=>{
   const check=await checkArticleAccess(item,fetcher);
   if(check)checks[item.url]={source:item.source,...check};
  }));
 }
 return checks;
}
