import { CaretDown } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import { HarderChart } from "@/components/charts/HarderChart";
import { ResultChart } from "@/components/charts/ResultChart";
import { TradesByCost } from "@/components/charts/TradesByCost";
import { LinkButton, Pending, Tex, withBase, Wordmark } from "@/components/ui/bits";
import { OpenLink } from "@/components/ui/OpenLink";
import { CountUp } from "@/components/ui/CountUp";
import { Reveal } from "@/components/ui/Reveal";
import { exampleLevel, harder, market, run, simulation } from "@/lib/data";
import { dollars, percent } from "@/lib/format";
import { charts, conditions, figures, real } from "@/lib/results";
import { site } from "@/lib/site";
import type { Against } from "@/lib/types";
import { ExampleChart } from "./Story";

const { option, policy, costLevels, averages, averagePaths, contractSize } = simulation;
const exampleCost = percent(costLevels[exampleLevel]);
const standIn = simulation.source === "stand-in";
const waiting = figures.some((f) => !f.result) || charts.some((c) => !c.series);

export function Proof() {
  const Heading = lead ? "h3" : "h2";
  return (
    <section id="results" className="section-y border-t border-line">
      <div className="wrap">
        {lead && <Headline {...lead} />}
        <Heading className={lead ? "headline mt-20 text-[clamp(1.75rem,3.2vw,2.75rem)] md:mt-28" : "headline"}>Measured against the classic method.</Heading>
        <p className="lede mt-6">
          Both strategies see the same prices and pay the same costs, and we report cost and risk together.
          {waiting
            ? " Results from the trained agent are not published yet, so those spaces stay empty."
            : ` ${lead ? "Our first agent" : "The agent"} hedged ${averagePaths.toLocaleString("en-US")} simulated price paths it had never seen${real ? ", then real ones" : ""}.`}
        </p>
        <div className="mt-12"><ExampleChart /></div>
        <Reveal className="panel mt-6">
          <p className="border-b border-line px-5 py-4 text-[0.9375rem] font-medium text-ink md:px-8">
            {!standIn && "Out-of-sample simulation: "}RL agent against daily delta hedging, at {exampleCost} per trade
          </p>
          <dl className="grid gap-3 border-b border-line p-5 sm:grid-cols-2 md:gap-4 md:p-8 lg:grid-cols-4">
            {figures.map((f) => (
              <div key={f.label} className="tile">
                <dt className="font-medium text-ink">{f.label}</dt>
                <dd>
                  <span className="mt-3 flex min-h-12 items-center">
                    {f.result ? (
                      <span className="num text-4xl font-semibold text-ink md:text-5xl"><CountUp {...f.result} /></span>
                    ) : (
                      <Pending large />
                    )}
                  </span>
                  <span className="figure-note mt-2 block max-w-[30ch]">{f.help}</span>
                </dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-x-10 gap-y-12 p-5 md:grid-cols-2 md:p-8 lg:grid-cols-3 [&>:last-child]:md:col-span-2 [&>:last-child]:lg:col-span-1">
            {charts.map((c) => <ResultChart key={c.title} {...c} />)}
          </div>
          <div className="border-t border-line p-5 md:p-8">
            <h3 className="text-[0.9375rem] font-semibold leading-6 text-ink">Test conditions</h3>
            <dl className="mt-4 grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
              {conditions.map((c) => (
                <div key={c.label}>
                  <dt className="text-[0.875rem] leading-5 text-muted">{c.label}</dt>
                  <dd className="mt-0.5 text-balance text-[0.9375rem] leading-6 text-ink">{c.value ?? <Pending />}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Reveal>
        {real && <RealPrices {...real} />}
      </div>
    </section>
  );
}

const signed = (x: number) => `${x > 0 ? "+" : ""}${x}%`;

/** The same agent, unchanged, on S&P 500 history. */
function RealPrices({ options, first, last, score, cost, error, low, rule, chart }: NonNullable<typeof real>) {
  const chance = error.range[0] < 0 && error.range[1] > 0;
  return (
    <div className="mt-20 md:mt-28">
      <h3 className="headline text-[clamp(1.75rem,3.2vw,2.75rem)]">Then we tried it on real prices.</h3>
      <p className="lede mt-5">
        Same agent, no retraining. It hedged {options.toLocaleString("en-US")} options on the S&amp;P 500, one starting on
        each trading day from {first} to {last}.
      </p>
      <Reveal className="panel mt-10">
        <p className="border-b border-line px-5 py-4 text-[0.9375rem] font-medium text-ink md:px-8">
          Historical backtest: RL agent against daily delta hedging, at {exampleCost} per trade
        </p>
        <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="border-b border-line p-5 md:p-8 lg:border-b-0 lg:border-r">
            <p className="font-medium text-ink">Cost and error combined</p>
            <p className="num mt-3 text-5xl font-semibold text-ink md:text-6xl"><CountUp {...score.result} /></p>
            <p className="figure-note mt-3 max-w-[36ch]">
              {score.from} per option at {exampleCost} per trade, against daily delta hedging. The 95% range
              is {score.range[0]}% to {score.range[1]}%.
            </p>
            <dl className="mt-8 grid gap-6 sm:grid-cols-2">
              <div>
                <dt className="text-[0.9375rem] font-medium text-ink">Trading cost</dt>
                <dd>
                  <span className="num mt-1 block text-2xl font-semibold text-ink"><CountUp {...cost.result} /></span>
                  <span className="figure-note mt-1 block">{cost.from}.</span>
                </dd>
              </div>
              <div>
                <dt className="text-[0.9375rem] font-medium text-ink">Hedging error</dt>
                <dd>
                  <span className="num mt-1 block text-2xl font-semibold text-ink"><CountUp {...error.result} /></span>
                  <span className="figure-note mt-1 block">
                    {error.from}. The range is {signed(error.range[0])} to {signed(error.range[1])}{chance && ", so this may be chance"}.
                  </span>
                </dd>
              </div>
            </dl>
          </div>
          <div className="min-w-0 p-5 md:p-8"><ResultChart {...chart} /></div>
        </div>
        <dl className="grid gap-3 border-t border-line p-5 md:grid-cols-3 md:gap-4 md:p-8">
          <div className="tile">
            <dt className="text-[0.9375rem] font-semibold text-ink">Cheap trading leaves little to save</dt>
            <dd className="figure-note mt-1">
              At {percent(low.cost)} per trade the gain is only {low.gain}%. Large index funds and futures usually cost less than
              that to trade.
            </dd>
          </div>
          <div className="tile">
            <dt className="text-[0.9375rem] font-semibold text-ink">A simple rule does {rule.tie ? "as well" : "nearly as well"}</dt>
            <dd className="figure-note mt-1">
              A tuned no-trade rule scores {rule.score}, the agent {rule.agent}.{rule.tie && " The gap is too small to call."}
            </dd>
          </div>
          <div className="tile">
            <dt className="text-[0.9375rem] font-semibold text-ink">The option prices are estimates</dt>
            <dd className="figure-note mt-1">
              Share prices are real. Option prices are calculated from the VIX, an index of expected volatility.
            </dd>
          </div>
        </dl>
      </Reveal>
    </div>
  );
}

/** A tie such as 15.25 rounds toward zero, so a gain is never rounded up. */
const change = (x: number, dp = 1) => `${x > 0 ? "+" : ""}${(x - Math.sign(x) * 1e-9).toFixed(dp)}%`;
const between = ({ range: [a, b] }: Against) => `${change(a)} to ${change(b)}`;
const calm = harder?.markets.find((m) => m.name.startsWith("Steady"));
const history = harder?.markets.find((m) => m.name.startsWith("Real"));

const includesZero = ({ range: [a, b] }: Against) => a < 0 && b > 0;

/** The result the page leads with, and what has to be read with it. Shown only when every part of it still holds in the data. */
const lead =
  harder && calm && history && market && includesZero(harder.markets[0].informed) && includesZero(history.textbook) && harder.markets[0].textbook.range[1] < 0
    ? { paths: harder.paths, cost: harder.cost, main: harder.markets[0], calm: calm.textbook, past: history.textbook, test: market }
    : null;

function Headline({ paths, cost, main, calm, past, test }: NonNullable<typeof lead>) {
  const limits = [
    {
      label: "Against the informed rule",
      value: "A tie",
      note: `The agent’s error is ${Math.abs(main.informed.average).toFixed(1)}% ${main.informed.average > 0 ? "higher" : "lower"}, with a 95% range of ${between(main.informed)}. This formula is told how the market works.`,
    },
    {
      label: "In a calm market",
      value: `${Math.floor(calm.average)}% more error`,
      note: "Against the textbook rule, when volatility is steady and prices never jump. The agent only knows the market it learned.",
    },
    {
      label: "On historical prices",
      value: "No clear winner",
      note: `${change(past.average)} against the textbook rule, with a 95% range of ${between(past)}, on ${test.options.toLocaleString("en-US")} S&P 500 options from ${test.firstStart.slice(0, 4)} to ${test.lastPrice.slice(0, 4)}.`,
    },
    {
      label: "A correction",
      value: "Fixed and retested",
      note: "We once gave the Whalley-Wilmott rule a small first-day handicap in our first agent’s tests. The result above never had it.",
    },
  ];
  return (
    <>
      <h2 className="headline max-w-[26ch]">{Math.round(-main.textbook.average)}% less hedging error at the same cost, in simulation.</h2>
      <p className="lede mt-6">
        That is our second agent against the textbook Whalley-Wilmott rule, on {paths.toLocaleString("en-US")} unseen simulated paths
        where volatility changes and prices jump. A formula that is told how this market works does just as well.
      </p>
      <div className="panel mt-12 p-5 md:p-8">
        <h3 className="text-[0.9375rem] font-medium text-ink">Read it with its limits</h3>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 md:gap-4 xl:grid-cols-4">
          {limits.map((l) => (
            <div key={l.label} className="tile">
              <dt className="text-[0.9375rem] text-body">{l.label}</dt>
              <dd>
                <span className="mt-1.5 block text-[1.375rem] font-semibold leading-8 tracking-[-0.015em] text-ink">{l.value}</span>
                <span className="figure-note mt-2 block max-w-[38ch]">{l.note}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="figure-note mt-5 max-w-[85ch]">
        Out-of-sample simulation at {percent(cost)} per trade. It says nothing about trading profit, and nobody has traded with this agent.{" "}
        <a href="#harder-market" className="font-medium text-ink underline decoration-muted/50 underline-offset-4 hover:decoration-current">See the full comparison</a>.
      </p>
    </>
  );
}

/** A second agent, for a market with changing volatility and jumps. */
export function Harder() {
  if (!harder || !calm || !history) return null;
  const { textbook, informed } = harder.markets[0];
  const tie = informed.range[0] < 0 && informed.range[1] > 0;
  const undecided = history.textbook.range[0] < 0 && history.textbook.range[1] > 0;
  return (
    <section id="harder-market" className="section-y border-t border-line">
      <div className="wrap">
        <h2 className="headline">A rougher market leaves more to learn.</h2>
        <p className="lede mt-6">
          We trained a second agent for a market where prices sometimes jump and calm spells turn rough. The best hedge there
          is not delta. The agent worked that out for itself.
        </p>
        <Reveal className="panel mt-12">
          <div className="p-5 md:p-8">
            <HarderChart
              title="Trading cost against hedging error"
              unit={`US dollars per option at ${percent(harder.cost)} per trade, ${harder.paths.toLocaleString("en-US")} unseen simulated paths. Lower is better. The axes do not start at zero.`}
              agent={harder.agent}
              textbook={harder.textbook}
              informed={harder.informed}
              best={harder.best}
              delta={harder.delta}
            />
          </div>
          <div className="grid gap-3 border-t border-line p-5 md:grid-cols-2 md:gap-4 md:p-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,3fr)_minmax(0,4fr)]">
            <div className="tile">
              <h3 className="font-medium text-ink">Against the textbook rule</h3>
              <p className="num mt-2 text-4xl font-semibold text-ink md:text-5xl"><CountUp value={Math.round(textbook.average)} suffix="%" /></p>
              <p className="figure-note mt-3 max-w-[38ch]">
                Hedging error at the same trading cost. The 95% range is {between(textbook)}. That closes {Math.floor(harder.gapClosed)}% of
                the gap to the best possible rule.
              </p>
            </div>
            <div className="tile">
              <h3 className="font-medium text-ink">Against the informed rule</h3>
              <p className="num mt-2 text-4xl font-semibold text-ink md:text-5xl">
                <CountUp value={informed.average} decimals={1} prefix={informed.average > 0 ? "+" : ""} suffix="%" />
              </p>
              <p className="figure-note mt-3 max-w-[38ch]">
                {tie && "A tie. "}This formula is told how the market works. The 95% range is {between(informed)}. Our other{" "}
                {harder.otherRuns.length} training runs were {Math.min(...harder.otherRuns).toFixed(1)}% to {Math.max(...harder.otherRuns).toFixed(1)}% behind it.
              </p>
            </div>
            <div className="tile md:col-span-2 lg:col-span-1">
              <h3 className="font-semibold text-ink">It only knows the market it learned</h3>
              <p className="mt-2 max-w-[60ch] text-[0.9375rem] leading-6">
                When prices stay calm, its error is {Math.floor(calm.textbook.average)}% higher than the textbook rule’s. On real
                S&amp;P 500 prices {undecided ? "there is no clear winner" : "the difference is clear"}: {change(history.textbook.average)},
                with a range of {between(history.textbook)}.
              </p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Panel({ id, title, summary, children }: { id?: string; title: string; summary: string; children: ReactNode }) {
  return (
    <details id={id} className="group border-b border-line-strong">
      <summary className="-mx-3 flex items-start justify-between gap-6 rounded-control px-3 py-6 transition-colors hover:bg-sunken active:bg-line md:-mx-4 md:px-4">
        <span>
          <span className="title block md:text-[1.375rem]">{title}</span>
          <span className="mt-1 block text-[1rem] text-muted">{summary}</span>
        </span>
        <span className="grid size-9 shrink-0 place-items-center rounded-control border border-line-strong bg-surface text-ink transition-colors [summary:hover_&]:border-line-hover">
          <CaretDown size={18} weight="bold" aria-hidden="true" className="transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
        </span>
      </summary>
      <div className="max-w-[76ch] space-y-4 pb-10 [&_h4]:pt-3 [&_h4]:font-semibold [&_h4]:text-ink">{children}</div>
    </details>
  );
}

const Confirm = () => <Pending>CONFIRM</Pending>;

const training = [
  "Algorithm and library", "Network size and activation", "Number of training episodes", "Market model for training",
  "Discount and risk aversion", "Learning rate and batch size", "Random seeds", "Hardware and training time",
];

/** A small comparison table for the expert panels. Values are per contract. */
function Compare({ caption, head, rows, strong }: { caption: string; head: string[]; rows: (string | number)[][]; strong?: string }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full text-right text-[0.875rem] sm:text-[0.9375rem]">
        <caption className="pb-3 text-left text-[0.875rem] text-muted">{caption}</caption>
        <thead>
          <tr className="border-b border-line-strong align-bottom text-[0.8125rem] leading-4 text-muted">
            {head.map((h, i) => <th key={h} scope="col" className={`pb-2 font-medium ${i ? "pl-2.5 sm:pl-4" : "text-left"}`}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, ...cells]) => (
            <tr key={name} className={name === strong ? "font-semibold text-ink" : ""}>
              <th scope="row" className={`py-1.5 text-left ${name === strong ? "font-semibold" : "font-normal"}`}>{name}</th>
              {cells.map((c, i) => <td key={i} className="num py-1.5 pl-2.5 sm:pl-4">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const usd = (x: number, dp = 0) => dollars(x * contractSize, dp);

/** Improvement on daily delta hedging, averaged over every cost level. */
const gain = (name: string) => {
  const average = (n: string) => run?.comparison.find((x) => x.name === n)?.averageScore ?? 0;
  return usd(average("Delta hedging, daily") - average(name), 2);
};
const score = (name: string) => run?.comparison.find((x) => x.name === name)?.score ?? NaN;
const behindRule = 100 * (score("RL agent") / score("Whalley-Wilmott rule, tuned") - 1);
const ruleRange = run?.ruleRanges?.score;
const list = new Intl.ListFormat("en-US");
const unfamiliar = run?.markets.slice(1) ?? [];

function MarketPanel({ m }: { m: NonNullable<typeof market> }) {
  const names = Object.keys(m.main);
  const [delta, , rule, agent] = names;
  const average = names.map((n) => m.main[n].averageError * contractSize);
  return (
    <Panel title="Test on real prices" summary="Data, rules fixed in advance, and results">
      <p>
        The rules of this test were written down before the price data was opened, and the test was run once. Every strategy
        is exactly as it was in the simulation, including the rule’s λ = {m.ruleStrength}.
      </p>
      <ul className="list-disc space-y-2 pl-5 marker:text-muted">
        <li>Daily closing prices of the S&amp;P 500 and the VIX from Cboe, {m.firstStart.slice(0, 4)} to {m.lastPrice.slice(0, 4)}.</li>
        <li>An option starts on every trading day and lasts {option.days} trading days. Prices are scaled to start at $100.</li>
        <li>Volatility is the VIX on the starting day. It sets the premium and delta, and every strategy sees the same value.</li>
      </ul>
      <Compare
        caption={`Per option at ${exampleCost} per trade, ${m.options.toLocaleString("en-US")} options. Lower is better.`}
        head={["Strategy", "Trades", "Cost", "Error", "Combined"]}
        strong={agent}
        rows={names.map((n) => [n, m.main[n].trades.toFixed(0), usd(m.main[n].cost), usd(m.main[n].error), usd(m.main[n].score, 2)])}
      />
      <Compare
        caption="Combined score by the year the option started."
        head={["Period", "Delta hedging", "Tuned rule", "RL agent"]}
        rows={m.periods.map((p) => [`${p.from} to ${p.to}`, usd(p[delta].score), usd(p[rule].score), usd(p[agent].score)])}
      />
      <p>
        Options that start close together share most of their prices, so the 95% ranges resample blocks of a year. With
        only the {m.separate.options} options that do not overlap, the agent scores {usd(m.separate[agent].score)} and daily
        delta hedging {usd(m.separate[delta].score)}. If every strategy assumes 20% volatility, as in training, the scores
        are {usd(m.fixedVolatility[agent].score)} and {usd(m.fixedVolatility[delta].score)}.
      </p>
      <p>
        Hedging errors are much larger than in the simulation, because real volatility changes and the VIX only estimates it.
        The average error is positive for every strategy, {dollars(Math.min(...average))} to {dollars(Math.max(...average))} per
        option, because premiums based on the VIX were usually higher than what the options ended up costing. That is a
        property of the market in these years, not a profit made by the agent.
      </p>
    </Panel>
  );
}

function HarderPanel({ h }: { h: NonNullable<typeof harder> }) {
  const { settings: s } = h;
  const average = (a: Against) => change(a.average);
  return (
    <Panel title="Test in a harder market" summary="A second agent, its market, and every comparison">
      <p>
        The rules of this test were written down before the agent was trained, and the test was run once. This is a separate agent.
        The results of the first one do not change.
      </p>
      <h4>The market</h4>
      <p>Variance <Tex>v_t</Tex> follows the model of Heston, and prices can jump, as in the model of Bates. Prices still have no drift:</p>
      <Tex block>{String.raw`\frac{dS_t}{S_t} = -\lambda_J\, \bar{\jmath}\, dt + \sqrt{v_t}\, dW_t + dJ_t`}</Tex>
      <Tex block>{String.raw`dv_t = ` + `${s.pull}\\,(${s.level} - v_t)\\,dt + ${s.volvol}` + String.raw`\sqrt{v_t}\, dB_t`}</Tex>
      <p>
        The two random terms have a correlation of {s.link}, so volatility tends to rise when prices fall. Jumps
        arrive {s.jumps} times a year on average, with a mean of {(s.jump_mean * 100).toFixed(0)}% and a standard deviation
        of {(s.jump_sd * 100).toFixed(0)}% in log price. Option premiums are fair values in this model.
      </p>
      <h4>The agent and its opponents</h4>
      <p>
        The weight on risk, <Tex>{String.raw`\kappa`}</Tex>, is an input to the network, so one agent covers the whole curve. The
        chart shows it at {h.kappas.length} values from {h.kappas[0]} to {h.kappas[h.kappas.length - 1]}. It sees the current
        volatility, and delta and gamma from a forecast that knows the average volatility and how fast it returns there. It is not
        told how prices and volatility move together, or how jumps behave.
      </p>
      <ul className="list-disc space-y-2 pl-5 marker:text-muted">
        <li>The textbook rule is the Whalley-Wilmott band with volatility fixed at 20%.</li>
        <li>The second rule is the same band with volatility updated every day.</li>
        <li>
          The informed rule puts the band around the minimum variance hedge, the holding with the smallest one-day error. That
          needs the settings of the market, and it is given them. Hull and White describe this kind of hedge.
        </li>
      </ul>
      <Compare
        caption="Change in the agent’s hedging error at the same trading cost. Negative is better for the agent."
        head={["Market", "Textbook rule", "Updated daily", "Informed rule"]}
        rows={h.markets.map((m) => [m.name, average(m.textbook), average(m.current), average(m.informed)])}
      />
      <p>
        The informed rule is already close to the best possible rule, so no method could have beaten it clearly. The agent’s
        error is {h.againstBest.toFixed(1)}% above the best possible.
        {history && ` On real prices, only ${history.compared} of the ${h.kappas.length} points could be compared with the textbook rule, because elsewhere the agent trades less than the rule ever does.`}
      </p>
      <p>
        In the simulation, the current volatility is known exactly. In a real market it has to be estimated. The test on real
        prices uses the VIX of each day.
      </p>
    </Panel>
  );
}

const references = [
  { text: "Black, F. and Scholes, M. (1973). The Pricing of Options and Corporate Liabilities. Journal of Political Economy, 81(3), 637-654.", doi: "10.1086/260062" },
  { text: "Whalley, A. E. and Wilmott, P. (1997). An Asymptotic Analysis of an Optimal Hedging Model for Option Pricing with Transaction Costs. Mathematical Finance, 7(3), 307-324.", doi: "10.1111/1467-9965.00034" },
  ...(harder
    ? [
        { text: "Heston, S. L. (1993). A Closed-Form Solution for Options with Stochastic Volatility with Applications to Bond and Currency Options. The Review of Financial Studies, 6(2), 327-343.", doi: "10.1093/rfs/6.2.327" },
        { text: "Bates, D. S. (1996). Jumps and Stochastic Volatility: Exchange Rate Processes Implicit in Deutsche Mark Options. The Review of Financial Studies, 9(1), 69-107.", doi: "10.1093/rfs/9.1.69" },
        { text: "Hull, J. and White, A. (2017). Optimal Delta Hedging for Options. Journal of Banking & Finance, 82, 180-190.", doi: "10.1016/j.jbankfin.2017.05.006" },
      ]
    : []),
  { text: "Kolm, P. N. and Ritter, G. (2019). Dynamic Replication and Hedging: A Reinforcement Learning Approach. The Journal of Financial Data Science, 1(1), 159-171.", doi: "10.3905/jfds.2019.1.1.159" },
  { text: "Buehler, H., Gonon, L., Teichmann, J. and Wood, B. (2019). Deep Hedging. Quantitative Finance, 19(8), 1271-1291.", doi: "10.1080/14697688.2019.1571683" },
  { text: "Cao, J., Chen, J., Hull, J. and Poulos, Z. (2020). Deep Hedging of Derivatives Using Reinforcement Learning. SSRN working paper.", doi: "10.2139/ssrn.3514586" },
  { text: "Imaki, S., Imajo, K., Ito, K., Minami, K. and Nakagawa, K. (2021). No-Transaction Band Network: A Neural Network Architecture for Efficient Deep Hedging. arXiv preprint.", doi: "10.48550/arXiv.2103.01775" },
  { text: "Schulman, J., Wolski, F., Dhariwal, P., Radford, A. and Klimov, O. (2017). Proximal Policy Optimization Algorithms. arXiv preprint.", doi: "10.48550/arXiv.1707.06347" },
];

export function Method() {
  return (
    <section id="method" className="section-y border-t border-line">
      <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <h2 className="headline text-[clamp(2rem,3.2vw,2.75rem)]">The full method, open to inspection.</h2>
          <p className="mt-5 max-w-[42ch]">
            This part is for readers who know options or machine learning. Everyone else can{" "}
            <a href="#uses" className="font-medium text-ink underline decoration-muted/50 underline-offset-4 hover:decoration-current">skip it</a>.
          </p>
          {!run && <p className="figure-note mt-4 max-w-[42ch]"><Confirm /> marks details that still have to be checked against our code.</p>}
        </div>

        <div className="border-t border-line-strong">
          <Panel title="Problem setup" summary="What is hedged, what it costs, how error is measured">
            <p>
              We sell one European call with strike <Tex>K</Tex> and expiry <Tex>T</Tex>, and hold <Tex>h_t</Tex> shares from
              date <Tex>t</Tex> to <Tex>t+1</Tex>. Interest rates are zero. Each trade pays a proportional cost <Tex>c</Tex>:
            </p>
            <Tex block>{String.raw`C_T = \sum_{t=0}^{T-1} c\, S_t \,\lvert h_t - h_{t-1} \rvert \;+\; c\, S_T \,\lvert h_{T-1} \rvert, \qquad h_{-1} = 0`}</Tex>
            <p>Hedging error is the value of the hedge minus the value of the option, before costs:</p>
            <Tex block>{String.raw`\varepsilon_t = V_0 + \sum_{i=0}^{t-1} h_i \,(S_{i+1} - S_i) - V(S_t, t), \qquad V(S_T, T) = (S_T - K)^{+}`}</Tex>
            <p>
              Here <Tex>V</Tex> is the Black-Scholes value. The combined score
              is <Tex>{String.raw`\mathbb{E}[C_T] + \operatorname{sd}(\varepsilon_T)`}</Tex>, an equal weighting chosen for readability. It
              is a reporting choice, not the agent’s objective.
            </p>
            <h4>Settings used in the charts on this page</h4>
            <p>
              {standIn || run ? "Geometric Brownian motion with zero drift" : "Price paths exported with the agent"}, <Tex>{`S_0 = ${option.spot}`}</Tex>, <Tex>{`K = ${option.strike}`}</Tex>,{" "}
              <Tex>{String.raw`\sigma = ` + `${option.volatility * 100}` + String.raw`\%`}</Tex>, {option.days} trading days
              of {option.daysPerYear} a year, one decision a day, costs from {percent(costLevels[0])} to{" "}
              {percent(costLevels[costLevels.length - 1])} per trade, {averagePaths.toLocaleString("en-US")} paths{standIn && " with a fixed seed"}.
            </p>
          </Panel>

          <Panel title="State, action and reward" summary="What the agent sees, does and is scored on">
            {!run && <p><Confirm /></p>}
            <p>The state holds moneyness, time to expiry, the current holding, the option’s delta and gamma, and the cost level:</p>
            <Tex block>{String.raw`s_t = \left( \tfrac{S_t}{K},\; T - t,\; h_{t-1},\; \Delta_t,\; \Gamma_t,\; c \right)`}</Tex>
            <p>
              The action is two widths: how far the holding may drift below delta, <Tex>{String.raw`\ell_t`}</Tex>, and above
              it, <Tex>u_t</Tex>. Inside that range the agent waits, which costs nothing. Outside it, the agent trades to the nearest edge:
            </p>
            <Tex block>{String.raw`h_t = \min\!\big( \max( h_{t-1},\; \Delta_t - \ell_t ),\; \Delta_t + u_t \big), \qquad \ell_t,\, u_t \ge 0`}</Tex>
            <p>
              This form follows the no-transaction band network of Imaki et al. The agent is told what delta is. How far to let
              the hedge drift from it, and when, is what it learns.
            </p>
            <p>The reward charges each day for what was traded and for the risk that was left:</p>
            <Tex block>{String.raw`r_t = - c\, S_t\,\lvert h_t - h_{t-1} \rvert \;-\; \tfrac{\kappa}{2} \big( h_t\,(S_{t+1} - S_t) - (V_{t+1} - V_t) \big)^2`}</Tex>
            <p>
              The last day also pays for the unwind. This is the mean-variance reward of Kolm and Ritter without its profit term,
              because prices here have no drift and trading gains average zero. For the same reason the daily errors are
              uncorrelated, so the total reward has a simple meaning:
            </p>
            <Tex block>{String.raw`\mathbb{E}\Big[ \sum_t r_t \Big] = -\Big( \mathbb{E}[C_T] + \tfrac{\kappa}{2} \operatorname{Var}(\varepsilon_T) \Big)`}</Tex>
            <p>A larger <Tex>{String.raw`\kappa`}</Tex> puts more weight on risk, a smaller one on cost.</p>
          </Panel>

          <Panel title="Training setup" summary="Algorithm, network, data and compute">
            {run ? (
              <p>One agent covers every cost level. It was trained on random costs between {percent(costLevels[0])} and {percent(costLevels[costLevels.length - 1])}.</p>
            ) : (
              <p>These details come from the training run and are published with the results.</p>
            )}
            <dl className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
              {training.map((t) => (
                <div key={t}>
                  <dt className="text-[0.9375rem] text-muted">{t}</dt>
                  <dd className="text-ink">{run?.training[t] ?? <Confirm />}</dd>
                </div>
              ))}
            </dl>
            {run && (
              <p>
                The {run.seeds.length} seeds agree closely. On the test paths their combined scores at {exampleCost} per trade run
                from {dollars(Math.min(...run.seeds.map((x) => x.score)) * contractSize, 2)} to {dollars(Math.max(...run.seeds.map((x) => x.score)) * contractSize, 2)}.
              </p>
            )}
          </Panel>

          <Panel title="Baselines" summary="What the agent has to beat, and who proposed it">
            <h4>Black-Scholes delta hedging</h4>
            <p>Hold the option’s delta and reset it on a fixed schedule, whatever it costs. With zero rates:</p>
            <Tex block>{String.raw`h_t = \Delta_t = N(d_1), \qquad d_1 = \frac{\ln(S_t / K) + \tfrac{1}{2}\sigma^2 (T - t)}{\sigma \sqrt{T - t}}`}</Tex>
            <h4>Whalley-Wilmott no-trade band</h4>
            <p>
              Wait while the holding is within <Tex>B_t</Tex> of delta, and otherwise trade to the edge of the band. It is the
              small-cost approximation to the best policy under exponential utility with risk aversion <Tex>{String.raw`\lambda`}</Tex>:
            </p>
            <Tex block>{String.raw`\lvert h_t - \Delta_t \rvert \le B_t, \qquad B_t = \left( \frac{3}{2}\, \frac{c\, S_t\, \Gamma_t^{2}}{\lambda} \right)^{1/3}`}</Tex>
            {standIn && (
              <p>
                This is the cost-aware rule in our simulator, with <Tex>{String.raw`\lambda = 0.5`}</Tex> per US dollar. It is a formula,
                not a trained agent. In our simulation it scores better than daily delta hedging when trading costs are high,
                and worse when they are low.
              </p>
            )}
            <p>A fair test also includes delta hedging on slower schedules, because trading less often saves money without any learning.</p>
            {run && (
              <>
                <h4>Best possible policy</h4>
                <p>
                  The simulated market is fully known, so the best policy for the agent’s objective can be calculated directly by
                  dynamic programming. No method can do that in a real market. It shows how much room is left.
                </p>
                <Compare
                  caption={`Per option at ${exampleCost} per trade. Lower is better. The rule uses λ = ${run.ruleStrength}, tuned on separate validation paths.`}
                  head={["Strategy", "Trades", "Cost", "Error", "Combined"]}
                  strong="RL agent"
                  rows={run.comparison.map((x) => [x.name, x.trades.toFixed(0), usd(x.cost), usd(x.error), usd(x.score, 2)])}
                />
                <p>
                  The {figures[2].result?.value}% change in the combined score has a 95% range
                  of {run.ranges.score[0]}% to {run.ranges.score[1]}%, from resampling the test paths.
                </p>
                <p>
                  The tuned rule is a strong opponent. Averaged over every cost level, the agent improves on daily delta hedging
                  by {gain("RL agent")} per option, and the rule by {gain("Whalley-Wilmott rule, tuned")}.
                  {ruleRange && ` At ${exampleCost} the agent’s combined score is ${Math.abs(behindRule).toFixed(1)}% ${behindRule > 0 ? "higher" : "lower"} than the rule’s. The 95% range is ${change(ruleRange[0])} to ${change(ruleRange[1])}${ruleRange[0] < 0 && ruleRange[1] > 0 ? ", too close to call" : ""}.`}
                </p>
                <p className="normal-nums">
                  Corrected on 1 January 2027. The first version of this page had the rule buy all of delta on the first day, while
                  the agent could stop at the edge of its range. That put the rule at a small disadvantage. Both now start the same way.
                </p>
              </>
            )}
          </Panel>

          {market && <MarketPanel m={market} />}
          {harder && <HarderPanel h={harder} />}

          <Panel id="limitations" title="Limitations" summary="What these tests leave out">
            <ul className="list-disc space-y-2 pl-5 marker:text-muted">
              <li>
                {harder
                  ? "The first agent’s simulated prices have constant volatility and no jumps. The second agent’s have both, but with settings we chose. Real markets change in ways that neither covers."
                  : "Simulated prices have constant volatility and no jumps. Real markets do not."}
              </li>
              <li>Cost is a fixed share of trade value. Spreads that widen and large trades that move the price are not modelled.</li>
              <li>The charts hedge one option. In a portfolio, positions partly offset each other, which changes how much hedging is needed.</li>
              <li>The best trade-off depends on how much risk you accept. A different weighting can change which strategy comes out ahead.</li>
              <li>
                {market
                  ? "The real-price test covers one index and one type of option. Option prices were calculated, not taken from trades, and nobody has traded with this agent."
                  : run
                    ? "The agent has not been tested on real prices. It was trained and tested in the same kind of simulated market."
                    : "An agent trained on simulated markets can fail on conditions it has not seen."}
              </li>
            </ul>
            {run && (
              <>
                <h4>Markets it was not trained for</h4>
                <p>Here every strategy still assumes 20% volatility, and the market does something else.</p>
                <Compare
                  caption={`Combined score per option at ${exampleCost} per trade. Lower is better.`}
                  head={["Market", "Delta hedging", "Tuned rule", "RL agent"]}
                  rows={run.markets.map((m) => [m.market, usd(m.classic), usd(m.rule), usd(m.agent)])}
                />
                {unfamiliar.every((m) => m.agent < m.classic) && (
                  <p>
                    The agent stays ahead of daily delta hedging in all of them.
                    {unfamiliar.some((m) => m.agent > m.rule) &&
                      ` It falls behind the tuned rule with ${list.format(unfamiliar.filter((m) => m.agent > m.rule).map((m) => m.market.split(": ").pop()!.toLowerCase()))}.`}
                  </p>
                )}
              </>
            )}
          </Panel>

          <Panel title="References" summary="The work this builds on">
            <ul className="normal-nums space-y-3 text-[0.9375rem]">
              {references.map((r) => (
                <li key={r.doi}>
                  {r.text}{" "}
                  <a href={`https://doi.org/${r.doi}`} className="break-all text-ink underline decoration-muted/50 underline-offset-4 hover:decoration-current">doi.org/{r.doi}</a>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </section>
  );
}

export function Uses() {
  return (
    <section id="uses" className="section-y border-t border-line">
      <Reveal className="wrap">
        <h2 className="headline">For people who carry option risk.</h2>
        <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
          <div className="panel min-w-0 p-5 md:p-8">
            <h3 className="title text-[1.5rem]">Options trading desks</h3>
            <p className="mt-2 max-w-[56ch]">
              Designed for desks that sell options and hedge them until expiry. The more a market charges to trade, the more
              there is to gain from skipping the trades that don’t matter.
            </p>
            <div className="mt-8">
              <TradesByCost levels={costLevels} policy={averages.map((a) => a.policy.trades)} classic={averages[0].classic.trades} policyName={policy.name} />
            </div>
            <p className="figure-note mt-3">
              Average trades per option over {option.days} trading days, {averagePaths.toLocaleString("en-US")} simulated paths.
              {standIn && " The cost-aware rule stands in for the RL agent."}
            </p>
          </div>
          <div className="flex flex-col justify-center gap-10">
            <div>
              <h3 className="title">Options funds</h3>
              <p className="mt-2 max-w-[44ch]">
                Designed for funds that hold options for months, where small daily trading costs add up over the life of each
                position.
              </p>
            </div>
            <div className="border-t border-line-strong pt-10">
              <h3 className="title">Researchers and students</h3>
              <p className="mt-2 max-w-[44ch]">
                A documented setup, two credited baselines and one simple data format. Bring your own policy and test it in
                the same simulator.
              </p>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

export function Closing() {
  return (
    <section className="section-y border-t border-line">
      <div className="wrap text-center">
        <h2 className="display mx-auto max-w-[16ch] text-[clamp(2.25rem,5.4vw,4.5rem)]">See how it works. Then check our work.</h2>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <a href="#simulator" className="btn btn-primary">Try the simulator</a>
          <LinkButton href={site.links.paper}>Read the paper</LinkButton>
          <LinkButton href={site.links.code}>View the code</LinkButton>
        </div>
      </div>
    </section>
  );
}

const documents = [
  { label: "Paper (PDF)", href: site.links.paper },
  { label: "Code on GitHub", href: site.links.code },
  { label: "Method", href: "#method" },
].filter((l): l is { label: string; href: string } => l.href !== null);
const documentLink = "inline-flex min-h-11 items-center font-medium text-ink underline decoration-muted/50 underline-offset-4 hover:decoration-current";

export function Footer() {
  return (
    <footer className="border-t border-line py-12">
      {/* Two columns from 768px. The links start on the same edge as the notice under them. */}
      <div className="wrap grid gap-x-16 gap-y-4 text-[0.9375rem] md:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <div className="flex min-h-11 items-center"><Wordmark /></div>
        <nav aria-label="Documents" className="max-md:order-last">
          <ul className="grid w-fit grid-cols-2 gap-x-8 sm:flex sm:gap-x-5">
            {documents.map((l) => (
              <li key={l.label}>
                <a href={withBase(l.href)} className={documentLink}>{l.label}</a>
              </li>
            ))}
            <li><OpenLink to="limitations" className={documentLink}>Limitations</OpenLink></li>
          </ul>
        </nav>
        <div>
          <p className="max-w-[56ch] text-muted">{site.project}. A research project.</p>
        </div>
        <div className="max-w-[46ch] text-muted">
          <p className="font-medium text-ink">{site.disclaimer}</p>
          <p className="mt-2">Compared against Black-Scholes delta hedging.{standIn && " The cost-aware rule follows Whalley and Wilmott (1997)."}</p>
        </div>
      </div>
    </footer>
  );
}
