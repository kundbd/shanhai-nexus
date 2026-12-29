import { buildDistribution } from "@/lib/directory/price-distribution";
import { getSiteLanguage, getTranslations } from "@/lib/i18n/server";
import { codexVerificationProduct } from "@/lib/directory/ai-product";
import { aiPriceDeliveryLabels, featuredAiProducts, priceCategories, type QuoteGroup, type PricedInCny } from "@/lib/directory/price-board";
import { directoryRefreshStatus } from "@/lib/directory/refresh-state";
import { isRelayTokenPeriod } from "@/lib/directory/relay-quote-units";
import { day, priceLabel, quoteDetailLabel } from "./display";
import { visiblePriorityCategoryTabs } from "./priority-category-tabs";
import type { ContentVisibility } from "@/lib/geo/visibility";
import {
  HomePricesClient,
  type PriceTabIconKey,
  type SerializedPriceGroup,
  type SerializedQuote,
  type SerializedTab,
} from "./home-prices-client";

const updateTimeOptions = {
  timeZone: "Asia/Shanghai",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
} satisfies Intl.DateTimeFormatOptions;

export async function HomePrices({ visibility, groups }: { visibility: ContentVisibility; groups: readonly QuoteGroup[] }) {
  const t = await getTranslations();
  const localUpdate = new Intl.DateTimeFormat(await getSiteLanguage(), updateTimeOptions);
  const generalTabs = visiblePriorityCategoryTabs(visibility);
  const networkTabs = (["airport", "vpn"] as const).filter((category) => visibility.categoryAllowed(category));
  const networkDefault = networkTabs[0];
  const networkTabIndex = generalTabs.findLastIndex((tab) => tab.key === "ai" || tab.key === "ai-relay") + 1;

  const mapIcon = (key: string): PriceTabIconKey => {
    if (key === "ai" || key === "ai-relay" || key === "payments" || key === "vps") return key;
    return "network";
  };

  const tabs: SerializedTab[] = (networkDefault
    ? [
      ...generalTabs.slice(0, networkTabIndex).map(({ key, item: { label } }) => ({ key, label, icon: mapIcon(key) })),
      { key: networkDefault, label: "机场与 VPN", icon: "network" as const },
      ...generalTabs.slice(networkTabIndex).map(({ key, item: { label } }) => ({ key, label, icon: mapIcon(key) })),
    ]
    : generalTabs.map(({ key, item: { label } }) => ({ key, label, icon: mapIcon(key) })));

  if (!tabs.length) return null;

  const brands = [...new Set<string>([...featuredAiProducts, ...groups.flatMap((g) => (g.product ? [g.product] : [])), codexVerificationProduct])];

  function serializeQuote(quote: PricedInCny, showRegion: boolean): SerializedQuote {
    const foreign = quote.currency !== "CNY";
    const billing = [foreign ? priceLabel(quote) : "", foreign || showRegion ? t(quoteDetailLabel(quote.period)) : ""]
      .filter(Boolean)
      .join(" / ");
    const context = [
      billing,
      showRegion ? t(quoteDetailLabel(quote.region)) : "",
      quote.feed_observed_at
        ? t(quote.feed_reference ? "参考价 {date}" : "有货观测 {date}", { date: localUpdate.format(new Date(quote.feed_observed_at)) })
        : quote.stock_checked_at
          ? t("在售核对 {date}", { date: localUpdate.format(new Date(quote.stock_checked_at)) })
          : day(quote.recorded_at),
    ].filter(Boolean).join(" · ");

    return {
      site_slug: quote.site_slug,
      site_name: quote.site_name,
      category_slug: quote.category_slug,
      avatar_digest: quote.avatar_digest,
      plan: quote.plan,
      product_title: quote.product_title ?? null,
      period: quote.period,
      region: quote.region,
      currency: quote.currency,
      cny_amount: quote.cny_amount,
      cny_minor: quote.cny_minor,
      is_rate: isRelayTokenPeriod(quote.period),
      foreign,
      context,
      source_url: quote.source_url,
      source_label: quote.feed_observed_at ? t("第三方观测来源") : t("报价来源"),
      reported_item_url: quote.reported_item_url ?? null,
    };
  }

  const serializedGroups: SerializedPriceGroup[] = groups.map((group) => {
    const showRegion = group.category === "ai" || group.category === "airport" || group.category === "vpn";
    const low = group.quotes[0] ? serializeQuote(group.quotes[0], showRegion) : null;
    const high = group.quotes.at(-1) ? serializeQuote(group.quotes.at(-1)!, showRegion) : null;
    const references = group.quotes.filter((q) => q.feed_reference);
    return {
      key: group.key,
      category: group.category,
      product: group.product,
      subcategory: group.subcategory,
      tier: group.tier,
      period: quoteDetailLabel(group.period),
      region: quoteDetailLabel(group.region),
      delivery: group.delivery ?? null,
      count: group.quotes.length,
      merchantCount: group.merchants,
      referenceCount: references.length,
      unconfirmedStorefronts: group.unconfirmedStorefronts,
      low,
      high,
      distribution: buildDistribution(group.quotes),
    };
  });

  const { completed } = directoryRefreshStatus();
  const updatedAt = completed?.finishedAt ?? null;
  const updatedAtFormatted = updatedAt ? localUpdate.format(new Date(updatedAt)) : null;

  return <HomePricesClient
    tabs={tabs}
    networkTabs={[...networkTabs]}
    brands={brands}
    deliveryLabels={{ ...aiPriceDeliveryLabels }}
    categoryLabels={{ ...priceCategories }}
    groups={serializedGroups}
    updatedAt={updatedAt}
    updatedAtFormatted={updatedAtFormatted}
  />;
}
