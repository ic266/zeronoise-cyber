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
  if(item.paywall!=="UNKNOWN"||!Object.hasOwn(checks,item.url))return item;
  const check=checks[item.url];
  if(check?.source!==item.source||!["FREE","PAYWALLED"].includes(check.access)||typeof check.reason!=="string")return item;
  return {...item,paywall:check.access,assessment:{...item.assessment,paywallReason:check.reason}};
 });
}
