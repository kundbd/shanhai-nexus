import type { AiPriceDelivery } from "./price-board";

type Plan = { tier: string | null; period: string; delivery: AiPriceDelivery | null };
type Selection = { tier?: string; billing?: "month" | "year"; delivery?: AiPriceDelivery };

// The index and the interactive terminal must choose the same plan. The board
// orders tiers by coverage, while delivery priority follows the visible tabs.
export function selectSubscription<T extends Plan>(
  matches: readonly T[],
  labels: Record<AiPriceDelivery, string>,
  hasQuotes: (plan: T) => boolean,
  requested: Selection = {},
) {
  const tier = requested.tier ?? matches.find((item) => item.tier && hasQuotes(item))?.tier
    ?? matches.find((item) => item.tier)?.tier ?? undefined;
  const plans = matches.filter((item) => item.tier === tier);
  const monthly = plans.some((item) => item.period === "月" && hasQuotes(item));
  const yearly = plans.some((item) => item.period === "年" && hasQuotes(item));
  const billing = requested.billing ?? (monthly || !yearly ? "month" : "year");
  const period = billing === "month" ? "月" : "年";
  const options = plans.filter((item) => item.period === period);
  const deliveries = (Object.keys(labels) as AiPriceDelivery[])
    .filter((kind) => kind === requested.delivery || options.some((item) => item.delivery === kind));
  const delivery = requested.delivery
    ?? deliveries.find((kind) => options.some((item) => item.delivery === kind && hasQuotes(item)))
    ?? deliveries[0];
  const group = options.find((item) => item.delivery === delivery);
  return { tier, billing, period, deliveries, delivery, group };
}
