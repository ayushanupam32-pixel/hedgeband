<div align="center">

  <img src="images/hedgeband.webp" alt="Hedgeband. Stay hedged. Trade only when it's worth it." width="720"/>

  <h1>Hedgeband</h1>

  <p><b>Deep Reinforcement Learning for Cost-Efficient Option Hedging Under Transaction Costs</b></p>

  <p>
    Hedgeband is a small reinforcement learning agent that hedges a stock option.
    Every trade costs money, so each day it decides whether a trade is worth paying for.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Python-3-blue?style=for-the-badge" alt="Python 3" />
    <img src="https://img.shields.io/badge/Next.js-16-black?style=for-the-badge" alt="Next.js 16" />
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="MIT License" /></a>
    <a href="public/paper.pdf"><img src="https://img.shields.io/badge/Paper-PDF-red?style=for-the-badge" alt="Read the paper" /></a>
    <a href="https://hedgeband.vercel.app"><img src="https://img.shields.io/badge/Live-Simulator-1E40AF?style=for-the-badge" alt="Open the live simulator" /></a>
  </p>

</div>

---

## Overview

A bank or fund that sells an option can protect itself by holding some of the
underlying stock. The classic method, **delta hedging**, adjusts that holding every
day. It keeps risk low, but it pays a trading cost each time.

Hedgeband learns how far the holding may drift before a trade is worth its cost.
Inside that range it waits. Outside it, it trades just enough to get back in.

This repository holds the agent, the strategies it is compared with, a test on real
S&P 500 prices, the paper and the interactive website.

---

## Features

- **Learned no-trade range** that changes with the price, the time left and the cost of trading
- **PPO written from scratch in NumPy**, with gradients checked against finite differences
- **Strong baselines**: daily delta hedging, a tuned Whalley-Wilmott rule, and the exact best policy from dynamic programming
- **Real-price test** on 9,251 S&P 500 options from 1990 to 2026, with its rules [written down before the data was opened](docs/REAL_PRICES.md)
- **A harder market**: a second agent for changing volatility and jumps, [tested by rules written first](docs/HARDER_MARKET.md)
- **Interactive simulator** where you raise the cost of trading and watch both strategies react
- **Two engines that agree**: the Python and TypeScript versions give the same cost and error on 1,200 test runs
- **Traceable numbers**: the website and the paper read every result from the data files

---

## Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="images/screenshot-1.webp" alt="First screen of the website: a steel ball inside a blue band on a rail" width="100%"/>
      <p align="center"><em>The Idea</em></p>
    </td>
    <td width="50%">
      <img src="images/screenshot-2.webp" alt="Chart of trading cost against hedging error" width="100%"/>
      <p align="center"><em>The Trade-off</em></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="images/screenshot-3.webp" alt="Main result on simulated prices, with its limits" width="100%"/>
      <p align="center"><em>Results on Simulated Prices</em></p>
    </td>
    <td width="50%">
      <img src="images/screenshot-4.webp" alt="Results on real S&P 500 prices" width="100%"/>
      <p align="center"><em>Results on Real Prices</em></p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="images/screenshot-5.webp" width="90%" alt="Simulator with a cost slider and three linked charts">
  <br><em>Interactive Simulator</em>
</p>

---

## Results

### Headline Result

**In simulation, the second agent has 15% less hedging error than the textbook
Whalley-Wilmott rule at the same trading cost.** This is an out-of-sample test on
50,000 unseen paths with changing volatility and jumps. A formula that is given the
settings of that market does as well: the result is a tie (+0.1%, 95% range -0.2% to +0.4%).

Read it with its limits:

- **In a calm market it does badly.** With steady volatility and no jumps, its error is 38% higher than the textbook rule's.
- **On historical prices there is no clear winner.** Across 9,251 S&P 500 options from 1990 to 2026, its error is 0.6% lower than the textbook rule's, with a 95% range of -10.2% to +7.0%.
- **One baseline was corrected.** In the first agent's tests, the Whalley-Wilmott rule once had a small first-day handicap. It was [fixed and the tests were repeated](docs/MODEL.md#a-correction). The 15% result never had it.
- **It is not a trading result.** Nobody has traded with these agents.

