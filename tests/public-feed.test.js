import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";

test("the public feed and archive include every configured source without an access check",async()=>{
 const wired={source:"WIRED",url:"https://www.wired.com/story/example/",title:"Example",paywall:"UNKNOWN"};
 const second={source:"The Hacker News",url:"https://thehackernews.com/2026/12/example.html",title:"Another report",paywall:"FREE"};
 const former={source:"404 Media",url:"https://www.404media.co/old/",title:"Legacy report",paywall:"FREE"};
 const updatedAt=new Date().toISOString();
 const snapshot={updatedAt,items:[wired,second,former],failed:[former.source],
  sources:[{source:wired.source},{source:former.source}],correlations:[],
  synthesis:{generatedAt:updatedAt,global:{summary:"Legacy coverage",evidence:[wired.url]}},
 };
 const env={NEWS_KV:{get:async key=>{
  assert.ok(key==="snapshot"||key==="archive:"+updatedAt.slice(0,10));
  return snapshot;
 }}};
 for(const path of ["/api/intel","/api/archive?day="+updatedAt.slice(0,10)]){
  const response=await worker.fetch(new Request("https://example.com"+path),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.items.map(item=>item.url),[wired.url,second.url]);
  if(path==="/api/intel"){
   assert.deepEqual(data.failed,[]);
   assert.deepEqual(data.sources,[{source:wired.source}]);
   assert.equal(data.synthesis.provider,"source_digest");
   assert.deepEqual(data.synthesis.global.evidence,[wired.url,second.url]);
  }
 }
});
