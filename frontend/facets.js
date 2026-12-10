import {decodeHTMLStrict} from "entities/decode";

const codes = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW";
const region = new Intl.DisplayNames(["en"], {type:"region"});
export const countries = codes.split(" ").map(code => [code, region.of(code)]).sort((a,b) => a[1].localeCompare(b[1]));

const rules = {
  topics: {
    "Ransomware": /\bransomware\b/i,
    "Malware": /\b(?:malware|botnet|infostealer|trojan|ransomware)s?\b/i,
    "Vulnerabilities": /\b(?:vulnerabilit(?:y|ies)|CVE-\d{4}-\d{4,}|zero.day)\b/i,
    "Data breaches": /\b(?:data breaches?|breached data|stolen customer data|data leak)s?\b/i,
    "Espionage": /\b(?:cyberespionage|espionage|spying)\b/i,
    "AI security": /\b(?:AI security|prompt injection|AI-powered cyberattacks?|AI models? security)\b/i,
    "Geopolitics": /\b(?:geopolitic\w*|cyber sanctions|diplomatic tensions)\b/i,
  },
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
    "Active exploitation": /\b(?:actively exploited|active exploitation|exploited in the wild)\b/i,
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

export function classifyFacets(article) {
  const text = decodeHTMLStrict([article.title,article.excerpt].filter(Boolean).join(". "));
  const facets = {version:1,countries:[]};
  const attributionUncertain = article.status === "ALLEGATION" ||
    /\b(?:suspected|possible|potential|alleg\w+|claims?|reportedly|unconfirmed|believed|may|might|could)\b/i.test(text);
  for (const [name, values] of Object.entries(rules)) {
    facets[name] = Object.entries(values).filter(([, pattern]) => {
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

export function withFacets(article, previous = article) {
  if (previous?.facets?.version === 1 && ["title","excerpt","status"].every(key => previous[key] === article[key])) {
    return {...article,facets:previous.facets};
  }
  return {...article,facets:classifyFacets(article)};
}

export function matchesFacets(facets, filters) {
  const matches = (selected, values) => !selected?.size || values.some(value => selected.has(value)) ||
    (!values.length && selected.has("Unknown"));
  for (const key of Object.keys(rules)) if (!matches(filters[key],facets[key])) return false;
  if (!filters.countries?.size && !filters.roles?.size) return true;
  if (!facets.countries.length) return matches(filters.countries,[]) && matches(filters.roles,[]);
  return facets.countries.some(({code,role}) => matches(filters.countries,[code]) && matches(filters.roles,[role]));
}
