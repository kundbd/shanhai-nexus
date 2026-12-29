import assert from "node:assert/strict";
import test from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { adminOverview } from "../../lib/directory/admin-read";
import { intakeSubmission,recordCoverage,coverageRuns } from "../../lib/directory/coverage";
import { all,one,openDirectory } from "../../lib/directory/db";
import { importPath,previewPage } from "../../lib/directory/import-queue";
import { approveItems,createImport,duplicateTarget,getBatch,holdCandidate,publishBatch,reviseItem } from "../../lib/directory/imports";
import { planStorefrontRepairs,repairStorefrontImports } from "../../lib/directory/repair-storefront-imports";
import { reviewNextMerchantSubmission } from "../../lib/directory/merchant-submission-review";
import { importStorefronts } from "../../lib/directory/storefront-import";

const actor="fixture-editor";
const shop=(handle:string)=>"https://wzyp.cn/shop/"+handle;
const price={plan:"ChatGPT Plus 月卡",price:"26.09",period:"1个月",confirmed:true};
function submit(db:DatabaseSync,url:string,name="样例小店") {
  return Number(db.prepare(`INSERT INTO submissions(kind,url,body,submitted_at,merchant_name,merchant_category,publication_consent)
    VALUES ('site',?,'private','2026-01-01',?,'ai-topup',1)`).run(url,name).lastInsertRowid);
}
function intake(db:DatabaseSync,handle:string) {
  const url=shop(handle);
  const id=submit(db,url);
  const batch=intakeSubmission(db,id,url,actor).batch_id!;
  return getBatch(batch,db)[0];
}

test("a single source can import independent platform shops, but canonical aliases and retries stay duplicates",()=>{
  using db=openDirectory(":memory:",false);
  const source={pipeline:"ai-retail",access:"licensed",source_name:"许可清单",source_url:"https://shop-feed.org/catalog",evidence_url:"https://shop-feed.org/license"};
  const run=recordCoverage(db,source,JSON.stringify(["AA","Ab","ab"].map(handle=>({
    url:shop(handle)+"/?ref=1",source_url:shop(handle),category:"ai-topup",name:"同名店铺",
  }))),"json",actor);
  const rows=getBatch(run.batch_id!,db);
  assert.deepEqual(rows.map(i=>i.state),["ready","ready","ready"]);
  assert.deepEqual(rows.map(i=>JSON.parse(i.payload).url),[shop("AA"),shop("Ab"),shop("ab")]);
  assert.equal(coverageRuns(db)[0].unique_hosts,3);
  const batch=createImport(db,"https://pay.ldxp.cn/shop/Ab/?campaign=other\nhttps://wzyp.cn/\nhttps://wzyp.cn/item/Ab","urls",actor);
  const [alias,root,product]=getBatch(batch,db);
  assert.equal(alias.state,"duplicate");
  assert.equal(root.state,"failed");
  assert.equal(product.state,"failed");
  const original=duplicateTarget(db,alias);
  assert.ok(original&&"id" in original&&original.id===rows[1].id);
  reviseItem(db,alias.id,alias.payload,actor,true);
  assert.equal(getBatch(batch,db)[0].state,"duplicate");
  assert.equal(one<{action:string}>(db,"SELECT action FROM audit_log WHERE entity='import_items' ORDER BY id DESC LIMIT 1")?.action,"duplicate");
  assert.equal(approveItems(db,run.batch_id!,[rows[0].id],actor).count,0);
});

test("submitted shop evidence stays bound to a single seller through approval, publication and later imports",()=>{
  using db=openDirectory(":memory:",false);
  const id=submit(db,shop("Alpha"));
  assert.throws(()=>intakeSubmission(db,id,shop("Beta"),actor),/同一家/);
  const batch=intakeSubmission(db,id,shop("Alpha"),actor).batch_id!;
  const [first]=getBatch(batch,db);
  const other=intake(db,"Beta");
  assert.equal(other.state,"ready");
  assert.throws(()=>reviseItem(db,first.id,first.payload,actor,true),/公开商品/);
  assert.throws(()=>reviseItem(db,first.id,first.payload,actor,true,false,{...price,price:"0.001"}),/两位/);
  assert.throws(()=>reviseItem(db,first.id,JSON.stringify({...JSON.parse(first.payload),url:shop("Hijack")}),actor,true,false,price),/不一致/);
  assert.throws(()=>reviseItem(db,first.id,JSON.stringify({...JSON.parse(first.payload),source_url:shop("Beta")}),actor,true,false,price),/同一家/);
  reviseItem(db,first.id,first.payload,actor,true,false,price);
  assert.equal(getBatch(batch,db)[0].state,"approved");
  assert.equal(publishBatch(db,batch,actor,[other.id]),0);
  assert.equal(publishBatch(db,batch,actor,[first.id]),1);
  assert.equal(publishBatch(db,batch,actor),0);
  assert.equal(getBatch(other.batch_id,db)[0].state,"ready");
  const saved=getBatch(batch,db)[0];
  assert.equal(one(db,"SELECT 1 FROM site_domains WHERE domain='wzyp.cn'"),undefined);
  assert.equal(one<{website:string}>(db,"SELECT website FROM sites WHERE id=?",saved.site_id)?.website,shop("Alpha"));
  assert.equal(one<{amount_minor:number}>(db,"SELECT amount_minor FROM price_records WHERE site_id=?",saved.site_id)?.amount_minor,2609);
  assert.equal(one<{site_id:number}>(db,"SELECT site_id FROM submissions WHERE id=?",id)?.site_id,saved.site_id);
  const dup=intake(db,"Alpha");
  assert.equal(dup.state,"duplicate");
  assert.equal((duplicateTarget(db,dup) as {site_id:number}).site_id,saved.site_id);
  assert.deepEqual(all(db,"PRAGMA foreign_key_check"),[]);
});

