"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

export function SpotlightCard({
  children,
  className = "",
  tilt = false,
}: {
  children: ReactNode;
  className?: string;
  tilt?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  function onMouseMove(event: MouseEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    el.style.setProperty("--mx", `${x}px`);
    el.style.setProperty("--my", `${y}px`);
    if (tilt && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      const rx = ((y / rect.height) - 0.5) * -5;
      const ry = ((x / rect.width) - 0.5) * 6;
      el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    }
  }

  function onMouseLeave() {
    if (!tilt || !ref.current) return;
    ref.current.style.transform = "";
  }

  return <div
    ref={ref}
    className={`spotlight-card${tilt ? " is-tilt" : ""}${className ? ` ${className}` : ""}`}
    onMouseMove={onMouseMove}
    onMouseLeave={onMouseLeave}
  >
    {children}
  </div>;
}

export function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const supportsCssViewTimeline = typeof CSS !== "undefined"
      && CSS.supports?.("(animation-timeline: view()) and (animation-range: entry)");
    if (
      supportsCssViewTimeline
      || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      || !("IntersectionObserver" in window)
    ) {
      const id = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -36px 0px", threshold: 0.04 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return <div
    ref={ref}
    className={`reveal-block${visible ? " is-visible" : ""}${className ? ` ${className}` : ""}`}
    style={delay ? { transitionDelay: `${delay}ms` } : undefined}
  >
    {children}
  </div>;
}
