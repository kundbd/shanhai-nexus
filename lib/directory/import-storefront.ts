import type { DatabaseSync } from "node:sqlite";
import { all,one } from "./db";
import { isStorefrontPlatform,storefrontHosts,storefrontIdentity } from "./storefront-identity";
import type { StorefrontObservation } from "./storefront-import";
import { now,textValue,websiteUrl } from "./validation";

type Shop=NonNullable<ReturnType<typeof storefrontIdentity>>;
type PendingShop={id:number;batch_id:number;state:"ready"|"approved"|"published";payload:string};
export type PriceCheck={plan:string;price:string;period:string;confirmed:boolean};
export type CheckedOffer={key:string;plan:string;cnyMinor:number;period:string;observedAt:string};

// Before shop links were preserved, basic imports contained only the platform root.
// A matching source is useful for locating old rows, never for approving a root URL.
export function storedShop(payload:string) {
  try {
    const data=JSON.parse(payload);
    if (!data?.url) return null;
    const shop=storefrontIdentity(data.url);
    if (shop) return shop;
    const site=websiteUrl(data.url);
    if (data.basis!=="basic"||!isStorefrontPlatform(site.domain)||new URL(site.url).pathname!=="/") return null;
    const source=storefrontIdentity(data.source_url);
    return source?.host===site.domain?source:null;
  } catch { return null; }
}

// Build once per import, including aliases such as pay.ldxp.cn and wzyp.cn.
export function pendingShops(db:DatabaseSync,except=0) {
  const matches=new Map<string,PendingShop>();
  const rows=all<PendingShop>(db,`SELECT i.id,i.batch_id,i.state,i.payload FROM import_items i
    WHERE i.state IN ('ready','approved','published') AND i.id<>?
      AND i.domain IN (SELECT value FROM json_each(?))
      AND NOT EXISTS (SELECT 1 FROM import_item_reviews r WHERE r.item_id=i.id AND r.state='archived')
    ORDER BY i.id`,except,JSON.stringify(storefrontHosts));
  for (const row of rows) {
    const shop=storedShop(row.payload);
    if (shop&&!matches.has(shop.key)) matches.set(shop.key,row);
  }
  return matches;
}

export function registeredShop(db:DatabaseSync,shop:Shop) {
  return one<{site_id:number}>(db,"SELECT site_id FROM merchant_storefronts WHERE storefront_key=?",shop.key);
}

export function checkShopPrice(shop:Shop,form?:PriceCheck):CheckedOffer {
  if (!form?.confirmed) throw new Error("请核对这家店铺的公开商品及人民币标价，再勾选确认。");
  const plan=textValue(form.plan,150,"商品名称");
  const period=textValue(form.period,45,"计费周期");
  const price=textValue(form.price,12,"人民币标价");
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(price)) throw new Error("人民币标价须为正数，最多两位小数。");
  const [whole,part=""]=price.split(".");
  const cnyMinor=Number(whole)*100+Number(part.padEnd(2,"0"));
  if (cnyMinor<=0||cnyMinor>100_000_000) throw new Error("人民币标价超出有效范围。");
  return {key:shop.key,plan,period,cnyMinor,observedAt:now()};
}

export function shopObservation(data:{name:string;url:string;source_url:string;category:string},offer?:CheckedOffer):StorefrontObservation {
  const shop=storefrontIdentity(data.url);
  const source=storefrontIdentity(data.source_url);
  if (!shop||source?.key!==shop.key) throw new Error("来源须指向同一家独立店铺。");
  if (data.category!=="ai-card"&&data.category!=="ai-topup") throw new Error("平台店铺须选择 AI 代充或卡密分类。");
  if (!offer||offer.key!==shop.key) throw new Error("请先核对店铺的公开商品和人民币标价。");
  return {name:data.name,website:shop.url,category:data.category,sourceUrl:source.url,
    observedAt:offer.observedAt,offers:[{plan:offer.plan,cnyMinor:offer.cnyMinor,period:offer.period,productTitle:offer.plan}]};
}
