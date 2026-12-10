import test from "node:test";
import assert from "node:assert/strict";
import {countries,classifyFacets,withFacets,matchesFacets} from "../frontend/facets.js";
import {dateBounds} from "../frontend/filters.js";

test("country options cover the 249 ISO entries and Kosovo", () => {
  assert.equal(new Set(countries.map(([code]) => code)).size,250);
  assert.ok(countries.some(([code,name]) => code === "ST" && name.includes("Príncipe")));
});

test("country and role must match the same association", () => {
  const facets = classifyFacets({title:"Ransomware targeted Germany; suspected to originate from Russia"});
  assert.deepEqual(facets.countries.map(({code,role}) => [code,role]),[["DE","Target"],["RU","Suspected origin"]]);
  assert.equal(facets.countries[1].certainty,"uncertain");
  assert.deepEqual(facets.topics,["Ransomware","Malware"]);
  assert.ok(matchesFacets(facets,{countries:new Set(["DE"]),roles:new Set(["Target"])}));
  assert.ok(!matchesFacets(facets,{countries:new Set(["DE"]),roles:new Set(["Suspected origin"])}));
});

test("insufficient evidence is unknown and article edits invalidate cached facets", () => {
  const item = withFacets({title:"News from Germany"});
  assert.ok(matchesFacets(item.facets,{countries:new Set(["Unknown"]),actors:new Set(["Unknown"])}));
  assert.equal(withFacets({...item},item).facets,item.facets);
  assert.deepEqual(withFacets({...item,title:"Malware targeted Germany"},item).facets.topics,["Malware"]);
});

test("relative windows are rolling and a custom end date is inclusive in UTC", () => {
  const now = Date.parse("2026-12-10T01:00:00Z");
  assert.equal(dateBounds("24h","","",now)[0],now-86400000);
  assert.equal(dateBounds("7d","","",now)[0],now-7*86400000);
  assert.equal(dateBounds("30d","","",now)[0],now-30*86400000);
  assert.deepEqual(dateBounds("custom","2026-12-09","2026-12-09"),[
    Date.parse("2026-12-09"),Date.parse("2026-12-10"),
  ]);
});

test("negated exploitation and government involvement are not assigned", () => {
  const facets = classifyFacets({title:"Vulnerability not actively exploited. The government of Germany did not participate."});
  assert.deepEqual(facets.threatStatuses,[]);
  assert.deepEqual(facets.countries,[]);
});
