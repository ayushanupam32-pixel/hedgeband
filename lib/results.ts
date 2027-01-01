/**
 * Published results.
 *
 * Nothing here is typed in by hand. Figures and charts are calculated from
 * public/data/simulation.json and the test conditions come from
 * public/data/run.json. Without a trained agent, or for any condition its
 * export leaves out, the page shows [RESULT PENDING]. The real-price test comes
 * from public/data/market.json and is left off the page when there is none.
 */
import { exampleLevel, market, run, simulation } from "@/lib/data";
import { dollars } from "@/lib/format";
import type { StrategyAverages } from "@/lib/types";

export interface Figure {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
}

export interface ResultSeries {
  /** Cost per trade, 0.002 = 0.20% */
  costLevels: number[];
  /** US dollars per option contract, same length as costLevels */
  agent: number[];
  baseline: number[];
}

const { averages, contractSize, costLevels, source } = simulation;
const published = source === "model";
const example = averages[exampleLevel];
const usd = (x: number) => dollars(x * contractSize);

type Measure = (a: StrategyAverages) => number;
const cost: Measure = (a) => a.cost;
const error: Measure = (a) => a.error;
const combined: Measure = (a) => a.cost + a.error;
const trades: Measure = (a) => a.trades;

/** Percentage change, agent against daily delta hedging, at the example cost level. */
function change(measure: Measure): Figure | null {
  if (!published) return null;
  const value = Math.round(100 * (measure(example.policy) / measure(example.classic) - 1));
  return { value, prefix: value > 0 ? "+" : "", suffix: "%" };
}

const fromTo = (measure: Measure, show: (x: number) => string) => `From ${show(measure(example.classic))} to ${show(measure(example.policy))}`;

export const figures: { label: string; help: string; result: Figure | null }[] = [
  {
    label: "Trading cost",
    help: published ? `${fromTo(cost, usd)} per option, on average.` : "Change in average trading cost against Black-Scholes delta hedging.",
    result: change(cost),
  },
  {
    label: "Hedging error",
    help: published ? `${fromTo(error, usd)} per option. This is what trading less costs.` : "Change in the spread of the final hedging error, on the same paths.",
    result: change(error),
  },
  {
    label: "Both combined",
    help: published ? `${fromTo(combined, usd)}, adding cost and error with equal weight.` : "Change in cost plus error, added with equal weight.",
    result: change(combined),
  },
  {
    label: "Trades made",
    help: published ? `${fromTo(trades, (x) => String(Math.round(x)))} over the life of the option.` : "Change in the number of trades over the life of the option.",
    result: change(trades),
  },
];

const series = (measure: Measure): ResultSeries | null =>
  published
    ? {
        costLevels,
        agent: averages.map((a) => measure(a.policy) * contractSize),
        baseline: averages.map((a) => measure(a.classic) * contractSize),
      }
    : null;

export const charts: { title: string; unit: string; series: ResultSeries | null }[] = [
  { title: "Trading cost by cost level", unit: "Average per option, US dollars", series: series(cost) },
  { title: "Hedging error by cost level", unit: "Standard deviation at expiry, US dollars", series: series(error) },
  { title: "Cost and error combined", unit: "Added with equal weight, US dollars", series: series(combined) },
];

const condition = (label: string) => ({ label, value: run?.conditions[label] ?? null });

export const conditions: { label: string; value: string | null }[] = [
  { label: "Baseline", value: "Black-Scholes delta hedging, once a day" },
  condition("Test type"),
  condition("Dataset"),
  condition("Time period"),
  condition("Options tested"),
  condition("Cost assumptions"),
  condition("Test paths and random seeds"),
];

const DELTA = "Delta hedging, daily";
const RULE = "Whalley-Wilmott rule, tuned";
const AGENT = "RL agent";

function realPrices() {
  if (!published || !market) return null;
  const { main, ranges, levels, options, firstStart, lastStart } = market;
  const range = ranges[DELTA];
  const shift = (m: "cost" | "error" | "score"): Figure => {
    const value = Math.round(100 * (main[AGENT][m] / main[DELTA][m] - 1));
    return { value, prefix: value > 0 ? "+" : "", suffix: "%" };
  };
  const from = (m: "cost" | "error" | "score") => `From ${usd(main[DELTA][m])} to ${usd(main[AGENT][m])}`;
  const low = levels.find((l) => l.cost > 0)!;
  const ruleRange = ranges[RULE].score;
  const month = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return {
    options,
    first: month(firstStart),
    last: month(lastStart),
    score: { result: shift("score"), from: from("score"), range: range.score },
    cost: { result: shift("cost"), from: from("cost") },
    error: { result: shift("error"), from: from("error"), range: range.error },
    /** The gain at the lowest cost above zero, where this market really trades */
    low: { cost: low.cost, gain: Math.round(100 * (1 - low[AGENT] / low[DELTA])) },
    rule: { score: usd(main[RULE].score), agent: usd(main[AGENT].score), tie: ruleRange[1] >= 0 && ruleRange[0] <= 0 },
    chart: {
      title: "Cost and error combined, real prices",
      unit: "Added with equal weight, US dollars per option",
      series: {
        costLevels: levels.map((l) => l.cost),
        agent: levels.map((l) => l[AGENT] * contractSize),
        baseline: levels.map((l) => l[DELTA] * contractSize),
      },
    },
  };
}

/** The same agent on real S&P 500 prices. Null hides that part of the page. */
export const real = realPrices();
