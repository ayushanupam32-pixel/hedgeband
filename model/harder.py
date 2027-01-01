"""
The harder market: changing volatility (Heston) and jumps, as planned in
docs/HARDER_MARKET.md. Holds the market, its fair prices, the classic rules with
current volatility, and the best possible rule.

Only the ratio of trading cost to kappa (the weight on risk) changes a policy, so
everything here runs at one cost level and varies kappa.
"""
import numpy as np

from hedging import DAYS, SPOT, STRIKE, VOL, YEAR, norm_cdf, norm_pdf

COST = 0.002
KAPPAS = (0.3, 0.5, 0.8, 1.1, 1.5, 2.0, 3.0, 5.0, 10.0)
DT = 1 / YEAR
MARKET = dict(pull=5.0, level=0.04, volvol=0.5, link=-0.7, jumps=3.0, jump_mean=-0.05, jump_sd=0.05)
STEADY = dict(pull=5.0, level=0.04, volvol=0.0, link=0.0, jumps=0.0, jump_mean=0.0, jump_sd=0.0)


def jump_drift(m):
    return m["jumps"] * (np.exp(m["jump_mean"] + m["jump_sd"] ** 2 / 2) - 1)


def jump_variance(m):
    return m["jumps"] * (m["jump_mean"] ** 2 + m["jump_sd"] ** 2)


def paths(rng, n, m=MARKET):
    """Prices in cents and variance at the start of each day. Both (DAYS + 1, n)."""
    if m["volvol"]:
        v = rng.gamma(2 * m["pull"] * m["level"] / m["volvol"] ** 2, m["volvol"] ** 2 / (2 * m["pull"]), n)
    else:
        v = np.full(n, m["level"])
    x, xs, vs = np.zeros(n), [np.zeros(n)], [v]
    for _ in range(DAYS):
        a, b = rng.standard_normal(n), rng.standard_normal(n)
        k = rng.poisson(m["jumps"] * DT, n)
        j = k * m["jump_mean"] + np.sqrt(k) * m["jump_sd"] * rng.standard_normal(n)
        x = x - (v / 2 + jump_drift(m)) * DT + np.sqrt(v * DT) * a + j
        shock = m["link"] * a + np.sqrt(1 - m["link"] ** 2) * b
        v = np.maximum(v + m["pull"] * (m["level"] - v) * DT + m["volvol"] * np.sqrt(v * DT) * shock, 0)
        xs.append(x); vs.append(v)
    return np.round(SPOT * np.exp(np.stack(xs)), 2), np.stack(vs)


def expected_vol(v, day, m=MARKET):
    """Average volatility expected over the days left, jumps included."""
    left = np.maximum(DAYS - day, 1) * DT
    pull = m["pull"] * left
    return np.sqrt(m["level"] + (v - m["level"]) * (1 - np.exp(-pull)) / pull + jump_variance(m))


def black_scholes_at(s, day, vol):
    """Value, delta and gamma with one volatility per price."""
    if day >= DAYS:
        return np.maximum(s - STRIKE, 0), (s > STRIKE) * 1.0, np.zeros_like(s)
    sd = vol * np.sqrt((DAYS - day) * DT)
    d1 = np.log(s / STRIKE) / sd + sd / 2
    return s * norm_cdf(d1) - STRIKE * norm_cdf(d1 - sd), norm_cdf(d1), norm_pdf(d1) / (s * sd)


def bates(x, v, days_left, m):
    """Fair value of the call on a grid of log prices and variances (Lewis, 2001)."""
    tau = days_left * DT
    step = np.arcsinh(2 * min(3000.0, 12 / np.sqrt(0.002 * tau))) / 4000
    y = (np.arange(4000) + 0.5) * step
    u = np.sinh(y) / 2  # fine near zero, where the integrand is narrow
    w = u - 0.5j
    iw = 1j * w
    beta = m["pull"] - m["link"] * m["volvol"] * iw
    D = np.sqrt(beta**2 + m["volvol"] ** 2 * (iw + w * w))
    g = (beta - D) / (beta + D)
    e = np.exp(-D * tau)
    A = m["pull"] * m["level"] / m["volvol"] ** 2 * ((beta - D) * tau - 2 * np.log((1 - g * e) / (1 - g)))
    B = (beta - D) / m["volvol"] ** 2 * (1 - e) / (1 - g * e)
    A += tau * (m["jumps"] * (np.exp(iw * m["jump_mean"] - w * w * m["jump_sd"] ** 2 / 2) - 1) - iw * jump_drift(m))
    phi = np.exp(A[:, None] + B[:, None] * v) * (2 * step / np.cosh(y))[:, None]
    wave = np.exp(1j * np.outer(x, u))
    integral = wave.real @ phi.real - wave.imag @ phi.imag
    return STRIKE * np.exp(x)[:, None] - STRIKE * np.exp(x / 2)[:, None] * integral / np.pi


