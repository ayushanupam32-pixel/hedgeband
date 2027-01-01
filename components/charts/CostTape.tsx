"use client";

import { Group } from "@visx/group";
import { scaleLinear } from "@visx/scale";
import { LinePath } from "@visx/shape";
import { useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { dollars } from "@/lib/format";
import { axisText, HoverLayer, Tooltip, useWidth } from "./kit";

/**
 * Scrolling plays the option's life one day at a time: the price moves, the classic
 * method trades, and the bill grows. Without motion it shows the finished picture.
 */
export function CostTape({ prices, fees, paid, total, trades }: {
  prices: number[];
  /** Cost of each day's trade, dollars per contract */
  fees: number[];
  /** Running total by day, dollars per contract, including the final unwind */
  paid: number[];
  total: number;
  trades: number[];
}) {
  const days = prices.length - 1;
  const tall = useRef<HTMLDivElement>(null);
  const clip = useRef<SVGRectElement>(null);
  const head = useRef<SVGLineElement>(null);
  const dayText = useRef<HTMLSpanElement>(null);
  const tradeText = useRef<HTMLSpanElement>(null);
  const paidText = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [ref, width] = useWidth(1160);
  const reduce = useReducedMotion();

  const height = 440;
  const m = { top: 32, right: 12, bottom: 30, left: 50 };
  const w = width - m.left - m.right;
  const priceH = 212;
  const barsTop = 262;
  const barsH = height - m.top - m.bottom - barsTop;
  const x = scaleLinear({ domain: [0, days], range: [0, w] });
  const y = scaleLinear({ domain: [Math.min(...prices) - 1, Math.max(...prices) + 1], range: [priceH, 0] });
  const b = scaleLinear({ domain: [0, Math.max(...fees)], range: [0, barsH] });

  const { scrollYProgress } = useScroll({ target: tall, offset: ["start start", "end end"] });
  const draw = useCallback(
    (progress: number) => {
      const t = reduce ? 1 : Math.min(1, Math.max(0, (progress - 0.02) / 0.86));
      const at = t * days;
      const day = Math.floor(at);
      clip.current?.setAttribute("width", String(t === 1 ? w + 20 : (at / days) * w + 2));
      head.current?.setAttribute("transform", `translate(${(at / days) * w} 0)`);
      head.current?.setAttribute("opacity", t === 0 || t === 1 ? "0" : "1");
      if (dayText.current) dayText.current.textContent = String(day);
      if (tradeText.current) tradeText.current.textContent = String(trades.filter((d) => d <= day).length);
      if (paidText.current) paidText.current.textContent = dollars(paid[day], 2);
    },
    [reduce, days, w, trades, paid],
  );
  useMotionValueEvent(scrollYProgress, "change", draw);
  useEffect(() => draw(scrollYProgress.get()), [draw, scrollYProgress]);

  const figures = [
    { label: "Trading day", node: <span ref={dayText}>{days}</span> },
    { label: "Trades made", node: <span ref={tradeText}>{trades.length}</span> },
    { label: "Paid in trading costs", node: <span ref={paidText}>{dollars(total, 2)}</span> },
  ];

  return (
    <div ref={tall} className="h-[230vh] motion-reduce:h-auto noscript:h-auto">
      <div className="sticky top-16 flex min-h-[calc(100dvh-4rem)] flex-col justify-center py-6 motion-reduce:static motion-reduce:min-h-0 motion-reduce:pt-14 noscript:static noscript:min-h-0 noscript:pt-14">
        <div className="wrap">
          <p className="sr-only">
            Over {days} trading days the classic method makes {trades.length} trades and pays {dollars(total, 2)} in trading costs.
          </p>
          <dl aria-hidden="true" className="grid grid-cols-[auto_auto_1fr] gap-x-8 border-b border-line-strong pb-5 md:gap-x-16">
            {figures.map((f, i) => (
              <div key={f.label} className={i === 2 ? "text-right" : ""}>
                <dt className="text-[0.8125rem] leading-5 text-muted md:text-[0.9375rem]">{f.label}</dt>
                <dd className={`num mt-1 font-semibold leading-none text-ink ${i === 2 ? "text-[1.75rem] md:text-5xl" : "text-[1.75rem] text-muted md:text-5xl"}`}>{f.node}</dd>
              </div>
            ))}
          </dl>
          <div ref={ref} className="relative mt-5 overflow-hidden" style={{ height }}>
            <svg width={width} height={height} aria-hidden="true" className="block">
              <defs>
                <clipPath id="tape"><rect ref={clip} x={-6} y={-12} width={w + 20} height={height} /></clipPath>
              </defs>
              <Group left={m.left} top={m.top}>
                {y.ticks(4).map((t) => (
                  <g key={t}>
                    <line x1={0} x2={w} y1={y(t)} y2={y(t)} stroke="var(--color-line)" />
                    <text x={-10} y={y(t)} dy="0.32em" textAnchor="end" {...axisText}>{dollars(t)}</text>
                  </g>
                ))}
                <text x={0} y={-18} {...axisText} fontFamily="var(--font-sans)" letterSpacing="0">Stock price, US dollars</text>
                <text x={0} y={barsTop - 12} {...axisText} fontFamily="var(--font-sans)" letterSpacing="0">Each bar is one trade. Taller bars cost more.</text>
                <line x1={0} x2={w} y1={barsTop + barsH} y2={barsTop + barsH} stroke="var(--color-line-strong)" />
                {active !== null && <line x1={x(active)} x2={x(active)} y1={0} y2={barsTop + barsH} stroke="var(--color-line-strong)" />}
                <g clipPath="url(#tape)">
                  <LinePath<number> data={prices} x={(_, i) => x(i)} y={(v) => y(v)} stroke="var(--color-ink)" strokeWidth={2} strokeLinejoin="round" />
                  {fees.map((f, i) => {
                    const bw = Math.min(10, (w / days) * 0.62);
                    const bh = Math.max(f > 0 ? 1 : 0, b(f));
                    return <rect key={i} x={x(i) - (i === 0 ? 0 : bw / 2)} y={barsTop + barsH - bh} width={bw} height={bh} rx={Math.min(2, bw / 2)} fill="var(--color-baseline)" opacity={active === null || active === i ? 1 : 0.5} />;
                  })}
                  {active !== null && <circle cx={x(active)} cy={y(prices[active])} r={4.5} fill="var(--color-ink)" stroke="var(--color-page)" strokeWidth={2} />}
                </g>
                <line ref={head} x1={0} x2={0} y1={0} y2={barsTop + barsH} stroke="var(--color-ink)" strokeWidth={1} opacity={0} />
                {[0, 21, 42, 63].filter((t) => t <= days).map((t) => (
                  <text key={t} x={x(t)} y={barsTop + barsH + 20} textAnchor={t === 0 ? "start" : t === days ? "end" : "middle"} {...axisText}>{t === 0 ? "Day 0" : t}</text>
                ))}
              </Group>
            </svg>
            {active !== null && (
              <Tooltip
                x={m.left + x(active)}
                width={width}
                title={`Day ${active}`}
                rows={[
                  { label: "Stock price", value: dollars(prices[active], 2), color: "var(--color-ink)" },
                  ...(active < days ? [{ label: "This trade", value: dollars(fees[active], 2), color: "var(--color-baseline)" }] : []),
                ]}
              />
            )}
            <HoverLayer
              box={{ left: m.left, top: m.top, width: w, height: barsTop + barsH }}
              count={days + 1}
              active={active}
              onActive={setActive}
              toX={x}
              rest={days}
              label="Stock price and trading cost by day"
              describe={(i) => `Day ${i}. Stock price ${dollars(prices[i], 2)}. Paid so far ${dollars(paid[i], 2)}`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
