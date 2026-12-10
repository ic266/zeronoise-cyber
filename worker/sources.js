export const feeds=[
 ["CISA","https://www.cisa.gov/cybersecurity-advisories/all.xml"],
 ["SecurityWeek","https://www.securityweek.com/feed/"],
 ["The Hacker News","https://feeds.feedburner.com/TheHackersNews"],
 ["KrebsOnSecurity","https://krebsonsecurity.com/feed/"],
 ["Dark Reading","https://www.darkreading.com/rss.xml"],
 ["WIRED","https://www.wired.com/feed/category/security/latest/rss"],
 ["BleepingComputer","https://www.bleepingcomputer.com/feed/"],
 ["The Record","https://therecord.media/feed"],
 ["CyberScoop","https://cyberscoop.com/feed/"],
 ["Microsoft Security","https://www.microsoft.com/en-us/security/blog/feed/"],
 ["Cisco Talos","https://blog.talosintelligence.com/rss/"],
 ["SANS Internet Storm Center","https://isc.sans.edu/rssfeed.xml"],
 ["UK NCSC","https://www.ncsc.gov.uk/api/1/services/v1/all-rss-feed.xml"],
 ["Schneier on Security","https://www.schneier.com/feed/atom/"],
 ["AWS Security","https://aws.amazon.com/blogs/security/feed/"],
];
export const feedSources=new Set(feeds.map(([source])=>source));
