import test from "node:test";import assert from "node:assert/strict";
import {evidenceFor,validateAnswer,buildBriefs,questions} from "../worker/analyst.js";
import {dayKey,archiveDates,archiveSnapshot} from "../worker/archive.js";
import {selectEvidence,synthesize} from "../worker/gemini.js";
import {correlate} from "../worker/intelligence.js";
import {refresh} from "../worker/index.js";
const a={title:"CVE-2026-1234",excerpt:"APT29 observed",url:"https://example.com/a",source:"A",topic:"Vulnerabilities",published:"2026-12-09T00:00:00Z"};
const b={...a,url:"https://example.org/b",source:"B",topic:"Cyber Intel"};
test("reject fabricated citation IDs",()=>assert.equal(validateAnswer({answer:"x",ids:[9]},[a]),null));
test("valid citations resolved to supplied URLs",()=>assert.equal(validateAnswer({answer:"x",ids:[0]},[a]).evidence[0].url,a.url));
test("correlation includes excerpt actor identifiers",()=>assert.ok(correlate([a,b]).some(x=>x.identifier==="APT29")));
test("related evidence excludes unrelated articles",()=>assert.equal(evidenceFor(a,[a,b,{...a,url:"https://other.com"}],correlate([a,b])).length,2));
test("brief generation bounded and cached",async()=>{let calls=0;const ask=async()=>{calls++;return {answer:"x",evidence:[],ai:true};};const items=[a,b,{...a,url:"https://third.com"}];const out=await buildBriefs(items,[],{}, {},ask);assert.equal(calls,2*questions.length);await buildBriefs(items,[],{},out,ask);assert.equal(calls,3*questions.length);});
test("invalid archive keys rejected",()=>{assert.equal(dayKey("../snapshot"),null);assert.equal(dayKey("2026-02-30"),null);assert.equal(archiveDates().length,30);});
test("archive merges and deduplicates",async()=>{let saved;const kv={get:async()=>({items:[a]}),put:async(k,v,o)=>{saved=JSON.parse(v);assert.equal(o.expirationTtl,30*86400);}};await archiveSnapshot(kv,{items:[a,b],updatedAt:a.published},Date.parse(a.published));assert.equal(saved.items.length,2);});
test("synthesis balances topics",()=>assert.equal(selectEvidence([a,a,a,b],2)[1].topic,b.topic));

test("refresh uses a validated Workers AI brief after Gemini fails",async t=>{
 t.mock.method(console,"error",()=>{});
 const diagnostics={};
 const AI={run:async (_model,request)=>{
  assert.equal(request.response_format.type,"json_schema");
  assert.deepEqual(Object.keys(request.response_format.json_schema.properties),["global"]);
  return {response:{global:{summary:"A source-linked defensive summary.",implications:"Review the vendor advisory for affected versions.",ids:[0]},topics:[{topic:a.topic,summary:"Invalid citation",ids:[9]}]}};
 }};
 const NEWS_KV={get:async()=>null,put:async()=>{}};
 const snapshot=await refresh({GEMINI_API_KEY:"test-key",AI,NEWS_KV},{
  now:Date.parse(a.published),diagnostics,collectFn:async()=>({items:[a],failed:[]}),
  synthesizeFn:async()=>{throw Error("Provider unavailable");},briefFn:async()=>({}),
 });
 assert.equal(diagnostics.gemini,"unavailable");
 assert.equal(diagnostics.synthesisProvider,"workers_ai");
 assert.deepEqual(snapshot.synthesis,{global:{summary:"A source-linked defensive summary.",implications:"Review the vendor advisory for affected versions.",evidence:[a.url]},topics:[]});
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
