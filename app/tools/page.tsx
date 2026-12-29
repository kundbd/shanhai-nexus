import { getTranslations } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { tools } from "@/lib/catalog";
import { ToolCard } from "@/components/catalog/cards";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("工具与指南"), alternates: { canonical: "/tools" } };
}

export default async function ToolsPage() {
  const t = await getTranslations();
  return <div className="frame page tools-hub-page">
    <div className="subpage-hero">
      <div className="subpage-hero-copy">
        <p className="arch-eyebrow">
          <span className="live-dot" aria-hidden="true" />
          <span>{t("本地实用工具")}</span>
          <span className="arch-eyebrow-sep" aria-hidden="true">/</span>
          <span className="arch-eyebrow-mono">TOOLS SUITE</span>
        </p>
        <h1>{t("工具与指南")}</h1>
        <p>{t("所有工具均在浏览器本地运行，保护你的隐私数据安全。")}</p>
      </div>
    </div>
    <div className="tools-grid">{tools.map((tool) => <ToolCard key={tool.id} tool={tool} />)}</div>
  </div>;
}
