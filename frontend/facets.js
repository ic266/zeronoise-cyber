import {classificationVersion,withTopics,topicRules,normalizedText} from "./topics.js";

const codes = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW";
const region = new Intl.DisplayNames(["en"], {type:"region"});
export const countries = codes.split(" ").map(code => [code, region.of(code)]).sort((a,b) => a[1].localeCompare(b[1]));

const rules = {
  topics: topicRules,
  actors: {
    "APT groups": /\b(?:APT\d+|APT groups?|advanced persistent threat groups?)\b/i,
    "State-sponsored actors": /\b(?:state.sponsored|state.backed|nation.state)\s+(?:threat actors?|actors?|groups?|hackers?)\b/i,
    "Cybercriminals": /\b(?:cybercriminals?|ransomware gangs?|cybercrime gangs?)\b/i,
    "Hacktivists": /\bhacktivis(?:ts?|m)\b/i,
  },
  industries: {
    "Defense": /\bdefen[cs]e (?:sector|industr\w+|contractors?|firms?)\b/i,
    "Government": /\bgovernment (?:agenc\w+|sector|networks?|ministr\w+)\b/i,
    "Healthcare": /\b(?:healthcare|health care|hospitals?)\b/i,
    "Energy": /\b(?:energy (?:sector|companies|infrastructure)|power grids?)\b/i,
    "Finance": /\b(?:financial (?:services|institutions?|sector)|banks|banking)\b/i,
    "Technology": /\b(?:tech(?:nology)? (?:sector|companies|company|firm)|software (?:vendors?|companies))\b/i,
  },
  threatStatuses: {
    "Active exploitation": /(?:^active exploitation of\b|\b(?:under active exploitation|evidence of active exploitation|actively exploit(?:ed|ing)|exploit(?:ed|ing) in the wild|active exploitation (?:was |is |has been )?(?:observed|confirmed|detected|documented)|(?:confirmed|observed|detected|documented) active exploitation|(?:added|adds|listed|lists) [^.;!?]{0,100}?(?:to|in) (?:the |its )?(?:known exploited vulnerabilities(?: \(KEV\))?|KEV) catalog)\b)/i,
    "Emerging threat": /\b(?:emerging threat|new (?:malware|ransomware) (?:campaign|strain|variant))\b/i,
    "Disclosed vulnerability": /\b(?:disclosed (?:a |the )?vulnerabilit(?:y|ies)|vulnerabilit(?:y|ies) (?:was |were )?disclosed|security advisory for CVE-)\b/i,
    "Mitigated": /\b(?:attack (?:was |has been )?mitigated|exploitation (?:was |has been )?blocked|incident (?:was |has been )?contained)\b/i,
  },
};

export const involvement = ["Target","Suspected origin","Affected country","Government involvement"];
export const facetValues = Object.fromEntries(Object.entries(rules).map(([key, values]) => [key, Object.keys(values)]));

const escapePattern = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const aliases = {US:["United States of America","United States","U.S."], GB:["United Kingdom","U.K."], KR:["South Korea"], KP:["North Korea"], CZ:["Czechia","Czech Republic"], TW:["Taiwan"], TR:["Türkiye","Turkey"]};
const countryCodes = new Map(countries.flatMap(([code, name]) => (aliases[code] || [name]).map(value => [value.toLowerCase(),code])));
const countryPattern = [...countryCodes.keys()].sort((a,b) => b.length-a.length).map(escapePattern).join("|");
const countryRules = [
  ["Target", new RegExp("\\btarget(?:s|ed|ing)? (?:organizations? in |entities in |networks in )?(" + countryPattern + ")(?![\\p{L}\\p{N}])", "giu")],
  ["Affected country", new RegExp("\\b(?:affected|impacted) (?:organizations? in |entities in |networks in )?(" + countryPattern + ")(?![\\p{L}\\p{N}])", "giu")],
  ["Suspected origin", new RegExp("\\b(?:suspected (?:to originate |to be operating )?from|believed to originate from|suspected origin (?:is|in)) (" + countryPattern + ")(?![\\p{L}\\p{N}])", "giu")],
  ["Government involvement", new RegExp("\\b(?:government of (" + countryPattern + ") (?:participated|sponsored|ordered|conducted)|(" + countryPattern + ") government (?:participated|sponsored|ordered|conducted))\\b", "giu")],
];

