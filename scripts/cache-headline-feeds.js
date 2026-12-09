import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {boundedText,indexedFeedKey,indexedFeeds,parseFeed} from "../worker/feeds.js";

const results=await Promise.allSettled(indexedFeeds.map(async ([source,url])=>{
 const response=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:"error"});
 if(!response.ok)throw Error(source+" headline index returned HTTP "+response.status);
 const raw=await boundedText(response);
 parseFeed(raw,source);
 const path=join(tmpdir(),indexedFeedKey(source));
 await writeFile(path,raw);
 execFileSync("npx",["wrangler","kv","key","put",indexedFeedKey(source),"--path",path,"--binding","NEWS_KV","--remote","--ttl","43200"],{stdio:"inherit"});
}));
for(const result of results){
 if(result.status==="rejected")console.error(result.reason.message);
}
if(results.some(result=>result.status==="rejected"))process.exitCode=1;
