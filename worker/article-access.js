import {feedSources} from "./feeds.js";

export const articleAccessKey = "article-access:v1";

export async function applyArticleAccess(kv, items) {
 let checks;
 try {
  checks = (await kv.get(articleAccessKey,"json"))?.checks;
 } catch {
  return items;
 }
 if(!checks||typeof checks!=="object")return items;
 return items.map(item=>{
  if(!Object.hasOwn(checks,item.url))return item;
  const check=checks[item.url];
  if(check?.source!==item.source||!["FREE","PAYWALLED"].includes(check.access)||typeof check.reason!=="string")return item;
  const revoked=item.paywall==="FREE"&&item.publisherAccess!=="FREE"&&check.access==="PAYWALLED";
  if(item.paywall!=="UNKNOWN"&&!revoked)return item;
  return {...item,paywall:check.access,assessment:{...item.assessment,paywallReason:check.reason}};
 });
}

export function openArticles(items){
 return items.filter(item=>feedSources.has(item.source)&&item.paywall==="FREE");
}
