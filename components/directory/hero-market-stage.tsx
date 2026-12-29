import { MarketStageLink } from "./home-prices-client";
import { ArrowUpRight, Cpu, Plane, Sparkles } from "lucide-react";
import { getSiteLanguage, getTranslations } from "@/lib/i18n/server";
import { aiPriceDeliveryLabels, type QuoteGroup as PriceBoardGroup } from "@/lib/directory/price-board";
import { selectSubscription } from "@/lib/directory/subscription-selection";
import { isRelayTokenPeriod } from "@/lib/directory/relay-quote-units";
import { siteHref } from "@/lib/directory/types";
import type { ContentVisibility } from "@/lib/geo/visibility";
import { AiProductIcon } from "./ai-product-icon";
import { SpotlightCard } from "@/components/site/motion";

const yuan = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY", maximumFractionDigits: 2 });
const rateYuan = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY", maximumFractionDigits: 3 });

interface StageRow {
  key: string;
  title: string;
  meta: string;
  priceText: string;
  subText: string;
  href: string;
  iconProduct?: string;
  iconKind: "ai" | "relay" | "network";
  barPct: number;
}

function pickGroupPrice(group: PriceBoardGroup) {
  const low = group.quotes[0];
  const high = group.quotes.at(-1);
  if (!low || !high) return null;
  const isRate = isRelayTokenPeriod(low.period);
  const lo = isRate ? low.cny_amount : low.cny_minor / 100;
  const hi = isRate ? high.cny_amount : high.cny_minor / 100;
  const fmt = (v: number) => (isRate ? rateYuan.format(v) : yuan.format(v));
  return {
    priceText: fmt(lo),
    subText: group.quotes.length > 1 && hi > lo ? `~ ${fmt(hi)}` : low.site_name,
    barPct: hi > 0 ? Math.min(96, Math.max(24, Math.round((lo / hi) * 100))) : 55,
    href: `${siteHref(low.site_slug)}#prices`,
    merchantCount: group.merchants,
  };
}

function pickBestRelayGroup(groups: readonly PriceBoardGroup[], brandPattern: RegExp) {
  const matching = groups.filter(
    (g) => g.category === "ai-relay" && isRelayTokenPeriod(g.period) && g.subcategory && brandPattern.test(g.subcategory),
  );
  if (!matching.length) return undefined;
  return [...matching].sort((a, b) => b.quotes.length - a.quotes.length)[0];
}

const bigThree = [
  { product: "ChatGPT", relayPattern: /gpt|openai|o[134]/i },
  { product: "Claude", relayPattern: /claude/i },
  { product: "Gemini", relayPattern: /gemini/i },
] as const;

