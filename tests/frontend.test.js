import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {excerptText} from "../frontend/excerpts.js";
import {reportEvidence} from "../frontend/report-evidence.js";
import {groupReportsByTopic} from "../frontend/topics.js";

test("report evidence distinguishes provenance, shared CVEs, and preliminary claims", () => {
  const articles=[
    {source:"CISA",url:"https://www.cisa.gov/one",title:"CVE-2026-1234"},
    {source:"Publisher A",url:"https://a.example/two",title:"CVE-2026-1234 and APT29"},
    {source:"Publisher C",url:"https://c.example/three",title:"CVE-2026-1234",status:"ALLEGATION"},
    {source:"CISA",url:"https://example.com/four",title:"APT29"},
  ];
  const evidence=reportEvidence(articles);
  assert.deepEqual(articles.map(item=>evidence.get(item.url).label),["Official source","Related CVE coverage","Preliminary claim","Publisher report"]);
  assert.equal(evidence.get(articles[1].url).detail,"2 publishers in this snapshot mention CVE-2026-1234.");
});

test("source excerpts display punctuation and remove escaped feed markup", () => {
  assert.equal(excerptText("Microsoft &#8216;NemesIIS&#8217;"), "Microsoft ‘NemesIIS’");
  assert.equal(excerptText("&lt;p&gt;Apps &amp;quot;A&amp;quot; &amp;amp; B&lt;/p&gt;"), 'Apps "A" & B');
  assert.equal(excerptText("Versions &lt; 2.0"), "Versions < 2.0");
  assert.equal(excerptText(undefined), "");
});

test("dashboard can start without requesting a second JavaScript asset", async () => {
  const {metafile} = await build({
    entryPoints: ["frontend/app.js"],
    bundle: true,
    format: "esm",
    outfile: "public/app.js",
    metafile: true,
    write: false,
  });

  const entry = metafile.outputs["public/app.js"];
  assert.deepEqual(entry.imports, []);
  assert.ok(entry.inputs["frontend/topics.js"].bytesInOutput > 0);
});

test("reports follow the topic tabs and sort newest first within each group",()=>{
 const older={topic:"Vulnerabilities",published:"2026-12-08T00:00:00Z"};
 const newer={...older,published:"2026-12-09T00:00:00Z"};
 const threat={...older,topic:"Threats & Breaches"};
 const other={...older,topic:"Unknown"};
 assert.deepEqual(groupReportsByTopic([older,other,newer,threat],item=>item.topic),[
  ["Threats & Breaches",[threat]],["Vulnerabilities",[newer,older]],["Other",[other]],
 ]);
});
