import type { DatabaseSync } from "node:sqlite";
import type { ContentVisibility } from "../geo/visibility";
import { siteHref } from "./types";
import { aiPriceDeliveryLabels, comparablePeriod, priceCategories, publicPriceBoard } from "./price-board";
import { isRelayTokenPeriod } from "./relay-quote-units";

const fields = new Set(["category","product","tier","period","delivery","sort","page","limit"]);
export function quoteQuery(params: URLSearchParams) {
  for (const [key,value] of params) {
    if (!fields.has(key) || params.getAll(key).length !== 1 || !value.trim() || value.length > 100) throw new Error("invalid_parameter");
  }
  const category=params.get("category"), delivery=params.get("delivery"), sort=params.get("sort") ?? "price_asc";
  if ((category && !Object.hasOwn(priceCategories,category)) || (delivery && !Object.hasOwn(aiPriceDeliveryLabels,delivery)) ||
      !["price_asc","price_desc"].includes(sort)) throw new Error("invalid_parameter");
  function integer(name:string,fallback:number,max:number) {
    const raw=params.get(name);
    if (raw===null) return fallback;
    if (!/^[1-9]\d{0,6}$/.test(raw) || Number(raw)>max) throw new Error("invalid_parameter");
    return Number(raw);
  }
  return {category,delivery,sort,product:params.get("product")?.trim().toLowerCase(),tier:params.get("tier")?.trim().toLowerCase(),
    period:comparablePeriod(params.get("period")??""),page:integer("page",1,1_000_000),limit:integer("limit",20,100)};
}

function boardRows(db:DatabaseSync, visibility:ContentVisibility, now:number) {
  const {groups}=publicPriceBoard(db,now,false,visibility);
  return groups.flatMap(g=>g.quotes.map(q=>({
    id:q.id, category:g.category, product:g.product??g.subcategory, tier:g.tier, period:g.period, delivery:g.delivery,
    price_cny:isRelayTokenPeriod(g.period)?q.cny_amount:q.cny_minor/100, merchant:q.site_name, slug:q.site_slug,
    plan:q.product_title||q.plan, observed_at:q.feed_observed_at||q.stock_checked_at||q.recorded_at, source_url:q.source_url,
    reference_only:q.feed_reference===true,
  }))).sort((a,b)=>a.price_cny-b.price_cny||a.id-b.id);
}

const cache=new WeakMap<DatabaseSync,Map<string,{expires:number;rows:ReturnType<typeof boardRows>}>>();
export function queryQuotes(db:DatabaseSync, visibility:ContentVisibility, query:ReturnType<typeof quoteQuery>, origin:URL, now=Date.now()) {
  // Cache only rows with the same effective SQL visibility. Promotion links are checked on each request.
  const scope=JSON.stringify([visibility.hiddenCategories,visibility.hiddenSites,visibility.permittedNetworkSites]);
  let entries=cache.get(db);
  if (!entries) { entries=new Map(); cache.set(db,entries); }
  let entry=entries.get(scope);
  if (!entry || entry.expires<=now) {
    if (!entry && entries.size>=4) entries.delete(entries.keys().next().value!);
    entry={expires:now+30_000,rows:boardRows(db,visibility,now)};
    entries.set(scope,entry);
  }
  const rows=entry.rows.filter(r=>(!query.category||r.category===query.category)&&(!query.product||r.product?.toLowerCase()===query.product)
    &&(!query.tier||r.tier?.toLowerCase()===query.tier)&&(!query.period||r.period===query.period)&&(!query.delivery||r.delivery===query.delivery));
  if (query.sort==="price_desc") rows.reverse();
  const offset=(query.page-1)*query.limit;
  return {total:rows.length,page:query.page,limit:query.limit,data:rows.slice(offset,offset+query.limit).map(({slug,...q})=>({
    ...q, merchant:visibility.filterText(q.merchant),plan:visibility.filterText(q.plan),
    merchant_url:new URL(siteHref(slug),origin).href,source_url:visibility.linkAllowed(q.source_url)?q.source_url:null,
  }))};
}
