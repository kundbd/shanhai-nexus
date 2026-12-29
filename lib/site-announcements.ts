type AnnouncementEntry = { id: string; title: string } & (
  | { publishedAt: string }
  | { id: "site-introduction" | "registration-code"; publishedAt?: never }
);

export const registrationCodeAdvice = "用户注册时未接收到验证码可以检查垃圾邮箱或者等待片刻";

export const siteAnnouncements = [
  { id: "site-introduction", title: "站点公告" },
  { id: "registration-code", title: "注册验证码提醒" },
  { id: "network-proxy-region", title: "网络代理信息服务地区公告", publishedAt: "2026-11-19T20:54:00+08:00" },
  { id: "flagship-ui-upgrade-20261206", title: "界面焕新与交互体验升级公告", publishedAt: "2026-12-06T13:48:00+08:00" },
] as const satisfies readonly AnnouncementEntry[];

export type SiteAnnouncement = (typeof siteAnnouncements)[number];
import { siteServiceRegionClause } from "./site-consent";


export const announcementText = {
  "site-introduction": [
    "可查商家档案、商品报价和山海观察。登录后可匿名评价商家，也可以用账号名在社区发帖和互动。",
    "持续补充商家和商品，定期复核报价和失效链接，审核社区内容并处理纠错。",
    "评论区严禁涉政",
  ],
  "registration-code": [registrationCodeAdvice],
  "network-proxy-region": [
    "即日起，本站不再对中国大陆地区开放网络代理信息服务。中国大陆用户严禁使用 VPN 浏览此类内容，否则后果自负。",
    siteServiceRegionClause,
  ],
  "flagship-ui-upgrade-20261206": [
    "山海知序全站已完成新版界面与交互升级：重构首页、服务目录、商家档案、排行榜、评论社区与工具中心视觉体验，首页新增实时行情指数与行情分布直方图，支持零延迟切换报价区间。",
    "同时新增全局快捷搜索、商家快速预览与多商家对比、API 中转成本估算及行情/档案分享图导出，并全面优化了移动端窄屏排版与触控体验。",
  ],
} as const satisfies Record<SiteAnnouncement["id"], readonly string[]>;