test("legacy approvals survive repair, genuine duplicates stay blocked, and reruns are inert",()=>{
  using db=openDirectory(":memory:",false);
  const rows=Array.from({length:8},(_,i)=>intake(db,"legacy"+i));
  for (const [index,row] of rows.entries()) {
    const data=JSON.parse(row.payload);
    db.prepare("UPDATE import_items SET payload=?,state=?,discovery_key=?,message=? WHERE id=?").run(
      JSON.stringify({...data,url:"https://wzyp.cn/"}),index?"duplicate":"approved",JSON.stringify([data.discovery_name,"wzyp.cn"]),
      index?"域名已收录或已在审核队列。":"",row.id);
  }
  importStorefronts(db,[{name:"已收录的店",website:shop("legacy7"),sourceUrl:shop("legacy7"),category:"ai-topup",
    observedAt:"2026-01-01T00:00:00.000Z",offers:[{plan:"套餐",period:"月",cnyMinor:2500}]}]);
  const ids=rows.slice(0,7).map(row=>row.id);
  assert.equal(planStorefrontRepairs(db).length,7);
  assert.throws(()=>repairStorefrontImports(db,[...ids,rows[7].id],actor),/重新预览/);
  assert.equal(planStorefrontRepairs(db).length,7);
  repairStorefrontImports(db,ids,actor);
  assert.deepEqual(planStorefrontRepairs(db),[]);
  assert.equal(adminOverview(db).imports,6);
  assert.equal(adminOverview(db).approved,1);
  assert.equal(previewPage(db,0,"duplicate",1).matching,1);
  const old=rows[0];
  assert.equal(publishBatch(db,old.batch_id,actor),0);
  assert.equal(getBatch(old.batch_id,db)[0].state,"approved");
  assert.equal(one(db,"SELECT 1 FROM site_domains WHERE domain='wzyp.cn'"),undefined);
  const restored=getBatch(rows[6].batch_id,db)[0];
  assert.equal(JSON.parse(restored.payload).url,shop("legacy6"));
  reviseItem(db,restored.id,restored.payload,actor,true,false,price);
  assert.equal(publishBatch(db,restored.batch_id,actor),1);
  assert.equal(one<{n:number}>(db,"SELECT count(*) n FROM audit_log WHERE action='restore_storefront_link'")?.n,7);
});

test("queue labels and pages cover old batches without double-counting manually deferred or archived records",()=>{
  using db=openDirectory(":memory:",false);
  const first=createImport(db,Array.from({length:45},(_,index)=>`https://old-${index}.org`).join("\n"),"urls",actor);
  const rows=getBatch(first,db);
  for (const [index,row] of rows.entries()) {
    db.prepare("INSERT INTO import_item_reviews(item_id,state,note,updated_at) VALUES (?,?,?,?)")
      .run(row.id,index===0?"archived":"held","等待证据","2026-01-01");
  }
  holdCandidate(db,rows[1].id,"",actor);
  for (let i=0;i<34;i++) createImport(db,`https://fresh-${i}.org`,"urls",actor);
  const summary=adminOverview(db);
  assert.equal(summary.manual,43);
  assert.equal(summary.deferred,1);
  assert.equal(summary.imports,34);
  assert.equal(previewPage(db,0,"ready",1).matching,summary.imports);
  assert.equal(previewPage(db,0,"manual",1).rows.length,40);
  const last=previewPage(db,0,"manual",2000);
  assert.equal(last.page,2);
  assert.equal(last.rows.length,3);
  assert.equal(previewPage(db,0,"manual",1,"old-44.org").rows[0].id,rows[44].id);
  assert.equal(previewPage(db,first,"",1,"#"+rows[44].id).rows[0].id,rows[44].id);
  assert.equal(previewPage(db,first,"",1,"#1").matching,1);
  assert.equal(previewPage(db,0,"archived",1).matching,1);
  assert.equal(previewPage(db,0,"",1).total,79);
  assert.equal(importPath(0,"manual",2,"a&b"),"/admin/imports?state=manual&page=2&q=a%26b");
  reviseItem(db,rows[1].id,rows[1].payload,actor,false);
  assert.equal(adminOverview(db).deferred,0);
  assert.equal(adminOverview(db).imports,35);
});

