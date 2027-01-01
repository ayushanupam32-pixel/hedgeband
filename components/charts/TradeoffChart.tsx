"use client";

import { curveMonotoneX } from "@visx/curve";
import { Group } from "@visx/group";
import { scaleLinear } from "@visx/scale";
import { LinePath } from "@visx/shape";
import { useState, type CSSProperties, type PointerEvent } from "react";
import { dollars } from "@/lib/format";
import type { TradeoffPoint } from "@/lib/types";
import { axisText, LineKey, useWidth } from "./kit";

/** Cost, error and their sum for classic hedging, from eight times a day to monthly. */
export function TradeoffChart({ points, size }: { points: TradeoffPoint[]; size: number }) {
  const rows = points.map((p) => ({ ...p, cost: p.cost * size, error: p.error * size, total: (p.cost + p.error) * size }));
  const best = rows.reduce((b, r, i) => (r.total < rows[b].total ? i : b), 0);
  const [at, setAt] = useState(1);
  const [ref, width] = useWidth(700);
  const height = 380;
  const pad = 12; // half the slider thumb, so the marker and thumb line up
  const m = { top: 12, right: pad, bottom: 12, left: 50 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;
  const last = rows.length - 1;
  const x = scaleLinear({ domain: [0, last], range: [0, w] });
  const y = scaleLinear({ domain: [0, Math.max(...rows.map((r) => r.total))], range: [h, 0], nice: true });
  const point = rows[at];

  const lines = [
    { id: "total", label: "Combined", color: "var(--color-ink)", stroke: 2.75, dash: undefined },
    { id: "cost", label: "Trading cost", color: "var(--color-baseline)", stroke: 2, dash: undefined },
    { id: "error", label: "Hedging error", color: "var(--color-baseline)", stroke: 2, dash: "5 5" },
  ] as const;

  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === "pointermove" && e.pointerType !== "mouse" && e.buttons === 0) return;
    if (e.type === "pointermove" && e.buttons === 0) return;
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setAt(Math.min(last, Math.max(0, Math.round((px / w) * last))));
  };
  const verdict =
    at === best ? "The sweet spot for a fixed schedule." : at < best ? "Well protected, but overpaying." : "Cheap to run, but exposed.";

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-14">
      <div className="min-w-0">
        <div ref={ref} className="relative overflow-hidden" style={{ height }}>
          <svg width={width} height={height} aria-hidden="true" className="block">
            <Group left={m.left} top={m.top}>
              {y.ticks(5).map((t) => (
                <g key={t}>
                  <line x1={0} x2={w} y1={y(t)} y2={y(t)} stroke="var(--color-line)" />
                  <text x={-10} y={y(t)} dy="0.32em" textAnchor="end" {...axisText}>{dollars(t)}</text>
                </g>
              ))}
              <line x1={x(at)} x2={x(at)} y1={0} y2={h + 12} stroke="var(--color-ink)" />
              {lines.map((l) => (
                <LinePath key={l.id} data={rows} x={(_, i) => x(i)} y={(r) => y(r[l.id])} curve={curveMonotoneX} stroke={l.color} strokeWidth={l.stroke} strokeDasharray={l.dash} strokeLinecap="round" />
              ))}
              {lines.map((l) => (
                <circle key={l.id} cx={x(at)} cy={y(point[l.id])} r={l.id === "total" ? 6 : 4.5} fill={l.color} stroke="var(--color-page)" strokeWidth={2} />
              ))}
            </Group>
          </svg>
          <div
            className="absolute cursor-ew-resize touch-pan-y"
            style={{ left: m.left, top: 0, width: w, height }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }}
            onPointerMove={drag}
          />
        </div>
        <div style={{ paddingLeft: m.left - pad }}>
          <input
            type="range"
            className="range"
            min={0}
            max={last}
            step={1}
            value={at}
            aria-label="How often the hedge is adjusted"
            aria-valuetext={`${point.label}. Trading cost ${dollars(point.cost)}, hedging error ${dollars(point.error)}, combined ${dollars(point.total)}`}
            onChange={(e) => setAt(Number(e.target.value))}
            style={{ "--fill": `${(at / last) * 100}%` } as CSSProperties}
          />
          <div className="flex justify-between px-1 text-[0.875rem] text-muted">
            <span>Trades more often</span>
            <span>Trades less often</span>
          </div>
        </div>
      </div>

      <div className="self-center">
        <p className="title text-2xl">{point.label}</p>
        <p className="mt-1 min-h-12 text-body lg:min-h-0">{verdict}</p>
        <dl className="mt-5">
          {[lines[1], lines[2], lines[0]].map((l) => (
            <div key={l.id} className={`flex items-baseline justify-between gap-4 py-2 ${l.id === "total" ? "mt-1 border-t border-line-strong pt-3" : ""}`}>
              <dt className="flex items-center gap-2.5"><LineKey color={l.color} dashed={!!l.dash} />{l.label}</dt>
              <dd className={`num font-semibold text-ink ${l.id === "total" ? "text-3xl" : "text-xl"}`}>{dollars(point[l.id])}</dd>
            </div>
          ))}
        </dl>
      </div>

      <details className="group lg:col-span-2">
        <summary className="inline-flex min-h-11 items-center font-medium text-accent-strong underline decoration-line-strong underline-offset-4 hover:decoration-current">
          <span className="group-open:hidden">Show the numbers as a table</span>
          <span className="hidden group-open:inline">Hide the table</span>
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full max-w-2xl text-right text-[0.9375rem]">
            <thead>
              <tr className="border-b border-line-strong text-ink">
                <th scope="col" className="py-2 text-left font-medium">Adjusted</th>
                <th scope="col" className="py-2 pl-3 font-medium">Trading cost</th>
                <th scope="col" className="py-2 pl-3 font-medium">Hedging error</th>
                <th scope="col" className="py-2 pl-3 font-medium">Combined</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row" className="py-1.5 text-left font-normal">{r.label}</th>
                  {[r.cost, r.error, r.total].map((v, i) => <td key={i} className="num py-1.5">{dollars(v)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
