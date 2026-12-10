import {excerptText} from "./excerpts.js";

export const reportTopics = ["Threats & Breaches","Cyber Intel","Vulnerabilities","Investigations","Enterprise Sec","Policy & Privacy","Other"];
export const classificationVersion = 3;

const vulnerability = /\b(?:CVE-\d{4}-\d{4,}|CVSS(?:\s+v?[234](?:\.\d)?)?\s*(?:base\s+)?(?:score\s*)?(?:of\s+|[:=]\s*)?\d+(?:\.\d+)?\b|vulnerabilit(?:y|ies)|(?:zero|0)[- ]day|patch tuesday|security (?:update|patch|advisory|flaw)s?|(?:[\d.]+-rated|Windows|Linux|software|firmware|authentication|security|memory corruption) (?:flaws?|bugs?)|patch(?:es|ed|ing)? (?:your |an? |the )?(?:critical |security )?(?:flaw|bug|Microsoft IIS servers?)|remote code execution (?:flaw|bug))\b/i;
const reportRules = [
  ["Vulnerabilities",vulnerability],
  ["Threats & Breaches",/\b(?:ransomware|extortion|data breach(?:es)?|breach(?:ed|es)?|data leaks?|stolen data|credential theft|cyberattacks?)\b/i],
  ["Policy & Privacy",/\b(?:policy|privacy|sanctions|ransom payments|mandatory incident reporting|regulat\w+|legislat\w+|surveillance|antitrust)\b/i],
  ["Investigations",/\b(?:investigat\w+|arrest\w*|indict\w*|takedowns?|cybercrime|fraud|scams?)\b/i],
  ["Cyber Intel",/\b(?:malware|phishing|exploit kits?|campaigns?|threat actors?|espionage|nation[- ]state|APT\d*)\b/i],
  ["Enterprise Sec",/\b(?:enterprise|cloud security|endpoint security|identity security|network security|defen[cs]e|authentication|cryptograph\w*|threat hunting|access reviews?|one[- ]time passcodes?)\b/i],
];
export const topicRules = {
  "Ransomware": /\bransomware\b/i,
  "Malware": /\b(?:malware|botnet|infostealer|trojan|ransomware)s?\b/i,
  "Vulnerabilities": vulnerability,
  "Data breaches": /\b(?:data breach(?:es)?|breached data|stolen customer data|data leaks?)\b/i,
  "Espionage": /\b(?:cyberespionage|espionage|spying)\b/i,
  "AI security": /\b(?:AI security|prompt[- ]injection|AI[- ]powered (?:cyber)?attacks?|AI[- ]driven attackers?|AI models? security)\b/i,
  "Geopolitics": /\b(?:geopolitic\w*|cyber sanctions|diplomatic tensions)\b/i,
};
const tags = {
  vulnerability: "Vulnerabilities", vulnerabilities: "Vulnerabilities", "security vulnerabilities": "Vulnerabilities",
  "security advisory": "Vulnerabilities", "security updates": "Vulnerabilities", "zero day": "Vulnerabilities", "0 day": "Vulnerabilities", cve: "Vulnerabilities",
  ransomware: "Ransomware", malware: "Malware", breach: "Data breaches", "data breach": "Data breaches",
  "data breaches": "Data breaches", cyberespionage: "Espionage", "cyber espionage": "Espionage", espionage: "Espionage",
  "ai security": "AI security", geopolitics: "Geopolitics",
};
export const reportForFacet = {
  Ransomware:"Threats & Breaches", Malware:"Cyber Intel", Vulnerabilities:"Vulnerabilities",
  "Data breaches":"Threats & Breaches", Espionage:"Cyber Intel", "AI security":"Enterprise Sec", Geopolitics:"Policy & Privacy",
};

export function normalizedText(value) {
  return excerptText(String(value??"")).normalize("NFKC")
    .replace(/[\u2010-\u2015\u2212]/g,"-").replace(/\s+/g," ").trim();
}

export function publisherTags(values) {
  const clean = values.map(value=>normalizedText(String(value??"").slice(0,400))
    .replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim().slice(0,80).toLowerCase().replace(/[-_]+/g," ").trim());
  return [...new Set(clean.filter(Boolean))].slice(0,12);
}

export function classifyTopics(article) {
  const articleFields = ["title","excerpt"].map(field=>[field,normalizedText(article[field])]);
  const evidence = [];
  const sections = new Set();
  const topics = new Set();
  const add = (target,label,field,quote) => {
    if (target.has(label)) return;
    target.add(label);
    if (!evidence.some(item=>item.label===label)) {
      evidence.push({label,field,quote,method:field==="publisherTags"?"publisher":"rules",confidence:field==="title"?"high":"moderate"});
    }
  };
  // Headline context leads, with direct vulnerability indicators taking precedence over incidental categories.
  for (const [field,text] of articleFields) {
    for (const [section,pattern] of reportRules) {
      const match = text.match(pattern);
      if (match) add(sections,section,field,match[0]);
    }
    for (const [label,pattern] of Object.entries(topicRules)) {
      const match = text.match(pattern);
      if (!match) continue;
      add(topics,label,field,match[0]);
      add(sections,reportForFacet[label],field,match[0]);
    }
  }
  for (const tag of article.publisherTags??[]) {
    if (!Object.hasOwn(tags,tag)) continue;
    const label = tags[tag];
    add(topics,label,"publisherTags",tag);
    add(sections,reportForFacet[label],"publisherTags",tag);
  }
  const primary = sections.has("Vulnerabilities") ? "Vulnerabilities" : [...sections][0]??"Other";
  return {version:classificationVersion,primary,sections:sections.size?[primary,...[...sections].filter(section=>section!==primary)]:["Other"],
    topics:Object.keys(topicRules).filter(label=>topics.has(label)),evidence};
}

export function topic(title) {
  return classifyTopics({title}).primary;
}

export function withTopics(article,previous=article) {
  const unchanged = previous?.classification?.version===classificationVersion
    && previous.title===article.title && previous.excerpt===article.excerpt && previous.status===article.status
    && JSON.stringify(previous.publisherTags??[])===JSON.stringify(article.publisherTags??[]);
  const classification = unchanged?previous.classification:classifyTopics(article);
  return {...article,topic:classification.primary,classification};
}
