"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { ArrowUpRight, Eye, Scale, Star, Trash2, X } from "lucide-react";
import { useTranslations } from "@/components/site/language";
import { showToast } from "@/components/site/toast";
import { MerchantAvatar } from "./merchant-avatar";
import type { MerchantPreviewData } from "@/app/api/merchant-preview/route";

const COMPARE_KEY = "shanhai-compare-merchants";
const COMPARE_EVENT = "shanhai-compare-change";
const PREVIEW_EVENT = "shanhai-open-preview";
const MAX_COMPARE = 4;

export interface CompareEntry {
  slug: string;
  name: string;
  category: string;
}

let compareCache: CompareEntry[] = [];
let compareRawCache: string | null = null;

function readCompare(): CompareEntry[] {
  if (typeof window === "undefined") return compareCache;
  try {
    const raw = sessionStorage.getItem(COMPARE_KEY);
    if (raw === compareRawCache) return compareCache;
    compareRawCache = raw;
    if (!raw) {
      compareCache = [];
      return compareCache;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      compareCache = parsed.filter(
        (item): item is CompareEntry =>
          Boolean(item) && typeof item === "object" && typeof (item as CompareEntry).slug === "string" && typeof (item as CompareEntry).name === "string",
      ).slice(0, MAX_COMPARE);
      return compareCache;
    }
  } catch {
    /* Ignore storage errors. */
  }
  compareCache = [];
  return compareCache;
}

function writeCompare(next: CompareEntry[]) {
  const sliced = next.slice(0, MAX_COMPARE);
  compareCache = sliced;
  try {
    const raw = JSON.stringify(sliced);
    compareRawCache = raw;
    sessionStorage.setItem(COMPARE_KEY, raw);
  } catch {
    /* Ignore storage errors. */
  }
  window.dispatchEvent(new Event(COMPARE_EVENT));
}

function subscribeCompare(listener: () => void) {
  window.addEventListener(COMPARE_EVENT, listener);
  return () => window.removeEventListener(COMPARE_EVENT, listener);
}

const emptyCompare: CompareEntry[] = [];

export function useCompareList() {
  return useSyncExternalStore(subscribeCompare, readCompare, () => emptyCompare);
}

export function openMerchantPreview(slug: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<string>(PREVIEW_EVENT, { detail: slug }));
}

export function SiteRowActions({ slug, name }: { slug: string; name: string }) {
  const t = useTranslations();

  return <div className="row-quick-actions">
    <button
      type="button"
      className="row-action-btn"
      aria-label={t("快速预览 {name}", { name })}
      title={t("快速预览")}
      onClick={() => openMerchantPreview(slug)}
    >
      <Eye size={14} aria-hidden="true" />
    </button>
  </div>;
}

const cnyFormat = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });

export function MerchantExplorerHost() {
  const t = useTranslations();
  const compareList = useCompareList();
  const [previewSlug, setPreviewSlug] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<MerchantPreviewData | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [compareOpen, setCompareOpen] = useState(false);
  const [compareData, setCompareData] = useState<MerchantPreviewData[]>([]);
  const [compareLoading, setCompareLoading] = useState(false);

  const closePreview = useCallback(() => {
    setPreviewSlug(null);
    setPreviewData(null);
  }, []);

  useEffect(() => {
    function onPreview(event: Event) {
      const slug = (event as CustomEvent<string>).detail;
      if (!slug) return;
      setPreviewSlug(slug);
      setPreviewData(null);
      setPreviewLoading(true);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPreviewSlug(null);
        setCompareOpen(false);
      }
    }
    window.addEventListener(PREVIEW_EVENT, onPreview);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(PREVIEW_EVENT, onPreview);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!previewSlug) return;
    const controller = new AbortController();
    fetch(`/api/merchant-preview?slug=${encodeURIComponent(previewSlug)}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { merchants?: MerchantPreviewData[] } | null) => {
        if (controller.signal.aborted) return;
        setPreviewData(json?.merchants?.[0] ?? null);
      })
      .catch(() => { /* Ignore aborted requests. */ })
      .finally(() => {
        if (!controller.signal.aborted) setPreviewLoading(false);
      });
    return () => controller.abort();
  }, [previewSlug]);

  function openCompareModal() {
    if (compareList.length < 2) {
      showToast(t("请至少选择 2 家商家进行对比"));
      return;
    }
    setCompareOpen(true);
    setCompareLoading(true);
    const slugs = compareList.map((item) => item.slug).join(",");
    fetch(`/api/merchant-preview?slugs=${encodeURIComponent(slugs)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { merchants?: MerchantPreviewData[] } | null) => {
        setCompareData(json?.merchants ?? []);
      })
      .catch(() => {
        setCompareData([]);
      })
      .finally(() => setCompareLoading(false));
  }

  const lowestStart = compareData.reduce<number | null>((min, m) => {
    if (!m.starting_price) return min;
    return min === null ? m.starting_price.cnyAmount : Math.min(min, m.starting_price.cnyAmount);
  }, null);
  const highestRating = compareData.reduce<number | null>((max, m) => {
    if (m.rating_average === null) return max;
    return max === null ? m.rating_average : Math.max(max, m.rating_average);
  }, null);

  return <>
    {/* Quick View Drawer */}
    {previewSlug && <div className="drawer-backdrop" role="presentation" onClick={closePreview}>
      <aside
        className="merchant-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={t("商家快速预览")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <strong>{t("快速预览")}</strong>
          <button type="button" className="cmd-close" onClick={closePreview} aria-label={t("关闭")}>
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        <div className="drawer-body">
          {previewLoading && <p className="drawer-status">{t("正在读取商家档案...")}</p>}
          {!previewLoading && !previewData && <p className="drawer-status">{t("未找到该商家的公开档案。")}</p>}
          {previewData && <>
            <div className="drawer-hero">
              <MerchantAvatar site={previewData} size={46} />
              <div>
                <h3>{previewData.name}</h3>
                <p className="record-domain">{previewData.domain}</p>
                <div className="drawer-tags">
                  <span className="category-tag">{t(previewData.category_label)}</span>
                  <span className="category-tag">{t(previewData.lifecycle)}</span>
                  {previewData.rating_average !== null && <span className="category-tag shop-rating-scored">
                    <Star size={11} aria-hidden="true" /> {previewData.rating_average.toFixed(1)} ({previewData.rating_count})
                  </span>}
                </div>
              </div>
            </div>

            {previewData.summary && <p className="drawer-summary">{previewData.summary}</p>}

            <div className="drawer-kpi">
              <div>
                <span>{t("商品起价")}</span>
                <strong>
                  {previewData.starting_price
                    ? `${previewData.starting_price.converted ? t("约 ") : ""}${cnyFormat.format(previewData.starting_price.cnyAmount)}`
                    : t("暂无报价")}
                </strong>
              </div>
              <div>
                <span>{t("最近更新")}</span>
                <strong>{previewData.updated_at}</strong>
              </div>
            </div>

            {!!previewData.prices.length && <section className="drawer-section">
              <h4>{t("公开报价")} ({previewData.prices.length})</h4>
              <ul className="drawer-price-list">
                {previewData.prices.map((p, i) => (
                  <li key={`${p.plan}-${i}`}>
                    <div>
                      <strong>{p.plan}</strong>
                      <span>{[p.period && t(p.period), p.region && t(p.region), p.recorded_at].filter(Boolean).join(" · ")}</span>
                    </div>
                    <span className="drawer-price-val">{p.amount}</span>
                  </li>
                ))}
              </ul>
            </section>}

            {!!previewData.reviews.length && <section className="drawer-section">
              <h4>{t("近期评价")}</h4>
              <ul className="drawer-review-list">
                {previewData.reviews.map((r) => (
                  <li key={r.id}>
                    <div className="drawer-review-meta">
                      {r.score !== null && <strong>{r.score} / 5</strong>}
                      <span>{r.created_at}</span>
                    </div>
                    <p>{r.body}</p>
                  </li>
                ))}
              </ul>
            </section>}
          </>}
        </div>

        {previewData && <div className="drawer-footer">
          <Link href={previewData.href} className="button primary" onClick={closePreview}>
            {t("进入完整档案")}
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>}
      </aside>
    </div>}

    {/* Floating PK Compare Tray */}
    {compareList.length > 0 && <div className="compare-tray" role="region" aria-label={t("商家 PK 对比栏")}>
      <div className="compare-tray-items">
        <span className="compare-tray-label"><Scale size={15} aria-hidden="true" />{t("已选对比")} ({compareList.length}/{MAX_COMPARE})</span>
        {compareList.map((item) => (
          <span key={item.slug} className="compare-chip">
            <span>{item.name}</span>
            <button
              type="button"
              aria-label={t("移除 {name}", { name: item.name })}
              onClick={() => writeCompare(compareList.filter((entry) => entry.slug !== item.slug))}
            >
              <X size={12} aria-hidden="true" />
            </button>
          </span>
        ))}
      </div>
      <div className="compare-tray-actions">
        <button type="button" className="compare-clear-btn" onClick={() => writeCompare([])}>
          <Trash2 size={14} aria-hidden="true" />{t("清空")}
        </button>
        <button type="button" className="button primary compare-go-btn" onClick={openCompareModal} disabled={compareList.length < 2}>
          {t("开始 PK 对比")}
        </button>
      </div>
    </div>}

    {/* PK Compare Matrix Modal */}
    {compareOpen && <div className="cmd-backdrop compare-modal-backdrop" role="presentation" onClick={() => setCompareOpen(false)}>
      <div className="compare-modal" role="dialog" aria-modal="true" aria-label={t("商家横向 PK 对比")} onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <strong><Scale size={16} aria-hidden="true" /> {t("商家横向 PK 对比")}</strong>
          <button type="button" className="cmd-close" onClick={() => setCompareOpen(false)} aria-label={t("关闭")}>
            <X size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="compare-modal-body">
          {compareLoading ? <p className="drawer-status">{t("正在汇总对比数据...")}</p> : <div className="compare-grid-wrap">
            <table className="pk-table">
              <thead>
                <tr>
                  <th>{t("对比维度")}</th>
                  {compareData.map((m) => (
                    <th key={m.slug}>
                      <Link href={m.href} className="pk-merchant-head" onClick={() => setCompareOpen(false)}>
                        <MerchantAvatar site={m} size={28} />
                        <span>{m.name}</span>
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>{t("服务分类")}</th>
                  {compareData.map((m) => <td key={m.slug}><span className="category-tag">{t(m.category_label)}</span></td>)}
                </tr>
                <tr>
                  <th>{t("商品起价")}</th>
                  {compareData.map((m) => {
                    const isBest = lowestStart !== null && m.starting_price?.cnyAmount === lowestStart;
                    return <td key={m.slug} className={isBest ? "pk-best" : undefined}>
                      {m.starting_price ? `${m.starting_price.converted ? t("约 ") : ""}${cnyFormat.format(m.starting_price.cnyAmount)}` : t("暂无报价")}
                      {isBest && <small className="pk-win-tag">{t("最低起价")}</small>}
                    </td>;
                  })}
                </tr>
                <tr>
                  <th>{t("综合评分")}</th>
                  {compareData.map((m) => {
                    const isBest = highestRating !== null && m.rating_average === highestRating;
                    return <td key={m.slug} className={isBest ? "pk-best" : undefined}>
                      {m.rating_average !== null ? `${m.rating_average.toFixed(1)} / 5 (${m.rating_count})` : t("评分暂无")}
                      {isBest && <small className="pk-win-tag">{t("最高评分")}</small>}
                    </td>;
                  })}
                </tr>
                <tr>
                  <th>{t("域名")}</th>
                  {compareData.map((m) => <td key={m.slug} className="pk-mono">{m.domain}</td>)}
                </tr>
                <tr>
                  <th>{t("运营状态 / 性质")}</th>
                  {compareData.map((m) => <td key={m.slug}>{[t(m.lifecycle), m.operator && t(m.operator)].filter(Boolean).join(" · ")}</td>)}
                </tr>
                <tr>
                  <th>{t("最近更新")}</th>
                  {compareData.map((m) => <td key={m.slug}>{m.updated_at}</td>)}
                </tr>
                <tr>
                  <th>{t("代表报价")}</th>
                  {compareData.map((m) => (
                    <td key={m.slug}>
                      {m.prices.length ? <ul className="pk-price-mini">
                        {m.prices.slice(0, 3).map((p, idx) => (
                          <li key={idx}><span>{p.plan}</span><strong>{p.amount}</strong></li>
                        ))}
                      </ul> : <span className="record-domain">{t("暂无公开报价")}</span>}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th>{t("操作")}</th>
                  {compareData.map((m) => (
                    <td key={m.slug}>
                      <Link href={m.href} className="button secondary pk-open-btn" onClick={() => setCompareOpen(false)}>
                        {t("完整档案")}<ArrowUpRight size={13} aria-hidden="true" />
                      </Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>}
        </div>
      </div>
    </div>}
  </>;
}