class Grid:
    """Tables over log price (fine near the strike) and volatility, per day."""

    SPREAD = 0.06

    def __init__(self, m=MARKET, nx=181, nv=29, top=0.7):
        self.m, self.nx, self.nv, self.top = m, nx, nv, top
        self.ymax = np.arcsinh(0.6 / self.SPREAD)
        self.x = self.SPREAD * np.sinh(np.linspace(-self.ymax, self.ymax, nx))
        self.v = np.linspace(0, top, nv) ** 2
        self.s = STRIKE * np.exp(self.x)
        self.X, self.V = (a.ravel() for a in np.meshgrid(self.x, self.v, indexing="ij"))
        self.S = STRIKE * np.exp(self.X)
        # fair value minus Black-Scholes at the expected volatility: small and smooth
        self.extra = np.zeros((DAYS + 1, nx, nv))
        for t in range(DAYS):
            plain = black_scholes_at(self.S, t, expected_vol(self.V, t, m))[0].reshape(nx, nv)
            self.extra[t] = bates(self.x, self.v, DAYS - t, m) - plain
        self._one_day()

    def where(self, x, v):
        """Corner index and weights for linear interpolation."""
        p = np.clip((np.arcsinh(x / self.SPREAD) / self.ymax + 1) / 2 * (self.nx - 1), 0, self.nx - 1 - 1e-6)
        q = np.clip(np.sqrt(v) / self.top * (self.nv - 1), 0, self.nv - 1 - 1e-6)
        i, j = p.astype(np.int32), q.astype(np.int32)
        return i * self.nv + j, p - i, q - j

    def read(self, table, at):
        f = table.reshape(-1)
        k, p, q = at
        return (1 - p) * ((1 - q) * f[k] + q * f[k + 1]) + p * ((1 - q) * f[k + self.nv] + q * f[k + self.nv + 1])

    def value(self, t, x, v, at=None):
        s = STRIKE * np.exp(x)
        if t >= DAYS:
            return np.maximum(s - STRIKE, 0)
        return black_scholes_at(s, t, expected_vol(v, t, self.m))[0] + self.read(self.extra[t], at or self.where(x, v))

    def _one_day(self):
        """Transition matrix, and the one-day variance and best one-day hedge."""
        m = self.m
        gh = lambda n: (lambda a, w: (a, w / w.sum()))(*np.polynomial.hermite_e.hermegauss(n))
        (za, wa), (zb, wb), (zc, wc), (zj, wj) = gh(13), gh(7), gh(5), gh(9)
        hit = 1 - np.exp(-m["jumps"] * DT)
        nodes = [(a, b, 0.0, (1 - hit) * p * q) for a, p in zip(za, wa) for b, q in zip(zb, wb)]
        nodes += [(a, b, m["jump_mean"] + m["jump_sd"] * j, hit * p * q * r)
                  for a, p in zip(zc, wc) for b, q in zip(zc, wc) for j, r in zip(zj, wj)]
        n = len(self.X)
        rows = np.arange(n)
        P = np.zeros((n, n))
        root = np.sqrt(self.V * DT)
        moves = []
        for a, b, j, w in nodes:
            x1 = self.X - (self.V / 2 + jump_drift(m)) * DT + root * a + j
            shock = m["link"] * a + np.sqrt(1 - m["link"] ** 2) * b
            v1 = np.maximum(self.V + m["pull"] * (m["level"] - self.V) * DT + m["volvol"] * root * shock, 0)
            k, p, q = at = self.where(x1, v1)
            P[rows, k] += w * (1 - p) * (1 - q)
            P[rows, k + 1] += w * (1 - p) * q
            P[rows, k + self.nv] += w * p * (1 - q)
            P[rows, k + self.nv + 1] += w * p * q
            moves.append((x1, v1, at, w))
        self.P = P.astype(np.float32)
        self.var = sum(w * (STRIKE * np.exp(x1) - self.S) ** 2 for x1, _, _, w in moves)
        self.hedge, self.left = np.empty((DAYS, n)), np.empty((DAYS, n))
        for t in range(DAYS):
            now = self.value(t, self.X, self.V)
            both = square = 0
            for x1, v1, at, w in moves:
                dS, dV = STRIKE * np.exp(x1) - self.S, self.value(t + 1, x1, v1, at) - now
                both, square = both + w * dS * dV, square + w * dV * dV
            self.hedge[t] = both / np.maximum(self.var, 1e-12)
            self.left[t] = square - self.hedge[t] * both  # error that no holding can remove

    def solve(self, kappa, c=COST, nh=301):
        """Exact optimum of E[cost] + kappa / 2 * Var[error], by dynamic programming."""
        h = np.linspace(0, 1, nh, dtype=np.float32)
        cs = (c * self.S)[:, None].astype(np.float32)
        W = cs * h
        edges = np.empty((DAYS, 2, len(self.S)), np.float32)
        mid, step, rows = (h[1:] + h[:-1]) / 2, h[1] - h[0], np.arange(len(self.S))
        for t in range(DAYS - 1, -1, -1):
            G = (kappa / 2 * self.var[:, None] * (h - self.hedge[t][:, None]) ** 2).astype(np.float32) + self.P @ W
            slope = np.diff(G, axis=1) / step
            for side, level in enumerate((-cs, cs)):
                k = (slope < level).sum(1)
                lo, hi = np.clip(k - 1, 0, nh - 2), np.clip(k, 0, nh - 2)
                rise = slope[rows, hi] - slope[rows, lo]
                part = np.where(hi > lo, (level[:, 0] - slope[rows, lo]) / np.where(rise > 0, rise, 1), 0)
                e = mid[lo] + np.clip(part, 0, 1) * (mid[hi] - mid[lo])
                edges[t, side] = np.where(k == 0, 0, np.where(k == nh - 1, 1, e))
            lo, hi = edges[t][:, :, None]
            hi = np.maximum(lo, hi)
            at = lambda e: np.take_along_axis(G, np.clip(np.rint(e / step), 0, nh - 1).astype(int), 1)
            W = np.where(h < lo, at(lo) + cs * np.abs(lo - h), np.where(h > hi, at(hi) + cs * np.abs(h - hi), G))
        return edges

    def best_rule(self, kappa, edges=None):
        edges = self.solve(kappa) if edges is None else edges

        def rule(t, s, v):
            at = self.where(np.log(s / STRIKE), v)
            return self.read(edges[t, 0], at), self.read(edges[t, 1], at)
        return rule


