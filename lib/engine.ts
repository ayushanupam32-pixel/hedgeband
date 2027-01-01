/**
 * Hedging engine. Shared by the data builder (Node) and the browser.
 *
 * The position being hedged: we have SOLD one European call, and hold stock
 * to offset it. Interest rates are zero. All values are per share of the
 * option; the UI multiplies by the contract size.
 *
 * Both strategies go through `evaluate`, so cost and error are always
 * measured the same way, whoever chose the positions.
 */

export interface OptionSpec {
  /** Stock price on day 0 */
  spot: number;
  strike: number;
  /** Annualised volatility, 0.2 = 20% */
  volatility: number;
  /** Trading days to expiry */
  days: number;
  daysPerYear: number;
}

export interface HedgeRun {
  /** Running trading cost after each date, length = prices.length */
  cost: number[];
  /** Hedge value minus option value at each date, before costs */
  error: number[];
  /** Dates (indices) on which a trade happened, excluding the final unwind */
  trades: number[];
  /** Cost of the trade on each hedging date, 0 if none */
  tradeCost: number[];
  totalCost: number;
  finalError: number;
}

/** Trades smaller than this (in shares per share of option) are rounding. */
export const MIN_TRADE = 5e-5;

export const round = (x: number, dp: number) => {
  const k = 10 ** dp;
  return Math.round(x * k) / k;
};

/** Standard normal density. */
export const pdf = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

/** Standard normal CDF (Abramowitz & Stegun 26.2.17, |error| < 7.5e-8). */
export function cdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const poly =
    t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const tail = pdf(x) * poly;
  return x >= 0 ? 1 - tail : tail;
}

/** Black-Scholes call value, delta and gamma with zero rates. */
export function blackScholes(s: number, tau: number, o: OptionSpec) {
  if (tau <= 1e-12) return { value: Math.max(s - o.strike, 0), delta: s > o.strike ? 1 : 0, gamma: 0 };
  const sd = o.volatility * Math.sqrt(tau);
  const d1 = (Math.log(s / o.strike) + 0.5 * sd * sd) / sd;
  return {
    value: s * cdf(d1) - o.strike * cdf(d1 - sd),
    delta: cdf(d1),
    gamma: pdf(d1) / (s * sd),
  };
}

/** Time left, in years, at step i of a path that has `steps` steps. */
const tauAt = (i: number, steps: number, o: OptionSpec) => ((steps - i) / steps) * (o.days / o.daysPerYear);

/** Classic Black-Scholes delta hedge, rebalanced every `every` steps. */
export function deltaPositions(prices: number[], o: OptionSpec, every = 1): number[] {
  const steps = prices.length - 1;
  const out: number[] = [];
  for (let i = 0; i < steps; i++) {
    out.push(i % every === 0 ? round(blackScholes(prices[i], tauAt(i, steps, o), o).delta, 4) : out[i - 1]);
  }
  return out;
}

/** Half-width of the Whalley-Wilmott (1997) no-trade band around delta. */
export function bandWidth(s: number, gamma: number, cost: number, riskAversion: number): number {
  return Math.cbrt((1.5 * cost * s * gamma * gamma) / riskAversion);
}

/** Cost-aware rule: stay put inside the band, otherwise trade to its edge. */
export function bandPositions(prices: number[], o: OptionSpec, cost: number, riskAversion: number): number[] {
  const steps = prices.length - 1;
  const out: number[] = [];
  for (let i = 0; i < steps; i++) {
    const { delta, gamma } = blackScholes(prices[i], tauAt(i, steps, o), o);
    if (i === 0) {
      out.push(round(delta, 4));
      continue;
    }
    const b = bandWidth(prices[i], gamma, cost, riskAversion);
    const held = out[i - 1];
    out.push(held < delta - b ? round(delta - b, 4) : held > delta + b ? round(delta + b, 4) : held);
  }
  return out;
}

/**
 * Cost and hedging error of any sequence of positions.
 * positions[i] is the stock held from step i to step i + 1.
 * `cost` is the proportional cost per trade (0.002 = 0.20% of trade value),
 * charged on entry, on every adjustment, and on the unwind at expiry.
 */
export function evaluate(prices: number[], positions: number[], cost: number, o: OptionSpec): HedgeRun {
  const steps = prices.length - 1;
  if (positions.length !== steps) {
    throw new Error(`Expected ${steps} positions for ${prices.length} prices, got ${positions.length}`);
  }
  const premium = blackScholes(prices[0], tauAt(0, steps, o), o).value;
  const run: HedgeRun = { cost: [], error: [0], trades: [], tradeCost: [], totalCost: 0, finalError: 0 };
  let held = 0;
  let paid = 0;
  let gains = 0;
  for (let i = 0; i < steps; i++) {
    const size = Math.abs(positions[i] - held);
    const fee = cost * prices[i] * size;
    if (size > MIN_TRADE) run.trades.push(i);
    paid += fee;
    run.tradeCost.push(fee);
    run.cost.push(paid);
    held = positions[i];
    gains += held * (prices[i + 1] - prices[i]);
    run.error.push(premium + gains - blackScholes(prices[i + 1], tauAt(i + 1, steps, o), o).value);
  }
  paid += cost * prices[steps] * Math.abs(held);
  run.cost.push(paid);
  run.totalCost = paid;
  run.finalError = run.error[steps];
  return run;
}

/** Seeded generator (mulberry32), so every build gives the same data. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Geometric Brownian motion with zero drift, rounded to cents by default. */
export function pricePath(random: () => number, steps: number, o: OptionSpec, dp = 2): number[] {
  const dt = o.days / o.daysPerYear / steps;
  const out = [o.spot];
  let s = o.spot;
  for (let i = 0; i < steps; i++) {
    const z = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    s *= Math.exp(-0.5 * o.volatility ** 2 * dt + o.volatility * Math.sqrt(dt) * z);
    out.push(round(s, dp));
  }
  return out;
}

export const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
export const stdev = (xs: number[]) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};
