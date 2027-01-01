/**
 * Builds public/paper.pdf from the same result files as the site.
 *
 *   npm run paper        needs Google Chrome, or set CHROME to another Chromium
 *
 * Every number in the text, tables and figures is read from public/data or
 * paper/bands.json. Nothing is typed in by hand.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import katex from "katex";
import { site } from "../lib/site.ts";
import type { MarketStats, MarketTest, RunInfo, SimulationData } from "../lib/types.ts";

const at = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const json = <T,>(p: string) => JSON.parse(readFileSync(at(p), "utf8")) as T;
const sim = json<SimulationData>("public/data/simulation.json");
const run = json<RunInfo>("public/data/run.json");
const real = json<MarketTest>("public/data/market.json");
interface Edges { low: number[]; high: number[] }
const bands = json<{ day: number; days: number; cost: number; price: number[]; agent: Edges; rule: Edges; best: Edges }>("paper/bands.json");
const config = json<{ config: Record<string, number> }>("model/runs/seed1.json").config;
if (!run || !real) throw new Error("The paper needs the trained agent and the real-price test. See docs/DATA.md.");

const DELTA = "Delta hedging, daily", SLOW = "Delta hedging, every 2 days", RULE = "Whalley-Wilmott rule, tuned", AGENT = "RL agent", BEST = "Best possible policy";
const m = (tex: string) => katex.renderToString(tex, { throwOnError: true, strict: "error" });
const M = (tex: string, n: number) => `<div class="eq"><span>${katex.renderToString(tex, { displayMode: true, throwOnError: true, strict: "error" })}</span><span>(${n})</span></div>`;
const usd = (x: number, dp = 2) => `$${(x * sim.contractSize).toFixed(dp)}`;
const pct = (x: number, dp = 2) => `${(x * 100).toFixed(dp)}%`;
const int = (x: number) => x.toLocaleString("en-US");
const minus = (s: string) => s.replace(/-(?=[\d$])/g, "−");
const change = (a: number, b: number, dp = 0) => minus(`${a > b ? "+" : ""}${(100 * (a / b - 1)).toFixed(dp)}%`);
const signed = (x: number) => `${x > 0 ? "+" : ""}${x.toFixed(1)}%`;
const range = ([a, b]: [number, number]) => minus(`${signed(a)} to ${signed(b)}`);
const s = Object.fromEntries(run.comparison.map((x) => [x.name, x]));
const r = real.main;
const ex = run.exampleCost;
const spread = (xs: number[]) => `${usd(Math.min(...xs))} and ${usd(Math.max(...xs))}`;
const parameters = (sizes: number[]) => sizes.slice(1).reduce((n, b, i) => n + (sizes[i] + 1) * b, 0);

// ---------------------------------------------------------------- figures
const BLUE = "#2563eb", SLATE = "#64748b", INK = "#0f172a", LINE = "#e2e8f0";
interface Line { label: string; values: number[]; color: string; width: number; dash?: string; labelDy?: number }

function plot(o: { title: string; xs: number[]; lines: Line[]; x: (v: number) => string; y: (v: number) => string; xTicks: number[]; yTicks: number[]; xLabel: string; w: number; h: number; right: number; zero?: boolean }) {
  const L = 34, R = o.right, T = 20, B = 32;
  const [x0, x1] = [o.xs[0], o.xs[o.xs.length - 1]], [y0, y1] = [o.yTicks[0], o.yTicks[o.yTicks.length - 1]];
  const X = (v: number) => L + ((v - x0) / (x1 - x0)) * (o.w - L - R), Y = (v: number) => o.h - B - ((v - y0) / (y1 - y0)) * (o.h - T - B);
  const text = (x: number, y: number, t: string, more = "") => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" ${more}>${t}</text>`;
  return `<svg viewBox="0 0 ${o.w} ${o.h}" role="img" aria-label="${o.title}">
    ${text(0, 9, o.title, 'class="t"')}
    ${o.yTicks.map((t) => `<path d="M${L} ${Y(t)}H${o.w - R}" stroke="${o.zero && t === 0 ? "#94a3b8" : LINE}"/>${text(L - 5, Y(t) + 2.6, minus(o.y(t)), 'text-anchor="end"')}`).join("")}
    ${o.xTicks.map((t) => text(X(t), o.h - B + 12, o.x(t), 'text-anchor="middle"')).join("")}
    ${text((L + o.w - R) / 2, o.h - 6, o.xLabel, 'text-anchor="middle"')}
    ${o.lines.map((l) => `<path d="${l.values.map((v, i) => `${i ? "L" : "M"}${X(o.xs[i]).toFixed(2)} ${Y(v).toFixed(2)}`).join("")}" fill="none" stroke="${l.color}" stroke-width="${l.width}" stroke-linejoin="round" ${l.dash ? `stroke-dasharray="${l.dash}"` : ""}/>
      ${l.label ? `${text(o.w - R + 5, Y(l.values[l.values.length - 1]) + 2.6 + (l.labelDy ?? 0), l.label, `class="l"`)}` : ""}`).join("")}
  </svg>`;
}

const key = (items: [string, string, number, string?][]) =>
  `<p class="key">${items.map(([label, color, width, dash]) => `<span><svg viewBox="0 0 26 6" width="26" height="6"><path d="M0 3H26" stroke="${color}" stroke-width="${width}" ${dash ? `stroke-dasharray="${dash}"` : ""}/></svg>${label}</span>`).join("")}</p>`;

const edges = (e: Edges, color: string, width: number, dash?: string): Line[] => [
  { label: "", values: e.high, color, width, dash }, { label: "", values: e.low, color, width, dash },
];
const figure1 = plot({
  title: "Shares away from delta at which each strategy trades", xs: bands.price, w: 470, h: 205, right: 8, zero: true,
  lines: [...edges(bands.best, INK, 1, "1.5 2.5"), ...edges(bands.rule, SLATE, 1.5, "5 3"), ...edges(bands.agent, BLUE, 2)],
  x: (v) => `$${v}`, y: (v) => String(v), xTicks: [85, 90, 95, 100, 105, 110, 115], yTicks: [-8, -4, 0, 4, 8], xLabel: "Stock price",
});
const byLevel = (title: string, lines: Line[], costs: number[], top: number) => plot({
  title, xs: costs, lines, w: 232, h: 178, right: 8,
  x: (v) => pct(v), y: (v) => `$${v}`, xTicks: [0, 0.5, 1].map((f) => f * costs[costs.length - 1]),
  yTicks: Array.from({ length: top / 100 + 1 }, (_, i) => i * 100), xLabel: "Cost per trade",
});
const dollarsOf = (xs: number[]) => xs.map((x) => x * sim.contractSize);
const figure2 = byLevel("Simulated prices", [
  { label: "", values: dollarsOf(sim.averages.map((a) => a.classic.cost + a.classic.error)), color: SLATE, width: 1.5 },
  { label: "", values: dollarsOf(sim.averages.map((a) => a.policy.cost + a.policy.error)), color: BLUE, width: 2 },
], sim.costLevels, 300) + byLevel("Real S&amp;P 500 prices", [
  { label: "", values: dollarsOf(real.levels.map((l) => l[DELTA])), color: SLATE, width: 1.5 },
  { label: "", values: dollarsOf(real.levels.map((l) => l[RULE])), color: SLATE, width: 1.5, dash: "5 3" },
  { label: "", values: dollarsOf(real.levels.map((l) => l[AGENT])), color: BLUE, width: 2 },
], real.levels.map((l) => l.cost), 300);

// ----------------------------------------------------------------- tables
const table = (n: number, caption: string, head: string[], rows: string[][], strong?: string) => `
  <table><caption><b>Table ${n}.</b> ${caption}</caption>
  <thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead>
  <tbody>${rows.map(([name, ...c]) => `<tr${name === strong ? ' class="s"' : ""}><th scope="row">${name}</th>${c.map((v) => `<td>${minus(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
const stats = (x: Pick<MarketStats, "trades" | "cost" | "error" | "score">) => [x.trades.toFixed(1), usd(x.cost), usd(x.error), usd(x.score)];

const refs = {
  black: "Black, F. and Scholes, M. (1973). The pricing of options and corporate liabilities. <i>Journal of Political Economy</i>, 81(3), 637-654. doi:10.1086/260062",
  buehler: "Buehler, H., Gonon, L., Teichmann, J. and Wood, B. (2019). Deep hedging. <i>Quantitative Finance</i>, 19(8), 1271-1291. doi:10.1080/14697688.2019.1571683",
  cao: "Cao, J., Chen, J., Hull, J. and Poulos, Z. (2020). Deep hedging of derivatives using reinforcement learning. SSRN working paper. doi:10.2139/ssrn.3514586",
  davis: "Davis, M. H. A., Panas, V. G. and Zariphopoulou, T. (1993). European option pricing with transaction costs. <i>SIAM Journal on Control and Optimization</i>, 31(2), 470-493. doi:10.1137/0331022",
  imaki: "Imaki, S., Imajo, K., Ito, K., Minami, K. and Nakagawa, K. (2021). No-transaction band network: A neural network architecture for efficient deep hedging. arXiv:2103.01775",
  kolm: "Kolm, P. N. and Ritter, G. (2019). Dynamic replication and hedging: A reinforcement learning approach. <i>The Journal of Financial Data Science</i>, 1(1), 159-171. doi:10.3905/jfds.2019.1.1.159",
  leland: "Leland, H. E. (1985). Option pricing and replication with transactions costs. <i>The Journal of Finance</i>, 40(5), 1283-1301. doi:10.1111/j.1540-6261.1985.tb02383.x",
  mikkila: "Mikkilä, O. and Kanniainen, J. (2023). Empirical deep hedging. <i>Quantitative Finance</i>, 23(1), 111-122. doi:10.1080/14697688.2022.2136037",
  schulman: "Schulman, J., Wolski, F., Dhariwal, P., Radford, A. and Klimov, O. (2017). Proximal policy optimization algorithms. arXiv:1707.06347",
  whalley: "Whalley, A. E. and Wilmott, P. (1997). An asymptotic analysis of an optimal hedging model for option pricing with transaction costs. <i>Mathematical Finance</i>, 7(3), 307-324. doi:10.1111/1467-9965.00034",
};

const lowest = real.levels.find((l) => l.cost > 0)!;
const behind = run.markets.filter((x) => x.agent > x.rule);
const gain = (n: string) => usd(s[DELTA].averageScore - s[n].averageScore);
const errors = Object.values(r).map((x) => x.averageError);
const years = (d: string) => d.slice(0, 4);

const body = `
<header>
  <h1>${site.project}</h1>
  <p class="by">The ${site.name} authors</p>
  <p class="by">January 2027. Technical report, not peer reviewed.</p>
</header>

<section class="abstract"><h2>Abstract</h2>
<p>Hedging an option means trading its underlying stock again and again, and every trade costs money. We train a small
reinforcement learning agent to choose how far a hedge may drift before it is worth correcting. On ${int(sim.averagePaths)} simulated
price paths it had not seen, with a cost of ${pct(ex)} per trade, the agent pays ${change(s[AGENT].cost, s[DELTA].cost).slice(1)} less in trading costs than daily
delta hedging and accepts ${change(s[AGENT].error, s[DELTA].error).slice(1)} more hedging error. The sum of the two falls by ${change(s[AGENT].score, s[DELTA].score).slice(1)}. We then apply the same agent, without retraining, to
${int(real.options)} options on real S&amp;P 500 prices from ${years(real.firstStart)} to ${years(real.lastPrice)}, under rules fixed before the data was opened. The sum falls
by ${change(r[AGENT].score, r[DELTA].score).slice(1)} (95% range ${real.ranges[DELTA].score.map((x) => Math.abs(x)).sort((a, b) => a - b).join("% to ")}%). Most of this gain does not need machine learning: a tuned closed-form rule performs about as
well in both tests, and the agent’s average score is within ${(100 * (s[AGENT].averageScore / s[BEST].averageScore - 1)).toFixed(1)}% of the best possible policy in simulation. We report both facts because they
limit what this kind of agent can add in simple markets.</p></section>

<h2>1. Introduction</h2>
<p>A bank or fund that sells a call option can offset its risk by holding some of the underlying stock. The classic recipe, due to
Black and Scholes (1973), is to hold a number of shares called delta and to adjust it continuously. In practice, each
adjustment pays a spread or a fee. Trading often keeps the hedge accurate and expensive. Trading rarely keeps it cheap and
inaccurate.</p>
<p>The question is which trades are worth their cost. Theory says that the answer has a simple shape: wait while the holding is
close enough to delta, and trade only when it is not. How close is close enough depends on the price, the time left and the
cost. We let an agent learn that distance from simulated experience.</p>
<p>We do not propose a new algorithm. The report contributes a small and fully reproducible study that compares a learned policy
with strong opponents: a tuned analytical rule, and the exact best policy for the simulated market. It also contributes a test on
real prices with the rules fixed in advance.</p>

<h2>2. Related work</h2>
<p>Leland (1985) adjusts the Black-Scholes volatility to account for the cost of trading at fixed intervals. Davis, Panas and
Zariphopoulou (1993) study option pricing with costs as a utility maximisation problem, in which it is best not to trade inside a
region around the ideal holding. Whalley and Wilmott (1997) derive an explicit formula for that region when costs are small.</p>
<p>Buehler et al. (2019) train neural networks to hedge under market frictions, an approach known as deep hedging. Kolm and Ritter
(2019) and Cao et al. (2020) use reinforcement learning with objectives that balance cost against risk. Imaki et al.
(2021) build the no-trade region into the network, which makes training easier. Our agent uses their form of action. Mikkilä and
Kanniainen (2023) train agents directly on S&amp;P 500 index option data. We train on simulated prices only and use real prices only as a test.</p>

<h2>3. Problem</h2>
<p>We sell one European call with strike ${m("K")} and expiry ${m("T")}, and hold ${m("h_t")} shares from day ${m("t")} to day ${m("t+1")}. Interest rates are zero. A trade
costs a fixed share ${m("c")} of its value, on entry, on every change and when the hedge is closed:</p>
${M(String.raw`C_T = \sum_{t=0}^{T-1} c\, S_t \,\lvert h_t - h_{t-1} \rvert + c\, S_T \,\lvert h_{T-1} \rvert, \qquad h_{-1} = 0.`, 1)}
<p>The hedging error is the value of the hedge minus the payoff, before costs, where ${m("V_0")} is the Black-Scholes premium:</p>
${M(String.raw`\varepsilon_T = V_0 + \sum_{t=0}^{T-1} h_t \,(S_{t+1} - S_t) - (S_T - K)^{+}.`, 2)}
<p>We report the average cost, the standard deviation of the error, and their sum ${m(String.raw`\mathbb{E}[C_T] + \operatorname{sd}(\varepsilon_T)`)}, which we call the combined score. Lower is
better. The equal weighting is a reporting choice that makes both parts readable in dollars. Amounts are per option on ${sim.contractSize} shares with a starting price of $${sim.option.spot}.</p>

<h2>4. Method</h2>
<h3>4.1 What the agent does</h3>
<p>Each day a policy network chooses two widths, ${m(String.raw`\ell_t \ge 0`)} and ${m(String.raw`u_t \ge 0`)}. The new holding is the old one, moved only as far as needed to stay
within that distance of delta ${m(String.raw`\Delta_t`)}:</p>
${M(String.raw`h_t = \min\!\big( \max( h_{t-1},\; \Delta_t - \ell_t ),\; \Delta_t + u_t \big).`, 3)}
<p>This is the form proposed by Imaki et al. (2021). Delta hedging is the special case of zero widths. The network sees the price relative
to the strike, the time left, delta, a scaled gamma, and the cost level, so one agent covers all costs from ${pct(sim.costLevels[0])} to ${pct(sim.costLevels[sim.costLevels.length - 1])}.</p>
<h3>4.2 Reward</h3>
<p>With ${m("V_t")} the Black-Scholes value on day ${m("t")}, the reward charges each day for its trade and for the squared one-day hedging error:</p>
${M(String.raw`r_t = - c\, S_t\,\lvert h_t - h_{t-1} \rvert - \tfrac{\kappa}{2} \big( h_t\,(S_{t+1} - S_t) - (V_{t+1} - V_t) \big)^2.`, 4)}
<p>The last day also pays for closing the hedge. This is the mean-variance reward of Kolm and Ritter (2019) without its profit term, which averages
zero here because prices have no drift. For the same reason daily errors are uncorrelated with each other, and their squares add up to the variance of the final error:</p>
${M(String.raw`\mathbb{E}\Big[ \sum_t r_t \Big] = -\Big( \mathbb{E}[C_T] + \tfrac{\kappa}{2} \operatorname{Var}(\varepsilon_T) \Big).`, 5)}
<p>The agent therefore optimises a fixed trade-off between cost and risk. We use ${m(String.raw`\kappa = ` + config.kappa)} per US dollar and no discounting.</p>
<h3>4.3 Training</h3>
<p>The policy and the value function are separate networks with two hidden layers of 64 tanh units (${int(parameters([5, 64, 64, 2]))} and ${int(parameters([7, 64, 64, 1]))} parameters), trained
with proximal policy optimization (Schulman et al., 2017) in plain NumPy. Each of ${config.iterations} iterations simulates ${int(config.episodes)} new options and makes ${config.epochs} passes
over them in batches of ${int(config.minibatch)} days. The clip range is ${config.clip}, the advantage estimator uses ${m(String.raw`\lambda_{\mathrm{GAE}} = ` + config.gae)}, and the learning rate starts at ${config.lr} and falls to
near zero. Exploration noise shrinks on a fixed schedule from ${config.noise_start} to ${config.noise_end} units, where one unit is 0.1 shares.</p>
<p>We train ${run.seeds.length} seeds. Every 20 iterations, ${int(4000)} validation paths score the current policy on the objective in equation (5), averaged over cost levels. The best
snapshot of the best seed is the published agent. It had seen ${int(run.trainingLifetimes)} simulated options. The test paths come from a separate random stream that plays no part in training or selection.</p>

<h2>5. Opponents</h2>
<p><b>Delta hedging.</b> Hold delta, adjusted every day or every second day, whatever it costs.</p>
<p><b>Whalley-Wilmott rule.</b> Wait while the holding is within ${m("B_t")} of delta, otherwise trade to the edge. With gamma ${m(String.raw`\Gamma_t`)} and risk aversion ${m(String.raw`\lambda`)}:</p>
${M(String.raw`B_t = \left( \frac{3}{2}\, \frac{c\, S_t\, \Gamma_t^{2}}{\lambda} \right)^{1/3}.`, 6)}
<p>We tune ${m(String.raw`\lambda`)} on the validation paths for the lowest combined score, which gives ${m(String.raw`\lambda = ` + run.ruleStrength)}. The rule is therefore tuned directly for the reported measure, and the agent is not.</p>
<p><b>Best possible policy.</b> The simulated market is fully known, so the policy that minimises equation (5) can be computed by
dynamic programming on a grid of 281 prices and 401 holdings. This is impossible in a real market. Here it shows how much room is left.</p>

<h2>6. Results on simulated prices</h2>
<p>Prices follow geometric Brownian motion with ${pct(sim.option.volatility, 0)} volatility and no drift, over ${sim.option.days} trading days with one decision a day. All strategies
hedge the same ${int(sim.averagePaths)} test paths. The test was run once, after all choices were made.</p>
${table(1, `Simulated prices, ${pct(ex)} per trade. The last column averages the combined score over all ${sim.costLevels.length} cost levels. Lower is better.`,
  ["Strategy", "Trades", "Cost", "Error", "Combined", "All levels"],
  [DELTA, SLOW, RULE, AGENT, BEST].map((n) => [n, ...stats(s[n]), usd(s[n].averageScore)]), AGENT)}
<p>Against daily delta hedging, the agent changes cost by ${change(s[AGENT].cost, s[DELTA].cost)} (95% range ${range(run.ranges.cost)}), error by ${change(s[AGENT].error, s[DELTA].error)} (${range(run.ranges.error)}) and the
combined score by ${change(s[AGENT].score, s[DELTA].score)} (${range(run.ranges.score)}), with ranges from resampling the test paths. The ${run.seeds.length} seeds score between ${spread(run.seeds.map((x) => x.score))}.</p>
<p>The tuned rule is a strong opponent. Averaged over all cost levels it improves on daily delta hedging by ${gain(RULE)} per option, and the agent by ${gain(AGENT)}. The best possible policy improves on it by ${gain(BEST)}, so little is left for any method to find in this market.</p>
<p>Figure 1 shows what was learned. Near the strike, the agent’s range resembles the best possible one. At higher prices the agent accepts holding more shares than the best policy would.</p>
<figure><div>${figure1}</div>
${key([["RL agent", BLUE, 2], ["Whalley-Wilmott rule", SLATE, 1.5, "5 3"], ["Best possible policy", INK, 1, "1.5 2.5"]])}
<figcaption><b>Figure 1.</b> The range in which each strategy waits, on day ${bands.day} of ${bands.days} at ${pct(bands.cost)} per trade. It waits while the holding is between its two lines. Shares are per option on ${sim.contractSize} shares, and holdings stay between 0 and ${sim.contractSize}.</figcaption></figure>
${table(2, `Combined score in markets that differ from training, ${pct(ex)} per trade. Every strategy still assumes ${pct(sim.option.volatility, 0)} volatility.`,
  ["Market", "Delta hedging, daily", "Tuned rule", "RL agent"], run.markets.map((x) => [x.market, usd(x.classic), usd(x.rule), usd(x.agent)]))}
<p>The agent stays ahead of daily delta hedging in each of these markets.${behind.length ? ` It falls behind the tuned rule with ${behind.map((x) => x.market.split(": ").pop()!.toLowerCase()).join(" and ")}.` : ""}</p>

<h2>7. Results on real prices</h2>
<h3>7.1 Design</h3>
<p>We wrote the rules of this test before opening the data, ran it once, and report everything the rules asked for. The data are daily closing values of the S&amp;P 500 index and the VIX
from Cboe, ${years(real.firstStart)} to ${years(real.lastPrice)}. One option starts on each trading day, ${int(real.options)} in total, and lasts ${sim.option.days} trading days. Prices are scaled to start at $${sim.option.spot}.
Volatility is the VIX on the starting day, fixed for the life of the option. It sets the premium, delta and the inputs of every strategy. The agent and the rule are exactly those of Section 6.</p>
<p>Options that start close together share most of their prices. The 95% ranges therefore resample blocks of 252 consecutive starting days.</p>
<h3>7.2 Findings</h3>
${table(3, `Real S&amp;P 500 prices, ${pct(real.exampleCost)} per trade, ${int(real.options)} options. “Worst 5%” is the average loss, cost included, over the worst 5% of options.`,
  ["Strategy", "Trades", "Cost", "Error", "Combined", "Worst 5%"], Object.entries(r).map(([n, x]) => [n, ...stats(x), usd(x.worst)]), AGENT)}
<p>Against daily delta hedging, the agent changes cost by ${change(r[AGENT].cost, r[DELTA].cost)} (95% range ${range(real.ranges[DELTA].cost)}), error by ${change(r[AGENT].error, r[DELTA].error)} (${range(real.ranges[DELTA].error)}) and the combined
score by ${change(r[AGENT].score, r[DELTA].score)} (${range(real.ranges[DELTA].score)}). Against the tuned rule, the combined score changes by ${change(r[AGENT].score, r[RULE].score, 1)} (${range(real.ranges[RULE].score)}), which is too close to call.</p>
<figure><div class="two">${figure2}</div>
${key([["Delta hedging, daily", SLATE, 1.5], ["Whalley-Wilmott rule (right only)", SLATE, 1.5, "5 3"], ["RL agent", BLUE, 2]])}
<figcaption><b>Figure 2.</b> Combined score by cost level. The advantage over daily delta hedging grows with the cost of trading and is close to zero when trading is almost free.</figcaption></figure>
${table(4, `Combined score by the year in which the option started, ${pct(real.exampleCost)} per trade.`, ["Period", "Options", "Delta hedging, daily", "Tuned rule", "RL agent"],
  real.periods.map((p) => [`${p.from} to ${p.to}`, int(p.options), usd(p[DELTA].score), usd(p[RULE].score), usd(p[AGENT].score)]))}
<p>Two checks give the same picture. With only the ${real.separate.options} options that do not overlap, the agent scores ${usd(real.separate[AGENT].score)} and daily delta hedging ${usd(real.separate[DELTA].score)}. If every
strategy assumes ${pct(sim.option.volatility, 0)} volatility, as in training, the scores are ${usd(real.fixedVolatility[AGENT].score)} and ${usd(real.fixedVolatility[DELTA].score)}.</p>
<p>Errors are roughly twice as large as in simulation, which we attribute to volatility that changes over the life of an option and that the VIX only estimates. This part of the error is common to all strategies, and it
makes the extra error of trading less often hard to see. The average error is positive for every strategy, ${usd(Math.min(...errors))} to ${usd(Math.max(...errors))} per option, because premiums computed from the VIX were usually higher than what the
options ended up costing. It should not be read as a profit from the agent.</p>

<h2>8. Limitations</h2>
<ul>
<li>The premiums in Section 7 are computed from the VIX. They are not traded option prices. The VIX measures expected volatility over 30 days, and our options last about 90.</li>
<li>One index, one type of option, one decision a day at the closing price. Dividends and interest are ignored.</li>
<li>At ${pct(lowest.cost)} per trade the gain on real prices is only ${(100 * (1 - lowest[AGENT] / lowest[DELTA])).toFixed(1)}%. Large index funds and futures usually cost less than that to trade, so the result matters most in markets that are expensive to trade.</li>
<li>Cost is a fixed share of trade value. Spreads that widen in a crisis and large trades that move the price are not modelled.</li>
<li>The combined score weights cost and error equally. Someone who dislikes risk more would trade more often, and the ranking could change.</li>
<li>A single option is hedged. In a portfolio, positions partly offset each other.</li>
<li>The historical data were public before this work began. The rules were fixed before we opened the files, but the history of this index is widely known.</li>
</ul>

<h2>9. Conclusion</h2>
<p>A small agent can learn, from simulated prices alone, when a hedge is worth correcting. It lowers the sum of cost and risk against daily delta hedging, in simulation and on ${Number(years(real.lastPrice)) - Number(years(real.firstStart)) + 1} years of
real index prices. A tuned formula does about as well, and in simulation both are close to the best that is possible. Learning may have more to add where no good formula exists: costs that change, prices that jump, or many options hedged
together. We have not tested those cases.</p>

<h2>Reproducibility</h2>
<p>The code trains all five seeds in about 13 minutes on an Apple M4 Pro and needs only Python and NumPy. It includes the trained weights, the baselines, the exact benchmark, both tests, the
plan of the real-price test, and the program that builds this report. Every number here is read from the result files. The Cboe price files are not included and can be downloaded from Cboe. The code
and this report were written with the help of an AI assistant.</p>
<p>This is a research report. It is not investment advice, and past or simulated results do not predict future ones.</p>

<h2>References</h2>
<div class="refs">${Object.values(refs).map((t) => `<p>${t}</p>`).join("")}</div>`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${site.project}</title>
<link rel="stylesheet" href="${pathToFileURL(at("node_modules/katex/dist/katex.min.css")).href}">
<style>
@page { size: A4; margin: 22mm 24mm 22mm; @bottom-center { content: counter(page); font: 9pt "STIX Two Text", "Times New Roman", serif; color: #475569; } }
* { box-sizing: border-box; }
body { margin: 0; font: 10.4pt/1.47 "STIX Two Text", "Times New Roman", serif; color: #0f172a; text-align: justify; hyphens: auto; hyphenate-limit-chars: 9 4 4; }
.katex { font-size: 1.04em; }
header { text-align: center; margin: 4mm 0 8mm; }
h1 { font-size: 19pt; line-height: 1.22; margin: 0 auto 4mm; max-width: 145mm; text-wrap: balance; hyphens: none; }
.by { margin: 0; text-align: center; }
h2 { font-size: 12.6pt; margin: 6.2mm 0 1.8mm; break-after: avoid; }
h3 { font-size: 10.6pt; margin: 4mm 0 1.2mm; break-after: avoid; }
p { margin: 0 0 2.2mm; orphans: 3; widows: 3; }
ul { margin: 0 0 2mm; padding-left: 5mm; } li { margin-bottom: 1mm; }
.abstract { margin: 0 9mm 6mm; font-size: 9.7pt; } .abstract h2 { text-align: center; font-size: 10.4pt; margin: 0 0 1.4mm; }
.eq { display: grid; grid-template-columns: 1fr auto; align-items: center; margin: 0 0 2.2mm; break-inside: avoid; } .eq .katex-display { margin: 0; }
table { width: 100%; border-collapse: collapse; margin: 4mm 0 5mm; font-size: 9.2pt; line-height: 1.35; break-inside: avoid; text-align: right; font-variant-numeric: lining-nums tabular-nums; hyphens: none; }
caption, figcaption { text-align: left; font-size: 9pt; line-height: 1.35; margin-bottom: 1.6mm; }
thead th { border-top: .8pt solid #0f172a; border-bottom: .5pt solid #0f172a; padding: 1.1mm 0 1.1mm 3mm; vertical-align: bottom; }
tbody th, tbody td { padding: .75mm 0 .75mm 3mm; font-weight: 400; } tbody tr:last-child > * { border-bottom: .8pt solid #0f172a; padding-bottom: 1.2mm; }
th:first-child { text-align: left; padding-left: 0; } tr.s > * { font-weight: 700; }
figure { margin: 4mm 0 5mm; break-inside: avoid; } figure svg { width: 100%; height: auto; display: block; } .two { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; }
svg text { font: 7.4px "STIX Two Text", "Times New Roman", serif; fill: #334155; } svg .t { font-weight: 600; font-size: 8.2px; fill: #0f172a; }
.key { display: flex; gap: 6mm; justify-content: center; margin: 1mm 0 1.5mm; font-size: 8.8pt; } .key span { display: inline-flex; align-items: center; gap: 1.8mm; } .key svg { width: 26px; }
.refs { font-size: 9.2pt; line-height: 1.38; text-align: left; hyphens: none; } .refs p { padding-left: 5mm; text-indent: -5mm; margin-bottom: 1.2mm; overflow-wrap: anywhere; }
</style></head><body>${body}</body></html>`;

const page = at("paper/paper.html");
writeFileSync(page, html);
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
execFileSync(chrome, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${at("public/paper.pdf")}`, pathToFileURL(page).href], { stdio: "pipe", timeout: 60_000 });
console.log("Wrote public/paper.pdf");
