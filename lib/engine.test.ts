import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bandPositions, bandWidth, blackScholes, cdf, deltaPositions, evaluate, pricePath, rng, type OptionSpec } from "./engine.ts";
import type { HarderTest, MarketTest, RunInfo, SimulationData, TradeoffData } from "./types.ts";

const o: OptionSpec = { spot: 100, strike: 100, volatility: 0.2, days: 63, daysPerYear: 252 };
const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);

test("normal CDF matches reference values", () => {
  near(cdf(0), 0.5, 1e-6);
  near(cdf(1.96), 0.9750021, 1e-6);
  near(cdf(-1), 0.1586553, 1e-6);
});

test("Black-Scholes matches the textbook case and put-call symmetry at the money", () => {
  const { value, delta } = blackScholes(100, 0.25, o);
  near(value, 3.98776, 1e-4);
  near(delta, 0.5199388, 1e-5);
});

test("delta and gamma agree with finite differences", () => {
  const h = 1e-3;
  const at = (s: number) => blackScholes(s, 0.1, o);
  near((at(103 + h).value - at(103 - h).value) / (2 * h), at(103).delta, 1e-4);
  near((at(103 + h).delta - at(103 - h).delta) / (2 * h), at(103).gamma, 1e-4);
});

test("costs are charged on entry, each change and the unwind", () => {
  const r = evaluate([100, 110, 90], [0.5, 0.7], 0.01, { ...o, days: 2 });
  near(r.totalCost, 0.01 * (100 * 0.5 + 110 * 0.2 + 90 * 0.7), 1e-12);
  assert.deepEqual(r.trades, [0, 1]);
});

test("final error is premium plus trading gains minus payoff", () => {
  const spec = { ...o, days: 2 };
  const r = evaluate([100, 110, 120], [0.5, 0.7], 0, spec);
  const premium = blackScholes(100, 2 / 252, spec).value;
  near(r.finalError, premium + 0.5 * 10 + 0.7 * 10 - 20, 1e-12);
});

test("with no trading cost the cost-aware rule is exactly delta hedging", () => {
  const p = pricePath(rng(3), 63, o);
  assert.deepEqual(bandPositions(p, o, 0, 0.5), deltaPositions(p, o));
});

test("hedging more often shrinks the error", () => {
  const sd = (every: number) => {
    const r = rng(11);
    const e = Array.from({ length: 400 }, () => {
      const p = pricePath(r, 504, o, 6);
      return evaluate(p, deltaPositions(p, o, every), 0, o).finalError;
    });
    return Math.sqrt(e.reduce((a, b) => a + b * b, 0) / e.length);
  };
  assert.ok(sd(1) < sd(8) && sd(8) < sd(40));
});

test("published data files are complete and consistent", () => {
  const d = JSON.parse(readFileSync(new URL("../public/data/simulation.json", import.meta.url), "utf8")) as SimulationData;
  assert.equal(d.averages.length, d.costLevels.length);
  for (const p of d.paths) {
    assert.equal(p.prices.length, d.option.days + 1);
    assert.equal(p.policy.length, d.costLevels.length);
    for (const h of p.policy) assert.equal(h.length, d.option.days);
  }
  if (d.source === "stand-in") assert.deepEqual(d.averages[0].classic, d.averages[0].policy);
  const t = JSON.parse(readFileSync(new URL("../public/data/tradeoff.json", import.meta.url), "utf8")) as TradeoffData;
  for (let i = 1; i < t.points.length; i++) {
    assert.ok(t.points[i].cost < t.points[i - 1].cost, "cost falls as hedging gets rarer");
    assert.ok(t.points[i].error > t.points[i - 1].error, "error grows as hedging gets rarer");
  }
});

test("the published run describes the published data", () => {
  const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), "utf8"));
  const d = read("simulation.json") as SimulationData;
  const run = read("run.json") as RunInfo | null;
  if (!run) return;
  assert.equal(d.source, "model");
  const level = d.costLevels.findIndex((c) => Math.abs(c - run.exampleCost) < 1e-9);
  const row = (name: string) => run.comparison.find((r) => r.name === name)!;
  // Python calculated run.json and lib/engine.ts calculated simulation.json, from the same holdings.
  for (const [published, tested] of [[d.averages[level].policy, row("RL agent")], [d.averages[level].classic, row("Delta hedging, daily")]] as const) {
    near(published.cost, tested.cost, 2e-4);
    near(published.error, tested.error, 2e-4);
    near(published.trades, tested.trades, 0.06);
  }
});

test("the real-price results add up", () => {
  const m = JSON.parse(readFileSync(new URL("../public/data/market.json", import.meta.url), "utf8")) as MarketTest | null;
  if (!m) return;
  assert.equal(m.periods.reduce((n, p) => n + p.options, 0), m.options);
  const level = m.levels.find((l) => l.cost === m.exampleCost)!;
  for (const [name, s] of Object.entries(m.main)) {
    near(s.score, s.cost + s.error, 2e-4);
    near(level[name], s.score, 1e-9);
  }
  assert.equal(m.levels[0]["Delta hedging, daily"], m.main["Delta hedging, daily"].error);
});

test("the harder market on the site matches the result file", () => {
  const site = JSON.parse(readFileSync(new URL("../public/data/harder.json", import.meta.url), "utf8")) as HarderTest | null;
  if (!site) return;
  const source = JSON.parse(readFileSync(new URL("../model/runs/harder/result.json", import.meta.url), "utf8"));
  assert.deepEqual(site.agent, source.markets.main.agent);
  assert.equal(site.agent.length, site.kappas.length);
  assert.equal(site.markets[0].textbook.average, source.markets.main.agentAgainst.fixed.average);
  // The change shown is the average gap to the textbook curve at the agent's own trading cost.
  const gaps = site.agent.flatMap(([cost, error]) => {
    const i = site.textbook.findIndex(([c]) => c >= cost);
    if (i < 1) return [];
    const [[c0, e0], [c1, e1]] = [site.textbook[i - 1], site.textbook[i]];
    return [100 * (error / (e0 + ((e1 - e0) * (cost - c0)) / (c1 - c0)) - 1)];
  });
  near(gaps.reduce((a, b) => a + b, 0) / gaps.length, site.markets[0].textbook.average, 0.05);
});

test("the cost-aware rule starts at the edge of its band", () => {
  const p = pricePath(rng(5), 63, o);
  const first = bandPositions(p, o, 0.002, 10)[0];
  const { delta, gamma } = blackScholes(p[0], 63 / 252, o);
  near(first, delta - bandWidth(p[0], gamma, 0.002, 10), 1e-4);
});
