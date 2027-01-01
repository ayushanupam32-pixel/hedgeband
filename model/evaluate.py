"""
The final test. Run once, after training and tuning are finished.

    python3 model/evaluate.py
    npm run data -- --model model/runs/export.json

1. Validation paths choose the seed and the strength of the Whalley-Wilmott rule.
2. Every strategy then hedges the same 10,000 test paths, which nothing above has used.
3. The agent is also tried in markets it was not trained for.

Writes model/runs/export.json (prices, holdings and a description of the run).
"""
import json
from pathlib import Path

import numpy as np

from agent import HIDDEN, agent_band, load
from hedging import (
    COSTS, DAYS, SPOT, STRIKE, TEST, VALIDATION, VOL, YEAR,
    delta_band, holdings, optimal_band, outcome, price_paths, stream, summary, whalley_wilmott_band,
)

RUNS = Path(__file__).parent / "runs"
TEST_PATHS = 10_000
EXAMPLE = 4  # 0.20% per trade, the level used for the headline figures


def table(prices, band):
    return [summary(prices, holdings(prices, band, c), c) for c in COSTS]


def average_score(prices, band):
    return float(np.mean([r["score"] for r in table(prices, band)]))


def stochastic_vol_paths(rng, n, kappa=5.0, theta=VOL**2, xi=0.5, rho=-0.7):
    """Heston-style market: volatility moves around 20% and rises when prices fall."""
    dt = 1 / YEAR
    var, log = np.full(n, theta), np.zeros(n)
    out = [np.zeros(n)]
    for _ in range(DAYS):
        a, b = rng.standard_normal(n), rng.standard_normal(n)
        v = np.maximum(var, 0)
        log = log - 0.5 * v * dt + np.sqrt(v * dt) * a
        var = var + kappa * (theta - v) * dt + xi * np.sqrt(v * dt) * (rho * a + np.sqrt(1 - rho**2) * b)
        out.append(log)
    return np.round(SPOT * np.exp(np.stack(out)), 2)


def interval(prices, agent, classic, c, draws=2000):
    """Bootstrap over paths: 95% range for the percentage change in each measure."""
    (ca, ea, _), (cb, eb, _) = outcome(prices, agent, c), outcome(prices, classic, c)
    w = np.random.default_rng(0).multinomial(len(ca), np.full(len(ca), 1 / len(ca)), draws) / len(ca)
    sd = lambda e: np.sqrt(w @ e**2 - (w @ e) ** 2)
    change = lambda a, b: [round(float(q), 1) for q in np.percentile(100 * (a / b - 1), [2.5, 97.5])]
    A, B, sa, sb = w @ ca, w @ cb, sd(ea), sd(eb)
    return {"cost": change(A, B), "error": change(sa, sb), "score": change(A + sa, B + sb)}


