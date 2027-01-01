"""
The range in which each strategy waits, halfway through the option's life.
Used for the first figure of the paper.

    python3 model/bands.py
"""
import json
from pathlib import Path

import numpy as np

from agent import agent_band, load
from hedging import COSTS, DAYS, black_scholes, optimal_band, whalley_wilmott_band

HERE = Path(__file__).parent
DAY, COST, KAPPA, STRENGTH = DAYS // 2, COSTS[4], 1.5, 10

net, meta = min((load(f) for f in (HERE / "runs").glob("seed*.npz")), key=lambda r: float(r[1]["objective"]))
price = np.linspace(84, 118, 69)
delta = black_scholes(price, DAY)[1]
bands = {"agent": agent_band(net), "rule": whalley_wilmott_band(STRENGTH), "best": optimal_band(KAPPA)}
out = {"day": DAY, "days": DAYS, "cost": float(COST), "price": price.tolist()}
for name, band in bands.items():
    low, high = band(DAY, price, COST)
    # A holding below 0 or above 1 never happens, so the edges stop there.
    out[name] = {"low": ((np.maximum(low, 0) - delta) * 100).round(3).tolist(), "high": ((np.minimum(high, 1) - delta) * 100).round(3).tolist()}
(HERE.parent / "paper" / "bands.json").write_text(json.dumps(out))
i = [int(np.argmin(np.abs(price - p))) for p in (90, 95, 100, 105, 110)]
for name in bands:
    print(f"{name:6s}", [(out[name]["low"][k], out[name]["high"][k]) for k in i])
