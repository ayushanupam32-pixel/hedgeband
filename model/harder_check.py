"""
Checks on the harder market. Run with: python3 model/harder_check.py

1. Fair values match the average payoff of simulated paths.
2. The daily errors add up to the variance of the final error, as expected on the grid.
3. The best possible rule is not beaten by any classic rule, in simulated results.
4. Reward and scoring agree on the trading cost.

Then prints where the published agent centres its band, next to the exact answer.
"""
import numpy as np

from harder import COST, MARKET, Grid, black_scholes_at, expected_vol, follow, paths, result, schedule, whalley_wilmott
from hedging import DAYS, STRIKE, VALIDATION, stream


def learned(grid, kappa=1.5, day=20):
    """Middle of the band in shares per share of the option, measured from delta."""
    from harder_train import RUNS, agent_rule, load
    found = [load(f) for f in RUNS.glob("seed*.npz")]
    if not found:
        return
    net = min(found, key=lambda r: float(r[1]["score"]))[0]
    s, best = np.array([92.0, 96.0, 100.0, 104.0, 108.0]), grid.best_rule(kappa)
    print(f"middle of the band minus delta on day {day}, prices {s.astype(int).tolist()}")
    for vol in (0.1, 0.2, 0.35):
        v = np.full(len(s), vol**2)
        delta = black_scholes_at(s, day, expected_vol(v, day))[1]
        show = lambda r: np.round(sum(r(day, s, v)) / 2 - delta, 3).tolist()
        print(f"  volatility {vol:.0%}: agent {show(agent_rule(net, kappa))}, exact {show(best)}")


def main():
    grid = Grid()
    S, V = paths(stream(VALIDATION, 30), 200_000)
    premium = grid.value(0, np.zeros(S.shape[1]), V[0])
    pay = np.maximum(S[-1] - STRIKE, 0)
    for low, high in ((0, 0.15), (0.15, 0.25), (0.25, 1)):
        i = (np.sqrt(V[0]) >= low) & (np.sqrt(V[0]) < high)
        gap, noise = (pay - premium)[i].mean(), (pay - premium)[i].std() / np.sqrt(i.sum())
        assert abs(gap) < 0.03 + 3 * noise, (low, gap, noise)
        print(f"fair value, starting volatility {low:.0%} to {high:.0%}: {premium[i].mean():.3f}, simulated {pay[i].mean():.3f}")

    S, V, premium = S[:, :40_000], V[:, :40_000], premium[:40_000]
    rule = whalley_wilmott(20, "minimum", grid)
    held, now, seen, expected = follow(S, V, rule), premium, 0, 0
    for t in range(DAYS):
        after = grid.value(t + 1, np.log(S[t + 1] / STRIKE), V[t + 1])
        error = held[t] * (S[t + 1] - S[t]) - (after - now)
        at = grid.where(np.log(S[t] / STRIKE), V[t])
        here = grid.read(grid.var, at) * (held[t] - grid.read(grid.hedge[t], at)) ** 2 + grid.read(grid.left[t], at)
        assert abs(error.mean()) < 0.01, (t, error.mean())
        seen, expected, now = seen + (error**2).mean(), expected + here.mean(), after
    cost, final = result(S, V, rule, premium)
    assert abs(seen / expected - 1) < 0.06 and abs(seen / final.var() - 1) < 0.06, (seen, expected, final.var())
    print(f"variance of the final error {final.var():.3f}, sum of daily errors {seen:.3f}, expected on the grid {expected:.3f}")

    size = np.abs(np.diff(held, axis=0, prepend=0))
    assert np.allclose(cost, COST * (S[:-1] * size).sum(0) + COST * S[-1] * held[-1])
    for kappa in (0.5, 3.0):
        total = lambda r: (lambda c, e: c.mean() + kappa / 2 * e.var())(*result(S, V, r, premium))
        best = total(grid.best_rule(kappa))
        others = [total(whalley_wilmott(a, k, grid)) for k in ("fixed", "current", "minimum") for a in (1, 3, 10, 30, 100)]
        others += [total(schedule(n)) for n in (1, 2, 5)]
        assert best < min(others) * 1.002, (best, min(others))
        print(f"kappa {kappa}: best possible {best:.4f}, strongest classic rule tried {min(others):.4f}")
    learned(grid)


if __name__ == "__main__":
    main()
