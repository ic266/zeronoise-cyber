import {execFileSync} from "node:child_process";
import {mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {articleAccessKey} from "../worker/article-access.js";
import {collectArticleAccess} from "./article-access.js";

const response=await fetch("https://z.zero-noise.workers.dev/api/intel",{signal:AbortSignal.timeout(15000)});
if(!response.ok)throw Error("ZeroNoise snapshot returned HTTP "+response.status);
const {items}=await response.json();
if(!Array.isArray(items)||!items.length)throw Error("ZeroNoise snapshot contains no articles");
const checks=await collectArticleAccess(items);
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
