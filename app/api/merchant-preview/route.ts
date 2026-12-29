import { NextResponse } from "next/server";
import { all, directory } from "@/lib/directory/db";
import { catalogStartingPrices } from "@/lib/directory/price-board";
import { getSite, latestPrices, publicPrices } from "@/lib/directory/read";
import { reviewSummary } from "@/lib/directory/reviews";
import { operators, publicLifecycleLabels } from "@/lib/directory/taxonomy";
import { siteHref } from "@/lib/directory/types";
import { contentVisibility } from "@/lib/geo/request";
import { day, priceLabel, quoteDetailLabel } from "@/components/directory/display";

export const dynamic = "force-dynamic";

export interface MerchantPreviewData {
  slug: string;
  name: string;
  domain: string;
  category_slug: string;
  category_label: string;
  avatar_digest: string | null;
  summary: string;
  website: string | null;
  hosted_storefront: boolean;
  lifecycle: string;
  operator: string;
  updated_at: string;
  href: string;
  rating_average: number | null;
  rating_count: number;
  starting_price: {
    cnyAmount: number;
    period: string;
    converted: boolean;
  } | null;
  prices: {
    plan: string;
    amount: string;
    period: string;
    region: string;
    recorded_at: string;
  }[];
  reviews: {
    id: number;
    score: number | null;
    body: string;
    created_at: string;
  }[];
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const single = (searchParams.get("slug") ?? "").trim();
  const multi = (searchParams.get("slugs") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const slugs = [...new Set(single ? [single] : multi)].slice(0, 4);

  if (!slugs.length) {
    return NextResponse.json({ merchants: [] });
  }

  const db = directory();
  const visibility = await contentVisibility();
  const found = slugs
    .map((slug) => getSite(slug, db, visibility))
    .filter((site): site is NonNullable<typeof site> => Boolean(site));

  if (!found.length) {
    return NextResponse.json({ merchants: [] });
  }

  const starting = catalogStartingPrices(db, found.map((s) => s.id), Date.now(), visibility);

  const merchants: MerchantPreviewData[] = found.map((site) => {
    const summary = reviewSummary(db, site.id);
    const start = starting.get(site.id);
    const currentPrices = latestPrices(publicPrices(site.id)).slice(0, 6);
    const recentReviews = all<{ id: number; score: number | null; body: string; submitted_at: string }>(
      db,
      "SELECT id, score, body, submitted_at FROM user_reviews WHERE site_id=? AND thread_id IS NULL AND moderation='accepted' AND body<>'' ORDER BY submitted_at DESC, id DESC LIMIT 3",
      site.id,
    );

    return {
      slug: site.slug,
      name: site.name,
      domain: site.hosted_storefront && visibility.linkAllowed(site.website)
        ? site.domain + new URL(site.website).pathname
        : site.domain,
      category_slug: site.category_slug,
      category_label: site.category_label,
      avatar_digest: site.avatar_digest,
      summary: site.summary ? visibility.filterText(site.summary) : "",
      website: visibility.linkAllowed(site.website) ? site.website : null,
      hosted_storefront: Boolean(site.hosted_storefront),
      lifecycle: publicLifecycleLabels[site.lifecycle],
      operator: site.operator_kind !== "unknown" ? operators[site.operator_kind] : "",
      updated_at: day(site.updated_at),
      href: siteHref(site.slug),
      rating_average: summary.average,
      rating_count: summary.ratings,
      starting_price: start
        ? {
          cnyAmount: start.cnyAmount,
          period: quoteDetailLabel(start.period),
          converted: start.converted,
        }
        : null,
      prices: currentPrices.map((p) => ({
        plan: visibility.filterText(p.plan),
        amount: priceLabel(p),
        period: quoteDetailLabel(p.period),
        region: quoteDetailLabel(p.region),
        recorded_at: day(p.recorded_at),
      })),
      reviews: recentReviews.map((r) => ({
        id: r.id,
        score: r.score,
        body: visibility.filterText(r.body),
        created_at: day(r.submitted_at),
      })),
    };
  });

  return NextResponse.json({ merchants });
}
