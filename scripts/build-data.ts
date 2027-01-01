/**
 * Builds the data files the site reads.
 *
 *   npm run data                                     stand-in (Whalley-Wilmott rule)
 *   npm run data -- --model model/runs/export.json   a trained agent
 *
 * The export format is described in docs/DATA.md. Classic delta hedging and all
 * cost and error figures are computed here with lib/engine.ts in both cases.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  bandPositions, deltaPositions, evaluate, mean, pricePath, rng, round, stdev, type HedgeRun, type OptionSpec,
} from "../lib/engine.ts";
import type { Against, CostError, HarderTest, MarketTest, RunInfo, SimulationData, StrategyAverages, TradeoffData } from "../lib/types.ts";

const SEED = 20270101;
const AVERAGE_PATHS = 3000;
const SHOWN_PATHS = 24;
const RISK_AVERSION = 0.5;
const OUT = new URL("../public/data/", import.meta.url);

interface ModelExport {
  policy?: Partial<SimulationData["policy"]>;
  option: OptionSpec;
  costLevels: number[];
  paths: { prices: number[]; policy: number[][] }[];
  run?: RunInfo;
}

const standInOption: OptionSpec = { spot: 100, strike: 100, volatility: 0.2, days: 63, daysPerYear: 252 };

const summarise = (runs: HedgeRun[]): StrategyAverages => ({
  trades: round(mean(runs.map((r) => r.trades.length)), 1),
  cost: round(mean(runs.map((r) => r.totalCost)), 4),
  error: round(stdev(runs.map((r) => r.finalError)), 4),
});

function fail(message: string): never {
  console.error(`\nCould not build the data: ${message}\nSee docs/DATA.md for the export format.\n`);
  process.exit(1);
}

function loadModel(file: string): ModelExport {
  let m: ModelExport;
  try {
    m = JSON.parse(readFileSync(file, "utf8")) as ModelExport;
  } catch (e) {
    fail(`could not read ${file} as JSON (${(e as Error).message}).`);
  }
  if (!m.option || !Array.isArray(m.costLevels) || !Array.isArray(m.paths)) fail("option, costLevels and paths are required.");
  for (const key of ["spot", "strike", "volatility", "days", "daysPerYear"] as const) {
    if (!(m.option[key] > 0)) fail(`option.${key} must be a positive number.`);
  }
  if (m.paths.length < 100) fail(`need at least 100 paths for meaningful averages, got ${m.paths.length}.`);
  m.paths.forEach((p, i) => {
    if (p.prices.length !== m.option.days + 1) fail(`path ${i} has ${p.prices.length} prices, expected ${m.option.days + 1}.`);
    if (p.policy.length !== m.costLevels.length) fail(`path ${i} has ${p.policy.length} position lists, expected one per cost level.`);
    p.policy.forEach((h, c) => {
      if (h.length !== m.option.days) fail(`path ${i}, cost level ${c} has ${h.length} positions, expected ${m.option.days}.`);
      if (!h.every(Number.isFinite)) fail(`path ${i}, cost level ${c} contains a position that is not a number.`);
    });
  });
  return m;
}

const arg = process.argv.indexOf("--model");
const model = arg > 0 ? loadModel(process.argv[arg + 1] ?? fail("--model needs a file path.")) : null;
const option = model?.option ?? standInOption;
const costLevels = model?.costLevels ?? [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50].map((bps) => bps / 10_000);

const random = rng(SEED);
const paths =
  model?.paths ??
  Array.from({ length: AVERAGE_PATHS }, () => {
    const prices = pricePath(random, option.days, option);
    return { prices, policy: costLevels.map((c) => bandPositions(prices, option, c, RISK_AVERSION)) };
  });

const averages = costLevels.map((c, k) => ({
  classic: summarise(paths.map((p) => evaluate(p.prices, deltaPositions(p.prices, option), c, option))),
  policy: summarise(paths.map((p) => evaluate(p.prices, p.policy[k], c, option))),
}));

const simulation: SimulationData = {
  schemaVersion: 1,
  source: model ? "model" : "stand-in",
  policy: model
    ? { name: "RL agent", short: "RL agent", note: "", ...model.policy }
    : { name: "Cost-aware rule", short: "Cost-aware rule", note: "stand-in for the RL agent" },
  option,
  contractSize: 100,
  costLevels,
  averagePaths: paths.length,
  averages,
  paths: paths.slice(0, SHOWN_PATHS),
};
writeFileSync(new URL("simulation.json", OUT), JSON.stringify(simulation));
writeFileSync(new URL("run.json", OUT), JSON.stringify(model?.run ?? null, null, 1));

// The real-price test belongs to the agent in model/, so it is published only beside that agent.
const marketFile = new URL("../model/runs/market.json", import.meta.url);
const ownAgent = model?.run !== undefined && process.argv[arg + 1].endsWith("model/runs/export.json");
const market = ownAgent && existsSync(marketFile) ? (JSON.parse(readFileSync(marketFile, "utf8")) as MarketTest) : null;
writeFileSync(new URL("market.json", OUT), JSON.stringify(market, null, 1));

// The second agent, for a market with changing volatility and jumps. Same rule: only beside our own agent.
type Curve = "fixed" | "current" | "minimum";
interface HarderMarket {
  paths: number;
  agent: CostError[];
  best: CostError[];
  delta: Record<string, CostError>;
  rules: Record<Curve, CostError[]>;
  agentAgainst: Record<Curve, Against & { each: (number | null)[] }>;
  agentAgainstBest: Against;
  gapClosed: Record<Curve, number>;
  seeds: Record<string, Record<Curve, Against>>;
}
interface HarderResult {
  cost: number;
  market: HarderTest["settings"];
  kappas: number[];
  chosenSeed: number;
  textbookRule: Curve;
  strongestRule: Curve;
  markets: Record<string, HarderMarket>;
}
const DELTA_DAYS = [1, 2, 3, 5];
const against = ({ average, range }: Against): Against => ({ average, range });

function harderTest(): HarderTest | null {
  const file = new URL("../model/runs/harder/result.json", import.meta.url);
  if (!ownAgent || !existsSync(file)) return null;
  const r = JSON.parse(readFileSync(file, "utf8")) as HarderResult;
  const m = r.markets.main;
  const names: Record<string, string> = { main: "As trained", real: "Real S&P 500 prices" };
  return {
    paths: m.paths,
    cost: r.cost,
    settings: r.market,
    kappas: r.kappas,
    agent: m.agent,
    textbook: m.rules[r.textbookRule],
    informed: m.rules[r.strongestRule],
    best: m.best,
    delta: DELTA_DAYS.map((d) => ({ everyDays: d, at: m.delta[d] })),
    againstBest: m.agentAgainstBest.average,
    gapClosed: m.gapClosed[r.textbookRule],
    otherRuns: Object.entries(m.seeds).filter(([s]) => Number(s) !== r.chosenSeed).map(([, x]) => x[r.strongestRule].average),
    markets: Object.entries(r.markets).map(([name, x]) => ({
      name: names[name] ?? name,
      paths: x.paths,
      compared: x.agentAgainst[r.textbookRule].each.filter((e) => e !== null).length,
      textbook: against(x.agentAgainst[r.textbookRule]),
      current: against(x.agentAgainst.current),
      informed: against(x.agentAgainst[r.strongestRule]),
    })),
  };
}
writeFileSync(new URL("harder.json", OUT), JSON.stringify(harderTest()));

// The trade-off chart: classic delta hedging only, from 8 times a day to monthly.
const PER_DAY = 8;
const TRADEOFF_COST = 0.002;
const schedule: [number, string][] = [
  [1, "8 times a day"], [2, "4 times a day"], [4, "Twice a day"], [8, "Once a day"], [16, "Every 2 days"],
  [24, "Every 3 days"], [40, "Once a week"], [80, "Every 2 weeks"], [168, "Once a month"],
];
const fineRandom = rng(SEED + 1);
const fine = Array.from({ length: AVERAGE_PATHS }, () => pricePath(fineRandom, standInOption.days * PER_DAY, standInOption, 4));
const tradeoff: TradeoffData = {
  cost: TRADEOFF_COST,
  averagePaths: AVERAGE_PATHS,
  points: schedule.map(([every, label]) => {
    const s = summarise(fine.map((p) => evaluate(p, deltaPositions(p, standInOption, every), TRADEOFF_COST, standInOption)));
    return { everyDays: every / PER_DAY, label, cost: s.cost, error: s.error };
  }),
};
writeFileSync(new URL("tradeoff.json", OUT), JSON.stringify(tradeoff));

console.log(`source: ${simulation.source}, ${paths.length} paths`);
console.table(averages.map((a, i) => ({
  "cost %": round(costLevels[i] * 100, 3),
  "classic trades": a.classic.trades, "classic cost": a.classic.cost, "classic error": a.classic.error,
  "policy trades": a.policy.trades, "policy cost": a.policy.cost, "policy error": a.policy.error,
  "score classic": round(a.classic.cost + a.classic.error, 3), "score policy": round(a.policy.cost + a.policy.error, 3),
})));
console.table(tradeoff.points.map((p) => ({ ...p, total: round(p.cost + p.error, 3) })));
