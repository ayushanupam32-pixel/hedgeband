"use client";

import { useRef, type ReactNode } from "react";
import { BandStage } from "./BandStage";
import type { FrameInfo, SceneData } from "./engine";

export interface Tally {
  name: string;
  /** Trades made and dollars paid by the close of each day. The last entry includes selling what is left. */
  trades: number[];
  paid: number[];
}

const count = (n: number) => (n === 1 ? "1 trade" : `${n} trades`);
const money = (v: number) => `$${Math.round(v)}`;

/** Both methods on the same prices. The scroll is the market: it turns the days, forwards and backwards. */
export function Peak({ data, classic, agent, intro, note, alt }: { data: SceneData; classic: Tally; agent: Tally; intro: ReactNode; note: string; alt: string }) {
  const days = classic.paid.length - 1;
  const shown = useRef(-1);

  const place = (f: FrameInfo, stage: HTMLElement) => {
    const get = (k: string) => stage.querySelector<HTMLElement>(`[data-k="${k}"]`)!;
    const put = (key: string, p: { x: number; y: number }, pull: number) => {
      get(key).style.transform = `translate3d(calc(${p.x.toFixed(1)}px - ${pull}%), max(calc(var(--bar) + 8px), calc(${p.y.toFixed(1)}px - 100% - ${f.tall ? 15 : 20}px)), 0)`; // never under the page header
    };
    put("classic", f.classicTop, 50);
    put("agent", f.agentTop, f.tall ? 50 : 38);
    const day = Math.min(Math.floor(f.day + 0.02), days);
    if (day === shown.current) return;
    shown.current = day;
    get("day").textContent = String(day);
    for (const [key, t] of [["classic", classic], ["agent", agent]] as const) {
      get(`${key}-paid`).textContent = money(t.paid[day]);
      get(`${key}-trades`).textContent = count(t.trades[day]);
    }
  };

  return (
    <BandStage view="peak" data={data} picture="peak" alt={alt} className="peak-track" stageClass="peak-stage" onFrame={place}>
      <div className="peak-intro wrap relative">{intro}</div>
      <dl className="peak-counts wrap">
        {([["classic", classic], ["agent", agent]] as const).map(([key, t]) => (
          <div key={key} data-k={key} className="peak-count">
            <dt className="text-[0.9375rem] font-medium leading-5 text-body">{t.name}</dt>
            <dd>
              <span data-k={`${key}-paid`} className="num block text-[1.75rem] font-semibold leading-9 text-ink md:text-[2.25rem] md:leading-10">{money(t.paid[days])}</span>
              <span data-k={`${key}-trades`} className="block text-[0.9375rem] leading-5 tabular-nums text-body">{count(t.trades[days])}</span>
            </dd>
          </div>
        ))}
      </dl>
      <div className="peak-foot wrap">
        <p className="text-[1.125rem] font-medium text-ink">Day <span data-k="day" className="num">{days}</span> of {days}</p>
        <p className="figure-note mt-1 max-w-[44ch]">{note}</p>
      </div>
    </BandStage>
  );
}
