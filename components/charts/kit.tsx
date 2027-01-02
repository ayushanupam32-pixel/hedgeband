"use client";

import { Fragment, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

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
      className="pointer-events-none absolute left-0 z-10 whitespace-nowrap rounded-control border border-line-strong bg-surface px-3 pb-2 pt-1.5 text-[0.8125rem] leading-5 shadow-[0_4px_14px_-6px_rgb(15_23_42/0.12)]"
      style={{ top }}
    >
      <p className="mb-1 border-b border-line pb-1 font-medium text-ink">{title}</p>
      {/* Values share one right-aligned column, wide enough that the box keeps its size from day to day. */}
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2">
        {rows.map((r) => (
          <Fragment key={r.label}>
            <LineKey color={r.color} dashed={r.dashed} />
            <span className="text-muted">{r.label}</span>
            <span className="num min-w-[7ch] pl-2 text-right font-semibold text-ink">{r.value}</span>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

export interface Key { label: string; color: string; strong?: boolean }

export function Legend({ keys, className = "" }: { keys: Key[]; className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-x-4 text-[0.875rem] leading-5 text-muted ${className}`}>
      {keys.map((k) => (
        <li key={k.label} className={`flex items-center gap-2 ${k.strong ? "text-ink" : ""}`}><LineKey color={k.color} />{k.label}</li>
      ))}
    </ul>
  );
}

export function ChartTitle({ children, unit, legend }: { children: ReactNode; unit: string; legend?: Key[] }) {
  return (
    <div className="mb-1">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h3 className="text-[0.9375rem] font-semibold leading-6 text-ink">{children}</h3>
        {/* On its own line at the widths where only some titles would leave room for it. */}
        {legend && <Legend keys={legend} className="md:max-xl:w-full" />}
      </div>
      <p className="text-[0.875rem] leading-5 text-muted">{unit}</p>
    </div>
  );
}

/** Shared axis styles: numbers in mono, names in sans. Size and ink never change between charts. */
export const axisText = { fontSize: 12, fill: "var(--color-muted)", fontFamily: "var(--font-mono)", letterSpacing: "-0.01em" } as const;
export const axisName = { fontSize: 13, fill: "var(--color-body)", fontFamily: "var(--font-sans)" } as const;
/** Straight lines snap to whole pixels, so they stay thin instead of blurring across two. */
const hairline = { strokeWidth: 1, shapeRendering: "crispEdges" } as const;

/** Gridlines with their values. */
export function YAxis({ ticks, y, width, format }: { ticks: number[]; y: (v: number) => number; width: number; format?: (v: number) => string }) {
  return ticks.map((t) => (
    <g key={t}>
      <line x1={0} x2={width} y1={y(t)} y2={y(t)} stroke="var(--color-line)" {...hairline} />
      {format && <text x={-10} y={y(t)} dy="0.32em" textAnchor="end" {...axisText}>{format(t)}</text>}
    </g>
  ));
}

/** The line a chart stands on. */
export function Baseline({ y, width }: { y: number; width: number }) {
  return <line x1={0} x2={width} y1={y} y2={y} stroke="var(--color-line-strong)" {...hairline} />;
}

/** A tick under the plot and its value. Labels at either end stay inside the chart. */
export function XTick({ x, y, anchor = "middle", children }: { x: number; y: number; anchor?: "start" | "middle" | "end"; children: ReactNode }) {
  return (
    <>
      <line x1={x} x2={x} y1={y} y2={y + 5} stroke="var(--color-line-strong)" {...hairline} />
      <text x={x} y={y + 19} textAnchor={anchor} {...axisText}>{children}</text>
    </>
  );
}

/** Marks the position being read. */
export function Crosshair({ x, height }: { x: number; height: number }) {
  return <line x1={x} x2={x} y1={0} y2={height} stroke="var(--color-baseline)" {...hairline} />;
}