def main():
    runs = sorted((load(f) for f in RUNS.glob("seed*.npz")), key=lambda r: float(r[1]["objective"]))
    net, best = runs[0]
    cfg_file = json.loads((RUNS / f"seed{int(best['seed'])}.json").read_text())
    cfg = cfg_file["config"]

    tune = price_paths(stream(VALIDATION), 4000)
    strengths = [1, 2, 3, 5, 8, 10, 15, 20, 30, 50]
    strength = min(strengths, key=lambda a: average_score(tune, whalley_wilmott_band(a)))
    assert strength not in (strengths[0], strengths[-1]), "widen the search for the rule"

    prices = price_paths(stream(TEST), TEST_PATHS)
    strategies = {
        "Delta hedging, daily": delta_band(),
        "Delta hedging, every 2 days": delta_band(2),
        "Whalley-Wilmott rule, tuned": whalley_wilmott_band(strength),
        "RL agent": agent_band(net),
        "Best possible policy": optimal_band(cfg["kappa"]),
    }
    results = {name: table(prices, band) for name, band in strategies.items()}
    agent_held = np.stack([holdings(prices, agent_band(net), c) for c in COSTS])
    against = lambda band: interval(prices, agent_held[EXAMPLE], holdings(prices, band, COSTS[EXAMPLE]), COSTS[EXAMPLE])
    ranges, rule_ranges = against(delta_band()), against(whalley_wilmott_band(strength))
    seeds = [{"seed": int(m["seed"]), "score": round(summary(prices, holdings(prices, agent_band(n), COSTS[EXAMPLE]), COSTS[EXAMPLE])["score"], 4),
              "averageScore": round(average_score(prices, agent_band(n)), 4)} for n, m in runs]

    markets = {
        "As trained: 20% volatility": prices,
        "Calmer: 15% volatility": price_paths(stream(TEST, 1), TEST_PATHS, 0.15),
        "Rougher: 30% volatility": price_paths(stream(TEST, 2), TEST_PATHS, 0.30),
        "Volatility that changes daily": stochastic_vol_paths(stream(TEST, 3), TEST_PATHS),
    }
    c = COSTS[EXAMPLE]
    shifted = []
    for name, p in markets.items():
        row = {k: summary(p, holdings(p, b, c), c)["score"] for k, b in strategies.items()}
        shifted.append({"market": name, "classic": round(row["Delta hedging, daily"], 4),
                        "rule": round(row["Whalley-Wilmott rule, tuned"], 4), "agent": round(row["RL agent"], 4)})

    lifetimes = int(best["iteration"]) * cfg["episodes"]
    run = {
        "conditions": {
            "Test type": "Simulation, not market data",
            "Dataset": "Geometric Brownian motion, 20% volatility, no drift",
            "Time period": f"{DAYS} simulated trading days",
            "Options tested": "One sold European call, strike at the starting price",
            "Cost assumptions": "0% to 0.50% of each trade, including entry and exit",
            "Test paths and random seeds": f"{TEST_PATHS:,} unseen paths. Best of {len(runs)} training seeds, chosen on separate validation paths",
        },
        "training": {
            "Algorithm and library": "PPO, written in NumPy",
            "Network size and activation": f"Policy and critic, each 2 layers of {HIDDEN} units, tanh",
            "Number of training episodes": f"{lifetimes:,} option lifetimes, {lifetimes * DAYS / 1e6:.0f} million trading days",
            "Market model for training": "Same as the test, with new random paths",
            "Discount and risk aversion": f"γ = {cfg['gamma']:g}, κ = {cfg['kappa']:g} per US dollar",
            "Learning rate and batch size": f"{cfg['lr']:g}, falling to near zero. Batches of {cfg['minibatch']:,} days",
            "Random seeds": f"{len(runs)}: {', '.join(str(s) for s in sorted(int(m['seed']) for _, m in runs))}",
            "Hardware and training time": f"Apple M4 Pro, one core and {cfg_file['minutes']:.0f} minutes per seed",
        },
        "trainingLifetimes": lifetimes,
        "ruleStrength": strength,
        "exampleCost": c,
        "ranges": ranges,
        "ruleRanges": rule_ranges,
        "comparison": [{"name": k, **{m: round(float(v), 4) for m, v in r[EXAMPLE].items()},
                        "averageScore": round(float(np.mean([x["score"] for x in r])), 4)} for k, r in results.items()],
        "seeds": seeds,
        "markets": shifted,
    }
    (RUNS / "export.json").write_text(json.dumps({
        "option": {"spot": SPOT, "strike": STRIKE, "volatility": VOL, "days": DAYS, "daysPerYear": YEAR},
        "costLevels": [round(float(x), 6) for x in COSTS],
        "paths": [{"prices": prices[:, i].tolist(), "policy": agent_held[:, :, i].tolist()} for i in range(TEST_PATHS)],
        "run": run,
    }, ensure_ascii=False, separators=(",", ":")))

    print(f"seed {int(best['seed'])} from iteration {int(best['iteration'])}, rule strength {strength}")
    print("combined score by cost level\n" + " " * 30 + "".join(f"{x:7.2%}" for x in COSTS))
    for k, r in results.items():
        print(f"{k:30s}" + "".join(f"{x['score']:7.3f}" for x in r))
    print(json.dumps({k: run[k] for k in ("comparison", "ranges", "ruleRanges", "seeds", "markets")}, indent=1))


if __name__ == "__main__":
    main()
