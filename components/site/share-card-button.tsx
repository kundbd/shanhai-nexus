"use client";

import { useState } from "react";
import { Download, Share2 } from "lucide-react";
import { useTranslations } from "./language";
import { showToast } from "./toast";

export interface ShareCardMetric {
  label: string;
  value: string;
  highlight?: boolean;
}

export interface ShareCardPayload {
  badge: string;
  title: string;
  subtitle: string;
  metrics: ShareCardMetric[];
  rows?: { left: string; right: string }[];
  footer: string;
  filename: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function renderShareCanvas(payload: ShareCardPayload, dark: boolean): HTMLCanvasElement {
  const width = 760;
  const rowsCount = Math.min(payload.rows?.length ?? 0, 4);
  const height = 340 + (rowsCount > 0 ? 34 + rowsCount * 36 : 0);
  const dpr = 2;

  const canvas = document.createElement("canvas");
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);

  const colors = dark
    ? {
      bg: "#0c121c",
      card: "#131c2b",
      soft: "#1a2538",
      line: "#26354d",
      ink: "#ecf2f9",
      body: "#b7c4d6",
      muted: "#8a9bb2",
      accent: "#7cb0f5",
      accentBg: "#182b47",
      glow: "rgba(124, 176, 245, 0.14)",
    }
    : {
      bg: "#f4f7fb",
      card: "#ffffff",
      soft: "#f1f5fa",
      line: "#dce4ef",
      ink: "#131e30",
      body: "#3a4759",
      muted: "#5c6b7c",
      accent: "#1554a0",
      accentBg: "#e8f0fb",
      glow: "rgba(21, 84, 160, 0.08)",
    };

  // Outer canvas background
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle top-right radial glow
  const glow = ctx.createRadialGradient(width - 90, 40, 10, width - 90, 40, 320);
  glow.addColorStop(0, colors.glow);
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Main card container
  const pad = 24;
  drawRoundedRect(ctx, pad, pad, width - pad * 2, height - pad * 2, 18);
  ctx.fillStyle = colors.card;
  ctx.fill();
  ctx.strokeStyle = colors.line;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const innerX = pad + 28;
  const innerW = width - (pad + 28) * 2;
  let y = pad + 32;

  // Brand header + badge
  ctx.font = '700 15px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillStyle = colors.ink;
  ctx.fillText("山海知序 · Shanhai Nexus", innerX, y + 14);

  ctx.font = '600 12px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  const badgeW = ctx.measureText(payload.badge).width + 20;
  drawRoundedRect(ctx, innerX + innerW - badgeW, y - 3, badgeW, 24, 12);
  ctx.fillStyle = colors.accentBg;
  ctx.fill();
  ctx.fillStyle = colors.accent;
  ctx.fillText(payload.badge, innerX + innerW - badgeW + 10, y + 13);

  // Title & subtitle
  y += 48;
  ctx.font = '700 26px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillStyle = colors.ink;
  ctx.fillText(truncateText(ctx, payload.title, innerW), innerX, y);

  y += 26;
  ctx.font = '400 14px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillStyle = colors.muted;
  ctx.fillText(truncateText(ctx, payload.subtitle, innerW), innerX, y);

  // Metrics row
  y += 24;
  const metrics = payload.metrics.slice(0, 3);
  if (metrics.length) {
    const gap = 12;
    const boxW = (innerW - gap * (metrics.length - 1)) / metrics.length;
    const boxH = 82;
    metrics.forEach((metric, i) => {
      const bx = innerX + i * (boxW + gap);
      drawRoundedRect(ctx, bx, y, boxW, boxH, 12);
      ctx.fillStyle = metric.highlight ? colors.accentBg : colors.soft;
      ctx.fill();
      ctx.strokeStyle = metric.highlight ? colors.accent : colors.line;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = '600 12px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      ctx.fillStyle = colors.muted;
      ctx.fillText(metric.label, bx + 14, y + 26);

      ctx.font = '700 22px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      ctx.fillStyle = metric.highlight ? colors.accent : colors.ink;
      ctx.fillText(truncateText(ctx, metric.value, boxW - 28), bx + 14, y + 60);
    });
    y += boxH + 18;
  }

  // Optional detail rows
  if (rowsCount > 0 && payload.rows) {
    y += 10;
    const list = payload.rows.slice(0, rowsCount);
    list.forEach((row) => {
      drawRoundedRect(ctx, innerX, y, innerW, 30, 8);
      ctx.fillStyle = colors.soft;
      ctx.fill();

      ctx.font = '600 12.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      ctx.fillStyle = colors.body;
      ctx.fillText(truncateText(ctx, row.left, innerW - 150), innerX + 12, y + 19);

      ctx.font = '700 13px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = colors.accent;
      const rw = ctx.measureText(row.right).width;
      ctx.fillText(row.right, innerX + innerW - rw - 12, y + 19);
      y += 36;
    });
  }

  // Footer
  const footerY = height - pad - 24;
  ctx.strokeStyle = colors.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, footerY - 22);
  ctx.lineTo(innerX + innerW, footerY - 22);
  ctx.stroke();

  ctx.font = '500 12px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillStyle = colors.muted;
  ctx.fillText(truncateText(ctx, payload.footer, innerW - 180), innerX, footerY);

  ctx.font = '600 12px "Cascadia Code", Consolas, monospace';
  ctx.fillStyle = colors.accent;
  const siteTag = "shanhainexus.com";
  const tagW = ctx.measureText(siteTag).width;
  ctx.fillText(siteTag, innerX + innerW - tagW, footerY);

  return canvas;
}

export function ShareCardButton({
  payload,
  label = "分享卡片",
  compact = false,
}: {
  payload: ShareCardPayload;
  label?: string;
  compact?: boolean;
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);

  async function generate() {
    if (busy) return;
    setBusy(true);
    try {
      const theme = document.documentElement.dataset.theme;
      const dark = theme === "dark" || (!theme && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
      const canvas = renderShareCanvas(payload, dark);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("blob_failed");

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${payload.filename}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(t("已生成并下载分享卡片 PNG"));
    } catch {
      showToast(t("生成分享卡片失败，请重试"));
    } finally {
      setBusy(false);
    }
  }

  return <button
    type="button"
    className={compact ? "share-card-btn is-compact" : "button secondary share-card-btn"}
    onClick={() => void generate()}
    disabled={busy}
    title={t("一键导出高清分享图片")}
  >
    {busy ? <Download size={14} aria-hidden="true" /> : <Share2 size={14} aria-hidden="true" />}
    <span>{t(label)}</span>
  </button>;
}
