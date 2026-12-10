import test from "node:test";
import assert from "node:assert/strict";
import {matchesFacets,withFacets} from "../frontend/facets.js";
import {classificationVersion} from "../frontend/topics.js";
import {parseFeed} from "../worker/feeds.js";
import {classifyWithAI} from "../worker/classification.js";
import worker,{refresh} from "../worker/index.js";

const iis = {
  source:"The Hacker News",
  title:"IIS2Bleed: Researchers Turn 7.5-Rated Windows Flaw Into Unauthenticated RCE on IIS Servers",
  excerpt:"A flaw in HTTP.sys, the Windows driver that answers web requests for IIS, can leak a server's memory. Researchers demonstrated the flaw in a lab. Microsoft fixed the flaw.",
  topic:"Other",
  facets:{version:1,topics:[],threatStatuses:[]},
  url:"https://thehackernews.com/2026/12/iis2bleed-researchers-turn-75-rated.html",
  published:"2026-12-09T07:04:21.000Z",
  status:"REPORTED",
};

test("IIS2Bleed leaves Other and the lab demonstration is not active exploitation",()=>{
  const report=withFacets(iis);
  assert.equal(report.topic,"Vulnerabilities");
  assert.deepEqual(report.classification.sections,["Vulnerabilities"]);
  assert.ok(matchesFacets(report.facets,{topics:new Set(["Vulnerabilities"])}));
  assert.deepEqual(report.classification.evidence,[{label:"Vulnerabilities",field:"title",quote:"Windows Flaw",method:"rules",confidence:"high"}]);
  assert.deepEqual(report.facets.threatStatuses,[]);
});

test("excerpt identifiers and publisher tags support multiple topics",()=>{
  const xml='<rss version="2.0"><channel><item><title>Incident update</title><link>https://example.com/report</link>'+
    '<pubDate>Wed, 09 Dec 2026 07:04:21 GMT</pubDate><description>Responders identified CVE–2026–12345.</description>'+
    '<category> RANSOMWARE </category><category>data-breach</category><category>ransomware</category></item></channel></rss>';
  const [article]=parseFeed(xml,"Example",Date.parse("2026-12-10T00:00:00Z"));
  const report=withFacets(article);
  assert.deepEqual(article.publisherTags,["ransomware","data breach"]);
  assert.deepEqual(report.classification.sections,["Vulnerabilities","Threats & Breaches"]);
  assert.deepEqual(report.facets.topics,["Ransomware","Vulnerabilities","Data breaches"]);
  assert.ok(report.classification.evidence.some(item=>item.quote==="CVE-2026-12345" && item.field==="excerpt"));
  assert.ok(report.classification.evidence.some(item=>item.label==="Ransomware" && item.method==="publisher"));
});

test("active exploitation requires an affirmative observed statement",()=>{
  for (const text of [
    "The flaw was not actively exploited.",
    "None of them have been exploited in the wild.",
    "The flaw could be exploited in the wild.",
    "Whether the flaw was actively exploited remains unclear.",
    "Researchers demonstrated in a lab how the flaw could be exploited in the wild.",
    "The vendor warns of an active exploitation risk.",
    "The claim that the flaw was actively exploited remains unconfirmed.",
    "The report explains how the Known Exploited Vulnerabilities Catalog is maintained.",
  ]) {
    assert.ok(!withFacets({...iis,excerpt:text}).facets.threatStatuses.includes("Active exploitation"),text);
  }
  for (const title of [
    "Active exploitation of vulnerability affecting Microsoft .NET Framework ASP.NET",
    "Critical Microsoft flaw under active exploitation",
    "CISA adds a vulnerability to its Known Exploited Vulnerabilities (KEV) Catalog",
  ]) {
    assert.ok(withFacets({...iis,title}).facets.threatStatuses.includes("Active exploitation"),title);
  }
  const excerpt="The vendor confirmed CVE-2026-12345 was exploited in the wild.";
  const report=withFacets({...iis,excerpt});
  assert.deepEqual(report.facets.threatStatuses,["Active exploitation"]);
  assert.equal(report.facets.threatStatusEvidence[0].quote,excerpt);
  assert.deepEqual(withFacets({...iis,excerpt,status:"ALLEGATION"}).facets.threatStatuses,[]);
});

