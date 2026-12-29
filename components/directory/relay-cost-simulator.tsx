import { publicPriceBoard } from "@/lib/directory/price-board";
import { relayTokenPeriods } from "@/lib/directory/relay-quote-units";
import type { ContentVisibility } from "@/lib/geo/visibility";
import { RelayCostSimulatorClient, type RelayModelDataset, type RelayProviderRate } from "./relay-cost-simulator-client";

export function RelayCostSimulator({ visibility }: { visibility: ContentVisibility }) {
  const { groups } = publicPriceBoard(undefined, undefined, false, visibility);
  const relayGroups = groups.filter((g) => g.category === "ai-relay" && g.subcategory);

  const byModel = new Map<string, Map<string, Partial<RelayProviderRate>>>();

  for (const group of relayGroups) {
    const model = group.subcategory!;
    const isInput = group.period === relayTokenPeriods[0];
    const isOutput = group.period === relayTokenPeriods[1];
    if (!isInput && !isOutput) continue;

    let providers = byModel.get(model);
    if (!providers) {
      providers = new Map();
      byModel.set(model, providers);
    }

    for (const quote of group.quotes) {
      if (quote.cny_amount <= 0) continue;
      const existing = providers.get(quote.site_slug) ?? {
        site_slug: quote.site_slug,
        site_name: quote.site_name,
        category_slug: quote.category_slug,
        avatar_digest: quote.avatar_digest,
      };
      if (isInput && (existing.inputPerM === undefined || quote.cny_amount < existing.inputPerM)) {
        existing.inputPerM = quote.cny_amount;
      }
      if (isOutput && (existing.outputPerM === undefined || quote.cny_amount < existing.outputPerM)) {
        existing.outputPerM = quote.cny_amount;
      }
      providers.set(quote.site_slug, existing);
    }
  }

  const datasets: RelayModelDataset[] = [];
  for (const [model, map] of byModel) {
    const complete: RelayProviderRate[] = [];
    for (const entry of map.values()) {
      if (entry.inputPerM !== undefined && entry.outputPerM !== undefined && entry.site_slug && entry.site_name && entry.category_slug) {
        complete.push({
          site_slug: entry.site_slug,
          site_name: entry.site_name,
          category_slug: entry.category_slug,
          avatar_digest: entry.avatar_digest ?? null,
          inputPerM: entry.inputPerM,
          outputPerM: entry.outputPerM,
        });
      }
    }
    if (complete.length >= 2) {
      datasets.push({ model, providers: complete });
    }
  }

  datasets.sort((a, b) => b.providers.length - a.providers.length || a.model.localeCompare(b.model));
  const topDatasets = datasets.slice(0, 10);

  if (!topDatasets.length) return null;
  return <RelayCostSimulatorClient datasets={topDatasets} />;
}
