import test from "node:test";
import assert from "node:assert/strict";
import {parseFeed,boundedText,feeds,collect} from "../worker/feeds.js";
import {validateSynthesis} from "../worker/gemini.js";
import worker,{refresh} from "../worker/index.js";
const now=Date.parse("2026-12-08T00:00:00Z");
const report={title:"CVE-2026-1234",source:"CISA",url:"https://example.com/a",published:new Date(now).toISOString(),topic:"Vulnerabilities"};
const rss='<rss><channel><item><title>News</title><link>https://example.com/a</link><pubDate>2026-12-07T00:00:00Z</pubDate></item></channel></rss>';
test("valid RSS",()=>assert.equal(parseFeed(rss,"A",now).length,1));
test("reject DTD",()=>assert.throws(()=>parseFeed("<!DOCTYPE rss>"+rss,"A",now)));
test("reject malformed XML",()=>assert.throws(()=>parseFeed("<rss><channel></rss>","A",now)));
test("reject empty feed",()=>assert.throws(()=>parseFeed("<rss><channel></channel></rss>","A",now)));
test("reject future date",()=>assert.throws(()=>parseFeed(rss.replace("2026-12-07","2027-12-07"),"A",now)));
test("bounded response",async()=>{await assert.rejects(boundedText(new Response("12345"),4));});
test("Atom alternate link",()=>{const xml='<feed><entry><title>News</title><link rel="self" href="https://example.com/self"/><link rel="alternate" href="https://example.com/article"/><updated>2026-12-07T00:00:00Z</updated></entry></feed>';assert.equal(parseFeed(xml,"A",now)[0].url,"https://example.com/article");});
const global={developments:[{text:"x",id:0}],implications:"y",watch:"z"};
test("reject invalid citations",()=>assert.equal(validateSynthesis({global:{...global,developments:[{text:"x",id:99}]}},[report]),null));
test("topic summaries alone cannot populate the synthesis",()=>assert.equal(validateSynthesis({topics:[{topic:report.topic,summary:"x",ids:[0]}]},[report]),null));
test("reject duplicate report links in key developments",()=>{
 const developments=[{text:"x",id:0},{text:"another",id:1}];
 assert.equal(validateSynthesis({global:{...global,developments}},[report,report]),null);
});
test("global brief requires distinct coverage, actions, and watch items",()=>{
 for(const implications of [undefined,"  ","x"])assert.equal(validateSynthesis({global:{...global,implications}},[report]),null);
 for(const watch of [undefined,"  ","y"])assert.equal(validateSynthesis({global:{...global,watch}},[report]),null);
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
test("partial failure retains and labels previous reporting",async()=>{let stored;const old={...report,source:"Microsoft Security",url:"https://example.com/b"};await refresh({NEWS_KV:{get:async()=>({updatedAt:new Date(now).toISOString(),items:[old],failed:[],correlations:[]}),put:async(k,v)=>{stored=JSON.parse(v);}}},{collectFn:async()=>({items:[report],failed:["Microsoft Security"]}),synthesizeFn:async()=>null,now});assert.equal(stored.items.find(x=>x.source==="Microsoft Security").retained,true);});

test("15 distinct HTTPS feeds exclude the removed publishers",()=>{
 assert.equal(feeds.length,15);
 assert.equal(new Set(feeds.map(x=>x[0])).size,15);
 assert.equal(new Set(feeds.map(x=>x[1])).size,15);
 assert.ok(feeds.every(x=>new URL(x[1]).protocol==="https:"));
 for(const name of ["404 Media","WSJ Pro Cybersecurity","POLITICO Pro Cybersecurity"]){
  assert.ok(!feeds.some(([source])=>source===name));
 }
});

test("collection isolates feed failures and bounds concurrency",async()=>{
 let active=0,peak=0;
 const result=await collect(async url=>{
  active++;peak=Math.max(peak,active);
  await new Promise(resolve=>setTimeout(resolve,1));
  active--;
  const index=feeds.findIndex(([,feedUrl])=>feedUrl===url);
  if(index===0)return new Response("",{status:503});
  return new Response(rss.replace("https://example.com/a","https://example.com/"+index));
 });
 assert.equal(result.sources.length,15);
 assert.equal(result.items.length,14);
 assert.deepEqual(result.failed,["CISA"]);
 assert.ok(peak<=5);
});
