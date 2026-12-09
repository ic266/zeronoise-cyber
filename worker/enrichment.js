// Conservative, source-attributed assessments; not independent verification.
const primaryHosts = {"CISA":"cisa.gov","UK NCSC":"ncsc.gov.uk","Microsoft Security":"microsoft.com","Cisco Talos":"talosintelligence.com","AWS Security":"amazon.com"};
export function isOfficialSource(x){
 try{const u=new URL(x.url), h=primaryHosts[x.source];return !!h&&u.protocol==="https:"&&!u.username&&!u.password&&(u.hostname===h||u.hostname.endsWith("."+h));}catch{return false;}
}
export function enrich(x){
 const title=String(x.title??""), excerpt=String(x.excerpt??"");
 const text=title+" "+excerpt;
 const allegation=x.status==="ALLEGATION"||/\b(alleged|allegedly|unconfirmed|rumou?r|purported|claims? to|claims? that|reportedly)\b/i.test(text);
 const official=isOfficialSource(x);
 let severity="UNKNOWN",severityReason="No unambiguous CVSS base score in the supplied report.",severityEvidence=[];
 // Only use explicitly identified CVSS base scores; do not infer scores from alarming language.
 const matches=[...text.matchAll(/\bCVSS(?:\s+v?[234](?:\.\d)?)?\s+(?:base\s+)?score\s*(?:of\s+|[:=]\s*)?(\d+(?:\.\d+)?)(?![\d.])/gi)];
 const ids=new Set(text.match(/\bCVE-\d{4}-\d{4,}\b/gi)||[]);
 const scores=[...new Set(matches.map(m=>Number(m[1])))];
 if(!allegation&&scores.length===1&&scores[0]>=0&&scores[0]<=10&&ids.size===1){
  const score=scores[0];severity=score===0?"INFORMATIONAL":score<4?"LOW":score<7?"MODERATE":score<9?"HIGH":"CRITICAL";
  severityReason="Source-reported CVSS score "+score+" for the single named CVE; not a measure of organization-specific risk.";
  severityEvidence=[{url:x.url,quote:matches[0][0]}];
 }else if(allegation){severityReason="Allegation or preliminary reporting; no severity assigned by this rule.";}
 let confidence="UNVERIFIED",confidenceReason="Source reporting alone does not establish independent corroboration.";
 if(!allegation&&official&&excerpt.trim().length>=40){confidence="MODERATE";confidenceReason="Named government or vendor source on its recognized domain with a substantive excerpt. This is source provenance, not independent confirmation of every claim.";}
 if(allegation)confidenceReason="Allegation or preliminary claim; independent corroboration not established.";
 const access=x.publisherAccess==="FREE"||x.publisherAccess==="PAYWALLED"?x.publisherAccess:"UNKNOWN";
 return {...x,severity,confidence,paywall:access,assessment:{method:"rules-v1",severityReason,confidenceReason,severityEvidence,confidenceEvidence:[{url:x.url}],paywallReason:access==="UNKNOWN"?"RSS availability does not establish full-article access.":x.publisherAccessReason||"Publisher-declared article access metadata; not an independent access test."}};
}
