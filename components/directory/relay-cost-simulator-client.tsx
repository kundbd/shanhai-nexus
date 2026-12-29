"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Calculator, Sparkles } from "lucide-react";
import { siteHref } from "@/lib/directory/types";
import { useTranslations } from "@/components/site/language";
import { MerchantAvatar } from "./merchant-avatar";

export interface RelayProviderRate {
  site_slug: string;
  site_name: string;
  category_slug: string;
  avatar_digest: string | null;
  inputPerM: number;
  outputPerM: number;
}

export interface RelayModelDataset {
  model: string;
  providers: RelayProviderRate[];
}

const presets = [
  { label: "轻度日常", inputM: 2, outputM: 1 },
  { label: "重度开发", inputM: 15, outputM: 5 },
  { label: "高频团队", inputM: 50, outputM: 20 },
] as const;

const cny = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY", maximumFractionDigits: 2 });
const unitCny = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY", maximumFractionDigits: 3 });

export function RelayCostSimulatorClient({ datasets }: { datasets: RelayModelDataset[] }) {
  const t = useTranslations();
  const [selectedModel, setSelectedModel] = useState(datasets[0]?.model ?? "");
  const [inputM, setInputM] = useState<number>(15);
  const [outputM, setOutputM] = useState<number>(5);

  const current = useMemo(
    () => datasets.find((d) => d.model === selectedModel) ?? datasets[0],
    [datasets, selectedModel],
  );

  const ranked = useMemo(() => {
    if (!current) return [];
    return current.providers
      .map((p) => ({
        ...p,
        monthly: p.inputPerM * inputM + p.outputPerM * outputM,
      }))
      .sort((a, b) => a.monthly - b.monthly)
      .slice(0, 8);
  }, [current, inputM, outputM]);

  if (!current || !ranked.length) return null;

  const maxCost = ranked[ranked.length - 1]?.monthly ?? 1;
  const minCost = ranked[0]?.monthly ?? 0;

  return <section className="relay-sim" aria-label={t("API 中转月账单模拟器")}>
    <div className="relay-sim-head">
      <div>
        <h2><Calculator size={17} aria-hidden="true" />{t("API 中转月账单模拟器")}</h2>
        <p>{t("按你每月的输入 / 输出 Token 用量，实时对比各中转站的估算月成本。")}</p>
      </div>
      <div className="relay-sim-presets" role="group" aria-label={t("用量预设")}>
        {presets.map((preset) => {
          const active = inputM === preset.inputM && outputM === preset.outputM;
          return <button
            key={preset.label}
            type="button"
            className="price-pill-btn is-compact"
            aria-pressed={active}
            onClick={() => {
              setInputM(preset.inputM);
              setOutputM(preset.outputM);
            }}
          >
            {t(preset.label)}
          </button>;
        })}
      </div>
    </div>

    <div className="relay-sim-models" role="group" aria-label={t("选择模型")}>
      {datasets.map((d) => (
        <button
          key={d.model}
          type="button"
          className="price-pill-btn is-compact"
          aria-pressed={d.model === current.model}
          onClick={() => setSelectedModel(d.model)}
        >
          {d.model} <small>({d.providers.length})</small>
        </button>
      ))}
    </div>

    <div className="relay-sim-sliders">
      <label className="relay-slider-box">
        <div className="relay-slider-label">
          <span>{t("每月输入 Token")}</span>
          <strong>{inputM}M</strong>
        </div>
        <input
          type="range"
          min={1}
          max={100}
          step={1}
          value={inputM}
          onChange={(e) => setInputM(Number(e.target.value))}
        />
      </label>

      <label className="relay-slider-box">
        <div className="relay-slider-label">
          <span>{t("每月输出 Token")}</span>
          <strong>{outputM}M</strong>
        </div>
        <input
          type="range"
          min={0.5}
          max={50}
          step={0.5}
          value={outputM}
          onChange={(e) => setOutputM(Number(e.target.value))}
        />
      </label>
    </div>

    <ul className="relay-sim-results">
      {ranked.map((item, idx) => {
        const pct = maxCost > 0 ? Math.max(8, Math.round((item.monthly / maxCost) * 100)) : 100;
        const savings = maxCost - item.monthly;
        const isCheapest = idx === 0 && ranked.length > 1;
        return <li key={item.site_slug} className={isCheapest ? "is-cheapest" : undefined}>
          <div className="relay-sim-row-top">
            <Link href={`${siteHref(item.site_slug)}#prices`} prefetch={false} className="relay-sim-merchant">
              <span className="relay-sim-rank">{idx + 1}</span>
              <MerchantAvatar site={{ name: item.site_name, slug: item.site_slug, category_slug: item.category_slug, avatar_digest: item.avatar_digest }} size={24} />
              <strong>{item.site_name}</strong>
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
            <div className="relay-sim-meta">
              <span className="relay-sim-rates">
                {t("入")} {unitCny.format(item.inputPerM)}/M · {t("出")} {unitCny.format(item.outputPerM)}/M
              </span>
              {savings > 1 && idx < 3 && <span className="relay-sim-save">
                <Sparkles size={11} aria-hidden="true" />{t("较最高省")} {cny.format(savings)}
              </span>}
              <strong className="relay-sim-total">{cny.format(item.monthly)}<small>/{t("月")}</small></strong>
            </div>
          </div>
          <div className="relay-sim-bar-track" aria-hidden="true">
            <div
              className="relay-sim-bar-fill"
              style={{ width: `${pct}%`, opacity: item.monthly === minCost ? 1 : 0.72 }}
            />
          </div>
        </li>;
      })}
    </ul>
  </section>;
}
