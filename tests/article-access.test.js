import test from "node:test";
import assert from "node:assert/strict";
import {checkArticleAccess} from "../scripts/article-access.js";
import {articleAccessKey} from "../worker/article-access.js";
import worker from "../worker/index.js";

const wired={source:"WIRED",url:"https://www.wired.com/story/example/",paywall:"UNKNOWN"};
const hackerNews={source:"The Hacker News",url:"https://thehackernews.com/2026/12/example.html",paywall:"UNKNOWN"};
const page=(html,status=200)=>async()=>new Response(html,{status,headers:{"content-type":"text/html"}});
const metadata=(value)=>`<script type="application/ld+json">{"@graph":[{"@type":"WebSite","isAccessibleForFree":true},{"@type":"NewsArticle","isAccessibleForFree":${value}}]}</script>`;

test("article-specific markup distinguishes free, paid, and unstated access",async()=>{
 assert.equal((await checkArticleAccess(wired,page(metadata(true)))).access,"FREE");
 assert.equal((await checkArticleAccess(wired,page(metadata(false)))).access,"PAYWALLED");
 assert.equal(await checkArticleAccess(wired,page("<title>Story preview</title>")),null);
 assert.equal(await checkArticleAccess(wired,page(metadata(true),403)),null);
 assert.equal(await checkArticleAccess({...wired,url:"https://www.wired.com.evil.example/story/"},page(metadata(true))),null);
});

test("a public article body can establish access while previews and hidden bodies cannot",async()=>{
 const paragraphs=`<p>${"Article content with multiple visible paragraphs. ".repeat(5)}</p>`.repeat(3);
 assert.equal((await checkArticleAccess(hackerNews,page(`<div id="articlebody">${paragraphs}</div>`))).access,"FREE");
 assert.equal(await checkArticleAccess(hackerNews,page(`<div hidden><div id="articlebody">${paragraphs}</div></div>`)),null);
 assert.equal(await checkArticleAccess(hackerNews,page(`<div id="articlebody">${paragraphs}</div><a>Subscribe to continue reading</a>`)),null);
});

test("the public feed and archive show only verified open reports from active sources",async()=>{
 const paid={...wired,url:"https://www.wired.com/story/paid/",paywall:"PAYWALLED"};
 const former={source:"404 Media",url:"https://www.404media.co/old/",paywall:"FREE"};
 const items=[wired,hackerNews,paid,former];
 const snapshot={updatedAt:new Date().toISOString(),items,failed:[former.source],
  sources:[{source:wired.source},{source:former.source}],
  correlations:[{identifier:"CVE-2026-1234",evidence:[{url:wired.url},{url:paid.url}]}],
  synthesis:{global:{summary:"Legacy coverage",evidence:[wired.url]}},
 };
 const checks={
  [wired.url]:{source:wired.source,access:"FREE",reason:"Article metadata."},
  [hackerNews.url]:{source:"Different publisher",access:"FREE",reason:"Unrelated check."},
  [paid.url]:{source:paid.source,access:"FREE",reason:"Conflicting check."},
 };
 const env={NEWS_KV:{get:async key=>key===articleAccessKey?{checks}:snapshot}};
 for(const path of ["/api/intel","/api/archive?day="+snapshot.updatedAt.slice(0,10)]){
  const response=await worker.fetch(new Request("https://example.com"+path),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.items.map(item=>item.url),[wired.url]);
  assert.equal(data.items[0].assessment.paywallReason,"Article metadata.");
  if(path==="/api/intel"){
   assert.deepEqual(data.failed,[]);
   assert.deepEqual(data.sources,[{source:wired.source}]);
   assert.deepEqual(data.correlations,[]);
   assert.equal(data.synthesis,null);
  }
 }
});
