"""
The final test in the harder market. The plan is in docs/HARDER_MARKET.md.

    python3 model/harder_test.py <folder> --rehearse              validation paths, writes nothing
    python3 model/harder_test.py <folder with the two Cboe files> the test, run once

Writes model/runs/harder/result.json: results only, no prices.
"""
import argparse
import hashlib
import json
import time
from multiprocessing import get_context
from pathlib import Path

import numpy as np

import harder as H
from harder_train import RUNS, agent_rule, load
from hedging import DAYS, SPOT, STRIKE, TEST, VALIDATION, stream

PLAN = Path(__file__).resolve().parent.parent / "docs" / "HARDER_MARKET.md"
STRENGTHS = np.geomspace(0.1, 1000, 32)
RULES = {"fixed": "Whalley-Wilmott, 20%", "current": "Whalley-Wilmott, current volatility",
         "minimum": "Whalley-Wilmott, minimum variance"}
EVERY = (1, 2, 3, 5, 7, 10)
SHIFTS = {
    "Twice as many jumps": {**H.MARKET, "jumps": 6.0},
    "Volatility of variance 0.8": {**H.MARKET, "volvol": 0.8},
    "Steady 20% volatility, no jumps": H.STEADY,
}
W = {}


def real_prices(folder):
    """S&P 500 windows with the VIX updated daily, turned into the model's current variance."""
    from market_test import closes
    spx, vix = closes(Path(folder) / "SPX_History.csv"), closes(Path(folder) / "VIX_History.csv")
    days = sorted(d for d in spx.keys() & vix.keys() if spx[d] > 0 and vix[d] > 0)
    price, vol = np.array([spx[d] for d in days]), np.array([vix[d] for d in days]) / 100
    m, pull = H.MARKET, H.MARKET["pull"] * 21 * H.DT
    v = m["level"] + (vol**2 - H.jump_variance(m) - m["level"]) * pull / (1 - np.exp(-pull))
    i = np.arange(DAYS + 1)[:, None] + np.arange(len(days) - DAYS)
    return np.round(SPOT * price[i] / price[i[0]], 2), np.maximum(v, 0)[i]


def prepare(name, purpose, seed, n, folder):
    """Prices, variance and fair premium of one market."""
    if name == "real":
        S, V = real_prices(folder)
        return S, V, W["grid"].value(0, np.zeros(S.shape[1]), V[0])
    m = SHIFTS.get(name, H.MARKET)
    S, V = H.paths(stream(purpose, seed), n, m)
    if name in SHIFTS:
        x = np.zeros(1)
        if m["volvol"]:
            v = np.linspace(0, 1, 201) ** 2
            return S, V, np.interp(V[0], v, H.bates(x, v, DAYS, m)[0])
        return S, V, H.black_scholes_at(np.full(n, STRIKE), 0, np.sqrt(m["level"]))[0]
    return S, V, W["grid"].value(0, np.zeros(n), V[0])


def solve(kappa):
    return W["grid"].solve(kappa)


def work(job):
    market, kind, value = job
    if market not in W["markets"]:
        W["markets"] = {market: prepare(market, *W["jobs"][market], W["folder"])}
    S, V, premium = W["markets"][market]
    if kind == "delta":
        rule = H.schedule(value)
    elif kind == "best":
        rule = W["grid"].best_rule(value, W["edges"][value])
    elif kind.startswith("agent"):
        rule = agent_rule(load(RUNS_AT[0] / f"seed{kind[5:]}.npz")[0], value)
    else:
        rule = H.whalley_wilmott(value, kind, W["grid"])
    cost, error = H.result(S, V, rule, premium)
    return job, cost.astype(np.float32), error.astype(np.float32)


RUNS_AT = [RUNS]


