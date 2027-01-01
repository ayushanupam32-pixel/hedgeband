"""
The agent: what it sees, what it does, and the two small networks behind it.

Each day the policy network picks how far the holding may drift below and above
delta. Inside that range the agent waits. Outside it, the agent trades back to
the nearest edge. The form follows Imaki et al. (2021), No-Transaction Band
Network. How wide the range should be is left entirely to training.
"""
import numpy as np

from hedging import COSTS, DAYS, STRIKE, VOL, YEAR, black_scholes

WIDTH_UNIT = 0.1  # one unit of network output = 0.10 shares of drift
HIDDEN = 64


class Net:
    """Two hidden tanh layers with hand-written gradients (tested in check.py)."""

    def __init__(self, sizes, rng, last_scale=1.0):
        self.p = []
        for i, (a, b) in enumerate(zip(sizes[:-1], sizes[1:])):
            q = np.linalg.qr(rng.standard_normal((max(a, b), max(a, b))))[0][:a, :b]
            self.p += [(q * (last_scale if i == len(sizes) - 2 else 1.0)).astype(np.float32), np.zeros(b, np.float32)]
        self.m = [np.zeros_like(p) for p in self.p]
        self.v = [np.zeros_like(p) for p in self.p]
        self.step = 0

    def forward(self, x, keep=False):
        acts = [x]
        for i in range(0, len(self.p), 2):
            x = x @ self.p[i] + self.p[i + 1]
            if i < len(self.p) - 2:
                x = np.tanh(x)
            acts.append(x)
        return (x, acts) if keep else x

    def backward(self, acts, g):
        """Gradients of the loss, given its gradient with respect to the output."""
        grads = [None] * len(self.p)
        for i in range(len(self.p) - 2, -1, -2):
            below = acts[i // 2]
            grads[i], grads[i + 1] = below.T @ g, g.sum(0)
            if i:
                g = (g @ self.p[i].T) * (1 - below * below)
        return grads

    def adam(self, grads, lr, max_norm=0.5):
        norm = np.sqrt(sum(float((g * g).sum()) for g in grads))
        scale = min(1.0, max_norm / (norm + 1e-8))
        self.step += 1
        fix = np.sqrt(1 - 0.999**self.step) / (1 - 0.9**self.step)
        for p, m, v, g in zip(self.p, self.m, self.v, grads):
            g = g * scale
            m += 0.1 * (g - m)
            v += 0.001 * (g * g - v)
            p -= lr * fix * m / (np.sqrt(v) + 1e-8)


def features(day, s, c, vol=VOL):
    """What the policy sees: price against strike, time left, delta, gamma, cost."""
    _, d, g = black_scholes(s, day, vol)
    left = (DAYS - day) / YEAR
    money = np.clip(np.log(s / STRIKE) / (vol * np.sqrt(left)), -4, 4) / 2
    swing = np.minimum(s * g * vol / np.sqrt(YEAR) * 10, 4)  # typical daily change in delta
    time = np.full_like(s, np.sqrt((DAYS - day) / DAYS))
    cost = np.sqrt(np.broadcast_to(c, s.shape) / COSTS[-1])
    return np.stack([money * 1.0, time * 2 - 1, d * 2 - 1, swing - 1, cost * 2 - 1], 1).astype(np.float32), d


def act(raw, delta, held):
    """Turn network output into the new holding."""
    width = np.maximum(raw, 0) * WIDTH_UNIT
    return np.minimum(np.maximum(held, delta - width[:, 0]), delta + width[:, 1])


def policy_net(rng):
    net = Net([5, HIDDEN, HIDDEN, 2], rng, last_scale=0.01)
    net.p[-1][:] = 0.5  # start with a modest range of 0.05 shares either side
    return net


def critic_net(rng):
    return Net([7, HIDDEN, HIDDEN, 1], rng)


def agent_band(net, vol=VOL):
    def band(day, s, c):
        x, d = features(day, s, c, vol)
        width = np.maximum(net.forward(x), 0).astype(np.float64) * WIDTH_UNIT
        return d - width[:, 0], d + width[:, 1]
    return band


def save(path, net, **meta):
    np.savez(path, *net.p, **{k: np.asarray(v) for k, v in meta.items()})


def load(path):
    f = np.load(path)
    net = policy_net(np.random.default_rng(0))
    net.p = [f[f"arr_{i}"] for i in range(len(net.p))]
    return net, {k: f[k] for k in f.files if not k.startswith("arr_")}