# ------------------------------------------------------------- classic rules

def schedule(every, m=MARKET):
    def rule(t, s, v):
        if t % every:
            return -np.inf, np.inf
        d = black_scholes_at(s, t, expected_vol(v, t, m))[1]
        return d, d
    return rule


def whalley_wilmott(strength, kind="current", grid=None, c=COST, m=MARKET):
    """kind: 'fixed' volatility of 20%, 'current' volatility, or 'minimum' variance."""
    def rule(t, s, v):
        _, d, g = black_scholes_at(s, t, VOL if kind == "fixed" else expected_vol(v, t, m))
        if kind == "minimum":
            d = grid.read(grid.hedge[t], grid.where(np.log(s / STRIKE), v))
        b = np.cbrt(1.5 * c * s * g * g / strength)
        return d - b, d + b
    return rule


# ------------------------------------------------------------------- scoring

def follow(S, V, rule):
    held, out = np.zeros(S.shape[1]), np.empty((DAYS, S.shape[1]))
    for t in range(DAYS):
        low, high = rule(t, S[t], V[t])
        out[t] = held = np.round(np.minimum(np.maximum(held, low), high), 4)
    return out


def result(S, V, rule, premium, c=COST):
    """Trading cost and final hedging error before costs, per path."""
    held = follow(S, V, rule)
    size = np.abs(np.diff(held, axis=0, prepend=0))
    cost = c * (S[:-1] * size).sum(0) + c * S[-1] * held[-1]
    return cost, premium + (held * np.diff(S, axis=0)).sum(0) - np.maximum(S[-1] - STRIKE, 0)
