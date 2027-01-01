import { ArrowUp, ChartLine, Cpu, Repeat, Scales, Swap } from "@phosphor-icons/react/ssr";
import { CostTape } from "@/components/charts/CostTape";
import { HeroChart } from "@/components/charts/HeroChart";
import { TradeoffChart } from "@/components/charts/TradeoffChart";
import { Simulator } from "@/components/Simulator";
import { Reveal } from "@/components/ui/Reveal";
import { exampleLevel, run, simulation, tradeoff } from "@/lib/data";
import { deltaPositions, evaluate, MIN_TRADE } from "@/lib/engine";
import { dollars, percent } from "@/lib/format";

/* Every example on the page uses the simulator's first path at the same cost level. */
const { option, contractSize: size, policy, averagePaths } = simulation;
const path = simulation.paths[0];
const cost = simulation.costLevels[exampleLevel];
const classicHeld = deltaPositions(path.prices, option);
const policyHeld = path.policy[exampleLevel];
const classic = evaluate(path.prices, classicHeld, cost, option);
const agent = evaluate(path.prices, policyHeld, cost, option);
const perContract = (xs: number[]) => xs.map((v) => v * size);
const held = (xs: number[]) => [...perContract(xs), xs[xs.length - 1] * size];
const standIn = simulation.source === "stand-in";

