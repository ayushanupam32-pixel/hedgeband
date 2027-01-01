"""
A correction to the comparison with the Whalley-Wilmott rule.

    python3 model/fair_start.py                              new simulated paths
    python3 model/fair_start.py <folder with the Cboe files>  real prices

In the first version of the tests the rule bought the full delta on the first
day, while the agent stopped at the edge of its range. The rule now stops at its
edge too. This script shows the difference. The result is in docs/MODEL.md.
"""
import sys

import numpy as np

from agent import agent_band, load
from hedging import COSTS, TEST, VALIDATION, VOL, holdings, outcome, price_paths, stream, whalley_wilmott_band
from train import RUNS


def main(folder=None):
    score = lambda cost, error: cost.mean() + error.std()
    if folder:
        from market_test import windows
        _, prices, vol, _ = windows(folder)
        strength, block = 10, 252
    else:
        tune = price_paths(stream(VALIDATION), 4000)
        average = lambda a: np.mean([score(*outcome(tune, holdings(tune, whalley_wilmott_band(a), c), c)[:2]) for c in COSTS])
        strength = min([1, 2, 3, 5, 8, 10, 15, 20, 30, 50], key=average)
        prices, vol, block = price_paths(stream(TEST, 100), 20_000), VOL, 1
    bands = {"rule as first published": whalley_wilmott_band(10, vol, full_start=True), "rule from its edge": whalley_wilmott_band(strength, vol),
             "agent": agent_band(load(RUNS / "seed1.npz")[0], vol)}
    runs = {k: [outcome(prices, holdings(prices, b, c), c, vol)[:2] for c in COSTS] for k, b in bands.items()}
    print(f"{prices.shape[1]:,} options, strength {strength}. Combined score in dollars per option")
    for k, r in runs.items():
        print(f"  {k:24s} at 0.20% {100 * score(*r[4]):.2f}   average of all cost levels {100 * np.mean([score(*x) for x in r]):.2f}")
    n, rng, seen = prices.shape[1], np.random.default_rng(0), []
    for _ in range(300):
        i = ((rng.integers(0, n, -(-n // block))[:, None] + np.arange(block)) % n).ravel()[:n]
        a, b = ([score(c[i], e[i]) for c, e in runs[k]] for k in ("agent", "rule from its edge"))
        seen.append([100 * (a[4] / b[4] - 1), 100 * (np.mean(a) / np.mean(b) - 1)])
    (l1, l2), (h1, h2) = np.percentile(seen, [2.5, 97.5], axis=0)
    print(f"  agent against the rule from its edge, 95% range: at 0.20% {l1:+.1f}% to {h1:+.1f}%, all levels {l2:+.1f}% to {h2:+.1f}%")


if __name__ == "__main__":
    main(*sys.argv[1:2])
