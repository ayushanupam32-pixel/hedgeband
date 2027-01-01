"use client";

import { useState } from "react";
import { LineKey } from "./kit";
import { TimeChart } from "./TimeChart";

/** Shares held by each strategy on the same price path. */
export function HeroChart({
  days, classic, policy, policyName, classicTrades, policyTrades,
}: {
  days: number;
  classic: number[];
  policy: number[];
  policyName: string;
  classicTrades: number;
  policyTrades: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const all = [...classic, ...policy];
  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <h3 className="text-[0.9375rem] font-semibold leading-6 text-ink">Shares held to offset one option</h3>
        <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[0.875rem] leading-6">
          <li className="flex items-center gap-2"><LineKey color="var(--color-baseline)" />Classic: <span className="num font-semibold text-ink">{classicTrades} trades</span></li>
          <li className="flex items-center gap-2"><LineKey color="var(--color-agent)" />{policyName}: <span className="num font-semibold text-ink">{policyTrades} trades</span></li>
        </ul>
      </div>
      <TimeChart
        label="Shares held by day"
        series={[
          { id: "classic", label: "Classic", color: "var(--color-baseline)", values: classic, weight: "normal", step: true },
          { id: "policy", label: policyName, color: "var(--color-agent)", values: policy, weight: "strong", step: true },
        ]}
        days={days}
        height={300}
        initialWidth={640}
        domain={[Math.max(0, Math.min(...all) - 4), Math.max(...all) + 4]}
        format={(v) => String(Math.round(v))}
        active={active}
        onActive={setActive}
      />
    </>
  );
}
