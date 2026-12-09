import {selectEvidence} from "./gemini.js";
import {decodeHTMLStrict} from "entities/decode";

export function sourceDigest(items,updatedAt){
 if(!items.length)return null;
 const reports=selectEvidence(items,3);
 const headlines=reports.map(item=>item.source+": "+decodeHTMLStrict(item.title));
 return {
  provider:"source_digest",
  generatedAt:updatedAt,
  global:{
   summary:headlines.join("\n"),
   implications:"Check the linked reports for affected products and compare them with your inventory. Prioritize relevant vendor or government advisories.",
   watch:"Watch for revised advisories, affected-version updates, or further corroboration from the linked sources.",
   evidence:reports.map(item=>item.url),
  },
 };
}
