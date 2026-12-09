import {isOfficialSource} from "../worker/enrichment.js";
import {correlate} from "../worker/intelligence.js";

export function reportEvidence(items){
  const related=new Map();
  const reported=items.filter(item=>item.status!=="ALLEGATION");
  for(const {identifier,evidence} of correlate(reported)){
    if(!identifier.startsWith("CVE-"))continue;
    const publishers=new Set(evidence.map(item=>item.source)).size;
    for(const {url} of evidence){
      if((related.get(url)?.publishers??0)<publishers)related.set(url,{identifier,publishers});
    }
  }
  return new Map(items.map(item=>{
    const match=related.get(item.url);
    if(item.status==="ALLEGATION")return [item.url,{label:"Preliminary claim",detail:"The report is flagged as an allegation or unconfirmed claim."}];
    if(isOfficialSource(item))return [item.url,{label:"Official source",detail:"Published on a recognized government or vendor site."}];
    if(match)return [item.url,{label:"Related CVE coverage",detail:`${match.publishers} publishers in this snapshot mention ${match.identifier}.`}];
    return [item.url,{label:"Publisher report",detail:"The linked publisher is the available evidence for this report."}];
  }));
}
