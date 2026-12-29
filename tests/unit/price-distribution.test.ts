import assert from "node:assert/strict";
import test from "node:test";
import { buildDistribution } from "../../lib/directory/price-distribution";
import { aiSubscriptionTier } from "../../lib/directory/ai-subscription-tier";

test("selected GetVIP variants determine the tier, including explicitly denominated Pro variants", () => {
  const tier = (variant: string) => aiSubscriptionTier("ChatGPT", "ChatGPT Plus / Pro 人工代充 · " + variant + " · 1 个月", "月", 4800);
  assert.deepEqual(["ChatGPT Go", "ChatGPT Plus", "ChatGPT Pro 10× (100美元)", "ChatGPT Pro 20× (200美元)", "ChatGPT Pro 50× (500美元)"].map(tier), ["Go", "Plus", "Pro 100", "Pro 200", "Pro 500"]);
  for (const ambiguous of ["", "Plus / Pro", "ChatGPT Pro 50× (100美元)"]) assert.equal(tier(ambiguous), undefined);
});

function distribution(values: number[]) {
  return buildDistribution(values.map(amount => ({ period: "月", cny_amount: amount, cny_minor: Math.round(amount * 100), site_slug: "shop", site_name: "shop", plan: "Plus" })))!;
}

test("extreme prices do not collapse the central range; every quote belongs to one labelled band", () => {
  const values = [48, ...Array.from({ length: 710 }, (_, i) => 118 + i % 35).sort((a,b) => a-b), 658, 1088, 3088];
  const chart = distribution(values);
  assert.ok(chart.buckets.filter(b => b.from >= 118 && b.to <= 152).length >= 3);
  assert.equal(chart.buckets.reduce((sum, b) => sum + b.count, 0), values.length);
  assert.equal(chart.min, 48); assert.equal(chart.max, 3088);
  for (const b of chart.buckets) assert.equal(values.filter(v => b.from <= v && v <= b.to).length, b.count);
  for (const v of values) assert.equal(chart.buckets.filter(b => b.from <= v && v <= b.to).length, 1);
});

test("coincident quartiles keep identical prices together and preserve both tails", () => {
  assert.deepEqual(distribution([1, 10, 10, 10, 10, 10, 99]).buckets.map(b => [b.from,b.to,b.count]), [[1,1,1],[10,10,5],[99,99,1]]);
  assert.deepEqual(distribution([10,10,10]).buckets.map(b => b.count), [3]);
});
