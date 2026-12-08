export function clean(value, max=1200) {
 return String(value??"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim().slice(0,max);
}
export function safeUrl(value) {
 try { const u=new URL(value); if(u.protocol!=="https:" || u.username || u.password) return null;
 u.hash=""; for(const k of [...u.searchParams.keys()]) if(/^utm_|^(fbclid|gclid)$/i.test(k)) u.searchParams.delete(k); return u.href;
 } catch { return null; }
}
export function topic(title) {
 if(/CVE-|vulnerab|patch|zero.day/i.test(title)) return "Vulnerabilities";
 if(/ransomware|extortion/i.test(title)) return "Ransomware";
 if(/breach|leak/i.test(title)) return "Data breaches";
 if(/malware|phishing|campaign|threat actor/i.test(title)) return "Threat campaigns";
 return "Other";
}
export function dedupe(items) {
 const seen=new Set(); return items.filter(x=>{const k=x.url;if(!k||seen.has(k))return false;seen.add(k);return true;});
}
export function correlate(items) {
 const groups=new Map();
 for(const x of items) for(const id of new Set(x.title.match(/CVE-\d{4}-\d{4,}/gi)||[])) {
 const k=id.toUpperCase(); if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);
 }
 return [...groups].filter(([,v])=>new Set(v.map(x=>x.source)).size>1).map(([identifier,v])=>({identifier,strength:"Shared identifier; independence unverified",evidence:v.map(x=>({title:x.title,url:x.url,source:x.source}))}));
}
export function classify(title) {return /alleg|rumou?r|unconfirm|claims?|purported/i.test(title)?"ALLEGATION":"REPORTED";}
