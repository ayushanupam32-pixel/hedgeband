"""
The agent's range on each day of the site's example path, for the 3D scenes.

Writes public/data/band.json. Run it again after publishing a different agent:
    python model/band_path.py
"""
import json
from pathlib import Path

import numpy as np

from agent import agent_band, load
from hedging import DAYS

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "public/data"

simulation = json.loads((DATA / "simulation.json").read_text())
cost = min(simulation["costLevels"], key=lambda c: abs(c - 0.002))
path = simulation["paths"][0]
prices = np.array(path["prices"], dtype=float)  # a price of exactly 92 would otherwise be read as an integer
band = agent_band(load(ROOT / "model/runs/seed1.npz")[0])

low, high, held, worst = [], [], 0.0, 0.0
for day in range(DAYS):
    lo, hi = (float(v[0]) for v in band(day, prices[day : day + 1], cost))
    held = round(min(max(held, lo), hi), 4)
    worst = max(worst, abs(held - path["policy"][simulation["costLevels"].index(cost)][day]))
    low.append(round(lo, 5))
    high.append(round(hi, 5))

if worst > 1e-4:
    raise SystemExit(f"These edges do not reproduce the published holdings (off by {worst:.5f}). Nothing written.")
(DATA / "band.json").write_text(json.dumps({"cost": cost, "low": low, "high": high}))
print(f"{DAYS} days written. Largest gap to the published holdings: {worst:.5f} shares")
