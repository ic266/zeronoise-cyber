import test from "node:test";import assert from "node:assert/strict";
import {dayKey,archiveDates,archiveSnapshot} from "../worker/archive.js";
import {selectEvidence,synthesize} from "../worker/gemini.js";
import {correlate} from "../worker/intelligence.js";
import {refresh} from "../worker/index.js";
const a={title:"CVE-2026-1234",excerpt:"APT29 observed",url:"https://example.com/a",source:"CISA",publisherAccess:"FREE",topic:"Vulnerabilities",published:"2026-12-09T00:00:00Z"};
const b={...a,url:"https://example.org/b",source:"Microsoft Security",topic:"Cyber Intel"};
test("correlation includes excerpt actor identifiers",()=>assert.ok(correlate([a,b]).some(x=>x.identifier==="APT29")));
test("invalid archive keys rejected",()=>{assert.equal(dayKey("../snapshot"),null);assert.equal(dayKey("2026-02-30"),null);assert.equal(archiveDates().length,30);});
test("archive merges and deduplicates",async()=>{let saved;const kv={get:async()=>({items:[a]}),put:async(k,v,o)=>{saved=JSON.parse(v);assert.equal(o.expirationTtl,30*86400);}};await archiveSnapshot(kv,{items:[a,b],updatedAt:a.published},Date.parse(a.published));assert.equal(saved.items.length,2);});
test("synthesis balances topics",()=>assert.equal(selectEvidence([a,a,a,b],2)[1].topic,b.topic));

test("refresh uses a validated Workers AI brief after Gemini fails",async t=>{
 t.mock.method(console,"error",()=>{});
 const diagnostics={};
 const AI={run:async (_model,request)=>{
  assert.equal(request.response_format.type,"json_schema");
  assert.deepEqual(Object.keys(request.response_format.json_schema.properties),["global"]);
  return {response:{global:{summary:"A source-linked defensive summary.",implications:"Review the vendor advisory for affected versions.",watch:"Look for revisions to the advisory.",ids:[0]},topics:[{topic:a.topic,summary:"Invalid citation",ids:[9]}]}};
 }};
 const NEWS_KV={get:async()=>null,put:async()=>{}};
 const snapshot=await refresh({GEMINI_API_KEY:"test-key",AI,NEWS_KV},{
  now:Date.parse(a.published),diagnostics,collectFn:async()=>({items:[a],failed:[]}),
  synthesizeFn:async()=>{throw Error("Provider unavailable");},
 });
 assert.equal(diagnostics.gemini,"unavailable");
 assert.equal(diagnostics.synthesisProvider,"workers_ai");
 assert.equal(Object.hasOwn(snapshot,"briefs"),false);
 assert.deepEqual(snapshot.synthesis,{global:{summary:"A source-linked defensive summary.",implications:"Review the vendor advisory for affected versions.",watch:"Look for revisions to the advisory.",evidence:[a.url]},topics:[],generatedAt:new Date(a.published).toISOString(),openSourcesOnly:true});
});

test("a failed generation keeps the previous brief and its original timestamp",async()=>{
 const previous={updatedAt:a.published,items:[a],failed:[],correlations:[],synthesis:{global:{summary:"Earlier brief",evidence:[a.url]},topics:[],openSourcesOnly:true}};
 const env={NEWS_KV:{get:async()=>previous,put:async()=>{}}};
 const snapshot=await refresh(env,{now:Date.parse(a.published)+7200000,collectFn:async()=>({items:[b,a],failed:[]}),synthesizeFn:async()=>null});
 assert.equal(snapshot.items[0].url,b.url);
 assert.deepEqual(snapshot.synthesis,{...previous.synthesis,generatedAt:a.published,retained:true});
});

test("a new brief receives only open reports from active sources",async()=>{
 const unknown={...b,publisherAccess:"UNKNOWN"};
 const removed={...a,source:"404 Media",url:"https://www.404media.co/example/"};
 const env={NEWS_KV:{get:async()=>null,put:async()=>{}}};
 await refresh(env,{
  collectFn:async()=>({items:[a,unknown,removed],failed:[]}),
  synthesizeFn:async items=>{assert.deepEqual(items.map(item=>item.url),[a.url]);return null;},
 });
});

test("an incomplete Gemini brief can fall back, but a content block does not",async t=>{
 t.mock.method(console,"warn",()=>{});
 const env={GEMINI_API_KEY:"test-key"};
 const response=value=>async()=>Response.json(value);
 await assert.rejects(synthesize([a],env,response({candidates:[{finishReason:"MAX_TOKENS"}]})),/Incomplete synthesis/);
 assert.equal(await synthesize([a],env,response({candidates:[{finishReason:"SAFETY"}]})),null);
});

test("Gemini bad requests log safe categories and probe with synthetic text", async t=>{
 const warn=t.mock.method(console,"warn",()=>{});
 const requests=[];
 const fetcher=async (_url,request)=>{
  requests.push(JSON.parse(request.body));
  return requests.length===1
   ?Response.json({error:{status:"INVALID_ARGUMENT",message:"private provider detail"}},{status:400})
   :Response.json({error:{status:"FAILED_PRECONDITION",details:[{reason:"LOCATION_UNSUPPORTED"}]}},{status:400});
 };
 await assert.rejects(synthesize([a],{GEMINI_API_KEY:"test-key"},fetcher),/Synthesis unavailable/);
 assert.deepEqual(requests[1],{contents:[{parts:[{text:"Reply with OK."}]}]});
 assert.deepEqual(warn.mock.calls.map(call=>JSON.parse(call.arguments[0])),[
  {event:"gemini_http_error",status:400,providerStatus:"INVALID_ARGUMENT"},
  {event:"gemini_minimal_probe",status:400,providerStatus:"FAILED_PRECONDITION",reason:"LOCATION_UNSUPPORTED"},
 ]);
});
