"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Compass, Flame, MessageSquare, Search, Store, Wrench, X } from "lucide-react";
import { useTranslations } from "./language";

const openEvent = "shanhai-open-command";

export function openCommandPalette() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(openEvent));
}

interface QuickSite {
  id: number;
  name: string;
  domain: string;
  category: string;
  href: string;
  match: string | null;
}

interface QuickItem {
  id: string;
  title: string;
  description: string;
  category: string;
  href: string;
}

interface PaletteEntry {
  key: string;
  group: string;
  title: string;
  subtitle: string;
  href: string;
  kind: "nav" | "site" | "tool" | "search";
}

const quickNavs = [
  { href: "/services", title: "服务目录", subtitle: "按分类浏览全部公开商家档案" },
  { href: "/rankings", title: "排行榜", subtitle: "查看热门商家与高频比价榜单" },
  { href: "/community", title: "评论社区", subtitle: "浏览匿名商家评价与使用经验讨论" },
  { href: "/observations", title: "评测与观察", subtitle: "阅读站方观察与第三方来源测评" },
  { href: "/tools", title: "工具与指南", subtitle: "本地 JSON、Base64、订阅计算等实用工具" },
] as const;

const hotTerms = ["ChatGPT Plus", "Claude Pro", "DeepSeek API", "虚拟信用卡", "Cursor"] as const;

export function CommandPalette() {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [sites, setSites] = useState<QuickSite[]>([]);
  const [items, setItems] = useState<QuickItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setSites([]);
    setItems([]);
    setActiveIndex(0);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      } else if (event.key === "Escape") {
        setOpen(false);
      }
    }
    function onOpenEvent() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(openEvent, onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(openEvent, onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/quick-search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { sites?: QuickSite[]; items?: QuickItem[] };
        setSites(data.sites ?? []);
        setItems(data.items ?? []);
        setActiveIndex(0);
      } catch {
        /* Ignore aborted requests. */
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 140);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return [
        ...quickNavs.map((nav) => ({
          key: `nav:${nav.href}`,
          group: t("快捷直达"),
          title: t(nav.title),
          subtitle: t(nav.subtitle),
          href: nav.href,
          kind: "nav" as const,
        })),
        ...hotTerms.map((term) => ({
          key: `hot:${term}`,
          group: t("热门搜索"),
          title: t(term),
          subtitle: t("搜索全站商家与公开报价"),
          href: `/search?q=${encodeURIComponent(term)}`,
          kind: "search" as const,
        })),
      ];
    }

    const list: PaletteEntry[] = [
      ...sites.map((site) => ({
        key: `site:${site.id}`,
        group: t("服务商"),
        title: site.name,
        subtitle: site.match ? `${site.domain} · ${site.match}` : `${site.domain} · ${t(site.category)}`,
        href: site.href,
        kind: "site" as const,
      })),
      ...items.map((item) => ({
        key: `item:${item.id}`,
        group: t("工具与内容"),
        title: t(item.title),
        subtitle: t(item.description),
        href: item.href,
        kind: "tool" as const,
      })),
      {
        key: `full:${trimmed}`,
        group: t("全站检索"),
        title: `${t("搜索")} “${trimmed}”`,
        subtitle: t("前往完整搜索结果页查看全部匹配"),
        href: `/search?q=${encodeURIComponent(trimmed)}`,
        kind: "search",
      },
    ];
    return list;
  }, [items, query, sites, t]);

  const safeIndex = entries.length ? Math.min(activeIndex, entries.length - 1) : 0;

  function navigateTo(href: string) {
    close();
    router.push(href);
  }

  function onQueryChange(next: string) {
    setQuery(next);
    if (!next.trim()) {
      setSites([]);
      setItems([]);
      setLoading(false);
      setActiveIndex(0);
    }
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!entries.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % entries.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + entries.length) % entries.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = entries[safeIndex];
      if (target) navigateTo(target.href);
    }
  }

  if (!open) return null;

  function EntryIcon({ kind, href }: { kind: PaletteEntry["kind"]; href: string }) {
    if (kind === "site") return <Store size={15} aria-hidden="true" />;
    if (kind === "tool") return <Wrench size={15} aria-hidden="true" />;
    if (kind === "search") return <Search size={15} aria-hidden="true" />;
    if (href === "/rankings") return <Flame size={15} aria-hidden="true" />;
    if (href === "/community") return <MessageSquare size={15} aria-hidden="true" />;
    return <Compass size={15} aria-hidden="true" />;
  }

  return <div className="cmd-backdrop" role="presentation" onClick={close}>
    <div
      className="cmd-dialog"
      role="dialog"
      aria-modal="true"
      aria-label={t("快捷搜索")}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="cmd-input-row">
        <Search size={18} className="cmd-search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={onInputKeyDown}
          placeholder={t("搜索商家、域名、模型、工具或直达页面...")}
          aria-label={t("快捷搜索输入")}
          autoComplete="off"
        />
        {loading && <span className="cmd-loading">{t("检索中")}</span>}
        <button type="button" className="cmd-close" onClick={close} aria-label={t("关闭")}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="cmd-results" role="listbox" aria-label={t("快捷结果")}>
        {entries.map((entry, idx) => {
          const showGroup = idx === 0 || entries[idx - 1].group !== entry.group;
          const isSelected = idx === safeIndex;
          return <div key={entry.key}>
            {showGroup && <p className="cmd-group-label">{entry.group}</p>}
            <button
              type="button"
              role="option"
              aria-selected={isSelected}
              className={`cmd-item${isSelected ? " is-active" : ""}`}
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => navigateTo(entry.href)}
            >
              <span className="cmd-item-icon"><EntryIcon kind={entry.kind} href={entry.href} /></span>
              <span className="cmd-item-copy">
                <strong>{entry.title}</strong>
                <span>{entry.subtitle}</span>
              </span>
              <ArrowRight size={14} className="cmd-item-arrow" aria-hidden="true" />
            </button>
          </div>;
        })}
      </div>

      <div className="cmd-footer">
        <span><kbd>↑</kbd><kbd>↓</kbd> {t("选择")}</span>
        <span><kbd>Enter</kbd> {t("直达")}</span>
        <span><kbd>Esc</kbd> {t("关闭")}</span>
      </div>
    </div>
  </div>;
}