test("AI fallback accepts allowlisted subject labels with exact quotes and cannot set threat status",async()=>{
  const report=withFacets({title:"Incident update",excerpt:"Researchers uncovered covert access to diplomatic communications."});
  const results=await classifyWithAI([report],{run:async()=>({response:{reports:{0:[
    {label:"Espionage",quote:"covert access to diplomatic communications"},
    {label:"Vulnerabilities",quote:"fabricated security flaw"},
    {label:"Active exploitation",quote:"Researchers uncovered covert access"},
  ]}}})});
  const [classified]=results;
  assert.equal(classified.topic,"Cyber Intel");
  assert.deepEqual(classified.facets.topics,["Espionage"]);
  assert.deepEqual(classified.facets.threatStatuses,[]);
  assert.equal(classified.classification.evidence[0].method,"ai");
  assert.strictEqual(withFacets({...report},classified).classification,classified.classification);
  assert.equal(withFacets({...report,excerpt:"A different story."},classified).topic,"Other");
  assert.strictEqual((await classifyWithAI([report],{run:async()=>{throw Error("offline");}}))[0],report);
  assert.equal(withFacets({title:"Routine newsletter"}).topic,"Other");
});

test("AI requires a response slot per report and keeps a missing slot eligible for review",async()=>{
  const first=withFacets({title:"Morning update",excerpt:"Analysts documented covert collection of diplomatic correspondence."});
  const second=withFacets({title:"Evening update",excerpt:"Analysts reported a separate matter."});
  const reviewed=await classifyWithAI([first,second],{run:async (_model,request)=>{
    assert.deepEqual(request.response_format.json_schema.properties.reports.required,["0","1"]);
    return {response:{reports:{0:[{label:"Espionage",quote:"covert collection of diplomatic correspondence"}]}}};
  }});
  assert.equal(reviewed[0].topic,"Cyber Intel");
  assert.equal(reviewed[0].classification.aiReviewed,true);
  assert.strictEqual(reviewed[1],second);
});

test("refresh classifies before synthesis and persists live, current-day and historical reports",async()=>{
  const now=Date.parse("2026-12-10T08:00:00Z");
  const day="2026-12-09";
  const currentDay="2026-12-10";
  const updatedAt="2026-12-09T23:00:00.000Z";
  const key="archive:"+day;
  const expiration=1799445619;
  const records=new Map([[key,{day,updatedAt,items:[iis]}]]);
  const writes=[];
  const env={NEWS_KV:{
    get:async key=>records.get(key),
    list:async()=>({keys:[{name:key,expiration}]}),
    put:async (key,value,options)=>{records.set(key,JSON.parse(value));writes.push({key,options});},
  },GEMINI_API_KEY:"test"};
  const result=await refresh(env,{now,collectFn:async()=>({items:[iis,iis],failed:[]}),synthesizeFn:async items=>{
    assert.deepEqual(items.map(item=>item.topic),["Vulnerabilities"]);
    return {global:{evidence:[iis.url]}};
  }});
  assert.equal(result.synthesis.provider,"gemini");
  assert.equal(records.get("snapshot").items.length,1);
  assert.equal(records.get("archive:"+currentDay).items[0].topic,"Vulnerabilities");
  assert.equal(records.get(key).items[0].topic,"Vulnerabilities");
  assert.equal(records.get(key).updatedAt,updatedAt);
  assert.deepEqual(writes.at(-1),{key,options:{expiration,metadata:{classificationVersion}}});
});

test("legacy snapshots expose corrected classification immediately, before any refresh",async()=>{
  const env={NEWS_KV:{get:async()=>({day:"2026-12-09",updatedAt:iis.published,failed:[],correlations:[],items:[iis]})}};
  const response=await worker.fetch(new Request("https://example.com/api/intel"),env);
  assert.equal(response.status,200);
  const {items}=await response.json();
  assert.equal(items[0].topic,"Vulnerabilities");
  assert.equal(items[0].classification.version,classificationVersion);
});
