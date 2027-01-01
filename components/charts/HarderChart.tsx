"use client";

import { Group } from "@visx/group";
import { scaleLinear } from "@visx/scale";
import { LinePath } from "@visx/shape";
import { useState } from "react";
import { dollars } from "@/lib/format";
import type { CostError, HarderTest } from "@/lib/types";
import { axisText, ChartTitle, HoverLayer, LineKey, Tooltip, useWidth } from "./kit";

/** Error of a rule at a given trading cost, read off its curve. Null where the rule never trades that little or that much. */
function errorAt(points: CostError[], cost: number): number | null {
  const curve = points.toSorted((p, q) => p[0] - q[0]);
  const i = curve.findIndex(([c]) => c >= cost);
  if (i < 0 || (i === 0 && curve[0][0] !== cost)) return null;
  if (i === 0) return curve[0][1];
  const [[c0, e0], [c1, e1]] = [curve[i - 1], curve[i]];
  return e0 + ((e1 - e0) * (cost - c0)) / (c1 - c0);
}

type Props = Pick<HarderTest, "agent" | "textbook" | "informed" | "best" | "delta"> & { title: string; unit: string };

/** Trading cost against hedging error: one point for each balance of cost and risk. */
export function HarderChart({ title, unit, agent, textbook, informed, best, delta }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const [ref, width] = useWidth(1100);
  const height = 400;
  const m = { top: 12, right: 16, bottom: 44, left: 50 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;
  const ends = (xs: number[]) => [5 * Math.floor(Math.min(...xs) / 5), 5 * Math.ceil(Math.max(...xs) / 5)];
  const marks = [...agent, ...delta.map((d) => d.at)];
  const [x0, x1] = ends(marks.map(([c]) => c));
  const [y0, y1] = ends([...marks, ...best].map(([, e]) => e));
  const x = scaleLinear({ domain: [x0, x1], range: [0, w] });
  const y = scaleLinear({ domain: [y0 - 5, y1], range: [h, 0] });
  const inside = (c: CostError[]) => c.filter(([a, b]) => a >= x0 && a <= x1 && b <= y1).sort((p, q) => p[0] - q[0]);

  const lines = [
    { id: "agent", label: "RL agent", color: "var(--color-agent)", stroke: 2.75, dash: undefined, key: false, curve: agent, points: agent },
    { id: "textbook", label: "Textbook rule", color: "var(--color-baseline)", stroke: 2, dash: undefined, key: false, curve: textbook, points: inside(textbook) },
    { id: "informed", label: "Informed rule", color: "var(--color-baseline)", stroke: 2, dash: "6 5", key: true, curve: informed, points: inside(informed) },
    { id: "best", label: "Best possible", color: "var(--color-baseline-strong)", stroke: 2, dash: "0.5 5", key: "0.5 4.5", curve: best, points: inside(best) },
  ];
  const rows = agent.map(([cost, error]) => ({
    cost,
    errors: lines.map((l) => (l.id === "agent" ? error : errorAt(l.curve, cost))),
  }));
  const last = agent.length - 1;
  // Daily delta hedging sits at the right edge. Its label goes to the left, or below where the textbook rule ends too close by.
  const beside = width >= 760;

  return (
    <figure className="min-w-0">
      <figcaption><ChartTitle unit={unit}>{title}</ChartTitle></figcaption>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.875rem] leading-5 text-muted">
        {lines.map((l) => <li key={l.id} className="flex items-center gap-2"><LineKey color={l.color} dashed={l.key} />{l.label}</li>)}
        <li className="flex items-center gap-2">
          <svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="4.5" fill="var(--color-baseline-strong)" /></svg>Delta hedging
        </li>
      </ul>
      <div ref={ref} className="relative mt-3 overflow-hidden" style={{ height }}>
        <svg width={width} height={height} aria-hidden="true" className="block">
          <Group left={m.left} top={m.top}>
            {y.ticks(6).map((t) => (
              <g key={t}>
                <line x1={0} x2={w} y1={y(t)} y2={y(t)} stroke="var(--color-line)" />
                <text x={-10} y={y(t)} dy="0.32em" textAnchor="end" {...axisText}>{dollars(t)}</text>
              </g>
            ))}
            {x.ticks(width < 520 ? 4 : 7).map((t) => (
              <text key={t} x={x(t)} y={h + 20} textAnchor="middle" {...axisText}>{dollars(t)}</text>
            ))}
            <text x={w / 2} y={h + 39} textAnchor="middle" {...axisText} fontFamily="var(--font-sans)" letterSpacing="0">Trading cost per option</text>
            {active !== null && <line x1={x(agent[active][0])} x2={x(agent[active][0])} y1={0} y2={h} stroke="var(--color-line-strong)" />}
            {lines.toReversed().map((l) => (
              <LinePath<CostError> key={l.id} data={l.points} x={([c]) => x(c)} y={([, e]) => y(e)} stroke={l.color} strokeWidth={l.stroke} strokeDasharray={l.dash} strokeLinejoin="round" strokeLinecap="round" {...(l.id === "agent" && { pathLength: 1, className: "draw" })} />
            ))}
            {agent.map(([c, e], i) => (
              <circle key={c} cx={x(c)} cy={y(e)} r={i === active ? 6 : 4.5} fill="var(--color-agent)" stroke="var(--color-surface)" strokeWidth={2} />
            ))}
            {delta.map(({ everyDays, at: [c, e] }) => {
              const edge = everyDays === 1, below = edge && !beside;
              return (
                <g key={everyDays}>
                  <circle cx={x(c)} cy={y(e)} r={4.5} fill="var(--color-baseline-strong)" stroke="var(--color-surface)" strokeWidth={2} />
                  <text x={x(c) + (below ? 4.5 : edge ? -14 : 12)} y={y(e) + (below ? 27 : 0)} dy={below ? 0 : "0.32em"} textAnchor={edge ? "end" : "start"} {...axisText} fontFamily="var(--font-sans)" letterSpacing="0" stroke="var(--color-surface)" strokeWidth={5} strokeLinejoin="round" paintOrder="stroke">
                    {edge ? "Every day" : `Every ${everyDays} days`}
                  </text>
                </g>
              );
            })}
          </Group>
        </svg>
        {active !== null && (
          <Tooltip
            x={m.left + x(agent[active][0])}
            width={width}
            title={`Error at ${dollars(agent[active][0])} of trading cost`}
            rows={lines.flatMap((l, k) => {
              const e = rows[active].errors[k];
              return e === null ? [] : [{ label: l.label, value: dollars(e), color: l.color, dashed: l.key }];
            })}
          />
        )}
        <HoverLayer
          box={{ left: m.left, top: m.top, width: w, height: h }}
          count={agent.length}
          active={active}
          onActive={setActive}
          toX={(i) => x(agent[i][0])}
          rest={Math.floor(last / 2)}
          label={title}
          describe={(i) => `Trading cost ${dollars(agent[i][0])}. Hedging error: ${lines.map((l, k) => `${l.label} ${rows[i].errors[k] === null ? "not available" : dollars(rows[i].errors[k]!)}`).join(", ")}`}
        />
      </div>
      <details className="group">
        <summary className="inline-flex min-h-11 items-center font-medium text-ink underline decoration-muted/50 underline-offset-4 hover:decoration-current">
          <span className="group-open:hidden">Show the numbers as a table</span>
          <span className="hidden group-open:inline">Hide the table</span>
        </summary>
        <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Hedging error at the same trading cost">
          <table className="w-full max-w-3xl text-right text-[0.875rem] sm:text-[0.9375rem]">
            <caption className="pb-3 text-left text-[0.875rem] text-muted">Hedging error of each strategy at the agent’s trading cost. A dash means its curve has no point at that cost.</caption>
            <thead>
              <tr className="border-b border-line-strong align-bottom text-ink">
                <th scope="col" className="py-2 text-left font-medium">Cost</th>
                {lines.map((l) => <th key={l.id} scope="col" className="py-2 pl-2 font-medium sm:pl-3">{l.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.cost}>
                  <th scope="row" className="num py-1.5 text-left font-normal">{dollars(r.cost, 1)}</th>
                  {r.errors.map((e, k) => <td key={lines[k].id} className="num py-1.5 pl-2 sm:pl-3">{e === null ? "-" : dollars(e, 1)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
