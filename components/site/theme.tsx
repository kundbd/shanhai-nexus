"use client";

import type { MouseEvent } from "react";
import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { themeStorageKey } from "@/lib/brand";
import { useTranslations } from "./language";

const modes = [
  { value: "system", label: "跟随系统", Icon: Monitor },
  { value: "light", label: "浅色", Icon: Sun },
  { value: "dark", label: "深色", Icon: Moon },
] as const;
type Mode = (typeof modes)[number]["value"];

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { ready: Promise<void> };
};

const themeEvent = "shanhai-theme-change";

function subscribe(listener: () => void) {
  function sync(event: StorageEvent) {
    if (event.key !== themeStorageKey) return;
    if (event.newValue === "light" || event.newValue === "dark") {
      document.documentElement.dataset.theme = event.newValue;
    } else {
      delete document.documentElement.dataset.theme;
    }
    listener();
  }
  window.addEventListener(themeEvent, listener);
  window.addEventListener("storage", sync);
  return () => {
    window.removeEventListener(themeEvent, listener);
    window.removeEventListener("storage", sync);
  };
}

function currentMode(): Mode {
  const active = document.documentElement.dataset.theme;
  return active === "light" || active === "dark" ? active : "system";
}

function applyMode(next: Mode) {
  if (next === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(themeStorageKey, next);
  } catch { /* Theme still applies for this page. */ }
  window.dispatchEvent(new Event(themeEvent));
}

export function ThemeSwitch() {
  const t = useTranslations();
  const mode = useSyncExternalStore(subscribe, currentMode, (): Mode => "system");

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const next = modes[(modes.findIndex((entry) => entry.value === mode) + 1) % modes.length].value;
    const doc = document as ViewTransitionDocument;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!doc.startViewTransition || reduced) {
      applyMode(next);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX || rect.left + rect.width / 2;
    const y = event.clientY || rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = doc.startViewTransition(() => applyMode(next));
    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 420,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    }).catch(() => { /* Transition aborted or unsupported. */ });
  }

  const { Icon, label } = modes.find((entry) => entry.value === mode)!;
  return <button className="icon-button theme-button" aria-label={t("切换主题，当前{label}", { label: t(label) })} title={t("主题 · {label}", { label: t(label) })} onClick={toggle}><Icon size={18} aria-hidden="true" /></button>;
}
