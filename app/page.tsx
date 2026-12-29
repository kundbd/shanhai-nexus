import { getSiteLanguage, getTranslations } from "@/lib/i18n/server";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { HomeAdCarousel } from "@/components/directory/home-ad-carousel";
import { PublicSearch } from "@/components/directory/search-form";
import { publicPriceBoard } from "@/lib/directory/price-board";
import { HomePrices } from "@/components/directory/home-prices";
import { HeroMarketStage } from "@/components/directory/hero-market-stage";
import { CatalogBadge, StartingPriceLabel, day } from "@/components/directory/display";
import { MerchantAvatar } from "@/components/directory/merchant-avatar";
import { visiblePriorityCategoryTabs } from "@/components/directory/priority-category-tabs";
import { countPublicAiRetailProducts, countPublicSites, directoryStats, listPublicCategories, listSites } from "@/lib/directory/read";
import { isRetiredCategory } from "@/lib/directory/taxonomy";
import { categoryHref, siteHref } from "@/lib/directory/types";
import { brand } from "@/lib/brand";
import { visibleHomeAds } from "@/lib/geo/catalog";
import { contentVisibility } from "@/lib/geo/request";
import { categoryIcons } from "@/components/directory/category-icon";
import { CopyButton } from "@/components/site/copy-button";
import { Reveal, SpotlightCard } from "@/components/site/motion";

export const dynamic = "force-dynamic";
const quickSearches = ["ChatGPT 会员", "DeepSeek API 中转", "虚拟信用卡", "轻量云"];
export async function generateMetadata(): Promise<Metadata> {
  const language = await getSiteLanguage();
  const t = await getTranslations();
  const name = language === "en" ? brand.english : brand.name;
  const description = t("独立数字服务评测与消费指南");
  return { alternates: { canonical: "/" }, openGraph: { title: `${name} · ${description}`, description: t(brand.motto), url: "/" } };
}

