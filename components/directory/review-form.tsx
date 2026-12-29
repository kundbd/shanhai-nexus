"use client";

import { useTranslations } from "@/components/site/language";
import { Star } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";

const quickTags = [
  "发货快",
  "稳定可用",
  "售后响应快",
  "性价比高",
  "偶发掉线",
  "客服较慢",
  "需注意质保",
] as const;

export function ReviewForm({ slug, reply }: { slug: string; reply?: { thread: number; target: number } }) {
  const t = useTranslations();
  const privacy = useId();
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const [sending, setSending] = useState(false);
  const [selectedScore, setSelectedScore] = useState<string>("");
  const [pickedTags, setPickedTags] = useState<string[]>([]);
  const [result, setResult] = useState<{ ok: boolean; message: string; loginHref?: string } | null>(null);

  function toggleTag(tag: string) {
    const label = t(tag);
    const token = `#${label}`;
    const nextPicked = pickedTags.includes(tag)
      ? pickedTags.filter((item) => item !== tag)
      : [...pickedTags, tag];
    setPickedTags(nextPicked);

    const textarea = bodyRef.current;
    if (!textarea) return;
    const current = textarea.value;
    if (pickedTags.includes(tag)) {
      textarea.value = current.replace(new RegExp(`(?:^|\\s)${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`, "g"), " ").trim();
    } else {
      textarea.value = current.trim() ? `${current.trim()} ${token}` : `${token} `;
    }
    textarea.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const form = event.currentTarget;
    const body = new URLSearchParams();
    for (const [key, value] of new FormData(form)) if (typeof value === "string") body.set(key, value);
    setSending(true);
    setResult(null);
    try {
      const response = await fetch(form.action, { method: "POST", headers: { Accept: "application/json" }, body });
      const data = (await response.json()) as { ok: boolean; message: string; loginHref?: string };
      setResult(data);
      if (data.ok) {
        form.reset();
        setSelectedScore("");
        setPickedTags([]);
      }
    } catch {
      setResult({ ok: false, message: "暂时无法提交，请稍后重试。" });
    } finally {
      setSending(false);
    }
  }

  return <form className="field-stack review-form" action="/api/reviews" method="post" onSubmit={submit}>
    <input type="hidden" name="site" value={slug} />
    {reply && <><input type="hidden" name="thread" value={reply.thread} /><input type="hidden" name="reply_to" value={reply.target} /></>}
    <div hidden><label>{t("公司")}<input name="company" autoComplete="off" tabIndex={-1} /></label></div>
    {reply ? <p className="section-note">{t("回复 #{id} · 审核通过后公开。", { id: reply.target })}</p> : <>
      <p className="section-note">{t("可打分、留言，或同时提交。评价通过审核后匿名公开。")}</p>
      <div className="review-star-picker">
        <span className="review-picker-label">{t("评分")}</span>
        <input type="hidden" name="score" value={selectedScore} />
        <div className="review-stars" role="group" aria-label={t("选择评分")}>
          {[1, 2, 3, 4, 5].map((n) => {
            const active = selectedScore !== "" && Number(selectedScore) >= n;
            return <button
              key={n}
              type="button"
              className={`review-star-btn${active ? " is-lit" : ""}`}
              aria-pressed={selectedScore === String(n)}
              aria-label={t("{rating} 分", { rating: n })}
              onClick={() => setSelectedScore((prev) => (prev === String(n) ? "" : String(n)))}
            >
              <Star size={18} fill={active ? "currentColor" : "none"} aria-hidden="true" />
            </button>;
          })}
          <span className="review-star-text">
            {selectedScore ? t("{rating} 分", { rating: Number(selectedScore) }) : t("暂不评分")}
          </span>
        </div>
      </div>
      <div className="review-quick-tags" role="group" aria-label={t("快捷体验标签")}>
        <span className="review-picker-label">{t("快捷标签")}</span>
        <div className="review-tag-pills">
          {quickTags.map((tag) => (
            <button
              key={tag}
              type="button"
              className="price-pill-btn is-compact"
              aria-pressed={pickedTags.includes(tag)}
              onClick={() => toggleTag(tag)}
            >
              #{t(tag)}
            </button>
          ))}
        </div>
      </div>
    </>}
    <label>{reply ? t("回复内容") : t("评论")}<textarea ref={bodyRef} name="body" maxLength={1000} rows={reply ? 3 : 4} required={!!reply} placeholder={reply ? t("写下你的回复，最多 1000 字") : t("分享你的实际使用体验，最多 1000 字")} aria-describedby={privacy} /></label>
    <small id={privacy} className="section-note">{t("请勿填写密码、订单号、联系方式等私人信息。")}</small>
    <button type="submit" className="button primary" disabled={sending}>{sending ? t("提交中…") : reply ? t("提交回复") : t("提交评价")}</button>
    {result && <p className={result.ok ? "form-notice" : "form-error"} role={result.ok ? "status" : "alert"}>{t(result.message)}{result.loginHref && <> <a className="text-link" href={result.loginHref}>{t("重新登录")}</a></>}</p>}
  </form>;
}
