import { getSiteLanguage, getTranslations } from "@/lib/i18n/server";
import { Github, Globe, Mail, Send } from "lucide-react";
import { brand } from "@/lib/brand";
import { regionDisplay } from "@/lib/geo/region-display";
import { contentAudience } from "@/lib/geo/request";
import { LanguageSwitch } from "./language";

export async function RegionIndicator() {
  const t = await getTranslations();
  const { country } = await contentAudience();
  const { label, flag } = regionDisplay(country, await getSiteLanguage());
  const contactLabel = t("合作与反馈");
  return <div className="region-strip">
    <div className="frame header-region">
      <div role="group" aria-label={contactLabel} className="utility-contacts">
        <span className="utility-contact-label" aria-hidden="true">{contactLabel}</span>
        <a href={brand.repositoryUrl} target="_blank" rel="noreferrer" aria-label={t("山海知序 GitHub")} title="GitHub">
          <Github size={14} aria-hidden="true" />
        </a>
        <a href={brand.telegramUrl} target="_blank" rel="noreferrer" aria-label={t("通过 Telegram 联系")} title="Telegram">
          <Send size={13} aria-hidden="true" />
        </a>
        <a href={`mailto:${brand.cooperationEmail}`} aria-label={t("发送邮件至 {email}", { email: brand.cooperationEmail })} title={brand.cooperationEmail}>
          <Mail size={14} aria-hidden="true" />
        </a>
      </div>
      <div className="utility-right">
        <span className="current-region">
          {flag ? <span className="region-flag" aria-hidden="true" data-flag={flag.code} style={{ backgroundSize: flag.backgroundSize, backgroundPosition: flag.backgroundPosition }} />
            : <Globe size={14} aria-hidden="true" />}
          <span>{t("当前内容地区：{label}", { label: t(label ?? "其他区域") })}</span>
        </span>
        {process.env.GEO_IP_MODE === "nginx-direct" && <a className="region-data-source" href="https://db-ip.com" rel="noreferrer">{t("地区数据由 DB-IP 提供")}</a>}
        <LanguageSwitch />
      </div>
    </div>
  </div>;
}
