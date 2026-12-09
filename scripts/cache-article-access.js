import {execFileSync} from "node:child_process";
import {mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {articleAccessKey} from "../worker/article-access.js";
import {feedSources} from "../worker/feeds.js";
import {collectArticleAccess} from "./article-access.js";

const raw=execFileSync("npx",["wrangler","kv","key","get","snapshot","--binding","NEWS_KV","--remote","--text"],{
 encoding:"utf8",maxBuffer:2000000,timeout:30000,
});
const {items}=JSON.parse(raw);
if(!Array.isArray(items)||!items.length)throw Error("ZeroNoise snapshot contains no articles");
const checks=await collectArticleAccess(items.filter(item=>feedSources.has(item.source)));
if(!Object.keys(checks).length)throw Error("No article access checks succeeded");

const directory=await mkdtemp(join(tmpdir(),"zeronoise-article-access-"));
try{
 const path=join(directory,"checks.json");
 await writeFile(path,JSON.stringify({checks}));
 execFileSync("npx",["wrangler","kv","key","put",articleAccessKey,"--path",path,"--binding","NEWS_KV","--remote","--ttl","43200"],{stdio:"inherit"});
 console.log("Updated access labels for "+Object.keys(checks).length+" articles");
}finally{
 await rm(directory,{recursive:true,force:true});
}
