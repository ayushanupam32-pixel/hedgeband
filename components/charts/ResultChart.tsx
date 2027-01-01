"use client";

import { Group } from "@visx/group";
import { scaleLinear } from "@visx/scale";
import { LinePath } from "@visx/shape";
import { useState } from "react";
import { dollars, percent } from "@/lib/format";
import type { ResultSeries } from "@/lib/results";
import { axisText, HoverLayer, LineKey, Tooltip, useWidth } from "./kit";

/** Agent against baseline by cost level. With no series it keeps the axes and says so. */
export function ResultChart({ title, unit, series }: { title: string; unit: string; series: ResultSeries | null }) {
  const [active, setActive] = useState<number | null>(null);
  const [ref, width] = useWidth(380);
  const height = 250;
  const m = { top: 12, right: 14, bottom: 42, left: 50 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;
  const last = series ? series.costLevels.length - 1 : 0;
  const x = scaleLinear({ domain: series ? [series.costLevels[0], series.costLevels[last]] : [0, 1], range: [0, w] });
  const y = scaleLinear({ domain: [0, series ? Math.max(...series.agent, ...series.baseline) : 1], range: [h, 0], nice: 4 });
  const at = (i: number) => x(series ? series.costLevels[i] : 0);
  const lines = series
    ? [
        { id: "baseline", label: "Delta hedging", color: "var(--color-baseline)", values: series.baseline, stroke: 2 },
        { id: "agent", label: "RL agent", color: "var(--color-agent)", values: series.agent, stroke: 2.75 },
      ]
    : [];

  return (
    <figure className="min-w-0">
      <figcaption>
        <h3 className="text-[0.9375rem] font-semibold leading-6 text-ink">{title}</h3>
        <p className="text-[0.8125rem] leading-5 text-muted">{unit}</p>
      </figcaption>
      <ul className="mt-2 flex gap-5 text-[0.8125rem] leading-5 text-muted">
        <li className="flex items-center gap-2"><LineKey color="var(--color-baseline)" />Delta hedging</li>
        <li className="flex items-center gap-2"><LineKey color="var(--color-agent)" />RL agent</li>
      </ul>
      <div ref={ref} className="relative mt-2 overflow-hidden" style={{ height }}>
        <svg width={width} height={height} aria-hidden="true" className="block">
          <Group left={m.left} top={m.top}>
            {(series ? y.ticks(4) : [0, 0.25, 0.5, 0.75, 1]).map((t) => (
              <g key={t}>
                <line x1={0} x2={w} y1={y(t)} y2={y(t)} stroke="var(--color-line)" />
                {series && <text x={-10} y={y(t)} dy="0.32em" textAnchor="end" {...axisText}>{dollars(t)}</text>}
              </g>
            ))}
            <line x1={0} x2={w} y1={h} y2={h} stroke="var(--color-line-strong)" />
            {active !== null && <line x1={at(active)} x2={at(active)} y1={0} y2={h} stroke="var(--color-line-strong)" />}
            {lines.map((l) => (
              <LinePath<number> key={l.id} data={l.values} x={(_, i) => at(i)} y={(v) => y(v)} stroke={l.color} strokeWidth={l.stroke} strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="draw" />
            ))}
            {active !== null && lines.map((l) => (
              <circle key={l.id} cx={at(active)} cy={y(l.values[active])} r={4.5} fill={l.color} stroke="var(--color-surface)" strokeWidth={2} />
            ))}
            {series && [0, Math.round(last / 2), last].map((i) => (
              <text key={i} x={at(i)} y={h + 19} textAnchor={i === 0 ? "start" : i === last ? "end" : "middle"} {...axisText}>{percent(series.costLevels[i])}</text>
            ))}
            <text x={w / 2} y={h + 37} textAnchor="middle" {...axisText} fontFamily="var(--font-sans)" letterSpacing="0">Cost per trade</text>
          </Group>
        </svg>
        {!series && (
          <p className="absolute inset-x-0 grid place-items-center" style={{ left: m.left, top: m.top, height: h }}>
            <span className="num bg-surface px-3 py-1 text-[0.9375rem] font-medium text-muted">[RESULT PENDING]</span>
          </p>
        )}
        {series && active !== null && (
          <Tooltip
            x={m.left + at(active)}
            width={width}
            title={`${percent(series.costLevels[active])} per trade`}
            rows={lines.map((l) => ({ label: l.label, value: dollars(l.values[active], 2), color: l.color }))}
          />
        )}
        {series && (
          <HoverLayer
            box={{ left: m.left, top: m.top, width: w, height: h }}
            count={last + 1}
            active={active}
            onActive={setActive}
            toX={at}
            rest={last}
            label={title}
            describe={(i) => `${percent(series.costLevels[i])} per trade. ${lines.map((l) => `${l.label}: ${dollars(l.values[i], 2)}`).join(". ")}`}
          />
        )}
      </div>
    </figure>
  );
}
