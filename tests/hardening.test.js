import test from "node:test";
import assert from "node:assert/strict";
import {parseFeed,boundedText,feeds,collect,indexedFeedKey} from "../worker/feeds.js";
import {validateSynthesis} from "../worker/gemini.js";
import worker,{refresh} from "../worker/index.js";
const now=Date.parse("2026-12-08T00:00:00Z");
const report={title:"CVE-2026-1234",source:"A",url:"https://example.com/a",published:new Date(now).toISOString(),topic:"Vulnerabilities"};
const rss='<rss><channel><item><title>News</title><link>https://example.com/a</link><pubDate>2026-12-07T00:00:00Z</pubDate></item></channel></rss>';
test("valid RSS",()=>assert.equal(parseFeed(rss,"A",now).length,1));
test("reject DTD",()=>assert.throws(()=>parseFeed("<!DOCTYPE rss>"+rss,"A",now)));
test("reject malformed XML",()=>assert.throws(()=>parseFeed("<rss><channel></rss>","A",now)));
test("reject empty feed",()=>assert.throws(()=>parseFeed("<rss><channel></channel></rss>","A",now)));
test("reject future date",()=>assert.throws(()=>parseFeed(rss.replace("2026-12-07","2027-12-07"),"A",now)));
test("bounded response",async()=>{await assert.rejects(boundedText(new Response("12345"),4));});
test("Atom alternate link",()=>{const xml='<feed><entry><title>News</title><link rel="self" href="https://example.com/self"/><link rel="alternate" href="https://example.com/article"/><updated>2026-12-07T00:00:00Z</updated></entry></feed>';assert.equal(parseFeed(xml,"A",now)[0].url,"https://example.com/article");});
test("reject invalid citations",()=>assert.equal(validateSynthesis({global:{summary:"x",implications:"y",watch:"z",ids:[99]}},[report]),null));
test("topic summaries alone cannot populate the synthesis",()=>assert.equal(validateSynthesis({topics:[{topic:report.topic,summary:"x",ids:[0]}]},[report]),null));
test("deduplicate evidence",()=>assert.equal(validateSynthesis({global:{summary:"x",implications:"y",watch:"z",ids:[0,0]}},[report]).global.evidence.length,1));
test("global brief requires distinct coverage, actions, and watch items",()=>{
 for(const implications of [undefined,"  ","x"])assert.equal(validateSynthesis({global:{summary:"x",implications,watch:"z",ids:[0]}},[report]),null);
 for(const watch of [undefined,"  ","y"])assert.equal(validateSynthesis({global:{summary:"x",implications:"y",watch,ids:[0]}},[report]),null);
});
test("API fails closed without storage",async()=>assert.equal((await worker.fetch(new Request("https://example.com/api/health"),{})).status,503));
test("API rejects POST",async()=>assert.equal((await worker.fetch(new Request("https://example.com/api/intel",{method:"POST"}),{})).status,405));
test("retired analyst endpoint and legacy briefs are unavailable to readers",async()=>{
 const env={NEWS_KV:{get:async()=>({updatedAt:new Date(now).toISOString(),items:[report],failed:[],correlations:[],briefs:{old:"private cached brief"}})}};
 assert.equal((await worker.fetch(new Request("https://example.com/api/analyst"),env)).status,404);
 const response=await worker.fetch(new Request("https://example.com/api/intel"),env);
 assert.equal(response.status,200);
 assert.equal(Object.hasOwn(await response.json(),"briefs"),false);
});
test("total failure preserves previous snapshot",async()=>{let wrote=false;await assert.rejects(refresh({NEWS_KV:{put:async()=>{wrote=true;}}},{collectFn:async()=>({items:[],failed:["A"]})}));assert.equal(wrote,false);});
test("partial failure retains and labels previous reporting",async()=>{let stored;const old={...report,source:"B",url:"https://example.com/b"};await refresh({NEWS_KV:{get:async()=>({updatedAt:new Date(now).toISOString(),items:[old],failed:[],correlations:[]}),put:async(k,v)=>{stored=JSON.parse(v);}}},{collectFn:async()=>({items:[report],failed:["B"]}),synthesizeFn:async()=>null,now});assert.equal(stored.items.find(x=>x.source==="B").retained,true);});

test("18 distinct HTTPS feeds",()=>{assert.equal(feeds.length,18);assert.equal(new Set(feeds.map(x=>x[0])).size,18);assert.equal(new Set(feeds.map(x=>x[1])).size,18);assert.ok(feeds.every(x=>new URL(x[1]).protocol==="https:"));});

test("expanded collection isolates failures, bounds concurrency and preserves access labels through refresh",async()=>{
 let active=0,peak=0;
 const published=new Date().toISOString();
 const row=(title,url,metadata="")=>`<item><title>${title}</title><link>${url}</link><pubDate>${published}</pubDate>${metadata}</item>`;
 const feed=(rows)=>new Response("<rss><channel>"+rows.join("")+"</channel></rss>");
 const cache={get:async key=>{
  assert.equal(key,indexedFeedKey("WSJ Pro Cybersecurity"));
  return feed([
   row("Security article - WSJ","https://news.google.com/rss/articles/wsj",'<source url="https://www.wsj.com">WSJ</source>'),
   row("Wrong publisher","https://news.google.com/rss/articles/wrong",'<source url="https://example.com">Other</source>'),
  ]).text();
 }};
 const collectFn=()=>collect(async url=>{
  active++;peak=Math.max(peak,active);
  await new Promise(r=>setTimeout(r,1));
  active--;
  const index=feeds.findIndex(entry=>entry[1]===url);
  const source=feeds[index]?.[0];
  if(index===0)return new Response("",{status:503});
  if(source==="WSJ Pro Cybersecurity")return new Response("",{status:503});
  if(source==="POLITICO Pro Cybersecurity")return feed([
   row("Article | Cyber policy - POLITICO Pro","https://news.google.com/rss/articles/politico",'<source url="https://subscriber.politicopro.com">POLITICO Pro</source>'),
   row("Article | Budget outlook - POLITICO Pro","https://news.google.com/rss/articles/budget",'<source url="https://subscriber.politicopro.com">POLITICO Pro</source>'),
  ]);
  if(source==="404 Media")return feed(["public","members","paid","unavailable"].map(access=>row(access,"https://www.404media.co/"+access+"/")));
  if(index!==-1)return feed([row("News","https://example.com/"+index)]);
  const visibility=new URL(url).pathname.split("/")[1];
  if(visibility==="unavailable")return new Response("",{status:403});
  return new Response('<article class="post post-access-'+visibility+'"></article>');
 },cache);
 const snapshot=await refresh({NEWS_KV:{get:async()=>null,put:async()=>{}}},{collectFn,synthesizeFn:async()=>null});
 assert.equal(snapshot.sources.length,18);
 assert.equal(snapshot.items.length,20);
 assert.deepEqual(snapshot.failed,["CISA"]);
 assert.ok(peak<=5);
 for(const source of ["WSJ Pro Cybersecurity","POLITICO Pro Cybersecurity"]){
  const items=snapshot.items.filter(item=>item.source===source);
  assert.equal(items.length,1);
  assert.equal(items[0].paywall,"PAYWALLED");
  assert.match(items[0].assessment.paywallReason,/inferred/);
 }
 const media=snapshot.items.filter(item=>item.source==="404 Media");
 assert.deepEqual(Object.fromEntries(media.map(item=>[item.title,item.paywall])),{
  public:"FREE",members:"FREE",paid:"PAYWALLED",unavailable:"UNKNOWN",
 });
});
