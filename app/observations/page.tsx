import { getTranslations } from "@/lib/i18n/server";
import type { Metadata } from "next";
import Link from "next/link";
import { ObservationLink } from "@/components/directory/display";
import { publicEditorials } from "@/lib/directory/read";
import { contentVisibility } from "@/lib/geo/request";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return {title:t("评测与观察"),description:t("以可追溯来源整理数字服务的价格、条件和消费问题。"),alternates:{canonical:"/observations"}};
}

export default async function Observations() {
  const t = await getTranslations();
  const entries = publicEditorials(undefined,undefined,undefined,await contentVisibility());
  return <div className="frame page directory-page editorial-page">
    <div className="subpage-hero">
      <div className="subpage-hero-copy">
        <p className="arch-eyebrow">
          <span className="live-dot" aria-hidden="true" />
          <span>{t("评测与观察")}</span>
          <span className="arch-eyebrow-sep" aria-hidden="true">/</span>
          <span className="arch-eyebrow-mono">OBSERVATIONS</span>
        </p>
        <h1>{t("山海观察")}</h1>
        <p>{t("消费指南与第三方测评摘要，附可查阅的原始来源。")}</p>
      </div>
      <div className="subpage-hero-actions">
        <Link className="button secondary" href="/updates">{t("查看最新动态")}</Link>
      </div>
    </div>
    <div className="story-index story-grid">{entries.map((entry)=><ObservationLink key={entry.id} entry={entry}/>)}</div>
    {!entries.length && <p className="plain-empty boxed-empty">{t("暂无已发布的观察。")}</p>}
  </div>;
}
