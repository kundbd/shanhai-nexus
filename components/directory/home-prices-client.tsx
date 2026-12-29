"use client";

import type { PriceDistribution, PriceRadarBucket } from "@/lib/directory/price-distribution";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowUpRight, BarChart3, Cpu, CreditCard, Plane, Server, Store, Wallet } from "lucide-react";
import { canonicalAiTier, orderAiTiers } from "@/lib/directory/ai-subscription-tier";
import { codexVerificationProduct } from "@/lib/directory/ai-product";
import { selectSubscription } from "@/lib/directory/subscription-selection";
import type { AiPriceDelivery } from "@/lib/directory/price-board";
import { groupRelayModels, relayModelKey, relayVersionLabel } from "@/lib/directory/relay-models";
import { isRelayTokenPeriod, relayTokenPeriods } from "@/lib/directory/relay-quote-units";
import { siteHref } from "@/lib/directory/types";
import { useTranslations } from "@/components/site/language";
import { ShareCardButton } from "@/components/site/share-card-button";
import { SpotlightCard } from "@/components/site/motion";
import { AiProductIcon } from "./ai-product-icon";
import { MerchantAvatar } from "./merchant-avatar";
import { OfferIcon } from "./offer-icon";

export type PriceTabIconKey = "ai" | "ai-relay" | "network" | "payments" | "vps";

export interface SerializedTab {
  key: string;
  label: string;
  icon: PriceTabIconKey;
}

export interface SerializedQuote {
  site_slug: string;
  site_name: string;
  category_slug: string;
  avatar_digest: string | null;
  plan: string;
  product_title: string | null;
  period: string;
  region: string;
  currency: string;
  cny_amount: number;
  cny_minor: number;
  is_rate: boolean;
  foreign: boolean;
  context: string;
  source_url: string;
  source_label: string;
  reported_item_url: string | null;
}

export interface SerializedPriceGroup {
  key: string;
  category: string;
  product: string | null;
  subcategory: string | null;
  tier: string | null;
  period: string;
  region: string;
  delivery: AiPriceDelivery | null;
  count: number;
  merchantCount: number;
  referenceCount: number;
  unconfirmedStorefronts?: number;
  low: SerializedQuote | null;
  high: SerializedQuote | null;
  distribution: PriceDistribution | null;
}

interface HomePricesClientProps {
  tabs: SerializedTab[];
  networkTabs: ("airport" | "vpn")[];
  brands: string[];
  deliveryLabels: Record<AiPriceDelivery, string>;
  categoryLabels: Record<string, string>;
  groups: SerializedPriceGroup[];
  updatedAt: string | null;
  updatedAtFormatted: string | null;
}

const yuan = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });
const rateYuan = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY", maximumFractionDigits: 4 });

function formatMoney(amount: number, isRate: boolean) {
  return isRate ? rateYuan.format(amount) : yuan.format(amount);
}

function rangeLabel(bucket: PriceRadarBucket, isRate: boolean) {
  const from = formatMoney(bucket.from, isRate);
  const to = formatMoney(bucket.to, isRate);
  return from === to ? from : from + " – " + to;
}

function TabIcon({ icon }: { icon: PriceTabIconKey }) {
  switch (icon) {
    case "ai": return <Store size={16} aria-hidden="true" />;
    case "ai-relay": return <Cpu size={16} aria-hidden="true" />;
    case "network": return <Plane size={16} aria-hidden="true" />;
    case "payments": return <CreditCard size={16} aria-hidden="true" />;
    case "vps": return <Server size={16} aria-hidden="true" />;
  }
}

function AnimatedAmount({ value, isRate, foreign, approxTemplate }: {
  value: number;
  isRate: boolean;
  foreign: boolean;
  approxTemplate: (formatted: string) => string;
}) {
  const [display, setDisplay] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    const start = currentRef.current;
    const end = value;
    if (start === end) return;
    const reduced = typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      currentRef.current = end;
      const id = window.requestAnimationFrame(() => setDisplay(end));
      return () => window.cancelAnimationFrame(id);
    }

    let frame = 0;
    const startAt = performance.now();
    const duration = 260;

    function tick(now: number) {
      const progress = Math.min(1, (now - startAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = start + (end - start) * eased;
      currentRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        frame = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = end;
        setDisplay(end);
      }
    }

    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [value]);

  const formatted = formatMoney(display, isRate);
  return <>{foreign && value !== 0 ? approxTemplate(formatted) : formatted}</>;
}

