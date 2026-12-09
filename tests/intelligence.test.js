import test from "node:test";import assert from "node:assert/strict";import {clean,safeUrl,topic,dedupe,correlate,classify} from "../worker/intelligence.js";
test("strip markup",()=>assert.equal(clean("<b>news</b>"),"news"));
test("reject unsafe links",()=>assert.equal(safeUrl("javascript:alert(1)"),null));
test("remove tracking",()=>assert.equal(safeUrl("https://example.com/x?utm_source=a#z"),"https://example.com/x"));
test("dedupe",()=>assert.equal(dedupe([{url:"a"},{url:"a"}]).length,1));
test("label allegations",()=>assert.equal(classify("Actor claims breach"),"ALLEGATION"));
test("topic",()=>assert.equal(topic("CVE-2026-1234"),"Vulnerabilities"));
test("correlation needs two sources",()=>{const a={title:"CVE-2026-1234",source:"A",url:"a"};assert.equal(correlate([a,a]).length,0);assert.equal(correlate([a,{...a,source:"B",url:"b"}]).length,1);});
