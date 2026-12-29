"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";

const toastEvent = "shanhai-toast";

interface ToastItem {
  id: number;
  message: string;
}

export function showToast(message: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<string>(toastEvent, { detail: message }));
}

export function ToastViewport() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    let seq = 0;
    const timers = new Map<number, number>();

    function onToast(event: Event) {
      const message = (event as CustomEvent<string>).detail;
      if (!message) return;
      const id = ++seq;
      setItems((prev) => [...prev.slice(-2), { id, message }]);
      const timer = window.setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
        timers.delete(id);
      }, 2200);
      timers.set(id, timer);
    }

    window.addEventListener(toastEvent, onToast);
    return () => {
      window.removeEventListener(toastEvent, onToast);
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  if (!items.length) return null;

  return <div className="toast-viewport" role="status" aria-live="polite" aria-atomic="true">
    {items.map((item) => (
      <div key={item.id} className="toast-pill">
        <Check size={14} aria-hidden="true" />
        <span>{item.message}</span>
      </div>
    ))}
  </div>;
}
