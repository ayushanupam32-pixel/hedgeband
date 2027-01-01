# The harder market: the plan

Written before any of its code, training or results existed. The final test is run once, and the result is reported whatever it is. `model/runs/harder/result.json` stores a fingerprint (SHA-256) of this plan as it was when the test ran.

## Question

When volatility changes and prices jump, does an agent trained for that market reach a better balance of cost and hedging error than the best classic rule?

The published agent and its results do not change. This is a separate agent.

## Market

Simulated, daily steps, zero drift. Both settings were already used in earlier tests of this project, and are now used together.

- **Volatility** follows a Heston model: long-run level 20%, pull-back speed 5, volatility of variance 0.5, correlation with price -0.7. Variance is cut off at zero.
- **Jumps** arrive 3 times a year on average. Their size is normal in log price, with mean -5% and standard deviation 5%.
- Each option starts at a random volatility, drawn from the model's own long-run distribution.
- The option is the same as before: a sold three-month call with its strike at the starting price.
- The premium is the fair value in this model (Bates, 1996).

## What every strategy sees

The same things: price, time left, current volatility, and the cost of trading. The settings of the market are known to the classic rules. The agent has to learn them.

## Strategies

1. **Delta hedging** every 1, 2, 3, 5, 7 and 10 days, with delta updated for current volatility.
2. **Whalley-Wilmott, 20%**: the textbook rule with volatility fixed at 20%.
3. **Whalley-Wilmott, current volatility**: the same rule, with volatility updated every day.
4. **Whalley-Wilmott, minimum variance**: the band is centred on the holding with the smallest one-day error in this market, which allows for the link between price and volatility and for jumps.
   All three rules start at the edge of their band, which is cheaper than starting at delta. The band is traced over a fine range of strengths, so each rule is tuned at every point of the curve.
5. **The agent**: PPO. One network covers the whole curve, because the balance between cost and risk is one of its inputs.
6. **Best possible rule**: solved exactly on a grid. Nobody can beat it, so it shows how much room there is.

## Main result

At 0.20% per trade, the agent is run at nine balances of cost and risk (kappa 0.3, 0.5, 0.8, 1.1, 1.5, 2, 3, 5 and 10). Each gives one point on the chart. At each point, the agent's error is compared with the error of the strongest classic rule **at the same trading cost**. The main number is the average of the nine differences, in percent, with a 95% range from a bootstrap over paths.

The strongest classic rule is whichever of 2, 3 and 4 has the lowest curve on validation paths.

How it will be described:

| Result | Words |
|---|---|
| Error at least 5% lower, range below zero, and all five training runs lower | Clear win |
| Error lower, range below zero | Small win |
| Range includes zero | Tie |
| Error higher, range above zero | Loss |

## Also reported

1. All five training runs, not only the one chosen.
2. The share of the gap between the strongest classic rule and the best possible rule that the agent closes.
3. The same test in markets the agent did not train for: twice as many jumps, a volatility of variance of 0.8, and steady 20% volatility without jumps.
4. Real S&P 500 prices, with the VIX updated every day, set up as in [REAL_PRICES.md](REAL_PRICES.md).

## Rules

- Five training runs. The published one is the best on validation paths.
- Training settings may be changed while looking at validation paths only. Every change that is kept is listed in the result.
- 50,000 test paths from a random stream that nothing else uses. Nothing is changed after they are opened.
- If a mistake in the code is found after the test, it is fixed, the test is repeated on new paths, and both results are reported.

## Known limits, before looking

- Current volatility is given exactly. In real markets it has to be estimated.
- The agent and the classic rules know a market with these settings. Real markets change.
- Simulated training, one type of option, one decision a day.

---

# The result

Added after the single run on 1 January 2027. Everything above this line is the plan, unchanged. To check its fingerprint: `head -c 4223 docs/HARDER_MARKET.md | shasum -a 256`. All numbers are in `model/runs/harder/result.json`.

**Tie.** At the same trading cost, the agent's error is within 0.1% of the strongest classic rule (+0.1%, 95% range -0.2% to +0.4%). That rule is given the settings of the market. Against the textbook Whalley-Wilmott rule, the agent's error is 15% lower.

![Cost against error](../images/harder-market.svg)

Change in the agent's hedging error at the same trading cost, average of the points that can be compared, with 95% ranges. Negative is better for the agent.

