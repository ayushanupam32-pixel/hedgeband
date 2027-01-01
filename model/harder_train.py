"""
Train the agent for the harder market. See docs/HARDER_MARKET.md.

    python3 model/harder_train.py              five seeds in parallel
    python3 model/harder_train.py --seed 0     one seed

One network covers the whole curve: kappa, the weight on risk, is an input and is
drawn at random for each episode. The reward each day is minus the trading cost,
minus kappa / 2 times the squared profit or loss of that day. The agent sees delta
from a volatility forecast. It is not told the link between price and volatility,
the pattern of jumps, or the formula for the best hedge.
"""
import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import numpy as np

from agent import HIDDEN, Net
from harder import COST, DT, KAPPAS, MARKET, Grid, black_scholes_at, expected_vol, paths
from hedging import DAYS, STRIKE, TRAIN, VALIDATION, stream

RUNS = Path(__file__).parent / "runs" / "harder"
LOW, HIGH = 0.25, 12.0  # range of kappa in training
CONFIG = dict(
    iterations=600, episodes=4096, epochs=4, minibatch=4096, lr=1e-3, critic_lr=2e-3,
    clip=0.2, gae=0.8, noise_start=0.3, noise_end=0.08, reward_scale=8.0,
)


def features(t, s, v, kappa):
    """Price against strike, time left, delta, gamma, volatility, weight on risk."""
    vol = expected_vol(v, t)
    _, d, g = black_scholes_at(s, t, vol)
    left = (DAYS - t) * DT
    return np.stack([
        np.clip(np.log(s / STRIKE) / (vol * np.sqrt(left)), -4, 4) / 2,
        np.full_like(s, np.sqrt((DAYS - t) / DAYS) * 2 - 1),
        d * 2 - 1,
        np.minimum(s * g * vol * np.sqrt(DT) * 10, 4) - 1,
        np.minimum(np.sqrt(v), 0.8) * 5 - 1,
        np.broadcast_to(np.log(kappa / 1.5) / 2, s.shape),
    ], 1).astype(np.float32), d


def act(raw, delta, held, kappa):
    """Outputs are the middle of the band (from delta) and its half width."""
    unit = 0.1 * np.cbrt(1.5 / kappa)
    middle, half = delta + raw[:, 0] * unit, np.maximum(raw[:, 1], 0) * unit
    return np.minimum(np.maximum(held, np.clip(middle - half, 0, 1)), np.clip(middle + half, 0, 1))


def new_actor(rng):
    net = Net([6, HIDDEN, HIDDEN, 2], rng, last_scale=0.01)
    net.p[-1][:] = 0.0, 0.5
    return net


def agent_rule(net, kappa):
    def rule(t, s, v):
        x, d = features(t, s, v, kappa)
        raw = net.forward(x).astype(np.float64)
        unit = 0.1 * np.cbrt(1.5 / kappa)
        middle, half = d + raw[:, 0] * unit, np.maximum(raw[:, 1], 0) * unit
        return np.clip(middle - half, 0, 1), np.clip(middle + half, 0, 1)
    return rule


def load(path):
    f = np.load(path)
    net = new_actor(np.random.default_rng(0))
    net.p = [f[f"arr_{i}"] for i in range(len(net.p))]
    return net, {k: f[k] for k in f.files if not k.startswith("arr_")}


