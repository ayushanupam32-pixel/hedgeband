"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

/** Width of the chart's box. `initial` is used for the server render, before measuring. */
export function useWidth(initial: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(initial);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(200, Math.round(el.clientWidth)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

export interface Margin { top: number; right: number; bottom: number; left: number }

/**
 * Invisible layer over the plot. Pointer and arrow keys both move the crosshair,
 * and screen readers hear the value at each position.
 */
export function HoverLayer({
  box, count, active, onActive, toX, label, describe, rest,
}: {
  box: { left: number; top: number; width: number; height: number };
  count: number;
  active: number | null;
  onActive: (i: number | null) => void;
  toX: (i: number) => number;
  label: string;
  describe: (i: number) => string;
  /** Position reported to assistive tech before the user moves the crosshair */
  rest: number;
}) {
  const nearest = (e: PointerEvent<HTMLDivElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    for (let i = 1; i < count; i++) if (Math.abs(toX(i) - x) < Math.abs(toX(best) - x)) best = i;
    if (best !== active) onActive(best);
  };
  const onKey = (e: KeyboardEvent) => {
    const at = active ?? rest;
    const next = {
      ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1,
      PageUp: at + 5, PageDown: at - 5, Home: 0, End: count - 1,
    }[e.key];
    if (next !== undefined) {
      e.preventDefault();
      onActive(Math.min(count - 1, Math.max(0, next)));
    } else if (e.key === "Escape") onActive(null);
  };
  const at = active ?? rest;
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={count - 1}
      aria-valuenow={at}
      aria-valuetext={describe(at)}
      className="absolute cursor-crosshair touch-pan-y"
      style={box}
      onPointerMove={nearest}
      onPointerDown={nearest}
      onPointerLeave={() => onActive(null)}
      onFocus={(e) => { if (active === null && e.currentTarget.matches(":focus-visible")) onActive(rest); }}
      onBlur={() => onActive(null)}
      onKeyDown={onKey}
    />
  );
}

/** `dashed` can be a dash pattern, for a chart with more than one kind of broken line. */
export function LineKey({ color, dashed = false }: { color: string; dashed?: boolean | string }) {
  return (
    <svg width="16" height="8" aria-hidden="true" className="shrink-0">
      <line x1="1" x2="15" y1="4" y2="4" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={dashed === true ? "4 4" : dashed || undefined} />
    </svg>
  );
}

export function Tooltip({
  x, width, top = 8, title, rows,
}: {
  x: number;
  width: number;
  top?: number;
  title: string;
  rows: { label: string; value: string; color: string; dashed?: boolean | string }[];
}) {
  // Sits right of the crosshair, flips left when there is no room, and never leaves the chart.
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const own = el.offsetWidth;
    const left = x + 12 + own <= width ? x + 12 : x - 12 - own;
    el.style.left = `${Math.max(0, Math.min(left, width - own))}px`;
  });
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 z-10 rounded-control border border-line-strong bg-surface px-3 py-2 text-[0.8125rem] leading-5 shadow-[0_6px_20px_-8px_rgb(15_23_42/0.28)]"
      style={{ top }}
    >
      <p className="whitespace-nowrap text-muted">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2 whitespace-nowrap">
          <LineKey color={r.color} dashed={r.dashed} />
          <span className="num font-semibold text-ink">{r.value}</span>
          <span className="text-muted">{r.label}</span>
        </p>
      ))}
    </div>
  );
}

export function ChartTitle({ children, unit }: { children: ReactNode; unit: string }) {
  return (
    <div className="mb-1">
      <h3 className="text-[0.9375rem] font-semibold leading-6 text-ink">{children}</h3>
      <p className="text-[0.8125rem] leading-5 text-muted">{unit}</p>
    </div>
  );
}

/** Shared axis text style: size and ink never change between charts. */
export const axisText = { fontSize: 12, fill: "var(--color-muted)", fontFamily: "var(--font-mono)", letterSpacing: "-0.02em" } as const;
