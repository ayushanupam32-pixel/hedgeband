# Story map

One idea per section. Someone who reads only the headlines should still get the story.

| # | Section | Headline | Job | Main visual |
|---|---|---|---|---|
| 1 | Hero | Stay hedged. Trade only when it's worth it. | Say what we do in 10 seconds | Shares held: one line moves daily, the other rarely |
| 2 | Problem | Every hedge has a price. | Explain options and hedging, show costs pile up | Price chart that plays as you scroll, with a running bill |
| 3 | Trade-off | Trade too often and you overpay. Too rarely and you're exposed. | Show why there is no easy fix | Cost and error curves with a draggable marker |
| 4 | Approach | An agent that learns when to act. | Explain reinforcement learning in plain words | Five-part loop that lights up in order |
| 5 | Simulator | Raise the cost of trading. Watch what changes. | The thing people remember | Cost slider, strategy toggle, three linked charts |
| 6 | Results | Measured against the classic method. | Proof, with its test conditions: first on simulated prices, then on real ones | Four figures and three charts, then one large figure and a chart for real prices |
| 7 | Method | The full method, open to inspection. | Depth for experts, skippable for others | Six closed panels with the maths |
| 8 | Uses | For people who carry option risk. | Help visitors place themselves | Trades made at each cost level |
| 9 | Closing | See how it works. Then check our work. | One clear next step | Buttons |

Section 6 shows the higher hedging error beside the lower cost, at the same size. Leaving it out would make the agent look better than it is.

Jargon is explained where it first appears: option, hedging and delta hedging (2), hedging error (3), reinforcement learning (4).

Every worked example (sections 1, 2, 4 and the simulator's opening view) uses the same simulated price path at 0.20% per trade, so the numbers agree from section to section. Only the real-price part of section 6 uses market data, and it says so. It is the first of the 10,000 test paths, not a chosen one.
