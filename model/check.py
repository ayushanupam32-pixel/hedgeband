"""
Checks on the training code. Run with: python3 model/check.py

1. Hand-written network gradients match finite differences.
2. Python and lib/engine.ts give the same cost, error and trades.
3. The daily rewards add up to cost plus squared daily errors.
"""
import json
import subprocess
from pathlib import Path

import numpy as np

from agent import Net
from hedging import COSTS, VALIDATION, black_scholes, delta_band, holdings, outcome, price_paths, stream, whalley_wilmott_band

ROOT = Path(__file__).resolve().parent.parent


def gradients():
    rng = np.random.default_rng(1)
    net = Net([4, 8, 8, 2], rng)
    net.p = [p.astype(np.float64) for p in net.p]
    x, y = rng.standard_normal((16, 4)), rng.standard_normal((16, 2))
    loss = lambda: 0.5 * ((net.forward(x) - y) ** 2).sum()
    out, acts = net.forward(x, keep=True)
    worst = 0
    for p, g in zip(net.p, net.backward(acts, out - y)):
        for i in np.ndindex(p.shape):
            keep = p[i]
            p[i] = keep + 1e-6; up = loss()
            p[i] = keep - 1e-6; down = loss()
            p[i] = keep
            worst = max(worst, abs((up - down) / 2e-6 - g[i]))
    assert worst < 1e-6, worst
    print(f"gradients match finite differences (largest gap {worst:.1e})")


def engine():
    prices = price_paths(stream(VALIDATION, 99), 200)
    cases = []
    for name, band in (("delta", delta_band()), ("band", whalley_wilmott_band(0.5))):
        for c in COSTS[[0, 4, 10]]:
            h = holdings(prices, band, c)
            cost, error, trades = outcome(prices, h, c)
            cases.append(dict(name=name, c=c, held=h.T.tolist(), cost=cost.tolist(), error=error.tolist(), trades=trades.tolist()))
    script = """
    import { evaluate, deltaPositions, bandPositions } from "./lib/engine.ts";
    import { readFileSync } from "node:fs";
    const o = { spot: 100, strike: 100, volatility: 0.2, days: 63, daysPerYear: 252 };
    const { prices, cases } = JSON.parse(readFileSync(0, "utf8"));
    let gap = 0, held = 0, trades = 0;
    for (const k of cases) prices.forEach((p, i) => {
      const r = evaluate(p, k.held[i], k.c, o);
      gap = Math.max(gap, Math.abs(r.totalCost - k.cost[i]), Math.abs(r.finalError - k.error[i]));
      trades += Math.abs(r.trades.length - k.trades[i]);
      const own = k.name === "delta" ? deltaPositions(p, o) : bandPositions(p, o, k.c, 0.5);
      own.forEach((h, t) => { held = Math.max(held, Math.abs(h - k.held[i][t])); });
    });
    console.log(JSON.stringify({ gap, held, trades }));
    """
    r = subprocess.run(["node", "--input-type=module-typescript", "-e", script], cwd=ROOT, text=True, capture_output=True,
                       input=json.dumps(dict(prices=prices.T.tolist(), cases=cases)))
    assert r.returncode == 0, r.stderr
    got = json.loads(r.stdout)
    assert got["gap"] < 1e-9 and got["held"] < 2e-4 and got["trades"] == 0, got
    print(f"Python and engine.ts agree on 1,200 runs (cost and error gap {got['gap']:.1e}, holdings gap {got['held']:.1e})")


def reward():
    prices = price_paths(stream(VALIDATION, 98), 200000)
    h = holdings(prices, whalley_wilmott_band(1.0), 0.002)
    values = np.stack([black_scholes(prices[t], t)[0] for t in range(len(prices))])
    daily = h * np.diff(prices, axis=0) - np.diff(values, axis=0)
    _, error, _ = outcome(prices, h, 0.002)
    assert np.allclose(daily.sum(0), error)
    a, b = (daily**2).sum(0).mean(), error.var()
    assert abs(a / b - 1) < 0.02, (a, b)
    print(f"sum of squared daily errors {a:.4f} equals the variance of the final error {b:.4f}, within sampling noise")


if __name__ == "__main__":
    gradients()
    engine()
    reward()
