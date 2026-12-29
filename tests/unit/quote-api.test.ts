import { test } from "node:test";
import assert from "node:assert/strict";
import { openDirectory } from "../../lib/directory/db";
import { consumeQuoteKey, issueQuoteKey, requestsPerMinute, revokeQuoteKey } from "../../lib/accounts/quote-keys";
import { queryQuotes, quoteQuery } from "../../lib/directory/quote-api";
import { publicPriceBoard } from "../../lib/directory/price-board";
import { loadVisibility } from "../../lib/geo/visibility";
import { makeAudience } from "../../lib/geo/policy";

test("quote key creation, revocation and rotation preserve separate account quotas",()=>{
  using db=openDirectory(":memory:");
  const add=db.prepare("INSERT INTO member_accounts(issuer,subject,username,created_at) VALUES ('fixture',?,?, '2026-12-01')");
  const a=Number(add.run("a","a").lastInsertRowid),b=Number(add.run("b","b").lastInsertRowid);
  const key=issueQuoteKey(db,a)!, other=issueQuoteKey(db,b)!;
  assert.ok(key && other && key!==other);
  assert.equal(issueQuoteKey(db,a),null);
  assert.notEqual(db.prepare("SELECT digest FROM quote_api_keys WHERE account_id=?").get(a)?.digest,key);
  const check=(k:string,time=60_000)=>consumeQuoteKey(db,"Bearer "+k,time).status;
  for(let i=0;i<requestsPerMinute;i++) assert.equal(check(key),200);
  assert.equal(check(key),429);assert.equal(check(other),200);
  assert.equal(revokeQuoteKey(db,b,key.slice(-6)),false);
  assert.equal(revokeQuoteKey(db,a,key.slice(-6)),true);assert.equal(check(key),401);
  const replacement=issueQuoteKey(db,a)!;
  assert.equal(check(replacement),429);assert.equal(check(replacement,120_000),200);
});

test("public API shares price board rows and rechecks regional settings even on a warm cache",()=>{
  using db=openDirectory(":memory:");
  const origin=new URL("https://shanhainexus.com");
  const region=()=>loadVisibility(db,makeAudience("CN"));
  const now=Date.now();
  const params=quoteQuery(new URLSearchParams("limit=100"));
  const all=queryQuotes(db,region(),params,origin,now);
  assert.ok(all.total>0);
  const expected=publicPriceBoard(db,now,false,region()).groups.flatMap(g=>g.quotes);
  assert.equal(all.total,expected.length);
  const row=all.data[0];
  const slug=new URL(row.merchant_url).pathname.split("/").pop()!;
  db.prepare("INSERT OR REPLACE INTO content_region_rules(kind,content_key,mode,countries,updated_at) VALUES ('site',?,'overseas','[]',CURRENT_TIMESTAMP)").run(slug);
  assert.ok(queryQuotes(db,region(),params,origin,now).data.every(r=>r.merchant_url!==row.merchant_url));
  assert.ok(queryQuotes(db,loadVisibility(db,makeAudience("HK")),params,origin,now).data.some(r=>r.merchant_url===row.merchant_url));
  const byDelivery=queryQuotes(db,region(),quoteQuery(new URLSearchParams("category=ai&product=ChatGPT&tier=Plus&period=month&delivery=topup")),origin,now);
  assert.ok(byDelivery.data.every(r=>r.delivery==="topup" && r.tier==="Plus" && r.period==="月"));
  for(const raw of ["limit=101","limit=0","page=-1","sort=unknown","period=month&period=year","delivery=bad","country=HK"]) {
    assert.throws(()=>quoteQuery(new URLSearchParams(raw)));
  }
});
