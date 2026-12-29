"use client";

import { useTranslations } from "@/components/site/language";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Github, Mail, Menu, Send, User, X } from "lucide-react";
import { useEffect, useState } from "react";
import { brand } from "@/lib/brand";
import { MessagesLink } from "./announcements";
import { Brand } from "./brand";
import { ThemeSwitch } from "./theme";

const navigation = [
  { href: "/", label: "首页", match: (path: string) => path === "/" },
  { href: "/services", label: "服务目录", match: (path: string) => path.startsWith("/services") || path.startsWith("/categories/") || path.startsWith("/products/") },
  { href: "/rankings", label: "排行榜", match: (path: string) => path === "/rankings" },
  { href: "/community", label: "评论社区", match: (path: string) => path === "/community" || path.startsWith("/community/") },
  { href: "/observations", label: "评测与观察", match: (path: string) => path.startsWith("/observations") || path.startsWith("/updates") },
  { href: "/tools", label: "工具与指南", match: (path: string) => path === "/tools" || path.startsWith("/tools/") },
];

function MenuContactLinks() {
  const t = useTranslations();
  const label = t("合作与反馈");
  return <div role="group" aria-label={label} className="header-contact-links header-contact-links-menu">
    <span className="header-contact-label" aria-hidden="true">{label}</span>
    <a href={brand.repositoryUrl} target="_blank" rel="noreferrer" aria-label={t("山海知序 GitHub")} title="GitHub">
      <Github size={17} aria-hidden="true" />
    </a>
    <a className="header-telegram" href={brand.telegramUrl} target="_blank" rel="noreferrer" aria-label={t("通过 Telegram 联系")} title="Telegram">
      <Send size={16} aria-hidden="true" />
    </a>
    <a href={`mailto:${brand.cooperationEmail}`} aria-label={t("发送邮件至 {email}", { email: brand.cooperationEmail })} title={brand.cooperationEmail}>
      <Mail size={17} aria-hidden="true" />
    </a>
  </div>;
}

export function Header({ region }: { region: React.ReactNode }) {
  const t = useTranslations();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 34);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      {region}
      <header className={scrolled ? "site-header is-scrolled" : "site-header"}>
        <div className="scroll-progress-bar" aria-hidden="true" />
        <div className="frame header-inner">
          <div className="header-brand"><Brand homeLabel={t("首页")} /></div>
          <nav id="main-navigation" aria-label={t("主导航")} className={open ? "main-nav open" : "main-nav"}>
            {navigation.map(({ href, label, match }) => {
              const active = match(path);
              return <Link key={href} href={href} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}>{t(label)}</Link>;
            })}
            {open && <MenuContactLinks />}
          </nav>
          <div className="header-actions">
            <MessagesLink active={path === "/messages"} onClick={() => setOpen(false)} />
            <Link href="/account" prefetch={false} className="header-account" aria-current={path === "/account" ? "page" : undefined} aria-label={t("个人中心")} title={t("个人中心")}>
              <User size={16} aria-hidden="true" />
              <span className="header-account-text">{t("个人中心")}</span>
            </Link>
            <ThemeSwitch />
            <button className="icon-button menu-button" aria-label={open ? t("关闭菜单") : t("打开菜单")} aria-expanded={open} aria-controls="main-navigation" onClick={() => setOpen(!open)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
          </div>
        </div>
      </header>
    </>
  );
}