export async function HeroMarketStage({
  groups,
  visibility,
  totalSites,
  totalProducts,
  pricedSites,
}: {
  groups: readonly PriceBoardGroup[];
  visibility: ContentVisibility;
  totalSites: number;
  totalProducts: number;
  pricedSites: number;
}) {
  const t = await getTranslations();
  const countFormat = new Intl.NumberFormat(await getSiteLanguage());

  const nonEmpty = groups.filter((g) => g.quotes.length > 0);
  const rows: StageRow[] = [];
  const usedKeys = new Set<string>();

  // 1-3: AI 御三家 (ChatGPT / Claude / Gemini) — 优先订阅报价，若无则无缝回退至该品牌 API 中转报价
  for (const { product, relayPattern } of bigThree) {
    const { group: subGroup, billing } = selectSubscription(
      nonEmpty.filter((item) => item.category === "ai" && item.product === product),
      aiPriceDeliveryLabels,
      (item) => item.quotes.length > 0,
    );
    if (subGroup) {
      const info = pickGroupPrice(subGroup);
      if (info) {
        usedKeys.add(subGroup.key);
        const query = new URLSearchParams({ price: "ai", product, billing });
        if (subGroup.delivery) query.set("delivery", subGroup.delivery);
        if (subGroup.tier) query.set("tier", subGroup.tier);
        rows.push({
          key: `stage-ai-${subGroup.key}`,
          title: [product, subGroup.tier].filter(Boolean).join(" "),
          meta: [`${info.merchantCount} ${t("家商家")}`, t(`${subGroup.period}付`), subGroup.delivery && t(aiPriceDeliveryLabels[subGroup.delivery])].filter(Boolean).join(" · "),
          priceText: info.priceText,
          subText: info.subText,
          href: `/?${query}#home-prices`,
          iconProduct: product,
          iconKind: "ai",
          barPct: info.barPct,
        });
        continue;
      }
    }

    const relayFallback = pickBestRelayGroup(nonEmpty, relayPattern);
    if (relayFallback) {
      const info = pickGroupPrice(relayFallback);
      if (info) {
        usedKeys.add(relayFallback.key);
        rows.push({
          key: `stage-relay-${relayFallback.key}`,
          title: relayFallback.subcategory!,
          meta: `${t("API 中转")} · ${t(relayFallback.period)}`,
          priceText: info.priceText,
          subText: info.subText,
          href: `/?price=ai-relay&model=${encodeURIComponent(relayFallback.subcategory!)}#home-prices`,
          iconProduct: product,
          iconKind: "relay",
          barPct: info.barPct,
        });
      }
    }
  }

  // 4: 国际版显示热门机场/VPN；大陆版显示热门 DeepSeek / API 中转模型
  const isOverseasNetwork = visibility.categoryAllowed("airport") || visibility.categoryAllowed("vpn");
  if (isOverseasNetwork) {
    const networkGroup = nonEmpty
      .filter((g) => g.category === "airport" || g.category === "vpn")
      .sort((a, b) => {
        const aAirport = a.category === "airport" ? 1 : 0;
        const bAirport = b.category === "airport" ? 1 : 0;
        if (aAirport !== bAirport) return bAirport - aAirport;
        const aMonthly = a.period === "月" ? 1 : 0;
        const bMonthly = b.period === "月" ? 1 : 0;
        if (aMonthly !== bMonthly) return bMonthly - aMonthly;
        return b.quotes.length - a.quotes.length;
      })[0];

    if (networkGroup) {
      const info = pickGroupPrice(networkGroup);
      if (info) {
        usedKeys.add(networkGroup.key);
        rows.push({
          key: `stage-net-${networkGroup.key}`,
          title: networkGroup.category === "airport" ? t("热门机场订阅") : t("热门商用 VPN"),
          meta: `${info.merchantCount} ${t("家服务商")} · ${networkGroup.period === "月" ? t("月付") : t(networkGroup.period || "公开套餐")}`,
          priceText: info.priceText,
          subText: info.subText,
          href: `/categories/${networkGroup.category}`,
          iconKind: "network",
          barPct: info.barPct,
        });
      }
    }
  } else {
    const deepseekGroup = pickBestRelayGroup(nonEmpty, /deepseek/i)
      ?? nonEmpty
        .filter((g) => g.category === "ai-relay" && isRelayTokenPeriod(g.period) && g.subcategory && !usedKeys.has(g.key))
        .sort((a, b) => b.quotes.length - a.quotes.length)[0];

    if (deepseekGroup) {
      const info = pickGroupPrice(deepseekGroup);
      if (info) {
        usedKeys.add(deepseekGroup.key);
        rows.push({
          key: `stage-relay-${deepseekGroup.key}`,
          title: deepseekGroup.subcategory!,
          meta: `${t("API 中转")} · ${t(deepseekGroup.period)}`,
          priceText: info.priceText,
          subText: info.subText,
          href: `/categories/ai-relay`,
          iconProduct: /deepseek/i.test(deepseekGroup.subcategory ?? "") ? "DeepSeek" : undefined,
          iconKind: "relay",
          barPct: info.barPct,
        });
      }
    }
  }

  // Fill remaining slots up to 4 if any brand has no active quotes in the current snapshot
  for (const extra of [...nonEmpty].sort((a, b) => b.quotes.length - a.quotes.length)) {
    if (rows.length >= 4) break;
    if (usedKeys.has(extra.key)) continue;
    const info = pickGroupPrice(extra);
    if (!info) continue;
    usedKeys.add(extra.key);
    rows.push({
      key: `stage-extra-${extra.key}`,
      title: extra.subcategory ?? [extra.product, extra.tier].filter(Boolean).join(" ") ?? extra.category,
      meta: `${info.merchantCount} ${t("家商家")} · ${t(extra.period || "公开报价")}`,
      priceText: info.priceText,
      subText: info.subText,
      href: info.href,
      iconProduct: extra.product ?? undefined,
      iconKind: extra.category === "airport" || extra.category === "vpn" ? "network" : extra.category === "ai-relay" ? "relay" : "ai",
      barPct: info.barPct,
    });
  }

  function RowIcon({ row }: { row: StageRow }) {
    if (row.iconProduct) return <AiProductIcon product={row.iconProduct} />;
    if (row.iconKind === "network") return <Plane size={15} aria-hidden="true" />;
    if (row.iconKind === "relay") return <Cpu size={15} aria-hidden="true" />;
    return <Sparkles size={15} aria-hidden="true" />;
  }

  return <SpotlightCard tilt className="market-stage">
    <div className="market-stage-chrome">
      <div className="market-stage-dots" aria-hidden="true">
        <span /><span /><span />
      </div>
      <span className="market-stage-label">SHANHAI INDEX</span>
      <span className="market-stage-live">
        <span className="live-dot" aria-hidden="true" />
        {nonEmpty.some((group) => usedKeys.has(group.key) && group.quotes.some((quote) => quote.feed_reference)) ? t("含参考价") : "LIVE · 5H"}
      </span>
    </div>

    <div className="market-stage-rows">
      {rows.slice(0, 4).map((row) => (
        <MarketStageLink key={row.key} href={row.href}>
          <span className="market-stage-icon"><RowIcon row={row} /></span>
          <div className="market-stage-main">
            <div className="market-stage-top">
              <strong>{row.title}</strong>
              <span className="market-stage-price">{row.priceText}</span>
            </div>
            <div className="market-stage-sub">
              <span>{row.meta}</span>
              <span className="market-stage-range">{row.subText}</span>
            </div>
            <div className="market-stage-bar" aria-hidden="true">
              <span style={{ width: `${row.barPct}%` }} />
            </div>
          </div>
          <ArrowUpRight size={14} className="market-stage-arrow" aria-hidden="true" />
        </MarketStageLink>
      ))}
    </div>

    <div className="market-stage-foot">
      <div>
        <span>{t("收录服务商")}</span>
        <strong>{countFormat.format(totalSites)}</strong>
      </div>
      <div>
        <span>{t("公开商品")}</span>
        <strong>{countFormat.format(totalProducts)}</strong>
      </div>
      <div>
        <span>{t("有报价档案")}</span>
        <strong>{countFormat.format(pricedSites)}</strong>
      </div>
    </div>
  </SpotlightCard>;
}
