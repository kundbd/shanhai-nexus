"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Search, Store, Wrench } from "lucide-react";
import { useTranslations } from "@/components/site/language";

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

interface Suggestion {
  key: string;
  kind: "site" | "tool";
  title: string;
  subtitle: string;
  href: string;
}

export function PublicSearch({ q = "", action = "/search" }: { q?: string; action?: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [value, setValue] = useState(q);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  useEffect(() => {
    const trimmed = value.trim();
    if (!open || !trimmed) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/quick-search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { sites?: QuickSite[]; items?: QuickItem[] };
        const next: Suggestion[] = [
          ...(data.sites ?? []).map((site) => ({
            key: `site:${site.id}`,
            kind: "site" as const,
            title: site.name,
            subtitle: site.match ? `${site.domain} · ${site.match}` : `${site.domain} · ${t(site.category)}`,
            href: site.href,
          })),
          ...(data.items ?? []).map((item) => ({
            key: `item:${item.id}`,
            kind: "tool" as const,
            title: t(item.title),
            subtitle: t(item.description),
            href: item.href,
          })),
        ];
        setSuggestions(next);
        setActiveIndex(-1);
      } catch {
        /* Ignore aborted requests. */
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 150);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, t, value]);

  function onChange(next: string) {
    setValue(next);
    setOpen(true);
    setActiveIndex(-1);
    if (!next.trim()) {
      setSuggestions([]);
      setLoading(false);
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || !suggestions.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    } else if (event.key === "Enter" && activeIndex >= 0 && suggestions[activeIndex]) {
      event.preventDefault();
      const target = suggestions[activeIndex];
      setOpen(false);
      router.push(target.href);
    }
  }

  const showDropdown = open && value.trim().length > 0 && (loading || suggestions.length > 0);

  return <div ref={wrapRef} className="public-search-wrap">
    <form action={action} role="search" className="public-search" onSubmit={() => setOpen(false)}>
      <Search size={19} aria-hidden="true" />
      <input
        key={q}
        type="search"
        name="q"
        maxLength={160}
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        aria-label={t("搜索服务商、域名或关键词")}
        placeholder={t("搜索服务商、域名或关键词")}
        autoComplete="off"
      />
      <button type="submit" className="button primary">{t("搜索")}</button>
    </form>

    {showDropdown && <div className="public-search-dropdown" role="listbox" aria-label={t("实时联想结果")}>
      {loading && !suggestions.length && <p className="public-search-status">{t("正在检索...")}</p>}
      {suggestions.map((item, idx) => (
        <button
          key={item.key}
          type="button"
          role="option"
          aria-selected={idx === activeIndex}
          className={`cmd-item${idx === activeIndex ? " is-active" : ""}`}
          onMouseEnter={() => setActiveIndex(idx)}
          onClick={() => {
            setOpen(false);
            router.push(item.href);
          }}
        >
          <span className="cmd-item-icon">
            {item.kind === "site" ? <Store size={15} aria-hidden="true" /> : <Wrench size={15} aria-hidden="true" />}
          </span>
          <span className="cmd-item-copy">
            <strong>{item.title}</strong>
            <span>{item.subtitle}</span>
          </span>
          <ArrowRight size={14} className="cmd-item-arrow" aria-hidden="true" />
        </button>
      ))}
    </div>}
  </div>;
}