export function Hero() {
  return (
    <section id="top" className="pb-14 pt-10 md:pb-20 md:pt-16">
      <div className="wrap">
        <h1 className="display">
          <span className="block">Stay hedged.</span> Trade only when it’s worth it.
        </h1>
        <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-10 lg:mt-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div>
            <p className="lede max-w-[34ch] text-[1.1875rem] md:text-[1.375rem] md:leading-[1.45]">
              Keeping an options portfolio protected takes constant trading. Our AI agent learns which trades are worth paying for.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#simulator" className="btn btn-primary">Try the simulator</a>
              <a href="#approach" className="btn btn-quiet">See how it works</a>
            </div>
          </div>
          <figure className="panel min-w-0 p-4 md:p-6">
            <div data-visible="">
              <HeroChart
                days={option.days}
                classic={held(classicHeld)}
                policy={held(policyHeld)}
                policyName={policy.short}
                classicTrades={classic.trades.length}
                policyTrades={agent.trades.length}
              />
            </div>
            <figcaption className="figure-note mt-3">
              Simulated example at {percent(cost)} per trade.
              {standIn && " The blue line is a cost-aware rule, standing in for the RL agent."}
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

export function Problem() {
  return (
    <section id="problem" className="border-t border-line pt-[clamp(4.5rem,9vw,8rem)]">
      <div className="wrap">
        <h2 className="headline">Every hedge has a price.</h2>
        <div className="lede mt-6 space-y-4">
          <p>
            An option works like insurance on a share price. Whoever sells it takes on the risk, so they buy and sell the
            stock itself to cancel that risk out. That is hedging.
          </p>
          <p>
            The right amount of stock changes whenever the price moves. The classic method, called delta hedging, follows
            every move. It doesn’t count what each trade costs.
          </p>
        </div>
      </div>
      <CostTape
        prices={path.prices}
        fees={perContract(classic.tradeCost)}
        paid={perContract(classic.cost)}
        total={classic.totalCost * size}
        trades={classic.trades}
      />
      <div className="wrap pb-[clamp(4.5rem,9vw,8rem)]">
        <p className="figure-note max-w-[75ch]">
          Simulated example: classic delta hedging of one option on {size} shares, adjusted once a day at {percent(cost)} per
          trade. The total includes selling the remaining shares at the end.
        </p>
      </div>
    </section>
  );
}

export function Tradeoff() {
  return (
    <section id="tradeoff" className="section-y border-t border-line">
      <Reveal className="wrap">
        <h2 className="headline max-w-[20ch]">Trade too often and you overpay. Too rarely and you’re exposed.</h2>
        <p className="lede mt-6">Drag the marker to change how often the hedge is adjusted. One side costs money, the other leaves risk.</p>
        <div className="mt-12">
          <TradeoffChart points={tradeoff.points} size={size} />
        </div>
        <p className="figure-note mt-6 max-w-[85ch]">
          Classic delta hedging at {percent(tradeoff.cost)} per trade, average of {tradeoff.averagePaths.toLocaleString("en-US")} simulated
          paths, in US dollars per option on {size} shares. Hedging error is how far the hedge typically ends up from the option’s
          value. Combined adds the two with equal weight.
        </p>
      </Reveal>
    </section>
  );
}

const loop = [
  { icon: ChartLine, name: "Market state", text: "The stock price, the time left and the shares already held." },
  { icon: Cpu, name: "Agent", text: "A neural network looks at the state and weighs its options." },
  { icon: Swap, name: "Hedge decision", text: "Trade now, and how much. Or wait." },
  { icon: Scales, name: "Cost and risk feedback", text: "Trades are charged for. So is the risk left uncovered." },
  { icon: Repeat, name: "Learning", text: "Decisions that balance the two become more likely." },
];

/** A day when the classic method trades and the cost-aware one waits, taken from the data. */
function exampleDay() {
  const moves = classicHeld.map((h, i) => (i ? h - classicHeld[i - 1] : 0));
  const waits = (i: number) => Math.abs(policyHeld[i] - policyHeld[i - 1]) <= MIN_TRADE;
  const day = moves.reduce((best, mv, i) => (i > 15 && i < 46 && waits(i) && Math.abs(mv) > Math.abs(moves[best]) ? i : best), 0);
  if (day === 0) return null;
  const shares = Math.round(Math.abs(moves[day]) * size);
  return { day, price: path.prices[day], shares, buys: moves[day] > 0, fee: classic.tradeCost[day] * size };
}

export function Approach() {
  const ex = exampleDay();
  return (
    <section id="approach" className="section-y border-t border-line">
      <div className="wrap">
        <h2 className="headline">An agent that learns when to act.</h2>
        <p className="lede mt-6">
          A fixed schedule picks one point on that curve and stays there. Our agent uses reinforcement learning, which means
          learning by trial and feedback.{" "}
          {run
            ? `It practised on ${(run.trainingLifetimes / 1e6).toFixed(1)} million simulated options until it could judge each day on its own.`
            : "It practises on many markets until it can judge each day on its own."}
        </p>
        <Reveal className="mt-14">
          <ol className="relative grid gap-0 md:grid-cols-5 md:gap-6">
            {loop.map(({ icon: Icon, name, text }, i) => (
              <li key={name} className="relative grid grid-cols-[48px_1fr] gap-x-5 pb-9 last:pb-0 md:block md:pb-0" style={{ "--i": i } as React.CSSProperties}>
                {i < loop.length - 1 && (
                  <span aria-hidden="true" className="absolute bottom-0 left-6 top-12 w-px bg-line-strong md:bottom-auto md:left-12 md:right-[-1.5rem] md:top-6 md:h-px md:w-auto" />
                )}
                <span className="loop-node relative grid size-12 place-items-center rounded-control border border-accent bg-accent text-white">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <div className="pt-2.5 md:pr-3 md:pt-5">
                  <h3 className="title text-[1.125rem]">{name}</h3>
                  <p className="mt-1.5 text-[1rem] leading-6">{text}</p>
                </div>
              </li>
            ))}
          </ol>
          {/* Return path: learning feeds back into the agent. */}
          <div aria-hidden="true" className="relative mt-5 hidden h-12 md:block">
            <span className="absolute bottom-0 left-[calc(20%+1.8rem)] right-[calc(20%-3rem)] top-0 rounded-b-panel border-x border-b border-line-strong" />
            <ArrowUp size={16} className="absolute -top-2 left-[calc(20%+1.3rem)] bg-page text-muted" />
            <span className="absolute bottom-0 left-1/2 translate-y-1/2 bg-page px-3 text-[0.9375rem] text-muted">Then it tries again</span>
          </div>
          <p className="mt-5 pl-[68px] text-[0.9375rem] text-muted md:hidden">Then it tries again.</p>
        </Reveal>
        {ex && (
          <Reveal className="mt-14 grid gap-x-16 gap-y-2 border-t border-line-strong pt-6 md:mt-20 md:grid-cols-[auto_minmax(0,62ch)]">
            <h3 className="title">What waiting looks like</h3>
            <p>
              On day {ex.day} of our example the stock closes at <span className="num text-ink">{dollars(ex.price, 2)}</span>. The
              classic method {ex.buys ? "buys" : "sells"} <span className="num text-ink">{ex.shares}</span> shares and
              pays <span className="num text-ink">{dollars(ex.fee, 2)}</span>. The {standIn ? "cost-aware rule" : policy.name} holds, because
              the gap is too small to be worth the trade.
            </p>
          </Reveal>
        )}
      </div>
    </section>
  );
}

export function SimulatorSection() {
  return (
    <section id="simulator" className="section-y border-t border-line">
      <div className="wrap">
        <h2 className="headline max-w-[18ch]">Raise the cost of trading. Watch what changes.</h2>
        <p className="lede mt-6">
          One option, one set of prices, two ways to hedge it. Move the slider to see which trades are still worth making.
        </p>
        <div className="mt-10">
          <Simulator />
        </div>
        <noscript><p className="mt-4">The simulator needs JavaScript. Averages are based on {averagePaths} simulated paths.</p></noscript>
      </div>
    </section>
  );
}
