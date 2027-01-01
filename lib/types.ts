import type { OptionSpec } from "./engine.ts";

export interface StrategyAverages {
  /** Mean number of trades per path */
  trades: number;
  /** Mean trading cost, per share of option */
  cost: number;
  /** Standard deviation of the final hedging error before costs, per share */
  error: number;
}

export interface SimulationData {
  schemaVersion: 1;
  /** "stand-in" = cost-aware rule, "model" = positions exported from the trained agent */
  source: "stand-in" | "model";
  policy: { name: string; short: string; note: string };
  option: OptionSpec;
  contractSize: number;
  /** Proportional cost per trade, 0.002 = 0.20% */
  costLevels: number[];
  /** Averages over `averagePaths` paths, one entry per cost level */
  averagePaths: number;
  averages: { classic: StrategyAverages; policy: StrategyAverages }[];
  /** Paths shown in the simulator. policy[c][t] = position at cost level c, day t */
  paths: { prices: number[]; policy: number[][] }[];
}

/** How the agent was trained and tested. Written by model/evaluate.py, null if an export leaves it out. */
export interface RunInfo {
  conditions: Record<string, string>;
  training: Record<string, string>;
  /** Option lifetimes simulated before the published snapshot */
  trainingLifetimes: number;
  /** Risk aversion chosen for the Whalley-Wilmott rule on validation paths */
  ruleStrength: number;
  exampleCost: number;
  /** 95% bootstrap range of each percentage change against daily delta hedging */
  ranges: { cost: [number, number]; error: [number, number]; score: [number, number] };
  /** The same, against the Whalley-Wilmott rule */
  ruleRanges?: RunInfo["ranges"];
  comparison: { name: string; cost: number; error: number; trades: number; score: number; averageScore: number }[];
  seeds: { seed: number; score: number; averageScore: number }[];
  markets: { market: string; classic: number; rule: number; agent: number }[];
}

export interface MarketStats {
  cost: number;
  error: number;
  score: number;
  trades: number;
  /** Mean of the hedging error. Positive when premiums were higher than the options ended up costing */
  averageError: number;
  /** Mean loss in the worst 5% of options */
  worst: number;
}
type ByStrategy = Record<string, MarketStats>;
type Ranges = RunInfo["ranges"];

/** The published agent on real prices. Written by model/market_test.py, plan in docs/REAL_PRICES.md. */
export interface MarketTest {
  options: number;
  firstStart: string;
  lastStart: string;
  lastPrice: string;
  exampleCost: number;
  ruleStrength: number;
  main: ByStrategy;
  /** 95% range of the agent's percentage change against each named strategy */
  ranges: Record<string, Ranges>;
  /** Combined score of each strategy, by cost level */
  levels: ({ cost: number } & Record<string, number>)[];
  /** One option every 63 days, so none share prices */
  separate: { options: number } & ByStrategy;
  fixedVolatility: ByStrategy;
  periods: ({ from: number; to: number; options: number } & ByStrategy)[];
}

/** Average cost and standard deviation of the error, in dollars per option contract */
export type CostError = [cost: number, error: number];

/** Change in the agent's error at the same trading cost, in percent. Negative is better for the agent. */
export interface Against {
  average: number;
  range: [number, number];
}

/** The second agent, in a market with changing volatility and jumps. From model/runs/harder/result.json, plan in docs/HARDER_MARKET.md. */
export interface HarderTest {
  paths: number;
  /** Cost per trade, 0.002 = 0.20% */
  cost: number;
  settings: { pull: number; level: number; volvol: number; link: number; jumps: number; jump_mean: number; jump_sd: number };
  /** Weight on risk for each of the agent's points */
  kappas: number[];
  agent: CostError[];
  /** Whalley-Wilmott with volatility fixed at 20% */
  textbook: CostError[];
  /** Whalley-Wilmott around the minimum variance hedge, given the settings of the market */
  informed: CostError[];
  /** The best possible rule, solved on a grid */
  best: CostError[];
  delta: { everyDays: number; at: CostError }[];
  /** Agent against the best possible rule, and the share of the gap between the textbook rule and the best one that it closes */
  againstBest: number;
  gapClosed: number;
  /** The training runs that were not chosen, against the informed rule */
  otherRuns: number[];
  /** First the market it was trained for, then others, then real prices */
  markets: {
    name: string;
    paths: number;
    /** How many of the agent's points could be compared with the textbook rule */
    compared: number;
    textbook: Against;
    current: Against;
    informed: Against;
  }[];
}

export interface TradeoffPoint {
  /** Days between rebalances, 0.125 = eight times a day */
  everyDays: number;
  label: string;
  cost: number;
  error: number;
}

export interface TradeoffData {
  cost: number;
  averagePaths: number;
  points: TradeoffPoint[];
}

/** The agent's range on each day of the example path. Written by model/band_path.py. */
export interface BandData {
  /** Cost per trade the range was read at */
  cost: number;
  low: number[];
  high: number[];
}