export default async function Home() {
  const t = await getTranslations();
  const countFormat = new Intl.NumberFormat(await getSiteLanguage());
  const visibility = await contentVisibility();
  const ads = visibleHomeAds(visibility);
  const { rows: recent, startingPrices } = listSites({ size: 6, lifecycle: "current", sort: "recent", includeStartingPrices: true, visibility });
  const networkCategories = listPublicCategories(undefined, visibility).filter((category) => isRetiredCategory(category.slug));
  const priorityTabs = visiblePriorityCategoryTabs(visibility);
  const stats = directoryStats({ visibility });
  const totalProducts = countPublicAiRetailProducts(undefined, visibility);
  // Both price panels must refer to the same reviewed snapshot and clock.
  const { groups } = publicPriceBoard(undefined, undefined, false, visibility);

  return <div className="frame directory-home editorial-home">
    <section className="arch-hero" aria-labelledby="home-title">
      <div className="arch-hero-grid">
        <div className="arch-hero-copy">
          <h1 id="home-title" className="arch-title arch-wordmark hero-stagger hero-s1">{brand.english}</h1>

          <p className="arch-tagline hero-stagger hero-s2">
            <span className="live-dot" aria-hidden="true" />
            <span>{t("独立数字服务评测与消费指南")}</span>
          </p>

          <div className="arch-search-block hero-stagger hero-s3">
            <PublicSearch />
            <div className="quick-search arch-quick">
              <span>{t("试试搜索")}</span>
              {quickSearches.map((query) => (
                <Link key={query} href={{ pathname: "/search", query: { q: query } }} prefetch={false}>
                  {t(query)}
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="arch-hero-stage hero-stagger hero-s3">
          <HeroMarketStage
            groups={groups}
            visibility={visibility}
            totalSites={stats.total}
            totalProducts={totalProducts}
            pricedSites={stats.priced}
          />
        </div>
      </div>

      <nav id="home-categories" className="category-rows hero-stagger hero-s5" aria-label={t("重点服务分类")}>
        {!!priorityTabs.length && <div className="hairline-strip">
          {priorityTabs.map(({ item: c, Icon }, idx) => {
            const siteCount = countPublicSites({ ...("group" in c ? { group: c.group } : { category: c.category }), lifecycle: "current", visibility });
            const isAiRetail = "group" in c && c.group === "ai-retail";
            const productCount = isAiRetail ? totalProducts : 0;
            return <SpotlightCard key={c.label} className="hairline-cell">
              <Link href={"group" in c ? `/services?group=${c.group}` : categoryHref(c.category)} prefetch={false} className="hairline-link">
                <div className="hairline-meta">
                  <span className="hairline-icon-badge"><Icon size={15} aria-hidden="true" /></span>
                  <span className="hairline-index">{String(idx + 1).padStart(2, "0")}</span>
                  <ArrowUpRight size={15} className="hairline-arrow" aria-hidden="true" />
                </div>
                <h2>{t(c.label)}</h2>
                <p className="hairline-desc">{t(c.description)}</p>
                <p className="hairline-stat">
                  <strong>{countFormat.format(siteCount)}</strong> {t("家")}
                  {isAiRetail && <> · <strong>{countFormat.format(productCount)}</strong> {t("件商品")}</>}
                </p>
              </Link>
            </SpotlightCard>;
          })}
        </div>}

        {!!networkCategories.length && <div className="hairline-strip is-network">
          {networkCategories.map((category, idx) => {
            const Icon = categoryIcons[category.slug as keyof typeof categoryIcons];
            const siteCount = countPublicSites({ category: category.slug, lifecycle: "current", visibility });
            return <SpotlightCard key={category.slug} className="hairline-cell">
              <Link href={categoryHref(category.slug)} prefetch={false} className="hairline-link">
                <div className="hairline-meta">
                  <span className="hairline-icon-badge">{Icon && <Icon size={15} aria-hidden="true" />}</span>
                  <span className="hairline-index">{String(priorityTabs.length + idx + 1).padStart(2, "0")}</span>
                  <ArrowUpRight size={15} className="hairline-arrow" aria-hidden="true" />
                </div>
                <h2>{t(category.label)}</h2>
                <p className="hairline-desc">{t(category.description)}</p>
                <p className="hairline-stat">
                  <strong>{countFormat.format(siteCount)}</strong> {t("家")}
                </p>
              </Link>
            </SpotlightCard>;
          })}
        </div>}
      </nav>
    </section>

    {ads.length > 0 && <div className="arch-ad-row hero-stagger hero-s6">
      <HomeAdCarousel key={ads.map((ad) => ad.id).join(",")} ads={ads.map((ad) => ({ ...ad, title: t(ad.title), description: t(ad.description), action: t(ad.action) }))} />
    </div>}

    <div className="flagship-divider" aria-hidden="true" />

    <Reveal>
      <HomePrices groups={groups} visibility={visibility} />
    </Reveal>

    {!!recent.length && <Reveal delay={60}>
      <section className="flagship-recent terminal-panel" aria-labelledby="recent">
        <div className="terminal-panel-chrome">
          <div className="market-stage-dots" aria-hidden="true">
            <span /><span /><span />
          </div>
          <span className="market-stage-label">RECENT UPDATES</span>
          <Link href="/services" className="terminal-chrome-link" prefetch={false}>{t("浏览全部目录")}<ArrowUpRight size={13} aria-hidden="true" /></Link>
        </div>
        <div className="terminal-panel-body is-flush">
          <h2 id="recent" className="sr-only">{t("最近更新")}</h2>
          <ul className="recent-list">
            {recent.map((site) => <li key={site.id}>
              <div className="recent-merchant">
                <MerchantAvatar site={site} size={34} />
                <div>
                  <Link href={siteHref(site.slug)}>{site.name}</Link>
                  <span className="domain-row">
                    <span className="record-domain">{site.domain}</span>
                    <CopyButton value={site.domain} label={site.domain} />
                  </span>
                </div>
              </div>
              <div className="record-start-price recent-start-price"><StartingPriceLabel price={startingPrices?.get(site.id)} /></div>
              <CatalogBadge site={site} />
              <time dateTime={site.updated_at}>{day(site.updated_at)}</time>
            </li>)}
          </ul>
        </div>
      </section>
    </Reveal>}
  </div>;
}
