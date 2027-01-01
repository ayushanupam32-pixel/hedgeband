"""
The published agent on real prices. The plan is in docs/REAL_PRICES.md.

    python3 model/market_test.py <folder with SPX_History.csv and VIX_History.csv>

Writes model/runs/market.json: results only, no prices.
"""
import csv
import json
import sys
from datetime import date, datetime
from pathlib import Path

import numpy as np

from agent import agent_band, load
from hedging import COSTS, DAYS, SPOT, VOL, delta_band, holdings, outcome, whalley_wilmott_band

RUNS = Path(__file__).parent / "runs"
EXAMPLE = 4  # 0.20% per trade
BLOCK = 252
NAMES = ["Delta hedging, daily", "Delta hedging, every 2 days", "Whalley-Wilmott rule, tuned", "RL agent"]
PERIODS = [(1990, 1999), (2000, 2009), (2010, 2019), (2020, 2100)]


def closes(path):
    """Date and last column of a Cboe history file."""
    rows = list(csv.reader(open(path, encoding="utf-8-sig")))[1:]
    return {datetime.strptime(r[0].strip(), "%m/%d/%Y").date(): float(r[-1]) for r in rows if r and r[-1].strip()}


def windows(folder):
    """One option per starting day. Returns start dates, prices (DAYS + 1, n) and volatility (n,)."""
    spx, vix = closes(Path(folder) / "SPX_History.csv"), closes(Path(folder) / "VIX_History.csv")
    days = sorted(d for d in spx.keys() & vix.keys() if spx[d] > 0 and vix[d] > 0)
    price, vol = np.array([spx[d] for d in days]), np.array([vix[d] for d in days]) / 100
    gaps = [(b - a).days for a, b in zip(days[:-1], days[1:])]
    moves = np.abs(np.diff(np.log(price)))
    print(f"{len(days):,} days, {days[0]} to {days[-1]}. Longest gap {max(gaps)} days, largest daily move {moves.max():.1%}, "
          f"volatility index {vol.min():.0%} to {vol.max():.0%}")
    assert max(gaps) <= 7 and moves.max() < 0.15, "check the data before going on"
    n = len(days) - DAYS
    index = np.arange(DAYS + 1)[:, None] + np.arange(n)
    return days[:n], np.round(SPOT * price[index] / price[:n], 2), vol[:n], days[-1]


def strategies(net, strength, vol):
    return dict(zip(NAMES, [delta_band(1, vol), delta_band(2, vol), whalley_wilmott_band(strength, vol), agent_band(net, vol)]))


def measure(cost, error, trades):
    loss = np.sort(cost - error)
    return {"cost": cost.mean(), "error": error.std(), "score": cost.mean() + error.std(), "trades": trades.mean(),
            "averageError": error.mean(), "worst": loss[-max(1, round(len(loss) * 0.05)):].mean()}


def run(prices, vol, net, strength, c):
    return {k: outcome(prices, holdings(prices, b, c), c, vol) for k, b in strategies(net, strength, vol).items()}


def interval(a, b, draws=4000):
    """95% range for the change in each measure, resampling blocks of consecutive starting days."""
    n, rng = len(a[0]), np.random.default_rng(0)
    starts = rng.integers(0, n, (draws, int(np.ceil(n / BLOCK))))
    out = []
    for s in starts:
        i = ((s[:, None] + np.arange(BLOCK)) % n).ravel()[:n]
        ca, ea, cb, eb = a[0][i].mean(), a[1][i].std(), b[0][i].mean(), b[1][i].std()
        out.append([ca / cb - 1, ea / eb - 1, (ca + ea) / (cb + eb) - 1])
    q = np.percentile(100 * np.array(out), [2.5, 97.5], axis=0).round(1)
    return {k: q[:, j].tolist() for j, k in enumerate(["cost", "error", "score"])}


def main(folder, save=True):
    published = json.loads((RUNS / "export.json").read_text())["run"] if (RUNS / "export.json").exists() else {"ruleStrength": 10}
    strength = published["ruleStrength"]
    net, meta = min((load(f) for f in RUNS.glob("seed*.npz")), key=lambda r: float(r[1]["objective"]))
    assert (int(meta["seed"]), int(meta["iteration"]), strength) == (1, 320, 10), "not the published strategies"

    starts, prices, vol, last = windows(folder)
    tidy = lambda r: {k: {m: round(float(v), 4) for m, v in measure(*x).items()} for k, x in r.items()}
    levels = [run(prices, vol, net, strength, c) for c in COSTS]
    main_run = levels[EXAMPLE]
    pick = lambda mask: {k: tuple(v[mask] for v in x) for k, x in main_run.items()}
    years = np.array([d.year for d in starts])

    report = {
        "options": len(starts), "firstStart": str(starts[0]), "lastStart": str(starts[-1]), "lastPrice": str(last),
        "exampleCost": float(COSTS[EXAMPLE]), "ruleStrength": strength,
        "main": tidy(main_run),
        "ranges": {k: interval(main_run["RL agent"], main_run[k]) for k in (NAMES[0], NAMES[2])},
        "levels": [{"cost": round(float(c), 6), **{k: v["score"] for k, v in tidy(r).items()}} for c, r in zip(COSTS, levels)],
        "separate": {"options": len(range(0, len(starts), DAYS)), **tidy(pick(np.arange(0, len(starts), DAYS)))},
        "fixedVolatility": tidy(run(prices, np.full(len(vol), VOL), net, strength, COSTS[EXAMPLE])),
        "periods": [{"from": a, "to": min(b, int(years.max())), "options": int(m.sum()), **tidy(pick(m))}
                    for a, b in PERIODS if (m := (years >= a) & (years <= b)).any()],
    }
    if save:
        (RUNS / "market.json").write_text(json.dumps(report, indent=1))
    show = lambda title, r: print(f"\n{title}\n" + "\n".join(
        f"  {k:28s} trades {r[k]['trades']:5.1f}  cost {r[k]['cost']*100:6.2f}  error {r[k]['error']*100:6.2f}  combined {r[k]['score']*100:6.2f}"
        f"  average error {r[k]['averageError']*100:6.2f}  worst 5% {r[k]['worst']*100:7.2f}" for k in NAMES))
    show(f"Main: {len(starts):,} options, 0.20% per trade, dollars per option", report["main"])
    print("  change against daily delta and the rule, 95% range:", report["ranges"])
    show(f"Separate options ({report['separate']['options']})", report["separate"])
    show("Volatility fixed at 20%", report["fixedVolatility"])
    for p in report["periods"]:
        show(f"{p['from']} to {p['to']} ({p['options']:,})", p)
    print("\nCombined by cost level\n" + "\n".join(f"  {l['cost']:.2%}  " + "  ".join(f"{l[k]*100:7.2f}" for k in NAMES) for l in report["levels"]))
    return report


if __name__ == "__main__":
    main(sys.argv[1], save="--dry-run" not in sys.argv)