function qualified(text,index) {
  const prefix = text.slice(Math.max(0,index-70),index);
  return /\b(?:not|no|never|without|could|might|may|potential)\b[^.;!?]*$/i.test(prefix);
}

function activeExploitation(article,pattern) {
  if (article.status === "ALLEGATION") return null;
  const uncertainty = /\b(?:no|none|neither|not|never|without|yet to be|whether|if|can|could|may|might|would|potential(?:ly)?|suspect\w*|unconfirm\w*|alleg\w*|claims?|reports? of|simulation|proof[- ]of[- ]concept|PoC|lab(?:oratory)?|demo(?:nstrat\w*)?|test environment|unknown|unverified|denied|ruled out|false|unclear|uncertain|no evidence)\b/i;
  for (const field of ["title","excerpt"]) {
    const clauses = normalizedText(article[field]).split(/[;!?]|[.]\s+|\b(?:but|however|whereas)\b/i);
    for (const raw of clauses) {
      const clause = raw.trim();
      if (pattern.test(clause) && !uncertainty.test(clause)) {
        return {label:"Active exploitation",field,quote:clause,method:"rules",confidence:"source-reported"};
      }
    }
  }
  return null;
}

export function classifyFacets(input) {
  const article = withTopics(input);
  const text = [article.title,article.excerpt].filter(Boolean).map(normalizedText).join(". ");
  const facets = {version:classificationVersion,countries:[],topics:article.classification.topics,threatStatusEvidence:[]};
  const attributionUncertain = article.status === "ALLEGATION" ||
    /\b(?:suspected|possible|potential|alleg\w+|claims?|reportedly|unconfirmed|believed|may|might|could)\b/i.test(text);
  for (const name of ["actors","industries","threatStatuses"]) {
    facets[name] = Object.entries(rules[name]).filter(([label,pattern]) => {
      if (label === "Active exploitation") {
        const evidence = activeExploitation(article,pattern);
        if (evidence) facets.threatStatusEvidence.push(evidence);
        return Boolean(evidence);
      }
      if (name !== "threatStatuses") return pattern.test(text);
      const matches = text.matchAll(new RegExp(pattern.source,"gi"));
      return [...matches].some(match => !qualified(text,match.index));
    }).map(([label]) => label);
  }
  for (const [role, pattern] of countryRules) {
    for (const match of text.matchAll(pattern)) {
      const code = countryCodes.get((match[1] || match[2]).toLowerCase());
      if (role !== "Suspected origin" && qualified(text,match.index)) continue;
      const uncertain = role === "Suspected origin" || attributionUncertain;
      const certainty = uncertain ? "uncertain" : "reported";
      if (!facets.countries.some(entry => entry.code === code && entry.role === role && entry.certainty === certainty)) {
        facets.countries.push({code,role,certainty});
      }
    }
  }
  return facets;
}

export function withFacets(article,previous=article) {
  const classified = withTopics(article,previous);
  if (previous?.facets?.version===classificationVersion && previous.status===classified.status &&
      previous.classification===classified.classification) {
    return {...classified,facets:previous.facets};
  }
  return {...classified,facets:classifyFacets(classified)};
}

export function matchesFacets(facets, filters) {
  const matches = (selected, values) => !selected?.size || values.some(value => selected.has(value)) ||
    (!values.length && selected.has("Unknown"));
  for (const key of Object.keys(rules)) if (!matches(filters[key],facets[key])) return false;
  if (!filters.countries?.size && !filters.roles?.size) return true;
  if (!facets.countries.length) return matches(filters.countries,[]) && matches(filters.roles,[]);
  return facets.countries.some(({code,role}) => matches(filters.countries,[code]) && matches(filters.roles,[role]));
}
