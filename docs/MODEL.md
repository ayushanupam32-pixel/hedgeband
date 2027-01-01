# The agent and its results

Code in `model/`, Python 3 with NumPy only. The trained weights are in `model/runs/`.

| File | What it does |
|---|---|
| `hedging.py` | Simulated market, Black-Scholes, baselines, scoring, and the best possible policy |
| `agent.py` | What the agent sees and does, and its two small networks |
| `train.py` | PPO training |
| `evaluate.py` | The final test, and the export for the site |
| `market_test.py` | The same agent on real S&P 500 prices |
| `bands.py` | Data for the first figure of the paper |
| `fair_start.py` | A correction to the comparison with the Whalley-Wilmott rule, see below |
| `harder*.py` | A second agent for changing volatility and jumps, see [HARDER_MARKET.md](HARDER_MARKET.md) |
| `check.py` | Gradients, agreement with `lib/engine.ts`, and the meaning of the reward |

## How it works

Each day the policy network picks two widths: how far the holding may drift below and above delta. Inside that range the agent waits. Outside it, the agent trades to the nearest edge. The form comes from Imaki et al. (2021). The widths are learned.

The reward is minus the trading cost, minus kappa / 2 times the squared one-day hedging error. Prices have no drift, so the total is, on average, minus (cost + kappa / 2 x variance of the final error). Kappa is 1.5 per US dollar.

## Results

10,000 test paths, opened after all training and tuning. Only the correction [below](#a-correction) came later. Per option on 100 shares, at 0.20% per trade. Lower is better.

| Strategy | Trades | Cost | Error | Combined | Combined, average of all cost levels |
|---|---|---|---|---|---|
| Delta hedging, daily | 60 | $70.93 | $43.80 | $114.73 | $132.46 |
| Delta hedging, every 2 days | 31 | $56.51 | $60.21 | $116.73 | $130.85 |
| Whalley-Wilmott rule, tuned | 35 | $46.16 | $54.30 | $100.46 | $109.65 |
| **RL agent** | **31** | **$44.71** | **$55.94** | **$100.64** | **$109.16** |
| Best possible policy | 32 | $45.58 | $54.22 | $99.80 | $108.23 |

Against daily delta hedging: cost -37%, error +28%, combined -12% (95% range -12.9% to -11.7%).

## What these results do and do not show

- The agent beats daily delta hedging at every cost level from 0.05% up. With free trading it is marginally worse ($43.95 against $43.80).
- It takes on more risk to do so. The gain depends on weighing cost and error equally.
- **Most of the gain does not need machine learning.** The tuned Whalley-Wilmott rule improves on delta hedging by $22.81 on average, the agent by $23.30. At 0.20% the rule is slightly ahead, and the 95% range of the difference includes zero (-0.1% to +0.4%). The agent's lead reaches 1% at 0.50%.
- When the market is rougher than in training, the rule beats the agent: $169 against $171 at 30% volatility, and $141 against $142 when volatility changes daily. The agent still beats delta hedging ($193 and $159).
- Everything in the table above is simulated, with one type of option.
- On real S&P 500 prices from 1990 to 2026, the same agent scores 11% better than daily delta hedging and level with the tuned rule: $152 against $172 and $153. See [REAL_PRICES.md](REAL_PRICES.md).

## A correction

Found on 1 January 2027, after the first version of these results was published. In that version the Whalley-Wilmott rule bought the full delta on the first day, while the agent could stop at the edge of its range. That put the rule at a small disadvantage. Both now start at the edge, and the tests were repeated with nothing else changed. The results of the agent are the same.

On the test paths above, the rule scored $100.87 in the first version ($110.28 as the average of all cost levels). `python3 model/fair_start.py` makes the same comparison on new paths and on real prices:

| Combined score | Rule, first version | Rule, corrected | Agent | Agent against the corrected rule, 95% range |
|---|---|---|---|---|
| 20,000 new simulated paths, 0.20% | $100.77 | $100.52 | $100.87 | +0.2% to +0.5% |
| The same, average of all cost levels | $110.25 | $109.78 | $109.50 | -0.4% to -0.1% |
| Real prices, 0.20% | $153.35 | $152.61 | $152.41 | -0.8% to +0.5% |
| The same, average of all cost levels | $162.92 | $161.98 | $161.05 | -1.4% to +0.2% |

The larger sample settles what the test paths leave open: at 0.20% in simulation the rule is slightly better than the agent. Over all cost levels the agent keeps a very small lead. On real prices the two are level. The comparison with daily delta hedging does not change.

## Choices made on validation paths

- PPO settings: seven short trials. A longer credit horizon (`gae` 0.97) and smaller batches (8,192) helped.
- The snapshot and the seed that were published: seed 1, iteration 320. All five seeds are within 0.4% of each other.
- The strength of the Whalley-Wilmott rule: 10, from a search between 1 and 50.

## Reproduce

```bash
python3 model/check.py
python3 model/train.py
python3 model/evaluate.py
python3 model/market_test.py <folder with the two Cboe files>
npm run data -- --model model/runs/export.json
npm run paper
```

If you change the agent after looking at the test results, test it on a new set of paths (change the seed in `hedging.py`). Otherwise the test is no longer unseen.
