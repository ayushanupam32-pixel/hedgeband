"""
Train the agent with PPO (Schulman et al., 2017).

    python3 model/train.py                 five seeds in parallel
    python3 model/train.py --seed 0        one seed

The reward each day is minus the trading cost, minus kappa / 2 times the squared
one-day hedging error. With zero drift, its total over the life of the option is
-(cost + kappa / 2 * variance of the final error) on average.

Validation paths pick the best snapshot and the best seed. Test paths are never
read here.
"""
import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import numpy as np

from agent import act, agent_band, critic_net, features, policy_net, save
from hedging import COSTS, DAYS, TRAIN, VALIDATION, black_scholes, holdings, outcome, price_paths, stream

RUNS = Path(__file__).parent / "runs"
CONFIG = dict(
    kappa=1.5, iterations=400, episodes=4096, epochs=4, minibatch=8192, lr=1e-3, critic_lr=1e-3,
    clip=0.2, gamma=1.0, gae=0.97, noise_start=0.5, noise_end=0.15, reward_scale=10.0,
)


def critic_input(x, held, delta):
    return np.column_stack([x, (held - delta) * 5, held * 2 - 1]).astype(np.float32)


def rollout(rng, actor, critic, noise, cfg):
    n = cfg["episodes"]
    prices = price_paths(rng, n)
    c = rng.uniform(0, COSTS[-1], n)
    held = np.zeros(n)
    X, Z, A, LP = [], [], [], []
    R = np.empty((DAYS, n), np.float32)
    values = np.zeros((DAYS + 1, n), np.float32)
    v_now = black_scholes(prices[0], 0)[0]
    for t in range(DAYS):
        x, d = features(t, prices[t], c)
        z = critic_input(x, held, d)
        mean = actor.forward(x)
        eps = rng.standard_normal(mean.shape, np.float32)
        raw = mean + noise * eps
        new = act(raw, d, held)
        v_next = black_scholes(prices[t + 1], t + 1)[0]
        error = new * (prices[t + 1] - prices[t]) - (v_next - v_now)
        reward = -c * prices[t] * np.abs(new - held) - cfg["kappa"] / 2 * error**2
        if t == DAYS - 1:
            reward = reward - c * prices[-1] * np.abs(new)
        R[t] = reward * cfg["reward_scale"]
        values[t] = critic.forward(z)[:, 0]
        X.append(x); Z.append(z); A.append(raw); LP.append(-0.5 * (eps**2).sum(1))
        held, v_now = new, v_next
    adv = np.zeros((DAYS, n), np.float32)
    running = np.zeros(n, np.float32)
    for t in range(DAYS - 1, -1, -1):
        surprise = R[t] + cfg["gamma"] * values[t + 1] - values[t]
        running = surprise + cfg["gamma"] * cfg["gae"] * running
        adv[t] = running
    target = adv + values[:-1]
    return [np.concatenate(v) for v in (X, Z, A, LP)] + [adv.ravel(), target.ravel()]


def update(rng, actor, critic, batch, noise, lr_scale, cfg):
    X, Z, A, LP, adv, target = batch
    for _ in range(cfg["epochs"]):
        order = rng.permutation(len(X))
        for i in range(0, len(X) - cfg["minibatch"] + 1, cfg["minibatch"]):
            j = order[i : i + cfg["minibatch"]]
            g = adv[j]
            g = (g - g.mean()) / (g.std() + 1e-8)
            mean, acts = actor.forward(X[j], keep=True)
            z = (A[j] - mean) / noise
            ratio = np.exp(np.clip(-0.5 * (z**2).sum(1) - LP[j], -10, 10))
            clipped = ((ratio > 1 + cfg["clip"]) & (g > 0)) | ((ratio < 1 - cfg["clip"]) & (g < 0))
            push = np.where(clipped, 0, -g * ratio)[:, None] * z / noise / len(j)
            actor.adam(actor.backward(acts, push.astype(np.float32)), cfg["lr"] * lr_scale)
            value, acts = critic.forward(Z[j], keep=True)
            critic.adam(critic.backward(acts, (value - target[j, None]) / len(j)), cfg["critic_lr"] * lr_scale, 5.0)


def objective(prices, band, kappa):
    """Average over cost levels of E[cost] + kappa / 2 * Var[error], and of cost + sd."""
    obj, score = [], []
    for c in COSTS:
        cost, error, _ = outcome(prices, holdings(prices, band, c), c)
        obj.append(cost.mean() + kappa / 2 * error.var())
        score.append(cost.mean() + error.std())
    return float(np.mean(obj)), float(np.mean(score))


def train(seed, cfg, out):
    started = time.time()
    rng = stream(TRAIN, seed)
    actor, critic = policy_net(rng), critic_net(rng)
    check = price_paths(stream(VALIDATION), 4000)
    best, log = np.inf, []
    for it in range(cfg["iterations"] + 1):
        done = it / cfg["iterations"]
        if it % 20 == 0:
            obj, score = objective(check, agent_band(actor), cfg["kappa"])
            log.append({"iteration": it, "objective": round(obj, 5), "score": round(score, 5)})
            print(f"seed {seed} it {it:4d} objective {obj:.4f} score {score:.4f} {time.time() - started:.0f}s", flush=True)
            if obj < best:
                best = obj
                save(out / f"seed{seed}.npz", actor, seed=seed, objective=obj, score=score, iteration=it)
        if it == cfg["iterations"]:
            break
        noise = cfg["noise_start"] * (cfg["noise_end"] / cfg["noise_start"]) ** done
        batch = rollout(rng, actor, critic, noise, cfg)
        update(rng, actor, critic, batch, noise, max(1 - done, 0.02), cfg)
    minutes = (time.time() - started) / 60
    (out / f"seed{seed}.json").write_text(json.dumps({"seed": seed, "config": cfg, "minutes": round(minutes, 1), "log": log}, indent=1))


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
        # One thread each: nearly as fast per run, and the runs do not compete.
        env = {**os.environ, "OPENBLAS_NUM_THREADS": "1", "VECLIB_MAXIMUM_THREADS": "1", "OMP_NUM_THREADS": "1"}
        jobs = [subprocess.Popen([sys.executable, __file__, "--seed", str(s), "--out", str(a.out), "--set", *a.set], env=env)
                for s in range(a.seeds)]
        sys.exit(max(j.wait() for j in jobs))
