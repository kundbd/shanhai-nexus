"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useTranslations } from "./language";
import { showToast } from "./toast";

export function CopyButton({ value, label }: { value: string; label?: string }) {
  const t = useTranslations();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const target = label ?? value;

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      showToast(`${t("已复制")} ${target}`);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      showToast(t("复制失败"));
    }
  }

  return <button
    type="button"
    className="copy-inline-btn"
    data-copied={copied ? "true" : undefined}
    aria-label={`${t("复制")} ${target}`}
    title={`${t("复制")} ${target}`}
    onClick={onCopy}
  >
    {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
  </button>;
}
