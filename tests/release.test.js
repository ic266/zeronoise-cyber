import test from "node:test";import assert from "node:assert/strict";
import {dayKey,archiveDates,archiveSnapshot} from "../worker/archive.js";
import {selectEvidence,synthesize} from "../worker/gemini.js";
import {correlate} from "../worker/intelligence.js";
import {refresh} from "../worker/index.js";
const a={title:"CVE-2026-1234",excerpt:"APT29 observed",url:"https://example.com/a",source:"CISA",publisherAccess:"FREE",topic:"Vulnerabilities",published:"2026-12-09T00:00:00Z"};
const b={...a,url:"https://example.org/b",source:"Microsoft Security",topic:"Cyber Intel"};
test("correlation includes excerpt actor identifiers",()=>assert.ok(correlate([a,b]).some(x=>x.identifier==="APT29")));
test("invalid archive keys rejected",()=>{assert.equal(dayKey("../snapshot"),null);assert.equal(dayKey("2026-02-30"),null);});
test("archive dates respect the UTC start date and 30-day limit",()=>{
 assert.deepEqual(archiveDates(Date.parse("2026-12-08T23:59:59Z")),[]);
 assert.deepEqual(archiveDates(Date.parse("2026-12-10T00:00:00Z")),["2026-12-10","2026-12-09"]);
 const dates=archiveDates(Date.parse("2027-01-08T00:00:00Z"));
 assert.equal(dates.length,30);
 assert.equal(dates.at(-1),"2026-12-10");
});
test("archive merges and deduplicates",async()=>{let saved;const kv={get:async()=>({items:[a]}),put:async(k,v,o)=>{saved=JSON.parse(v);assert.equal(o.expirationTtl,30*86400);}};await archiveSnapshot(kv,{items:[a,b],updatedAt:a.published},Date.parse(a.published));assert.equal(saved.items.length,2);});
test("synthesis balances topics",()=>assert.equal(selectEvidence([a,a,a,b],2)[1].topic,b.topic));

const global={summary:"A source-linked defensive summary.",implications:"Review the vendor advisory for affected versions.",watch:"Look for revisions to the advisory."};

test("each refresh uses Workers AI first with all reports from active sources",async()=>{
 const diagnostics={};
 const unknown={...b,publisherAccess:"UNKNOWN"};
 const removed={...a,source:"404 Media",url:"https://www.404media.co/example/"};
 const AI={run:async (_model,request)=>{
  assert.equal(request.response_format.type,"json_schema");
  const evidence=JSON.parse(request.messages[1].content);
  assert.deepEqual(evidence.map(item=>item.source),[a.source,b.source]);
  const {summary,implications,watch}=global;
  return {response:{global:{developments:[{text:summary,id:1}],implications,watch}}};
 }};
 const prior={updatedAt:a.published,items:[a],failed:[],correlations:[],synthesis:{global:{...global,evidence:[a.url]},provider:"workers_ai",generatedAt:a.published}};
 const NEWS_KV={get:async()=>prior,put:async()=>{}};
 const updatedAt="2026-12-09T02:00:00.000Z";
 const snapshot=await refresh({GEMINI_API_KEY:"test-key",AI,NEWS_KV},{
  now:Date.parse(updatedAt),diagnostics,collectFn:async()=>({items:[a,unknown,removed],failed:[]}),
  synthesizeFn:async()=>assert.fail("Gemini should only run if Workers AI cannot produce a brief."),
 });
 assert.equal(diagnostics.gemini,"not_used");
 assert.equal(diagnostics.synthesisProvider,"workers_ai");
 assert.deepEqual(snapshot.synthesis,{global:{...global,developments:[{text:global.summary,url:b.url}],evidence:[b.url]},topics:[],generatedAt:updatedAt,provider:"workers_ai"});
});

test("Gemini supplies a fresh brief when Workers AI returns invalid output",async()=>{
 const env={AI:{run:async()=>({response:{}})},GEMINI_API_KEY:"test-key",NEWS_KV:{get:async()=>null,put:async()=>{}}};
 const snapshot=await refresh(env,{
  collectFn:async()=>({items:[a],failed:[]}),
  synthesizeFn:async items=>({global:{...global,evidence:[items[0].url]}}),
 });
 assert.equal(snapshot.synthesis.provider,"gemini");
 assert.equal(snapshot.synthesis.generatedAt,snapshot.updatedAt);
});

test("missing AI yields a fresh source digest with links to the current reports",async()=>{
 const env={NEWS_KV:{get:async()=>null,put:async()=>{}}};
 const snapshot=await refresh(env,{collectFn:async()=>({items:[b],failed:[]})});
 assert.equal(snapshot.synthesis.provider,"source_digest");
 assert.equal(snapshot.synthesis.generatedAt,snapshot.updatedAt);
 assert.deepEqual(snapshot.synthesis.global.evidence,[b.url]);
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
