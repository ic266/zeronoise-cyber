export const reportTopics=["Threats & Breaches","Cyber Intel","Vulnerabilities","Investigations","Enterprise Sec","Policy & Privacy","Other"];

export function groupReportsByTopic(items,category){
 const groups=new Map(reportTopics.map(name=>[name,[]]));
 for(const item of items){
  (groups.get(category(item))||groups.get("Other")).push(item);
 }
 return [...groups].filter(([,reports])=>reports.length).map(([name,reports])=>[
  name,reports.sort((a,b)=>Date.parse(b.published)-Date.parse(a.published)),
 ]);
}

export function topic(title){
 if(/CVE-|vulnerab|patch|zero.day|security update/i.test(title))return "Vulnerabilities";
 if(/ransomware|extortion|breach|data leak|stolen data|cyberattack/i.test(title))return "Threats & Breaches";
 if(/policy|privacy|regulat|legislat|surveillance|antitrust/i.test(title))return "Policy & Privacy";
 if(/investigat|arrest|indict|takedown|cybercrime|fraud|scam/i.test(title))return "Investigations";
 if(/malware|phishing|campaign|threat actor|espionage|nation.state|APT\b/i.test(title))return "Cyber Intel";
 if(/enterprise|cloud|endpoint|identity|network security|defen[cs]e|authentication/i.test(title))return "Enterprise Sec";
 return "Other";
}
