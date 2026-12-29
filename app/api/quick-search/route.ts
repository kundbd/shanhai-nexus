import { NextResponse } from "next/server";
import { listSites } from "@/lib/directory/read";
import { siteHref } from "@/lib/directory/types";
import { catalogLinkAllowed } from "@/lib/geo/catalog";
import { contentVisibility } from "@/lib/geo/request";
import { searchService } from "@/lib/search/provider";
import { MAX_QUERY_LENGTH } from "@/lib/search/query";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim().slice(0, MAX_QUERY_LENGTH);
  if (!query) {
    return NextResponse.json({ sites: [], items: [] });
  }

  const visibility = await contentVisibility();
  const { rows, priceMatches } = listSites({ q: query, size: 6, page: 1, visibility });
  const sites = rows.map((site) => {
    const match = priceMatches?.get(site.id);
    return {
      id: site.id,
      name: site.name,
      domain: site.domain,
      category: site.category_label,
      href: siteHref(site.slug),
      match: match ? visibility.filterText(match.label) : null,
    };
  });

  const all = await searchService.search(query, undefined, (result) => catalogLinkAllowed(visibility, result.href));
  const items = all.slice(0, 5).map((item) => ({
    id: item.id,
    title: visibility.filterText(item.title),
    description: visibility.filterText(item.description),
    category: item.category,
    href: item.href,
  }));

  return NextResponse.json({ sites, items });
}
