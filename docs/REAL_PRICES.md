# Test on real prices: the plan

Written before the price data was downloaded or opened. The plan is fixed, the test is run once, and the result is reported whatever it is.

## Question

Does the published agent, trained only on simulated prices and not changed in any way, still beat daily delta hedging on real market prices?

## Data

- Daily closing prices of the S&P 500 index (`SPX_History.csv`) and the VIX volatility index (`VIX_History.csv`), both from Cboe, the exchange that publishes them.
- All days on which both have a value.
- The files belong to Cboe and are not included in this project. Only results are published.

## Setup

- One option starts on every trading day that has 63 trading days of prices after it. Each is a sold European call on 100 shares with its strike at the starting price.
- Prices are scaled so that each option starts at $100, as in training.
- Volatility is the VIX on the starting day, fixed for the life of the option. It sets the premium, delta and what every strategy sees. Nothing uses later information.
- Zero interest, no dividends, one decision a day at the closing price, and the same costs as in the simulated test.

## Strategies, all frozen

- Daily delta hedging, and delta hedging every 2 days.
- The Whalley-Wilmott rule at strength 10, as tuned on simulated prices.
- The published agent: seed 1, iteration 320.

## Main result

Combined score (average cost plus the standard deviation of the hedging error) at 0.20% per trade, agent against daily delta hedging. The 95% range comes from a bootstrap over blocks of 252 consecutive starting days, because options that start close together share most of their prices.

## Also reported

1. All cost levels from 0% to 0.50%.
2. Options that do not overlap (one start every 63 days).
3. The same test with volatility fixed at 20%, as in training.
4. Each period: 1990 to 1999, 2000 to 2009, 2010 to 2019, 2020 onwards.
5. The average of the worst 5% of outcomes (hedging loss plus cost).
6. The average hedging error, since premiums set from the VIX tend to be higher than what the option ends up costing.

## Known limits, before looking

- Option premiums are computed from the VIX. They are not traded option prices.
- The VIX measures expected volatility over 30 days, and these options last about 90.
- One market, one type of option, closing prices only.
- 0.20% is far above the cost of trading S&P 500 futures or funds. Results at low cost levels matter more for this market.

---

# The result

Added after the run on 1 January 2027. Everything above this line is the plan, unchanged. The numbers are in `model/runs/market.json`.

**Corrected the same day.** In the first version the Whalley-Wilmott rule bought the full delta on the first day, which put it at a small disadvantage. The test was run again with only that rule changed, so its figures below are new and all others are the same. At first it scored $153.35, and the difference to the agent was -0.6% (range -1.3% to 0.0%). See [MODEL.md](MODEL.md#a-correction).

9,251 options, 1990-01-02 to 2026-10-01, at 0.20% per trade. Dollars per option.

| Strategy | Trades | Cost | Error | Combined | Worst 5% | Average error |
|---|---|---|---|---|---|---|
| Delta hedging, daily | 62 | $68.08 | $103.58 | $171.67 | $252.35 | $80.21 |
| Delta hedging, every 2 days | 31 | $56.60 | $107.73 | $164.33 | $232.01 | $83.87 |
| Whalley-Wilmott rule, tuned | 33 | $44.98 | $107.62 | $152.61 | $232.23 | $81.49 |
| **RL agent** | 30 | $44.13 | $108.28 | $152.41 | $224.38 | $83.46 |

- **Main result: the agent's combined score is 11% lower than daily delta hedging** (95% range 8.5% to 14.1%). Cost is 35% lower. Error is 5% higher, with a range from -1.0% to +10.1%, so that change may be chance.
- Against the tuned rule the difference is -0.1% (range -0.8% to +0.5%), too close to call.
- Options that do not overlap (147): agent $145.71, rule $147.60, daily delta $167.15.
- Volatility fixed at 20%: agent $191.75, rule $193.05, daily delta $215.15.

| Period | Options | Daily delta | Tuned rule | RL agent |
|---|---|---|---|---|
| 1990 to 1999 | 2,524 | $143.64 | $128.00 | $127.04 |
| 2000 to 2009 | 2,515 | $195.13 | $168.51 | $169.85 |
| 2010 to 2019 | 2,516 | $169.15 | $155.79 | $154.27 |
| 2020 to 2026 | 1,696 | $166.65 | $148.50 | $148.16 |

| Cost per trade | Daily delta | Tuned rule | RL agent |
|---|---|---|---|
| 0.00% | $103.58 | $103.58 | $103.65 |
| 0.05% | $120.60 | $118.45 | $119.34 |
| 0.10% | $137.62 | $130.41 | $130.94 |
| 0.15% | $154.65 | $141.68 | $141.63 |
| 0.20% | $171.67 | $152.61 | $152.41 |
| 0.25% | $188.69 | $163.30 | $162.74 |
| 0.30% | $205.71 | $173.82 | $172.81 |
| 0.35% | $222.73 | $184.21 | $182.69 |
| 0.40% | $239.75 | $194.46 | $192.35 |
| 0.45% | $256.77 | $204.61 | $201.84 |
| 0.50% | $273.79 | $214.66 | $211.20 |

The average error is positive for every strategy because premiums based on the VIX were usually higher than what the options ended up costing. It is not a profit made by the agent.
