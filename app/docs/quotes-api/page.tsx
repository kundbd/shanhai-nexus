import Link from "next/link";
import { getTranslations } from "@/lib/i18n/server";
import { siteUrl } from "@/lib/site";

export const metadata={title:"报价 API · Quotes API"};

export default async function QuoteDocs() {
  const t=await getTranslations();
  const example=new URL("/api/v1/quotes?category=ai&product=ChatGPT&tier=Plus&period=month&delivery=topup&sort=price_asc&limit=5",siteUrl()).href;
  const fields=[
    ["category","ai / ai-relay / vps / payments / airport / vpn"],
    ["product",t("产品或模型名，例如 ChatGPT。")],
    ["tier",t("订阅等级，例如 Plus。")],
    ["period",t("month、year，或返回数据中的周期原值。")],
    ["delivery",t("topup 代充、account 成品号、code 卡密、seat 共享席位、official 官方订阅、other 其他。")],
    ["sort",t("price_asc 价格升序（默认），price_desc 价格降序。")],
    ["page / limit",t("页码从 1 开始，每页默认 20 条，最多 100 条。")],
  ];
  return <article className="frame page narrow">
    <h1>{t("报价 API")}</h1><p>{t("查询本站公开比价中的商品、商家和人民币报价。结果遵循请求来源地区的展示规则。")}</p>
    <p><Link className="text-link" href="/account#quote-api">{t("前往个人中心申请 Key")}</Link></p>
    <h2>{t("调用示例")}</h2><p>{t("在服务端设置环境变量 SHANHAI_QUOTE_KEY，然后执行以下命令。")}</p>
    <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}><code>{`curl -H "Authorization: Bearer ${"$"}SHANHAI_QUOTE_KEY" '${example}'`}</code></pre>
    <h2>{t("查询参数")}</h2><p>{t("所有参数均可选。比较价格时，请选定同一产品、等级、周期与交付方式。")}</p>
    <dl className="account-history">{fields.map(([key,label])=><div key={key}><dt><code>{key}</code></dt><dd>{label}</dd></div>)}</dl>
    <h2>{t("返回结果")}</h2><p>{t("total 为匹配报价数，page 和 limit 为当前分页。data 数组在没有匹配时为空。")}</p>
    <p>{t("每条报价包含 id、category、product、tier、period、delivery、plan 和 price_cny。API 按量报价的计价单位见 period。")}</p>
    <p>{t("merchant 和 merchant_url 为商家名称与站内详情链接。observed_at 为报价观测或核对时间，source_url 为可展示的来源链接。部分字段可为 null。")} {t("reference_only 为 true 时，报价仅供参考，库存以原商品页为准。")}</p>
    <h2>{t("限频与错误")}</h2><p>{t("每个 Key 每分钟 30 次。X-RateLimit-Remaining 表示本分钟剩余次数。报价结果最多缓存 30 秒。")}</p>
    <p>{t("400 表示参数无效，401 表示 Key 缺失、无效或已撤销，429 表示达到限额。请按 Retry-After 指定的秒数等待后重试。")}</p>
  </article>;
}
