import type { PricedInCny } from "./price-board";
import { isRelayTokenPeriod } from "./relay-quote-units";

export interface PriceRadarSample {
  site_slug: string;
  site_name: string;
  plan: string;
  amount: number;
}

export interface PriceRadarBucket {
  from: number;
  to: number;
  count: number;
  inCore: boolean;
  samples: PriceRadarSample[];
}

export interface PriceDistribution {
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  isRate: boolean;
  lowPriceWarning: boolean;
  buckets: PriceRadarBucket[];
}

type DistributionQuote = Pick<PricedInCny, "period" | "cny_amount" | "cny_minor" | "site_slug" | "site_name" | "plan">;

function quoteValue(quote: DistributionQuote) {
  return isRelayTokenPeriod(quote.period) ? quote.cny_amount : quote.cny_minor / 100;
}

function quantile(sorted: readonly number[], p: number) {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function buildDistribution(quotes: readonly DistributionQuote[]): PriceDistribution | null {
  if (quotes.length < 3) return null;
  const isRate = isRelayTokenPeriod(quotes[0].period);
  const values = quotes.map(quoteValue);
  const min = values[0];
  const max = values[values.length - 1];
  if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) return null;

  const q1 = quantile(values, 0.25);
  const median = quantile(values, 0.5);
  const q3 = quantile(values, 0.75);

  const bucketCount = Math.min(8, Math.max(5, Math.round(Math.sqrt(quotes.length))));
  // Use the IQR fences for the central scale and keep every tail observation.
  const fence = 1.5 * (q3 - q1);
  const coreMin = Math.max(min, q1 - fence);
  const coreMax = Math.min(max, q3 + fence);
  const centralBins = bucketCount - Number(min < coreMin) - Number(max > coreMax);
  const bins = new Map<number, PriceRadarBucket>();

  for (let i = 0; i < quotes.length; i++) {
    const val = values[i];
    const q = quotes[i];
    let idx = 0;
    if (val < coreMin) idx = -1;
    else if (val > coreMax) idx = centralBins;
    else if (coreMax > coreMin) {
      idx = Math.min(centralBins - 1, Math.floor((val - coreMin) / (coreMax - coreMin) * centralBins));
    }
    let bucket = bins.get(idx);
    if (!bucket) {
      bucket = { from: val, to: val, count: 0, inCore: false, samples: [] };
      bins.set(idx, bucket);
    }
    bucket.to = val;
    if (val >= q1 && val <= q3) bucket.inCore = true;
    bucket.count += 1;
    if (bucket.samples.length < 5) {
      bucket.samples.push({
        site_slug: q.site_slug,
        site_name: q.site_name,
        plan: q.plan,
        amount: val,
      });
    }
  }

  const lowPriceWarning = median > 0 && min < median * 0.55 && max - min >= (isRate ? 0.5 : 15);

  return {
    min,
    q1,
    median,
    q3,
    max,
    isRate,
    lowPriceWarning,
    buckets: [...bins.values()],
  };
}