test("automated review uses the shop price publication path without claiming the shared host",async()=>{
  using db=openDirectory(":memory:",false);
  const website=shop("auto");
  const name="青橙卡店";
  submit(db,website,name);
  const html=`<html lang="zh-CN"><title>${name} - ChatGPT Plus 会员代充商店</title><meta property="og:site_name" content="${name}">
    <h1>${name} - ChatGPT Plus 会员代充商店</h1><p>本店提供 ChatGPT Plus 会员代充与月付订阅。</p>
    <h3>ChatGPT Plus 月卡</h3><p>人民币 123</p><button>立即购买</button>
    <script type="application/ld+json">[{"@type":"Product","name":"ChatGPT Plus 月卡","offers":{"@type":"Offer","price":123,"priceCurrency":"CNY"}}]</script></html>`;
  const result=await reviewNextMerchantSubmission(db,{
    visit:async url=>url.href===website?{status:200,body:html,contentType:"text/html",truncated:false}:
      {status:404,body:"",contentType:"text/plain",truncated:false},
    collectAvatar:async()=>({avatar:null,reason:"测试无图标"}),
    review:async()=>({decision:"approve",evidence:"ChatGPT Plus 月卡"}),
  });
  assert.equal(result?.state,"published",result?.note);
  assert.equal(one<{n:number}>(db,"SELECT count(*) n FROM price_records")?.n,1);
  assert.equal(one<{url:string}>(db,"SELECT url FROM merchant_storefronts")?.url,website);
  assert.equal(one(db,"SELECT 1 FROM site_domains WHERE domain='wzyp.cn'"),undefined);
  assert.equal(intake(db,"different").state,"ready");
});

test("a pending shop prevents a second provider call, a different seller cannot inherit the platform catalog",async()=>{
  using db=openDirectory(":memory:",false);
  intake(db,"before");
  submit(db,"https://pay.ldxp.cn/shop/before/");
  const duplicate=await reviewNextMerchantSubmission(db,{
    visit:async()=>assert.fail("pending identities need no network calls"),
    review:async()=>assert.fail("duplicate identity should not use the review service"),
  });
  assert.equal(duplicate?.state,"held");
  assert.match(duplicate?.note??"",/已有导入记录/);
  submit(db,shop("no-offer")+"?ref=source");
  const requests:string[]=[];
  const missing=await reviewNextMerchantSubmission(db,{
    visit:async url=>{
      requests.push(url.href);
      return url.pathname==="/robots.txt"?{status:404,body:"",contentType:"text/plain",truncated:false}:
        {status:200,body:'<div id="app"></div><script type="module" src="/assets/index.js"></script>',contentType:"text/html",truncated:false};
    },
    review:async()=>assert.fail("a shared platform catalog is not shop evidence"),
  });
  assert.equal(missing?.state,"held");
  assert.deepEqual(requests,["https://wzyp.cn/robots.txt",shop("no-offer")]);
  assert.equal(adminOverview(db).merchants,0);
});

test("shop registration after approval does not overwrite an existing listing or its quote",()=>{
  using db=openDirectory(":memory:",false);
  const row=intake(db,"registered-later");
  reviseItem(db,row.id,row.payload,actor,true,false,price);
  const url=shop("registered-later");
  const [created]=importStorefronts(db,[{name:"已收录的店",website:url,sourceUrl:url,category:"ai-topup",
    observedAt:"2026-01-01T00:00:00.000Z",offers:[{plan:"样例套餐",period:"月",cnyMinor:1000}]}]);
  assert.ok("siteId" in created);
  assert.equal(publishBatch(db,row.batch_id,actor),0);
  const result=getBatch(row.batch_id,db)[0];
  assert.equal(result.state,"duplicate");
  assert.equal(result.site_id,created.siteId);
  assert.equal(adminOverview(db).prices,1);
  assert.equal(one<{amount_minor:number}>(db,"SELECT amount_minor FROM price_records")?.amount_minor,1000);
});

test("rechecking a merchant's publication consent prevents a stale shop approval from going live",()=>{
  using db=openDirectory(":memory:",false);
  const row=intake(db,"withdrawn");
  reviseItem(db,row.id,row.payload,actor,true,false,price);
  db.prepare("UPDATE submissions SET publication_consent=0").run();
  assert.equal(publishBatch(db,row.batch_id,actor),0);
  assert.equal(adminOverview(db).merchants,0);
  assert.match(getBatch(row.batch_id,db)[0].message,/发布许可/);
});