How the test works: [In a Harder Market](#in-a-harder-market).

### The First Agent

This agent learned in a market with steady volatility, and is compared with daily delta hedging.

Dollars per option on 100 shares starting at $100, at a cost of 0.20% per trade.
**Combined** is the average trading cost plus the standard deviation of the hedging
error. Lower is better.

| Strategy | Simulated, out of sample | Historical S&P 500 backtest |
|---|---|---|
| Delta hedging, daily | $114.73 | $171.67 |
| Delta hedging, every 2 days | $116.73 | $164.33 |
| Whalley-Wilmott rule, tuned | $100.46 | $152.61 |
| **RL agent** | **$100.64** | **$152.41** |
| Best possible policy | $99.80 | not known |

- **Against daily delta hedging**, the agent scores 12% better in simulation and 11% better on real prices (95% range 8.5% to 14.1%), without retraining.
- **It trades half as often.** In simulation, trading cost falls by 37% and hedging error rises by 28%.

**Know the limits**

- A tuned formula does as well, and in simulation it is slightly ahead at this cost. Most of the gain comes from waiting, not from machine learning.
- When trading is very cheap, the gain almost disappears: 1% at 0.05% per trade on real prices.
- In the real-price test, share prices are real but option premiums are calculated from the VIX. They are not traded prices.
- The first version of this table had the tuned rule at a small disadvantage. It has been [corrected](docs/MODEL.md#a-correction).

Full tables: [the agent and its results](docs/MODEL.md) and [the real-price test](docs/REAL_PRICES.md).

### In a Harder Market

A second agent was trained where volatility changes and prices jump. It is one network
that covers the whole curve of cost against risk.

<p align="center">
  <img src="images/harder-market.svg" width="90%" alt="Trading cost against hedging error for the agent, the classic rules and the best possible rule">
</p>

- **Against the textbook Whalley-Wilmott rule**, the agent has 15% less hedging error at the same cost, on 50,000 unseen simulated paths.
- **Against the strongest classic rule**, which is given the settings of the market, it is a tie (+0.1%, 95% range -0.2% to +0.4%).
- **It learned to hold less than delta**, close to the exact answer, without being told why that helps in this market.
- **It depends on the market it learned.** With steady volatility and no jumps, its error is 38% higher than the textbook rule's. On real prices there is no clear winner between the two.

The plan, all five training runs and every limit: [the harder market](docs/HARDER_MARKET.md).

---

## Tech Stack

**Model (Python)**

- NumPy, and nothing else
- PPO with two small networks (two layers of 64 tanh units each)
- Black-Scholes pricing and dynamic programming for the exact benchmark

**Website (Next.js)**

- Next.js 16 with React 19, exported as a static site
- TypeScript
- Tailwind CSS
- Visx for charts
- Motion for animation
- KaTeX for equations, rendered at build time

**Paper**

- HTML built from the result files and printed to PDF with Chrome

---

## Architecture

### 1. **Model (model/)**

- Simulates the market and prices the option
- Trains the agent and compares it with the other strategies
- Writes the results to `model/runs/`

### 2. **Data step (scripts/, public/data/)**

- Recalculates cost and error with the TypeScript engine
- Writes small JSON files for the website and the paper

### 3. **Website (app/, components/, lib/)**

- Reads the JSON files when it is built
- Runs the same hedging engine in the browser for the simulator
- Needs no server or database

---

## Data Flow

```mermaid
flowchart TD
    A["Simulated prices"] --> B["train.py<br/>PPO, five seeds"]
    B --> C["Trained weights<br/>model/runs"]
    C --> D["evaluate.py<br/>10,000 unseen paths"]
    C --> E["market_test.py<br/>S&P 500 and VIX history"]
    D --> F["npm run data<br/>public/data"]
    E --> F
    F --> G["Website"]
    F --> H["Paper"]
```

1. **Training**: five agents learn on simulated prices. Separate validation paths choose the best one.
2. **Simulated test**: every strategy hedges the same 10,000 paths, which training never used.
3. **Real-price test**: the same agent hedges S&P 500 history, unchanged.
4. **Data step**: results are written as JSON, with cost and error calculated the same way for every strategy.
5. **Publishing**: the website and the paper are built from those files.

---

## Project Structure

```
hedgeband/
├── model/                    # The agent and its tests (Python)
│   ├── hedging.py            # Market, pricing, baselines and scoring
│   ├── agent.py              # What the agent sees and does
│   ├── train.py              # PPO training
│   ├── evaluate.py           # Final test on simulated prices
│   ├── market_test.py        # Test on real prices
│   ├── check.py              # Checks on the training code
│   ├── fair_start.py         # Correction to one baseline
│   ├── harder*.py            # The harder market: agent, test, chart
│   ├── bands.py              # Data for a figure in the paper
│   └── runs/                 # Trained weights, logs and results
│
├── app/                      # Next.js pages, styles and share image
├── components/
│   ├── charts/               # Charts
│   ├── sections/             # Page sections
│   ├── ui/                   # Small shared parts
│   └── Simulator.tsx         # Interactive simulator
├── lib/                      # Hedging engine, data loading and tests
├── scripts/                  # Builds the data files and the paper
│
├── public/
│   ├── data/                 # Results shown on the site
│   └── paper.pdf             # The paper
├── paper/                    # Figure data for the paper
├── docs/                     # Model, data, design and test notes
└── images/                   # Screenshots
```

---

## Installation

### Prerequisites

- Python 3 (tested on 3.14)
- Node.js 24
- Google Chrome, only to rebuild the paper

### Steps

1. Clone this repository:
   ```bash
   git clone https://github.com/ayushanupam32-pixel/hedgeband.git
   cd hedgeband
   ```

2. Install the Python package:
   ```bash
   pip install -r requirements.txt
   ```

3. Install the website packages:
   ```bash
   npm install
   ```

---

## Usage

### 1. Open the Website

```bash
npm run dev
```

Then open http://localhost:3000.

### 2. Ask the Trained Agent

Run this from the project folder:

```python
import sys; sys.path.insert(0, "model")
import numpy as np
from agent import agent_band, load
from hedging import black_scholes

net, _ = load("model/runs/seed1.npz")      # the published agent
price = np.array([100.0])

delta = black_scholes(price, day=31)[1]
low, high = agent_band(net)(31, price, 0.002)   # day 31, 0.20% per trade

print(f"Delta: {100 * delta[0]:.1f} shares")
print(f"Wait while holding {100 * low[0]:.1f} to {100 * high[0]:.1f} shares")
```

```
Delta: 51.4 shares
Wait while holding 46.8 to 56.9 shares
```

### 3. Check the Code

```bash
python3 model/check.py
npm test
```

### 4. Train the Agent

```bash
python3 model/train.py --out my-runs
```

Trains five seeds in parallel, in about 13 minutes on an Apple M4 Pro. Without
`--out`, it replaces the published weights in `model/runs/`.

### 5. Run the Tests

```bash
python3 model/evaluate.py
python3 model/market_test.py path/to/price-files
```

For the harder market:

```bash
python3 model/harder_check.py
python3 model/harder_train.py --out my-runs/harder
python3 model/harder_test.py path/to/price-files --rehearse
```

Training takes about 18 minutes. `--rehearse` uses practice paths and keeps the published result.

`market_test.py` and `harder_test.py` need two free files from Cboe, which are not included:
[SPX_History.csv](https://cdn.cboe.com/api/global/us_indices/daily_prices/SPX_History.csv) and
[VIX_History.csv](https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv).
Put both in one folder. Cboe's terms apply to them.

### 6. Publish New Results

```bash
npm run data -- --model model/runs/export.json
npm run paper
npm run build
```

The finished site is in `out/`, ready for any static host. See [docs/DATA.md](docs/DATA.md)
to load a different agent.

---

## Key Modules

### `hedging.py`

- Simulated prices, Black-Scholes value, delta and gamma
- Delta hedging and the Whalley-Wilmott rule
- The best possible policy, found by dynamic programming

### `agent.py`

- Five inputs: price, time left, delta, gamma and trading cost
- Two outputs: how far the holding may drift below and above delta
- Networks with hand-written gradients

### `train.py`

- PPO with a reward of minus trading cost, minus a penalty on squared daily hedging error
- Picks the best snapshot on validation paths, never on test paths

### `market_test.py`

- One option for every trading day from January 1990 to October 2026
- 95% ranges from resampling blocks of a year

### `engine.ts`

- The same hedging rules in TypeScript, used by the data step and the simulator

---

## Configuration

Change a training setting with `--set`, for one seed or all five:

```bash
python3 model/train.py --seed 0 --out my-runs --set kappa=3 iterations=200
```

| Setting | Meaning | Default |
|---|---|---|
| `kappa` | How much risk matters against cost | 1.5 |
| `iterations` | Rounds of training | 400 |
| `episodes` | Simulated options per round | 4096 |
| `minibatch` | Days per update | 8192 |
| `lr` | Starting learning rate | 0.001 |
| `gae` | Advantage estimation horizon | 0.97 |
| `noise_start`, `noise_end` | Exploration at the start and end | 0.5, 0.15 |

Website name, links and disclaimer are in `lib/site.ts`. To host under a sub-path, build with
`NEXT_PUBLIC_BASE_PATH=/your-path npm run build`.

---

## Troubleshooting

1. **`npm run data` cannot read `export.json`**:
   - The file is about 49 MB, so it is not in the repository
   - Create it first with `python3 model/evaluate.py`

2. **The results on the site disappeared**:
   - `npm run data` without `--model` switches to a stand-in rule and clears the results
   - Run it again with `-- --model model/runs/export.json`

3. **`market_test.py` says "not the published strategies"**:
   - The weights in `model/runs/` were replaced by new training
   - Restore them with `git checkout model/runs`

4. **`npm run paper` cannot find Chrome**:
   - Set its location, for example `CHROME=/usr/bin/google-chrome npm run paper`

---

## Project Status

Research project, January 2027. The [paper](public/paper.pdf) is a technical report. It has not been
peer reviewed or checked by an outside options specialist. Nobody has traded with this agent.

This is research, not investment advice.

---

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
The JetBrains Mono font has its own licence, in `app/fonts`.

---

## Acknowledgments

- Imaki et al. (2021), [No-Transaction Band Network](https://arxiv.org/abs/2103.01775), for the form of the agent's action
- Whalley and Wilmott (1997), [An asymptotic analysis of an optimal hedging model](https://doi.org/10.1111/1467-9965.00034), for the tuned rule
- Schulman et al. (2017), [Proximal Policy Optimization](https://arxiv.org/abs/1707.06347), for the training method
- Buehler et al. (2019), [Deep Hedging](https://doi.org/10.1080/14697688.2019.1571683), for the research field
- Cboe, for the S&P 500 and VIX price history
- Code and text were written with the help of an AI assistant

The full reference list is in the paper.
