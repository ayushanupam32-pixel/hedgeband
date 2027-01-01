"""
Market, pricing, baselines and scoring.

Uses the same conventions as lib/engine.ts: one short European call, zero
rates, one decision a day, proportional cost on entry, every change and the
final unwind. `model/check.py` confirms that the two agree.

Every strategy is a band (low, high) of acceptable holdings for each day. The
holding moves only if it is outside the band, and then only to the nearest edge.
Classic delta hedging is the special case low = high = delta.
"""
import numpy as np

SPOT = STRIKE = 100.0
VOL = 0.2
DAYS = 63
YEAR = 252
COSTS = np.arange(11) * 5e-4  # 0% to 0.50% of trade value
MIN_TRADE = 5e-5

# Separate random streams. Nothing used for training or tuning touches TEST.
TRAIN, VALIDATION, TEST = 1, 2, 3


def stream(purpose, seed=0):
    return np.random.default_rng([20270101, purpose, seed])


def norm_pdf(x):
    return np.exp(-0.5 * x * x) / np.sqrt(2 * np.pi)


def norm_cdf(x):
    """Abramowitz and Stegun 26.2.17, as in lib/engine.ts."""
    t = 1 / (1 + 0.2316419 * np.abs(x))
    poly = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
    tail = norm_pdf(x) * poly
    return np.where(x >= 0, 1 - tail, tail)


def black_scholes(s, day, vol=VOL):
    """Value, delta and gamma of the call at the start of `day`."""
    if day >= DAYS:
        return np.maximum(s - STRIKE, 0), (s > STRIKE) * 1.0, np.zeros_like(s)
    sd = vol * np.sqrt((DAYS - day) / YEAR)
    d1 = np.log(s / STRIKE) / sd + 0.5 * sd
    return s * norm_cdf(d1) - STRIKE * norm_cdf(d1 - sd), norm_cdf(d1), norm_pdf(d1) / (s * sd)


def price_paths(rng, n, vol=VOL):
    """Geometric Brownian motion with zero drift, in cents. Shape (DAYS + 1, n)."""
    dt = 1 / YEAR
    steps = -0.5 * vol**2 * dt + vol * np.sqrt(dt) * rng.standard_normal((DAYS, n))
    logs = np.vstack([np.zeros(n), np.cumsum(steps, axis=0)])
    return np.round(SPOT * np.exp(logs), 2)


# ---------------------------------------------------------------- strategies

def delta_band(every=1, vol=VOL):
    def band(day, s, c):
        if day % every:
            return np.full_like(s, -np.inf), np.full_like(s, np.inf)
        d = black_scholes(s, day, vol)[1]
        return d, d
    return band


def whalley_wilmott_band(risk_aversion, vol=VOL, full_start=False):
    """Trades to the edge of the band, from the first day on. full_start buys all of delta first, as in the first version of the tests."""
    def band(day, s, c):
        _, d, g = black_scholes(s, day, vol)
        if day == 0 and full_start:
            return d, d
        b = np.cbrt(1.5 * c * s * g * g / risk_aversion)
        return d - b, d + b
    return band


def holdings(prices, band, c):
    """Apply a band strategy. Returns shares held from day t to t + 1."""
    out = np.empty((DAYS, prices.shape[1]))
    held = np.zeros(prices.shape[1])
    for t in range(DAYS):
        low, high = band(t, prices[t], c)
        held = np.round(np.minimum(np.maximum(held, low), high), 4)
        out[t] = held
    return out


# ------------------------------------------------------------------- scoring

def outcome(prices, held, c, vol=VOL):
    """Trading cost, final hedging error before costs, and trades, per path."""
    size = np.abs(np.diff(held, axis=0, prepend=0))
    cost = c * (prices[:-1] * size).sum(0) + c * prices[-1] * np.abs(held[-1])
    premium = black_scholes(prices[0], 0, vol)[0]
    error = premium + (held * np.diff(prices, axis=0)).sum(0) - np.maximum(prices[-1] - STRIKE, 0)
    return cost, error, (size > MIN_TRADE).sum(0)


def summary(prices, held, c):
    cost, error, trades = outcome(prices, held, c)
    return {"cost": cost.mean(), "error": error.std(), "trades": trades.mean(), "score": cost.mean() + error.std()}


# ------------------------------------------------------- best possible policy

def optimal_band(kappa, costs=COSTS, n_s=281, n_h=401):
    """
    Exact benchmark. Solves for the policy that minimises
    E[cost] + kappa / 2 * Var[error] by dynamic programming on a grid, which is
    only possible because the simulated market is fully known.
    """
    dt = 1 / YEAR
    x = np.linspace(-0.5, 0.5, n_s)
    s = STRIKE * np.exp(x)
    h = np.linspace(0, 1, n_h)
    nodes, weights = np.polynomial.hermite_e.hermegauss(15)
    weights = weights / weights.sum()
    move = -0.5 * VOL**2 * dt + VOL * np.sqrt(dt) * nodes
    # transition matrix: expected next-day value, linear interpolation in log price
    P = np.zeros((n_s, n_s))
    for m, w in zip(move, weights):
        pos = np.clip((x + m - x[0]) / (x[1] - x[0]), 0, n_s - 1 - 1e-9)
        i = pos.astype(int)
        P[np.arange(n_s), i] += w * (1 - (pos - i))
        P[np.arange(n_s), i + 1] += w * (pos - i)
    nxt = s[:, None] * np.exp(move)
    edges = np.empty((len(costs), DAYS, 2, n_s))
    for k, c in enumerate(costs):
        V = c * s[:, None] * h[None]
        for t in range(DAYS - 1, -1, -1):
            dS = nxt - s[:, None]
            dV = black_scholes(nxt, t + 1)[0] - black_scholes(s, t)[0][:, None]
            a, b, q = (dS * dS) @ weights, (dS * dV) @ weights, (dV * dV) @ weights
            G = kappa / 2 * (a[:, None] * h**2 - 2 * b[:, None] * h + q[:, None]) + P @ V
            slope = np.diff(G, axis=1) / (h[1] - h[0])
            mid = (h[1:] + h[:-1]) / 2
            low = np.array([np.interp(-c * s[i], slope[i], mid, 0, 1) for i in range(n_s)])
            high = np.array([np.interp(c * s[i], slope[i], mid, 0, 1) for i in range(n_s)])
            edges[k, t] = low, high
            g_low = np.array([np.interp(low[i], h, G[i]) for i in range(n_s)])[:, None]
            g_high = np.array([np.interp(high[i], h, G[i]) for i in range(n_s)])[:, None]
            cs = c * s[:, None]
            V = np.where(h < low[:, None], g_low + cs * (low[:, None] - h),
                         np.where(h > high[:, None], g_high + cs * (h - high[:, None]), G))

    def band(day, price, c):
        k = int(np.argmin(np.abs(costs - c)))
        lx = np.log(price / STRIKE)
        return np.interp(lx, x, edges[k, day, 0]), np.interp(lx, x, edges[k, day, 1])
    return band