| Market | Against Whalley-Wilmott, 20% | Against Whalley-Wilmott, current volatility | Against Whalley-Wilmott, minimum variance |
|---|---|---|---|
| As trained | -15.2% (-15.6% to -14.8%) | -16.2% (-16.5% to -15.7%) | +0.1% (-0.2% to +0.4%) |
| Twice as many jumps | -18.6% (-19.1% to -18.0%) | -17.9% (-18.4% to -17.3%) | +0.7% (+0.3% to +1.2%) |
| Volatility of variance 0.8 | -18.1% (-18.9% to -17.4%) | -18.9% (-19.4% to -18.3%) | +1.5% (+0.9% to +1.9%) |
| Steady 20% volatility, no jumps | +38.5% (+37.0% to +40.0%) | +29.7% (+28.4% to +30.9%) | -0.9% (-1.2% to -0.5%) |
| Real S&P 500 prices, 1990 to 2026 | -0.6% (-10.2% to +7.0%) | -7.5% (-13.0% to +0.4%) | -8.5% (-12.9% to -4.3%) |

## What this shows

- **The agent found a better hedge than delta.** In this market prices tend to fall when volatility rises, and jumps are mostly down, so the best holding is below delta. With 20% volatility, near the strike on day 20, the agent centres its band 0.065 shares below delta. The exact answer is 0.057.
- **It closes 90% of the gap** between the textbook rule and the best possible rule.
- **A formula that knows the market does as well.** The minimum variance rule is already within 1.5% of the best possible, so no method could have won clearly here. The share of that small gap closed by the agent is below zero (-163%): measured by its own training goal, the agent is slightly behind.
- **The tie is an average.** The agent is ahead where trading is rare and behind where it is frequent, as the table below shows.
- **The published run is the best of five.** The other four are 0.6% to 1.3% behind the minimum variance rule, and their ranges do not include zero.
- **In a calm market it does badly.** With steady volatility and no jumps, its error is 38% higher than that of the textbook rule. The minimum variance rule fails in the same way. Both expect a link between price and volatility that is not there.
- **On real prices there is no clear winner against the textbook rules.** Both ranges include zero. The agent does beat the minimum variance rule there. Only five of the nine points could be compared with the textbook rules, because at the other four the agent trades less than they do at any strength.

## Every point, as trained

| Kappa | Cost | Error | Against Whalley-Wilmott, 20% | Against minimum variance | Against the best possible |
|---|---|---|---|---|---|
| 0.3 | $30.32 | $140.20 | not compared | -4.6% | not compared |
| 0.5 | $32.63 | $133.90 | -15.1% | -1.4% | +2.1% |
| 0.8 | $34.92 | $129.90 | -14.2% | 0.0% | +1.8% |
| 1.1 | $36.58 | $127.89 | -14.3% | +0.5% | +1.7% |
| 1.5 | $38.31 | $126.35 | -14.7% | +0.8% | +1.7% |
| 2 | $40.00 | $125.19 | -15.2% | +1.0% | +1.6% |
| 3 | $42.50 | $123.97 | -15.9% | +1.2% | +1.6% |
| 5 | $45.62 | $123.12 | -16.4% | +1.5% | +1.6% |
| 10 | $49.15 | $123.38 | -16.2% | +2.3% | +2.4% |

Delta hedging: every day $64.39 and $145.93, every 2 days $53.07 and $152.97, every 3 days $47.04 and $159.24, every 5 days $42.13 and $170.90, every 7 days $38.17 and $183.36, every 10 days $37.22 and $194.57.

## All five training runs, as trained

| Run | Against Whalley-Wilmott, 20% | Against current volatility | Against minimum variance |
|---|---|---|---|
| 0 | -14.9% | -15.9% | +1.1% (+0.8% to +1.4%) |
| 1 | -15.1% | -15.8% | +0.8% (+0.5% to +1.1%) |
| 2 (published) | -15.2% | -16.2% | +0.1% (-0.2% to +0.4%) |
| 3 | -14.8% | -15.8% | +0.6% (+0.3% to +0.9%) |
| 4 | -14.8% | -15.4% | +1.3% (+1.0% to +1.6%) |

## Changes and notes

- **Training settings** were chosen in 12 short runs on validation paths. Kept: a credit horizon (`gae`) of 0.8 instead of 0.97, exploration from 0.3 to 0.08 instead of 0.5 to 0.15, batches of 4,096 instead of 8,192, a critic learning rate of 0.002 instead of 0.001, and 600 rounds instead of 500.
- **A mistake was found and fixed before training**: fair values in the last two days were off by a constant. `model/harder_check.py` now tests for it.
- **What the agent was told.** The plan says the agent has to learn the settings of the market. That is not entirely so. Its inputs include delta and gamma, calculated from a volatility forecast that knows the average level and the pull-back speed. The second classic rule uses the same forecast. The agent is not told the link between price and volatility or the pattern of jumps, which decide where the best hedge lies.
- **The daily reward uses the option's fair value in the simulation.** Training the same way on real data would need daily option prices.
- The long-run level of 20% leaves out jumps. With jumps, volatility averages about 23%.
- The cost level does not matter for the shape of the chart. Only the ratio of cost to kappa changes a strategy, so at another cost the same curves appear with the cost axis rescaled.
