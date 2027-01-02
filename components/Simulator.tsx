"use client";

import { ArrowsClockwise, WarningCircle } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ChartTitle, LineKey } from "@/components/charts/kit";
import { TimeChart } from "@/components/charts/TimeChart";
import { Reveal } from "@/components/ui/Reveal";
import { deltaPositions, evaluate } from "@/lib/engine";
import { count, dollars, percent } from "@/lib/format";
import type { SimulationData, StrategyAverages } from "@/lib/types";

const CLASSIC = "Classic delta hedging";
const BASELINE = "var(--color-baseline)";
const AGENT = "var(--color-agent)";
type Strategy = "classic" | "policy";

export function Simulator() {
  const box = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<SimulationData | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/data/simulation.json`);
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as SimulationData);
    } catch {
      setFailed(true);
    }
  }, []);

  // The data file loads just before the section scrolls into view.
  useEffect(() => {
    if (!box.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void load();
      },
      { rootMargin: "900px 0px" },
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [load]);

  return (
    <div ref={box} className="panel" aria-busy={!data && !failed}>
      {data ? <Loaded data={data} /> : failed ? <Failed retry={load} /> : <Loading />}
    </div>
  );
}

function Loading() {
  return (
    // As tall as the loaded simulator, so links to the sections below it land in the right place.
    <div className="min-h-[2344px] p-4 min-[380px]:min-h-[2304px] sm:min-h-[2200px] md:min-h-[1850px] md:p-8 lg:min-h-[1171px] xl:min-h-[1112px] noscript:min-h-0" role="status">
      <span className="sr-only">Loading the simulator</span>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]">
        <div className="skeleton h-24" />
        <div className="skeleton h-24" />
        <div className="skeleton h-12 md:col-span-2 lg:col-span-1 lg:w-44" />
      </div>
      <div className="mt-16 grid gap-8 lg:grid-cols-[minmax(0,1fr)_276px] lg:gap-16">
        <div className="grid content-start gap-8 md:grid-cols-2">
          <div className="skeleton h-96 md:col-span-2" />
          <div className="skeleton h-[19rem]" />
          <div className="skeleton h-[19rem]" />
        </div>
        <div className="skeleton h-[36rem]" />
      </div>
    </div>
  );
}

function Failed({ retry }: { retry: () => void }) {
  return (
    <div className="flex min-h-96 flex-col items-center justify-center gap-4 p-8 text-center" role="alert">
      <WarningCircle size={28} className="text-muted" aria-hidden="true" />
      <p className="max-w-[40ch] text-ink">The simulation data didn’t load. Check your connection and try again.</p>
      <button type="button" className="btn btn-quiet" onClick={retry}>Try again</button>
    </div>
  );
}

const range = (values: number[], pad = 0.06): [number, number] => {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const p = (hi - lo) * pad;
  return [lo - p, hi + p];
};

function Loaded({ data }: { data: SimulationData }) {
  const { option, costLevels, contractSize, policy } = data;
  const [level, setLevel] = useState(() => {
    const i = costLevels.findIndex((c) => Math.abs(c - 0.002) < 1e-9);
    return i < 0 ? Math.floor(costLevels.length / 2) : i;
  });
  const [pathIndex, setPathIndex] = useState(0);
  const [focus, setFocus] = useState<Strategy>("policy");
  const [active, setActive] = useState<number | null>(null);

  const cost = costLevels[level];
  const path = data.paths[pathIndex];
  const classicPositions = useMemo(() => deltaPositions(path.prices, option), [path, option]);

  // Same measurement for both strategies, at every cost level, so the axes can stay fixed while the slider moves.
  const runs = useMemo(
    () =>
      costLevels.map((c, k) => ({
        classic: evaluate(path.prices, classicPositions, c, option),
        policy: evaluate(path.prices, path.policy[k], c, option),
      })),
    [path, classicPositions, costLevels, option],
  );
  const domains = useMemo(() => {
    const scale = (xs: number[]) => xs.map((v) => v * contractSize);
    return {
      price: range(path.prices, 0.08),
      cost: [0, Math.max(...runs.flatMap((r) => [r.classic.totalCost, r.policy.totalCost])) * contractSize] as [number, number],
      error: range(scale(runs.flatMap((r) => [...r.classic.error, ...r.policy.error]))),
    };
  }, [path, runs, contractSize]);

  const run = runs[level];
  const names: Record<Strategy, string> = { classic: CLASSIC, policy: policy.name };
  const shortNames: Record<Strategy, string> = { classic: "Classic", policy: policy.short };
  const weight = (s: Strategy) => (s === focus ? "strong" : "quiet") as "strong" | "quiet";
  const pair = (pick: (s: Strategy) => number[]) => {
    const all = (["classic", "policy"] as const).map((s) => ({
      id: s,
      label: shortNames[s],
      color: s === "classic" ? BASELINE : AGENT,
      weight: weight(s),
      values: pick(s).map((v) => v * contractSize),
    }));
    return focus === "classic" ? all.reverse() : all;
  };
  const legend = (["classic", "policy"] as const).map((s) => ({ label: shortNames[s], color: s === "classic" ? BASELINE : AGENT, strong: s === focus }));
  const onPath = (s: Strategy): StrategyAverages => ({
    trades: run[s].trades.length,
    cost: run[s].totalCost,
    error: Math.abs(run[s].finalError),
  });
  const tradeValue = (contractSize / 2) * option.spot;

  return (
    <>
      <div className="grid gap-x-10 gap-y-7 border-b border-line p-4 md:grid-cols-2 md:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_auto] lg:items-start">
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <label htmlFor="cost" className="font-medium text-ink">Trading cost <span className="font-normal text-muted">per trade</span></label>
            <output htmlFor="cost" className="num text-xl font-semibold text-ink">{percent(cost)}</output>
          </div>
          <input
            id="cost"
            type="range"
            className="range mt-1"
            min={0}
            max={costLevels.length - 1}
            step={1}
            value={level}
            aria-valuetext={`${percent(cost)} of each trade`}
            aria-describedby="cost-help"
            onChange={(e) => setLevel(Number(e.target.value))}
            style={{ "--fill": `${(level / (costLevels.length - 1)) * 100}%` } as CSSProperties}
          />
          <div className="range-ticks" aria-hidden="true">{costLevels.map((c) => <span key={c} />)}</div>
          {/* The scale, with what the setting means in dollars between its ends, or under them where that is too tight. Its width fits the longest amount, so it never shifts. */}
          <div className="@container mt-[3px]">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[0.875rem] leading-5 text-muted">
              <span className="num text-[0.75rem]" aria-hidden="true">{percent(costLevels[0])}</span>
              <p id="cost-help" className="order-last w-full @min-[18rem]:order-none @min-[18rem]:w-auto @min-[18rem]:min-w-[11.625rem]">A {dollars(tradeValue)} trade costs {dollars(tradeValue * cost, 2)}.</p>
              <span className="num text-[0.75rem]" aria-hidden="true">{percent(costLevels[costLevels.length - 1])}</span>
            </div>
          </div>
        </div>

        <fieldset>
          <legend className="mb-2 font-medium text-ink">Highlight a strategy</legend>
          <div className="grid grid-cols-2 gap-1 rounded-control bg-sunken p-1">
            {(["classic", "policy"] as const).map((s) => (
              <label
                key={s}
                className="flex min-h-11 items-center justify-center gap-2 rounded-[6px] border border-transparent px-2 py-1.5 text-center text-[0.9375rem] leading-5 text-muted transition-colors hover:text-ink has-checked:border-line-strong has-checked:bg-surface has-checked:font-medium has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
              >
                <input type="radio" name="strategy" className="sr-only" checked={focus === s} onChange={() => setFocus(s)} />
                <LineKey color={s === "classic" ? BASELINE : AGENT} />
                {names[s]}
              </label>
            ))}
          </div>
          {policy.note && <p className="figure-note mt-2">{policy.name}: {policy.note}.</p>}
        </fieldset>

        <button
          type="button"
          className="btn btn-quiet md:col-span-2 lg:col-span-1 lg:mt-8"
          onClick={() => { setPathIndex((i) => (i + 1) % data.paths.length); setActive(null); }}
        >
          <ArrowsClockwise size={18} aria-hidden="true" />
          New market path
        </button>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
        <Reveal className="grid min-w-0 gap-x-8 gap-y-8 p-4 md:grid-cols-2 md:p-8">
          <div className="min-w-0 md:col-span-2">
            <ChartTitle unit="US dollars. Each mark below the line is one trade.">Stock price and trades</ChartTitle>
            <TimeChart
              label="Stock price by day"
              series={[{ id: "price", label: "Stock price", color: "var(--color-ink)", values: path.prices }]}
              days={option.days}
              height={330}
              domain={domains.price}
              format={(v) => dollars(v, Number.isInteger(v) ? 0 : 2)}
              precise={(v) => dollars(v, 2)}
              active={active}
              onActive={setActive}
              drawKey={pathIndex}
              initialWidth={700}
              dots={{ days: run[focus].trades, color: focus === "classic" ? BASELINE : AGENT }}
              rug={(["classic", "policy"] as const).map((s) => ({
                id: s, label: shortNames[s], color: s === "classic" ? BASELINE : AGENT, days: run[s].trades, quiet: s !== focus,
              }))}
            />
          </div>
          <div className="min-w-0 md:row-span-2 md:grid md:grid-rows-subgrid md:gap-y-0">
            <ChartTitle unit="Running total, US dollars" legend={legend}>Trading cost so far</ChartTitle>
            <TimeChart
              label="Trading cost so far, by day"
              series={pair((s) => run[s].cost)}
              days={option.days}
              height={260}
              domain={domains.cost}
              format={(v) => dollars(v)}
              precise={(v) => dollars(v, 2)}
              active={active}
              onActive={setActive}
              drawKey={pathIndex}
              endLabels
            />
          </div>
          <div className="min-w-0 md:row-span-2 md:grid md:grid-rows-subgrid md:gap-y-0">
            <ChartTitle unit="US dollars. Dashed line: perfectly hedged." legend={legend}>Hedging error</ChartTitle>
            <TimeChart
              label="Hedging error by day"
              series={pair((s) => run[s].error)}
              days={option.days}
              height={260}
              domain={domains.error}
              format={(v) => dollars(v)}
              precise={(v) => dollars(v, 2)}
              active={active}
              onActive={setActive}
              drawKey={pathIndex}
              reference={0}
              endLabels
            />
          </div>
        </Reveal>

        <div className="border-t border-line p-4 md:p-8 lg:border-l lg:border-t-0">
          <Scores
            title={`Average of ${data.averagePaths.toLocaleString("en-US")} paths`}
            values={data.averages[level]}
            names={shortNames}
            focus={focus}
            size={contractSize}
          />
          <Verdict averages={data.averages[level]} name={policy.name} cost={cost} size={contractSize} />
          <div className="mt-8">
            <Scores
              title="This path"
              values={{ classic: onPath("classic"), policy: onPath("policy") }}
              names={shortNames}
              focus={focus}
              size={contractSize}
            />
          </div>
        </div>
      </div>

      <div className="border-t border-line p-4 md:px-8 md:py-6">
        <p className="figure-note max-w-[95ch]">
          {data.source === "stand-in" ? "Simulated data, not results from a trained agent. " : "Simulated prices, not market data. "}One sold call option on {contractSize} shares, starting at{" "}
          {dollars(option.spot)}, {option.days} trading days to expiry, {percent(option.volatility).replace(".00", "")} yearly
          volatility. Each strategy can trade once a day. Hedging error is the gap between the hedge and the option, before
          costs. Averages use its standard deviation at expiry. The combined score adds cost and error with equal weight.
        </p>
        <details className="group mt-3">
          <summary className="inline-flex min-h-11 items-center font-medium text-ink underline decoration-muted/50 underline-offset-4 hover:decoration-current">
            <span className="group-open:hidden">Show this path as a table</span>
            <span className="hidden group-open:inline">Hide the table</span>
          </summary>
          <div className="mt-3 max-h-96 overflow-auto rounded-control border border-line" tabIndex={0} role="region" aria-label="Day by day values">
            <table className="w-full min-w-[560px] table-fixed text-right text-sm">
              {/* Set widths, so the columns hold still while the cost changes. */}
              <colgroup>{[8.34, 16.75, 17.57, 19.4, 18.05, 19.89].map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}</colgroup>
              <thead className="sticky top-0 bg-sunken text-ink">
                <tr>
                  {["Day", "Stock price", "Classic cost", `${policy.short} cost`, "Classic error", `${policy.short} error`].map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="num">
                {path.prices.map((p, d) => (
                  <tr key={d} className="odd:bg-page">
                    <th scope="row" className="px-3 py-1 font-normal">{d}</th>
                    <td className="px-3 py-1">{dollars(p, 2)}</td>
                    <td className="px-3 py-1">{dollars(run.classic.cost[d] * contractSize, 2)}</td>
                    <td className="px-3 py-1">{dollars(run.policy.cost[d] * contractSize, 2)}</td>
                    <td className="px-3 py-1">{dollars(run.classic.error[d] * contractSize, 2)}</td>
                    <td className="px-3 py-1">{dollars(run.policy.error[d] * contractSize, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </>
  );
}

function Scores({
  title, values, names, focus, size,
}: {
  title: string;
  values: Record<Strategy, StrategyAverages>;
  names: Record<Strategy, string>;
  focus: Strategy;
  size: number;
}) {
  const rows: [string, (v: StrategyAverages) => string][] = [
    ["Trades", (v) => count(v.trades)],
    ["Trading cost", (v) => dollars(v.cost * size)],
    ["Hedging error", (v) => dollars(v.error * size)],
    ["Combined score", (v) => dollars((v.cost + v.error) * size)],
  ];
  const shade = (s: Strategy) => (s === focus ? "font-semibold text-ink" : "text-muted");
  return (
    <table className="w-full">
      <caption className="mb-2 text-left text-[0.9375rem] font-semibold text-ink">{title}</caption>
      <thead>
        <tr className="align-bottom text-[0.875rem] leading-4 text-muted">
          <th scope="col" className="pb-2 shadow-[inset_0_-1px_0_var(--color-line)]"><span className="sr-only">Measure</span></th>
          {(["classic", "policy"] as const).map((s) => (
            // The highlighted column carries its strategy's colour. Drawn inside the cell, so choosing one moves nothing.
            <th
              key={s}
              scope="col"
              className={`w-[5.25rem] pb-2 pl-2 text-right font-medium ${s === focus ? "text-ink" : ""}`}
              style={{ boxShadow: s === focus ? `inset 0 -2px 0 ${s === "classic" ? BASELINE : AGENT}` : "inset 0 -1px 0 var(--color-line)" }}
            >
              <span className="mb-1 flex justify-end"><LineKey color={s === "classic" ? BASELINE : AGENT} /></span>
              {names[s]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, get], i) => (
          <tr key={label} className={i === 3 ? "border-t border-line-strong" : ""}>
            <th scope="row" className={`whitespace-nowrap py-1.5 text-left text-[0.9375rem] font-normal ${i === 3 ? "text-ink" : ""}`}>{label}</th>
            <td className={`num py-1.5 text-right ${shade("classic")}`}>{get(values.classic)}</td>
            <td className={`num py-1.5 text-right ${shade("policy")}`}>{get(values.policy)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Verdict({ averages, name, cost, size }: { averages: Record<Strategy, StrategyAverages>; name: string; cost: number; size: number }) {
  const { classic, policy } = averages;
  const saved = Math.round((classic.cost - policy.cost) * size);
  const added = Math.round((policy.error - classic.error) * size);
  const gap = Math.round((classic.cost + classic.error) * size) - Math.round((policy.cost + policy.error) * size);
  const the = name === name.toUpperCase() || name.startsWith("RL") ? `The ${name}` : `The ${name.toLowerCase()}`;
  const text =
    cost === 0
      ? `With free trading there is nothing to save, so both strategies do ${saved === 0 && added === 0 && Math.round(classic.trades) === Math.round(policy.trades) ? "the same" : "almost the same"} thing.`
      : `${the} ${saved >= 0 ? "saves" : "spends"} ${dollars(Math.abs(saved))}${saved >= 0 ? " in costs" : " more in costs"} and ${
          added >= 0 ? "takes on" : "removes"
        } ${dollars(Math.abs(added))} ${added >= 0 ? "more error" : "of error"}. At ${percent(cost)} per trade, ${
          gap === 0 ? "the two are level" : gap > 0 ? "it comes out ahead" : "classic hedging comes out ahead"
        }.`;
  return <p aria-live="polite" className="mt-4 min-h-24 rounded-control sm:min-h-[4.5rem] lg:min-h-[7.5rem] bg-sunken px-4 py-3 text-[0.9375rem] leading-6 text-ink">{text}</p>;
}