def rollout(rng, actor, critic, grid, noise, cfg):
    n = cfg["episodes"]
    S, V = paths(rng, n)
    kappa = np.exp(rng.uniform(np.log(LOW), np.log(HIGH), n))
    size = cfg["reward_scale"] / (0.35 + 0.35 * kappa)  # similar totals for every kappa
    held, now = np.zeros(n), grid.value(0, np.zeros(n), V[0])
    X, Z, A, LP = [], [], [], []
    R, values = np.empty((DAYS, n), np.float32), np.zeros((DAYS + 1, n), np.float32)
    for t in range(DAYS):
        x, d = features(t, S[t], V[t], kappa)
        z = np.column_stack([x, (held - d) * 5, held * 2 - 1]).astype(np.float32)
        mean = actor.forward(x)
        eps = rng.standard_normal(mean.shape, np.float32)
        raw = mean + noise * eps
        new = act(raw, d, held, kappa)
        after = grid.value(t + 1, np.log(S[t + 1] / STRIKE), V[t + 1])
        dS, dV = S[t + 1] - S[t], after - now
        # Squared error, less that of following delta. The second part does not depend
        # on the action, so it changes no preference and only removes noise.
        risk = (new * dS - dV) ** 2 - (d * dS - dV) ** 2
        reward = -COST * S[t] * np.abs(new - held) - kappa / 2 * risk
        if t == DAYS - 1:
            reward = reward - COST * S[-1] * new
        R[t] = reward * size
        values[t] = critic.forward(z)[:, 0]
        X.append(x); Z.append(z); A.append(raw); LP.append(-0.5 * (eps**2).sum(1))
        held, now = new, after
    adv, running = np.zeros((DAYS, n), np.float32), np.zeros(n, np.float32)
    for t in range(DAYS - 1, -1, -1):
        running = R[t] + values[t + 1] - values[t] + cfg["gae"] * running
        adv[t] = running
    return [np.concatenate(a) for a in (X, Z, A, LP)] + [adv.ravel(), (adv + values[:-1]).ravel()]


def expected_objective(grid, S, V, rule, kappa):
    """Cost plus kappa / 2 times the expected squared error of each day, per path."""
    held, total = np.zeros(S.shape[1]), np.zeros(S.shape[1])
    for t in range(DAYS):
        low, high = rule(t, S[t], V[t])
        new = np.minimum(np.maximum(held, low), high)
        at = grid.where(np.log(S[t] / STRIKE), V[t])
        gap = new - grid.read(grid.hedge[t], at)
        total += COST * S[t] * np.abs(new - held)
        total += kappa / 2 * (grid.read(grid.var, at) * gap**2 + grid.read(grid.left[t], at))
        held = new
    return total + COST * S[-1] * held


def train(seed, cfg, out):
    from train import update
    started = time.time()
    grid = Grid()
    rng = stream(TRAIN, 1000 + seed)
    actor, critic = new_actor(rng), Net([8, HIDDEN, HIDDEN, 1], rng)
    S, V = paths(stream(VALIDATION, 20), 3000)
    weight = {k: 1 / (0.35 + 0.35 * k) for k in KAPPAS}
    best, log = np.inf, []
    for it in range(cfg["iterations"] + 1):
        done = it / cfg["iterations"]
        if it % 20 == 0:
            each = [expected_objective(grid, S, V, agent_rule(actor, k), k).mean() for k in KAPPAS]
            score = float(np.mean([weight[k] * v for k, v in zip(KAPPAS, each)]))
            log.append({"iteration": it, "score": round(score, 5), "each": [round(float(v), 5) for v in each]})
            print(f"seed {seed} it {it:4d} score {score:.5f} {time.time() - started:.0f}s", flush=True)
            if score < best:
                best = score
                np.savez(out / f"seed{seed}.npz", *actor.p, seed=seed, score=score, iteration=it)
        if it == cfg["iterations"]:
            break
        noise = cfg["noise_start"] * (cfg["noise_end"] / cfg["noise_start"]) ** done
        batch = rollout(rng, actor, critic, grid, noise, cfg)
        update(rng, actor, critic, batch, noise, max(1 - done, 0.02), cfg)
    (out / f"seed{seed}.json").write_text(json.dumps(
        {"seed": seed, "config": cfg, "minutes": round((time.time() - started) / 60, 1), "log": log}, indent=1))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int)
    ap.add_argument("--seeds", type=int, default=5)
    ap.add_argument("--set", nargs="*", default=[], metavar="KEY=VALUE", help="override a setting in CONFIG")
    ap.add_argument("--out", type=Path, default=RUNS)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    if a.seed is not None:
        given = dict(x.split("=") for x in a.set)
        assert set(given) <= set(CONFIG), f"unknown setting in {sorted(given)}"
        train(a.seed, {**CONFIG, **{k: type(CONFIG[k])(v) for k, v in given.items()}}, a.out)
    else:
        env = {**os.environ, "OPENBLAS_NUM_THREADS": "1", "VECLIB_MAXIMUM_THREADS": "1", "OMP_NUM_THREADS": "1"}
        jobs = [subprocess.Popen([sys.executable, __file__, "--seed", str(s), "--out", str(a.out), "--set", *a.set], env=env)
                for s in range(a.seeds)]
        sys.exit(max(j.wait() for j in jobs))
