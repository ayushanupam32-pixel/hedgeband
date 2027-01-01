# Loading a trained agent

The simulator and the results section read `public/data/simulation.json` and `public/data/run.json`. They hold the agent trained in `model/`. To replace it with a different one:

```bash
npm run data -- --model path/to/export.json
npm run build
```

`npm run data` without arguments goes back to the stand-in rule and clears the results.

## Export format

Export the price paths and the agent's holdings. Do not export costs or errors: `lib/engine.ts` calculates them the same way for both strategies.

```json
{
  "option": { "spot": 100, "strike": 100, "volatility": 0.2, "days": 63, "daysPerYear": 252 },
  "costLevels": [0, 0.001, 0.002, 0.003, 0.005],
  "paths": [
    {
      "prices": [100, 99.41, "... days + 1 values"],
      "policy": [[0.52, 0.52, "... days values"], "... one list per cost level"]
    }
  ]
}
```

- `costLevels`: share of trade value, so 0.002 is 0.20%. Keep them evenly spaced, because the slider steps through them.
- `policy[c][t]`: shares held per share of option from day `t` to `t + 1`, at cost level `c`. 0.52 means 52 shares per contract.
- At least 100 paths. Averages use all of them, and the first 24 appear in the simulator.
- Use test paths the agent never saw in training.

The importer checks the shape of the file and names the first problem it finds.

### Optional: `run`

`run` describes how the agent was trained and tested. `model/evaluate.py` writes it, and `RunInfo` in `lib/types.ts` lists its fields. It fills the test conditions, the training details and the two comparison tables. Leave it out and those places show [RESULT PENDING] or [CONFIRM], so one agent's conditions never appear beside another agent's figures.

### The real-price test

`model/market_test.py` writes `model/runs/market.json`. `npm run data` copies it to `public/data/market.json` only when it publishes the agent in `model/`, because the test belongs to that agent. With any other export the real-price part disappears from the page.

### The harder market

`model/harder_test.py` writes `model/runs/harder/result.json`. `npm run data` copies the parts the site and the paper need to `public/data/harder.json`, under the same condition. With any other export the "harder market" section disappears.

## What changes on the page

- The figures and charts in section 6 are recalculated from the holdings in the file.
- The "State, action and reward" panel in `components/sections/Evidence.tsx` describes the agent in `model/`. Rewrite it if yours works differently.

## What it assumes

- One short European call, zero interest rates, one decision a day, and proportional costs on entry, every change and the final unwind.
- Classic delta hedging uses the constant `volatility` above.
- Captions say "simulated". If your paths are historical prices, change that wording in `components/sections/Story.tsx` and `Evidence.tsx`, and the disclaimer in `lib/site.ts`.
- If your model uses different conventions, change `lib/engine.ts` first. Otherwise the site's numbers will not match your paper.

The trade-off chart (section 3) is classic hedging only and does not depend on your model.