def draws(n, count, block=1):
    """Bootstrap weights, first row the plain average. Blocks keep neighbouring days together."""
    rng = np.random.default_rng(0)
    w = np.empty((count + 1, n), np.float32)
    w[0] = 1 / n
    for k in range(1, count + 1):
        at = rng.integers(0, n, int(np.ceil(n / block)))
        i = at if block == 1 else ((at[:, None] + np.arange(block)) % n).ravel()[:n]
        w[k] = np.bincount(i, minlength=n) / len(i)
    return w


def moments(out, market, kind, values, w):
    """Average cost and standard deviation of the error, for each draw and setting."""
    c = np.stack([out[market, kind, v][0] for v in values], 1)
    e = np.stack([out[market, kind, v][1] for v in values], 1)
    return w @ c, np.sqrt(np.maximum(w @ (e * e) - (w @ e) ** 2, 0))


def against(points, curve):
    """Error against a curve at the same cost, in percent, for each draw and point."""
    (pc, pe), (cc, ce) = points, curve
    gap = np.empty_like(pc)
    for k in range(len(pc)):
        i = np.argsort(cc[k])
        gap[k] = 100 * (pe[k] / np.interp(pc[k], cc[k][i], ce[k][i], np.nan, np.nan) - 1)
    return gap


def brief(gap):
    used = ~np.isnan(gap[0])
    mean = np.nanmean(gap[:, used], axis=1)
    return {"average": round(float(mean[0]), 2), "range": np.percentile(mean[1:], [2.5, 97.5]).round(2).tolist(),
            "each": [None if np.isnan(g) else round(float(g), 2) for g in gap[0]]}