// The index and the terminal already have the same snapshot. Switching the
// local filter avoids fetching another board or appending the fragment twice.
export function MarketStageLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} prefetch={false} className="market-stage-row" onNavigate={(event) => {
    if (!href.startsWith("/?price=")) return;
    const terminal = document.getElementById("home-prices");
    if (!terminal) return;
    if (window.location.search + window.location.hash !== href.slice(1)) {
      window.history.pushState(null, "", href);
    }
    event.preventDefault();
    terminal.scrollIntoView({ block: "start" });
  }}>{children}</Link>;
}

function syncUrl(category: string, filters: Record<string, string>) {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams({ price: category, ...filters });
  const next = `/?${params}#home-prices`;
  try {
    window.history.replaceState(null, "", next);
  } catch { window.location.assign(next); }
}

export function HomePricesClient({
  tabs,
  networkTabs,
  brands,
  deliveryLabels,
  categoryLabels,
  groups,
  updatedAt,
  updatedAtFormatted,
}: HomePricesClientProps) {
  const t = useTranslations();
  const networkDefault = networkTabs[0];

  // Index links, direct URLs, browser navigation and in-place tab changes all
  // select from the same server-filtered board. Do not cache the initial URL.
  const params = useSearchParams();
  const value = (name: string) => {
    const entries = params.getAll(name);
    return entries.length === 1 ? entries[0] : "";
  };
  const priceParam = value("price");
  const productParam = value("product");
  const modelParam = value("model");
  const tierParam = value("tier");
  const billingParam = value("billing");
  const deliveryParam = value("delivery");
  const rangeParam = value("range");
  const [selectedBucket, setSelectedBucket] = useState<{ groupKey: string; index: number } | null>(null);

  const active = useMemo(() => {
    return networkTabs.find((key) => key === priceParam)
      ?? (tabs.find((tab) => tab.key === priceParam) ?? tabs[0]).key;
  }, [networkTabs, priceParam, tabs]);

  const network = active === "airport" || active === "vpn";
  const product = brands.includes(productParam) ? productParam : brands[0];
  const verification = active === "ai" && product === codexVerificationProduct;

  const matches = useMemo(
    () => groups.filter((group) => group.category === active && (active !== "ai" || group.product === product)),
    [groups, active, product],
  );

  const relay = active === "ai-relay";
  const relayModels = useMemo(
    () => (relay ? [...new Set(matches.flatMap((m) => (isRelayTokenPeriod(m.period) && m.subcategory ? [m.subcategory] : [])))] : []),
    [relay, matches],
  );
  const otherRelayRates = relay && matches.some((m) => !isRelayTokenPeriod(m.period));
  const selectedModel = relayModelKey(modelParam);
  const matchingModel = relayModels.find((model) => relayModelKey(model) === selectedModel);
  const relayModel = selectedModel === "other" && otherRelayRates ? "other" : matchingModel ?? relayModels[0] ?? "other";
  const relayBrands = useMemo(() => groupRelayModels(relayModels), [relayModels]);
  const activeRelayBrand = relayBrands.find(({ versions }) => versions.includes(relayModel));

  const visible = useMemo(() => {
    if (!relay) return matches;
    return matches
      .filter((m) => (relayModel === "other" ? !isRelayTokenPeriod(m.period) : m.subcategory === relayModel))
      .sort((a, b) => Number(b.period === relayTokenPeriods[0]) - Number(a.period === relayTokenPeriods[0]));
  }, [relay, matches, relayModel]);

  const observedTiers = useMemo(() => [...new Set(matches.flatMap((item) => (item.tier ? [item.tier] : [])))], [matches]);
  const tiers = useMemo(() => orderAiTiers(product, observedTiers), [product, observedTiers]);
  const requestedTier = canonicalAiTier(product, tierParam);
  const aiSubscription = active === "ai" && !verification;
  const billingFilter = billingParam === "month" || billingParam === "year" ? billingParam : undefined;
  const deliveryFilter = aiSubscription && Object.hasOwn(deliveryLabels, deliveryParam)
    ? (deliveryParam as AiPriceDelivery)
    : undefined;
  const { tier, billing, period, deliveries, delivery, group: subscription } = selectSubscription(
    aiSubscription ? matches : [], deliveryLabels, (item) => item.count > 0, {
      tier: requestedTier && tiers.includes(requestedTier) ? requestedTier : undefined,
      billing: billingFilter,
      delivery: deliveryFilter,
    },
  );
  const group = aiSubscription ? subscription : visible.find((item) => item.key === rangeParam) ?? visible[0];
  const referenceNote = group?.referenceCount
    ? t("其中 {count} 项为第三方参考价，库存以原商品页为准。", { count: group.referenceCount })
    : "";

  const aiScope = tier
    ? [`${t(product)} ${tier}`, t(`${period}付`), delivery && t(deliveryLabels[delivery])].filter(Boolean).join(" · ")
    : t("{product} AI 订阅", { product: t(product) });

  function selectCategory(key: string) {
    setSelectedBucket(null);
    syncUrl(key, {});
  }

  function selectProduct(name: string) {
    setSelectedBucket(null);
    const nextFilters: Record<string, string> = { product: name };
    if (name !== codexVerificationProduct && deliveryFilter) nextFilters.delivery = deliveryFilter;
    if (name !== codexVerificationProduct && billingFilter) nextFilters.billing = billingFilter;
    syncUrl(active, nextFilters);
  }

  function selectTier(name: string) {
    setSelectedBucket(null);
    const nextFilters: Record<string, string> = { product, tier: name };
    if (billingFilter) nextFilters.billing = billingFilter;
    if (deliveryFilter) nextFilters.delivery = deliveryFilter;
    syncUrl(active, nextFilters);
  }

  function selectBilling(nextBilling: string) {
    setSelectedBucket(null);
    const nextFilters: Record<string, string> = { product, billing: nextBilling };
    if (tier) nextFilters.tier = tier;
    if (deliveryFilter) nextFilters.delivery = deliveryFilter;
    syncUrl(active, nextFilters);
  }

  function selectDelivery(kind: AiPriceDelivery) {
    setSelectedBucket(null);
    const nextFilters: Record<string, string> = { product, billing, delivery: kind };
    if (tier) nextFilters.tier = tier;
    syncUrl(active, nextFilters);
  }

  function selectRelayModel(nextModel: string) {
    setSelectedBucket(null);
    syncUrl(active, { model: nextModel });
  }

  function selectRange(key: string) {
    setSelectedBucket(null);
    const nextFilters: Record<string, string> = { range: key };
    if (relay) nextFilters.model = relayModel;
    syncUrl(active, nextFilters);
  }

  const distribution = group?.distribution ?? null;
  const activeBucketIndex = distribution && selectedBucket && selectedBucket.groupKey === group?.key && selectedBucket.index < distribution.buckets.length
    ? selectedBucket.index
    : null;
  const activeBucket = distribution && activeBucketIndex !== null ? distribution.buckets[activeBucketIndex] : null;
  const maxBucketCount = distribution ? Math.max(...distribution.buckets.map((b) => b.count), 1) : 1;

  return <section id="home-prices" className="home-prices terminal-panel" aria-labelledby="price-title">
    <div className="terminal-panel-chrome">
      <div className="market-stage-dots" aria-hidden="true">
        <span /><span /><span />
      </div>
      <span className="market-stage-label">QUOTES TERMINAL</span>
      <span className="terminal-panel-status">
        <span className="live-dot" aria-hidden="true" />
        <span>{t(referenceNote ? "每 5 小时巡检一次" : "每 5 小时更新一次")}{updatedAt && updatedAtFormatted && <> · <time dateTime={updatedAt}>{updatedAtFormatted}</time></>}</span>
      </span>
    </div>
    <div className="terminal-panel-body">
    <div className="directory-section">
      <h2 id="price-title">{t("公开报价区间")}<span className="price-unit">{t("人民币")}</span></h2>
      {group && group.count > 0 && group.low && group.high && <div className="price-head-actions">
        <span className="price-scope-pill">
          {group.count} {t("项报价")} · {group.merchantCount} {t("家商家")}
        </span>
        <ShareCardButton
          compact
          label={t("导出行情图")}
          payload={{
            badge: t("公开行情快照"),
            title: active === "ai" ? aiScope : `${t(categoryLabels[active] ?? active)}${relay && relayModel !== "other" ? ` · ${relayModel}` : ""}`,
            subtitle: `${group.count} ${t("项公开报价")} · ${group.merchantCount} ${t("家服务商")}`,
            metrics: [
              { label: t("最低报价"), value: formatMoney(group.low.is_rate ? group.low.cny_amount : group.low.cny_minor / 100, group.low.is_rate), highlight: true },
              ...(distribution ? [{ label: t("市场中位数"), value: formatMoney(distribution.median, distribution.isRate) }] : []),
              { label: t("最高报价"), value: formatMoney(group.high.is_rate ? group.high.cny_amount : group.high.cny_minor / 100, group.high.is_rate) },
            ],
            rows: [
              { left: `${t("最低")} · ${group.low.site_name} (${group.low.plan})`, right: formatMoney(group.low.is_rate ? group.low.cny_amount : group.low.cny_minor / 100, group.low.is_rate) },
              ...(group.count > 1 ? [{ left: `${t("最高")} · ${group.high.site_name} (${group.high.plan})`, right: formatMoney(group.high.is_rate ? group.high.cny_amount : group.high.cny_minor / 100, group.high.is_rate) }] : []),
            ],
            footer: referenceNote || (updatedAtFormatted ? `${t("观察快照")} · ${updatedAtFormatted}` : t("了解清楚，再做选择。")),
            filename: `shanhai-price-${active}-${product || "board"}`.replace(/[^a-zA-Z0-9_-]+/g, "-"),
          }}
        />
      </div>}
    </div>
    <p className="section-note">
      {referenceNote || (verification
        ? t("以下为明确标注单次计价的公开报价。")
        : active === "ai"
          ? t("同一产品、等级和周期内，按交付方式计算报价区间。店铺标价采用近期原页核对或第三方有货观测。")
          : relay
            ? t("按同一模型分别查看输入和输出单价。缓存、渠道及附加费请看商家的原始价目。")
            : t("金额按公开价目记录。"))}
    </p>

    <div className="price-control-deck">
      <nav className="filter-pills price-tabs price-segment-row" aria-label={t("报价分类")}>
        {tabs.map(({ key, label, icon }) => {
          const isCurrent = key === active || (network && key === networkDefault);
          return <button key={key} type="button" className="price-pill-btn" aria-pressed={isCurrent} onClick={() => selectCategory(key)}>
            <TabIcon icon={icon} />{t(label)}
          </button>;
        })}
      </nav>

      {network && networkTabs.length > 1 && <nav className="filter-pills price-tabs price-segment-row" aria-label={t("机场与 VPN 子类")}>
        {networkTabs.map((key) => (
          <button key={key} type="button" className="price-pill-btn" aria-pressed={key === active} onClick={() => selectCategory(key)}>
            {t(categoryLabels[key] ?? key)}
          </button>
        ))}
      </nav>}

      {!!relayBrands.length && <>
        <nav className="filter-pills price-tabs ai-product-tabs price-segment-row" aria-label={t("中转品牌")}>
          {relayBrands.map(({ brand, versions }) => (
            <button key={brand} type="button" className="price-pill-btn" aria-pressed={brand === activeRelayBrand?.brand}
              onClick={() => selectRelayModel(versions.includes(relayModel) ? relayModel : versions[0])}>
              {brand === "其他模型" ? <Cpu className="ai-product-icon" size={16} aria-hidden="true" /> : <AiProductIcon product={brand} />}
              {t(brand)}
            </button>
          ))}
          {otherRelayRates && <button type="button" className="price-pill-btn" aria-pressed={relayModel === "other"} onClick={() => selectRelayModel("other")}>
            <Wallet className="ai-product-icon" size={16} aria-hidden="true" />{t("月费与充值")}
          </button>}
        </nav>
        {activeRelayBrand && <nav className="filter-pills price-tabs price-sub-row" aria-label={t("中转模型")}>
          <span className="price-filter-label">{t("模型版本")}</span>
          {activeRelayBrand.versions.map((name) => (
            <button key={name} type="button" className="price-pill-btn is-compact" aria-pressed={name === relayModel} onClick={() => selectRelayModel(name)}>
              {t(relayVersionLabel(name, activeRelayBrand.brand))}
            </button>
          ))}
        </nav>}
      </>}

      {active === "ai" ? <>
        <nav className="filter-pills price-tabs ai-product-tabs price-segment-row" aria-label={t("AI 产品")}>
          {brands.map((name) => (
            <button key={name} type="button" className="price-pill-btn" aria-pressed={name === product} onClick={() => selectProduct(name)}>
              <AiProductIcon product={name} />{t(name)}
            </button>
          ))}
        </nav>
        {(!!tiers.length || (aiSubscription && !!deliveries.length)) && <div className="price-compact-grid">
          {!!tiers.length && <>
            <nav className="filter-pills price-tabs price-sub-row" aria-label={t("订阅等级")}>
              <span className="price-filter-label">{t("订阅等级")}</span>
              {tiers.map((name) => (
                <button key={name} type="button" className="price-pill-btn is-compact" aria-pressed={name === tier} onClick={() => selectTier(name)}>
                  {t(name)}
                </button>
              ))}
            </nav>
            <nav className="filter-pills price-tabs price-sub-row" aria-label={t("订阅周期")}>
              <span className="price-filter-label">{t("订阅周期")}</span>
              {[["month", "月付"], ["year", "年付"]].map(([key, label]) => (
                <button key={key} type="button" className="price-pill-btn is-compact" aria-pressed={key === billing} onClick={() => selectBilling(key)}>
                  {t(label)}
                </button>
              ))}
            </nav>
          </>}
          {aiSubscription && !!deliveries.length && <nav className="filter-pills price-tabs price-sub-row" aria-label={t("交付方式")}>
            <span className="price-filter-label">{t("交付方式")}</span>
            {deliveries.map((kind) => (
              <button key={kind} type="button" className="price-pill-btn is-compact" aria-pressed={kind === delivery} onClick={() => selectDelivery(kind)}>
                {t(deliveryLabels[kind])}
              </button>
            ))}
          </nav>}
        </div>}
      </> : visible.length > 1 && <nav className="filter-pills price-tabs price-sub-row" aria-label={relay && relayModel !== "other" ? t("Token 计费方向") : t("计费周期与地区")}>
        {visible.map((item) => (
          <button key={item.key} type="button" className="price-pill-btn is-compact" aria-pressed={group?.key === item.key} onClick={() => selectRange(item.key)}>
            {relay && relayModel !== "other"
              ? t(item.period)
              : [item.subcategory, item.period, item.region].filter(Boolean).map((label) => t(label!)).join(" · ") || t("其他报价")}
          </button>
        ))}
      </nav>}
    </div>

    {distribution && <div className="price-radar" aria-label={t("价格分布雷达")}>
      <div className="price-radar-head">
        <div className="price-radar-title">
          <BarChart3 size={15} aria-hidden="true" />
          <strong>{t("行情分布")}</strong>
          <span className="price-radar-hint">{t("点击柱状区间查看该价位商家")}</span>
        </div>
        <div className="price-radar-stats">
          <span>{t("市场中位数")} <strong>{formatMoney(distribution.median, distribution.isRate)}</strong></span>
          <span>{t("常见区间")} <strong>{formatMoney(distribution.q1, distribution.isRate)} ~ {formatMoney(distribution.q3, distribution.isRate)}</strong></span>
        </div>
      </div>

      <div className="price-radar-bars" role="group" aria-label={t("价格区间分布柱状图")}>
        {distribution.buckets.map((bucket, idx) => {
          const heightPct = (bucket.count / maxBucketCount) * 100;
          const isSelected = activeBucketIndex === idx;
          const label = `${rangeLabel(bucket, distribution.isRate)} (${bucket.count})`;
          return <button
            key={`${bucket.from}-${bucket.to}`}
            type="button"
            className={`radar-bar-col${bucket.inCore ? " is-core" : ""}${isSelected ? " is-selected" : ""}`}
            aria-pressed={isSelected}
            aria-label={label}
            title={label}
            onClick={() => setSelectedBucket(isSelected || !group ? null : { groupKey: group.key, index: idx })}
          >
            <span className="radar-bar-count">{bucket.count}</span>
            <span className="radar-bar-track">
              <span className="radar-bar-fill" style={{ height: `${heightPct}%` }} />
            </span>
            <span className="radar-bar-axis">{rangeLabel(bucket, distribution.isRate)}</span>
          </button>;
        })}
      </div>

      {distribution.lowPriceWarning && <p className="price-radar-warning">
        <AlertTriangle size={14} aria-hidden="true" />
        <span>{t("最低价显著低于市场中位数，建议核对交付方式、账号归属与售后质保。")}</span>
      </p>}

      {activeBucket && <div className="radar-bucket-drawer">
        <div className="radar-bucket-head">
          <span>{rangeLabel(activeBucket, distribution.isRate)} · {activeBucket.count} {t("项报价")}</span>
          <button type="button" className="radar-bucket-close" onClick={() => setSelectedBucket(null)}>{t("收起")}</button>
        </div>
        <ul className="radar-bucket-list">
          {activeBucket.samples.map((sample, i) => (
            <li key={`${sample.site_slug}-${i}`}>
              <Link href={`${siteHref(sample.site_slug)}#prices`} prefetch={false}>
                <span>{sample.site_name}</span>
                <small>{sample.plan}</small>
              </Link>
              <strong>{formatMoney(sample.amount, distribution.isRate)}</strong>
            </li>
          ))}
        </ul>
      </div>}
    </div>}

    {group && group.low && group.high ? <>
      <div className="price-pair">
        <QuoteTileCard title={group.count === 1 ? t("现有报价") : t("价格最低")} quote={group.low} />
        {group.count > 1 && <QuoteTileCard title={t("价格最高")} quote={group.high} />}
      </div>
      {group.count === 1 && <p className="section-note">{t("目前只有一项报价可比。")}</p>}
    </> : <p className="plain-empty boxed-empty">{group?.unconfirmedStorefronts
      ? t("{scope} 暂无近期确认在售的报价。", { scope: verification ? t(codexVerificationProduct) : aiScope })
      : verification ? t("{product}暂无明确单次标价。", { product: t(codexVerificationProduct) })
        : active === "ai" ? t("{scope} 暂无可比报价。", { scope: aiScope })
          : t("{category}暂无可比的公开报价。", { category: t(categoryLabels[active] ?? active) })}</p>}

    <p className="section-note price-updated live-badge">
      <span className="live-dot" aria-hidden="true" />
      <span>{t(referenceNote ? "每 5 小时巡检一次" : "每 5 小时更新一次")}{updatedAt && updatedAtFormatted && <>{" "}{t(referenceNote ? "· 最近巡检" : "· 最近更新")}{" "}<time dateTime={updatedAt}>{updatedAtFormatted}</time></>}</span>
    </p>
    </div>
  </section>;
}

