"use client";

import { Group } from "@visx/group";
import { scaleLinear } from "@visx/scale";
import { useState } from "react";
import { percent } from "@/lib/format";
import { axisText, HoverLayer, LineKey, Tooltip, useWidth } from "./kit";

/** Average number of trades at each cost level. Classic hedging never changes, so it is a line. */
export function TradesByCost({ levels, policy, classic, policyName }: { levels: number[]; policy: number[]; classic: number; policyName: string }) {
  const [active, setActive] = useState<number | null>(null);
  const [ref, width] = useWidth(620);
  const height = 280;
  const m = { top: 14, right: 8, bottom: 44, left: 36 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;
  const slot = w / levels.length;
  const bar = Math.min(24, slot * 0.62);
  const mid = (i: number) => slot * (i + 0.5);
  const y = scaleLinear({ domain: [0, Math.max(classic, ...policy)], range: [h, 0], nice: true });
  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.875rem] leading-5 text-muted">
        <li className="flex items-center gap-2"><LineKey color="var(--color-baseline)" dashed />Classic delta hedging: <span className="num text-ink">{Math.round(classic)}</span></li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-[3px] bg-agent" />{policyName}</li>
      </ul>
      <div ref={ref} className="relative overflow-hidden" style={{ height }}>
        <svg width={width} height={height} aria-hidden="true" className="block">
          <Group left={m.left} top={m.top}>
            {y.ticks(4).map((t) => (
              <g key={t}>
                <line x1={0} x2={w} y1={y(t)} y2={y(t)} stroke="var(--color-line)" />
                <text x={-10} y={y(t)} dy="0.32em" textAnchor="end" {...axisText}>{t}</text>
              </g>
            ))}
            {policy.map((v, i) => {
              const top = y(v);
              const r = 4;
              const left = mid(i) - bar / 2;
              return (
                <path
                  key={i}
                  d={`M${left},${h} V${top + r} Q${left},${top} ${left + r},${top} H${left + bar - r} Q${left + bar},${top} ${left + bar},${top + r} V${h} Z`}
                  fill="var(--color-agent)"
                  opacity={active === null || active === i ? 1 : 0.45}
                />
              );
            })}
            <line x1={0} x2={w} y1={y(classic)} y2={y(classic)} stroke="var(--color-baseline)" strokeWidth={2} strokeDasharray="6 4" />
            <line x1={0} x2={w} y1={h} y2={h} stroke="var(--color-line-strong)" />
            {levels.map((c, i) => (i % (width < 480 ? 5 : 2) === 0) && (
              <text key={c} x={mid(i)} y={h + 19} textAnchor="middle" {...axisText}>{percent(c)}</text>
            ))}
            <text x={w / 2} y={h + 38} textAnchor="middle" {...axisText} fontFamily="var(--font-sans)" letterSpacing="0">Cost per trade</text>
          </Group>
        </svg>
        {active !== null && (
          <Tooltip
            x={m.left + mid(active)}
            width={width}
            title={`${percent(levels[active])} per trade`}
            rows={[
              { label: policyName, value: `${Math.round(policy[active])} trades`, color: "var(--color-agent)" },
              { label: "Classic", value: `${Math.round(classic)} trades`, color: "var(--color-baseline)", dashed: true },
            ]}
          />
        )}
        <HoverLayer
          box={{ left: m.left, top: m.top, width: w, height: h }}
          count={levels.length}
          active={active}
          onActive={setActive}
          toX={mid}
          rest={0}
          label="Average trades by cost level"
          describe={(i) => `${percent(levels[i])} per trade. ${policyName}: ${Math.round(policy[i])} trades. Classic: ${Math.round(classic)} trades`}
        />
      </div>
    </div>
  );
}