def main(folder, rehearse, runs, workers, save=None):
    RUNS_AT[0] = runs
    target = RUNS / "result.json"
    assert rehearse or not target.exists(), "the test has been run already, see the plan"
    began = time.time()
    seeds = sorted(int(f.stem[4:]) for f in runs.glob("seed*.npz"))
    score = {s: float(load(runs / f"seed{s}.npz")[1]["score"]) for s in seeds}
    chosen = min(seeds, key=score.get)
    purpose, n, small = (VALIDATION, 6000, 4000) if rehearse else (TEST, 50_000, 20_000)
    jobs = {"tune": (VALIDATION, 40, 6000 if rehearse else 20_000), "main": (purpose, 50, n)}
    jobs |= {name: (purpose, 51 + i, small) for i, name in enumerate(SHIFTS)}
    jobs |= {"real": (purpose, 0, 0)}
    todo = [("tune", k, v) for k in RULES for v in STRENGTHS]
    for market in list(jobs)[1:]:
        todo += [(market, k, v) for k in RULES for v in STRENGTHS] + [(market, "delta", v) for v in EVERY]
        todo += [(market, f"agent{s}", v) for s in (seeds if market == "main" else [chosen]) for v in H.KAPPAS]
        todo += [(market, "best", v) for v in H.KAPPAS]
    # built once here, then shared with the worker processes
    W.update(grid=H.Grid(), jobs=jobs, folder=folder, markets={})
    with get_context("fork").Pool(min(workers, 5)) as pool:
        W["edges"] = dict(zip(H.KAPPAS, pool.map(solve, H.KAPPAS, chunksize=1)))
    print(f"best possible rules solved in {time.time() - began:.0f}s", flush=True)
    with get_context("fork").Pool(workers) as pool:
        out = {job: (c, e) for job, c, e in pool.imap_unordered(work, todo, chunksize=4)}
    print(f"{len(todo)} runs in {time.time() - began:.0f}s", flush=True)

    plain = draws(len(out["tune", "fixed", STRENGTHS[0]][0]), 0)
    tuned = {k: moments(out, "tune", k, STRENGTHS, plain) for k in RULES}
    low, high = max(c[0].min() for c, _ in tuned.values()), min(c[0].max() for c, _ in tuned.values())
    at = np.linspace(low, high, 50)
    level = {k: float(np.interp(at, *(a[0][np.argsort(c[0])] for a in (c, e))).mean()) for k, (c, e) in tuned.items()}
    strongest = min(level, key=level.get)

    report = {"planSha256": hashlib.sha256(PLAN.read_bytes()).hexdigest(), "cost": H.COST, "market": H.MARKET,
              "kappas": H.KAPPAS, "chosenSeed": chosen, "strongestRule": strongest,
              "textbookRule": min(("fixed", "current"), key=level.get), "rehearsal": rehearse, "markets": {}}
    for market in list(jobs)[1:]:
        size = len(out[market, "delta", 1][0])
        w = draws(size, 400 if market == "main" else 300, 252 if market == "real" else 1)
        curve = {k: moments(out, market, k, STRENGTHS, w) for k in RULES}
        best, delta = (moments(out, market, k, v, w) for k, v in (("best", H.KAPPAS), ("delta", EVERY)))
        agent = moments(out, market, f"agent{chosen}", H.KAPPAS, w)
        kappa = np.array(H.KAPPAS)
        total = lambda p: p[0][0] + kappa / 2 * p[1][0] ** 2
        rule = {k: np.array([(c[0] + a / 2 * e[0] ** 2).min() for a in kappa]) for k, (c, e) in curve.items()}
        points = lambda p: [[round(100 * float(a), 2), round(100 * float(b), 2)] for a, b in zip(p[0][0], p[1][0])]
        r = {
            "paths": size, "agent": points(agent), "best": points(best), "delta": dict(zip(map(str, EVERY), points(delta))),
            "rules": {k: points(c) for k, c in curve.items()},
            "agentAgainst": {k: brief(against(agent, c)) for k, c in curve.items()},
            "agentAgainstBest": brief(against(agent, best)),
            "bestAgainst": {k: brief(against(best, c)) for k, c in curve.items()},
            "deltaAgainstRule": brief(against(delta, curve[strongest])),
            "gapClosed": {k: round(100 * float(((v - total(agent)) / total(best)).mean() / ((v - total(best)) / total(best)).mean()), 1)
                          for k, v in rule.items()},
        }
        if market == "main":
            r["seeds"] = {s: {k: brief(against(moments(out, market, f"agent{s}", H.KAPPAS, w), c)) for k, c in curve.items()} for s in seeds}
        report["markets"][market] = r
        print(f"\n{market}: {size:,} paths. Agent's error at the same cost, %")
        for k in RULES:
            print(f"  against {RULES[k]:38s} {r['agentAgainst'][k]['average']:+6.2f} {r['agentAgainst'][k]['range']}  each {r['agentAgainst'][k]['each']}   (best possible {r['bestAgainst'][k]['average']:+.2f})")
        print(f"  against the best possible rule {r['agentAgainstBest']['average']:+.2f}; gap closed {r['gapClosed']}")
        print("  agent", r["agent"], "\n  best ", r["best"], "\n  delta", r["delta"])
    for s, x in report["markets"]["main"]["seeds"].items():
        print(f"seed {s} (validation {score[s]:.5f}{', chosen' if s == chosen else ''}):", {k: (v["average"], v["range"]) for k, v in x.items()})
    a = report["markets"]["main"]["agentAgainst"][strongest]
    all_lower = all(x[strongest]["average"] < 0 for x in report["markets"]["main"]["seeds"].values())
    lo, hi = a["range"]
    report["verdict"] = ("clear win" if a["average"] <= -5 and hi < 0 and all_lower else "small win" if hi < 0 else
                         "loss" if lo > 0 else "tie")
    print(f"\nstrongest classic rule on validation: {RULES[strongest]}. Result: {report['verdict']}. {time.time() - began:.0f}s")
    if save or not rehearse:
        (save or target).write_text(json.dumps(report, indent=1))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("folder")
    ap.add_argument("--rehearse", action="store_true")
    ap.add_argument("--runs", type=Path, default=RUNS)
    ap.add_argument("--workers", type=int, default=10)
    ap.add_argument("--save", type=Path, help="with --rehearse: keep the rehearsal result here")
    a = ap.parse_args()
    main(a.folder, a.rehearse, a.runs, a.workers, a.save if a.rehearse else None)