function QuoteTileCard({ title, quote }: { title: string; quote: SerializedQuote }) {
  const t = useTranslations();
  const site = { name: quote.site_name, slug: quote.site_slug, category_slug: quote.category_slug, avatar_digest: quote.avatar_digest };
  const amountValue = quote.is_rate ? quote.cny_amount : quote.cny_minor / 100;

  return <SpotlightCard className="quote-tile-spot">
    <article className="quote-tile">
      <h3>{title}</h3>
      <p className="quote-amount">
        <AnimatedAmount
          value={amountValue}
          isRate={quote.is_rate}
          foreign={quote.foreign}
          approxTemplate={(price) => t("约 {price}", { price })}
        />
      </p>
      <p className="quote-offer">
        <Link href={`${siteHref(site.slug)}#prices`} className="quote-offer-label" prefetch={false}>
          <MerchantAvatar site={site} size={20} />
          <span>{quote.site_name}</span>
        </Link>
        <span className="quote-offer-label">
          <OfferIcon price={{ product_title: quote.product_title, plan: quote.plan }} site={site} />
          <span>{quote.plan}</span>
        </span>
      </p>
      <p className="section-note">
        {quote.context} · <a className="external-ref" href={quote.source_url} rel="noreferrer" target="_blank">{quote.source_label}<ArrowUpRight size={13} aria-hidden="true" /></a>
        {quote.reported_item_url && <> · <a className="external-ref" href={quote.reported_item_url} rel="noreferrer" target="_blank">{t("原商品页")}<ArrowUpRight size={13} aria-hidden="true" /></a></>}
      </p>
    </article>
  </SpotlightCard>;
}
