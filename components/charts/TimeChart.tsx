"use client";

import { curveLinear, curveStepAfter } from "@visx/curve";
import { Group } from "@visx/group";
import { scaleLinear } from "@visx/scale";
import { LinePath } from "@visx/shape";
import { axisName, axisText, Baseline, Crosshair, HoverLayer, Tooltip, useWidth, XTick, YAxis } from "./kit";

export interface TimeSeries {
  id: string;
  label: string;
  color: string;
  values: number[];
  weight?: "strong" | "normal" | "quiet";
  step?: boolean;
}

const WEIGHT = { strong: [2.75, 1], normal: [2, 1], quiet: [1.5, 0.85] } as const;

/** Line chart over trading days, with crosshair, tooltip and optional trade marks. */
export function TimeChart({
  series, days, height, domain, format, precise = format, active, onActive, label, reference, rug, dots, endLabels = false,
  initialWidth = 560, drawKey,
}: {
  series: TimeSeries[];
  /** Last day on the x axis */
  days: number;
  height: number;
  domain: [number, number];
  format: (v: number) => string;
  /** Values under the crosshair. Defaults to the axis format. */
  precise?: (v: number) => string;
  active: number | null;
  onActive: (i: number | null) => void;
  label: string;
  /** Dashed horizontal reference line. Name it in the chart's subtitle. */
  reference?: number;
  /** Rows of trade marks under the plot */
  rug?: { id: string; label: string; color: string; days: number[]; quiet: boolean }[];
  /** Trades marked on the first series */
  dots?: { days: number[]; color: string };
  endLabels?: boolean;
  initialWidth?: number;
  /** Change to replay the draw-in */
  drawKey?: string | number;
}) {
  const [ref, width] = useWidth(initialWidth);
  const rugHeight = rug ? rug.length * 20 + 10 : 0;
  const m = { top: 10, right: endLabels ? 50 : 12, bottom: 42 + rugHeight, left: 50 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;
  const x = scaleLinear({ domain: [0, days], range: [0, w] });
  const y = scaleLinear({ domain, range: [h, 0], nice: true });
  const xTicks = [0, 1, 2, 3].map((i) => Math.round((days * i) / 3));

  const ends = series.map((s) => ({ ...s, y: y(s.values[s.values.length - 1]), last: s.values[s.values.length - 1] }));
  const collide = ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 15;

  return (
    <div ref={ref} className="relative overflow-hidden" style={{ height }}>
      <svg width={width} height={height} aria-hidden="true" className="block overflow-visible">
        <Group left={m.left} top={m.top}>
          <YAxis ticks={y.ticks(4)} y={y} width={w} format={format} />
          {reference !== undefined && (
            <line x1={0} x2={w} y1={y(reference)} y2={y(reference)} stroke="var(--color-baseline-strong)" strokeWidth={1.5} strokeDasharray="6 4" />
          )}
          {active !== null && <Crosshair x={x(active)} height={h + rugHeight} />}
          {series.map((s) => {
            const [stroke, opacity] = WEIGHT[s.weight ?? "normal"];
            return (
              <LinePath<number>
                key={`${s.id}-${drawKey ?? ""}`}
                data={s.values}
                x={(_, i) => x(i)}
                y={(v) => y(v)}
                curve={s.step ? curveStepAfter : curveLinear}
                stroke={s.color}
                strokeWidth={stroke}
                strokeOpacity={opacity}
                strokeLinejoin="round"
                strokeLinecap="round"
                fill="none"
                pathLength={1}
                className="draw"
              />
            );
          })}
          {dots?.days.map((d) => (
            <circle key={d} cx={x(d)} cy={y(series[0].values[d])} r={w < 400 ? 2.5 : 3.5} fill={dots.color} stroke="var(--color-surface)" strokeWidth={1.25} />
          ))}
          {active !== null && series.map((s) => s.values[active] !== undefined && (
            <circle key={s.id} cx={x(active)} cy={y(s.values[active])} r={4.5} fill={s.color} stroke="var(--color-surface)" strokeWidth={2} />
          ))}
          {endLabels && ends.map((e) => (!collide || e.weight !== "quiet") && (
            <text key={e.id} x={w + 8} y={e.y} dy="0.32em" {...axisText} fontSize={13} fill="var(--color-ink)" fontWeight={e.weight === "strong" ? 600 : 400}>{format(e.last)}</text>
          ))}
          {rug?.map((r, k) => (
            <Group key={r.id} top={h + 12 + k * 20}>
              {r.days.map((d) => (
                <rect key={d} x={x(d) - 1} width={2} height={14} rx={1} fill={r.color} opacity={r.quiet ? 0.55 : 1} />
              ))}
            </Group>
          ))}
          <Group top={h + rugHeight}>
            <Baseline y={0} width={w} />
            {xTicks.map((t, i) => (
              <XTick key={t} x={x(t)} y={0} anchor={i === 0 ? "start" : i === 3 ? "end" : "middle"}>{i === 0 && w >= 200 ? "Day 0" : t}</XTick>
            ))}
            <text x={w / 2} y={37} textAnchor="middle" {...axisName}>Trading days</text>
          </Group>
        </Group>
      </svg>
      {active !== null && (
        <Tooltip
          x={m.left + x(active)}
          width={width}
          title={`Day ${active}`}
          rows={[
            ...series.filter((s) => s.values[active] !== undefined).map((s) => ({ label: s.label, value: precise(s.values[active]), color: s.color })),
            ...(rug && active < days ? rug.map((r) => ({ label: r.label, value: r.days.includes(active) ? "Trades" : "Waits", color: r.color })) : []),
          ]}
        />
      )}
      <HoverLayer
        box={{ left: m.left, top: m.top, width: w, height: h + rugHeight }}
        count={days + 1}
        active={active}
        onActive={onActive}
        toX={x}
        rest={days}
        label={label}
        describe={(i) =>
          `Day ${i}. ${series.filter((s) => s.values[i] !== undefined).map((s) => `${s.label}: ${precise(s.values[i])}`).join(". ")}${
            rug && i < days ? rug.map((r) => `. ${r.label} ${r.days.includes(i) ? "trades" : "waits"}`).join("") : ""
          }`
        }
      />
    </div>
  );
}
