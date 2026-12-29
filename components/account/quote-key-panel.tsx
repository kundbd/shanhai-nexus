"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "@/components/site/language";
import { CopyButton } from "@/components/site/copy-button";

export function QuoteKeyPanel({initialSuffix}:{initialSuffix:string|null}) {
  const t=useTranslations();
  const [suffix,setSuffix]=useState(initialSuffix);
  const [secret,setSecret]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function change() {
    if (busy || (suffix && !window.confirm(t("撤销后，使用此 Key 的程序将立即失去访问权限。继续？")))) return;
    setBusy(true);setError("");
    try {
      const res=await fetch("/api/account/quote-key",{method:suffix?"DELETE":"POST",cache:"no-store",
        headers:suffix?{"X-Key-Suffix":suffix}:{}});
      if (!res.ok) throw new Error();
      if (suffix) {setSecret("");setSuffix(null);}
      else {
        const {key}=await res.json() as {key:string};
        setSecret(key);setSuffix(key.slice(-6));
      }
    } catch {setError(t("操作未完成，请刷新个人中心查看 Key 状态。"));}
    finally {setBusy(false);}
  }
  return <section id="quote-api" aria-labelledby="quote-api-title">
    <div className="directory-section"><h2 id="quote-api-title">{t("报价 API")}</h2><Link className="text-link" href="/docs/quotes-api">{t("接口文档")}</Link></div>
    <p className="section-note">{t("每个账号可免费申请一个 Key，每分钟最多查询 30 次。")}</p>
    {secret && <div role="status"><p>{t("请现在复制完整 Key，离开本页后只显示末六位。")}</p>
      <code style={{overflowWrap:"anywhere",userSelect:"all"}}>{secret}</code> <CopyButton value={secret} label="API Key" /></div>}
    {suffix && !secret && <p><code>snq_••••{suffix}</code></p>}
    <button type="button" className="button secondary" onClick={change} disabled={busy}>{suffix?t("撤销 Key"):t("免费申请 Key")}</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}
