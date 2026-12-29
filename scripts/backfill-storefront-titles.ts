import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";
import { all,transaction } from "../lib/directory/db";
import { canonicalStorefrontProductUrl,priceMemoProductStorefront } from "../lib/directory/storefront-identity";
import { snapshotOffer } from "../lib/directory/storefront-product-evidence";

const [database,...archives]=process.argv.slice(2);
if (!database||!archives.length) throw new Error("需要数据库路径和原始 PriceMemo 快照文件。");
using db=new DatabaseSync(database);
db.exec("PRAGMA busy_timeout=8000");
for (const file of archives) {
  const bytes=readFileSync(file);
  const snapshot=JSON.parse((file.endsWith(".gz")?gunzipSync(bytes):bytes).toString("utf8").replace(/^\uFEFF/,""));
  const published=Date.parse(snapshot.published_at);
  if (snapshot.schema_version!=="price-radar.v1"||!/^\d+$/.test(String(snapshot.snapshot_id))||
    snapshot.snapshot_url!==`https://ai.pricememo.cn/data/v1/snapshots/${snapshot.snapshot_id}.json`||
    !Number.isFinite(published)||!Array.isArray(snapshot.products)) throw new Error("历史快照格式无效");

  type Quote={id:number; url:string; plan:string; period:string; amount_minor:number; recorded_at:string; storefront_key:string};
  const rows=all<Quote>(db,`SELECT p.id,p.reported_item_url url,p.plan,p.period,p.amount_minor,p.recorded_at,sf.storefront_key
    FROM price_records p JOIN sources src ON src.id=p.source_id AND src.site_id=p.site_id
    JOIN merchant_storefronts sf ON sf.site_id=p.site_id
    WHERE src.url=? AND src.kind='media' AND src.verified=1 AND p.publication='published'
      AND p.product_title IS NULL AND p.currency='CNY' AND p.storefront_observed=1 AND p.reported_item_url IS NOT NULL`,snapshot.snapshot_url);
  const byUrl=new Map<string,Quote[]>();
  for (const row of rows) {
    const url=canonicalStorefrontProductUrl(row.url);
    if (!byUrl.has(url)) byUrl.set(url,[]);
    byUrl.get(url)!.push(row);
  }
  const conflicts=new Set<string>();
  const signatures=new Map<string,string>();
  const titles=new Map<number,{url:string;title:string}>();
  for (const product of snapshot.products) {
    for (const offer of product.offers??[]) {
      if (typeof offer.source_url!=="string") continue;
      const url=canonicalStorefrontProductUrl(offer.source_url);
      const matches=byUrl.get(url);
      if (!matches) continue;
      const signature=JSON.stringify([offer.source_platform,offer.shop_token,product.display_name,product.product_type,
        offer.original_name,offer.delivery_type,offer.service_period,offer.price,offer.currency,offer.observed_at]);
      if (signatures.has(url)&&signatures.get(url)!==signature) conflicts.add(url);
      signatures.set(url,signature);
      const shop=priceMemoProductStorefront(offer.source_platform,offer.shop_token,url);
      if (!shop) continue;
      const evidence=snapshotOffer(product.product_type,product.display_name,offer,shop.key.split("/")[1],published);
      if (!evidence?.offer.productTitle) continue;
      for (const row of matches) {
        if (row.storefront_key===shop.key&&row.plan===evidence.offer.plan&&row.period===evidence.offer.period&&
          row.amount_minor===evidence.offer.cnyMinor&&Date.parse(row.recorded_at)===evidence.checked)
          titles.set(row.id,{url,title:evidence.offer.productTitle});
      }
    }
  }
  const updated=transaction(db,()=>{
    const update=db.prepare("UPDATE price_records SET product_title=? WHERE id=? AND product_title IS NULL AND publication='published' AND source_id IN (SELECT id FROM sources WHERE url=? AND verified=1)");
    let count=0;
    for (const [id,{url,title}] of titles) {
      if (!conflicts.has(url)) count+=Number(update.run(title,id,snapshot.snapshot_url).changes);
    }
    return count;
  });
  console.log(JSON.stringify({snapshot:snapshot.snapshot_id,updated}));
}
