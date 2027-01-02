# Design system

Tokens live in `app/globals.css`. One light theme for the whole page.

## Colour

Institutional Slate and Deep Cobalt: one blue, slate greys, white panels. Cobalt means the RL agent: its lines, dots and highlights, and the primary buttons. Nothing else uses it, apart from the tall bar in the logo and the small marker in the header that shows where you are on the page. Links and focus rings are ink, links with an underline. Every rule the agent is compared with is slate, told apart by line style. Green and red are kept for gain and loss only, and blue leaves those meanings free.

| Token | Hex | Use | Contrast on page |
|---|---|---|---|
| `page` | #F7F8FA | Background | |
| `surface` | #FFFFFF | Panels, inputs | |
| `sunken` | #F1F5F9 | Toggle track, hover, notes | |
| `ink` | #0F172A | Headlines, values, slider | 16.8:1 |
| `body` | #475569 | Secondary text: paragraphs | 7.1:1 |
| `muted` | #64748B on white panels, #475569 on grey | Captions, axis text, small notes | 4.8:1 on white |
| `accent` / `agent` | #1E40AF | Primary action, the RL agent | 8.2:1 |
| `accent-hover` | #1E3A8A | Hovered primary button | |
| `baseline` | #64748B | Classic delta hedging. Lines and marks, not small text | 4.5:1 |
| `baseline-strong` | #475569 | The best possible rule, delta hedging dots, zero lines | 7.1:1 |
| `line-hover` | #94A3B8 | The border of a control under the pointer, slider marks | |
| `gain`, `loss` | #15803D, #B91C1C | Gain and loss only. Not used yet: no chart shows profit | 4.7:1, 6.1:1 |

`muted` has two values because #64748B on the grey page is 4.48:1, just under the 4.5:1 that small text needs. `.panel` sets the lighter one; `.tile` and `.bg-sunken` set the darker one again.

Colour follows the strategy, never its rank or whether it is highlighted. Blue and slate also stay apart for colour-blind readers (checked with a CVD simulation), and both are always named in a legend or label. Cobalt is also darker than slate, so they differ in black and white.

In the 3D scenes the band is anodised metal, not a flat fill: #1E43BB under a clear coat in `components/band/engine.ts`, lit by the same studio as the steel. On screen it averages close to #1E40AF, with blue reflections and silver along its edges. If you change the accent, change this too, then redraw the four still pictures in `public/band`.

## Type

Geist for text, JetBrains Mono for numbers. Both are self-hosted.

| Class | Size | Use |
|---|---|---|
| `display` | 42 to 84px, 600, -0.04em | Hero and closing |
| `headline` | 32 to 54px, 600, -0.033em | Section headings |
| `title` | 20px, 600 | Sub-headings |
| `lede` | 17 to 20px, max 60 characters | Section introductions |
| base | 17px, line height 1.6 | Body |
| `figure-note` | 14px | Captions and sources |
| `num` | JetBrains Mono, tabular | Every figure in a chart, table or readout |

Digits are tabular everywhere, so a changing number never pushes its neighbours. Only headlines, the reference list and the dated correction note opt out. The simulator's day table has set column widths for the same reason.

## Space and shape

Tailwind's 4px scale. Sections use `section-y` (72 to 128px). Content is at most 1240px wide. Two radii: 8px for controls, 12px for panels and the tiles inside them. The one exception is the header, a pill whose buttons are pills too. Hairlines (#E2E8F0) separate. White panels carry one almost invisible shadow (1px down, 2px soft, 4% ink). The header and chart tooltips float, so theirs is a little wider, and never heavier than 12% ink.

The header floats 12px below the top edge (8px on phones), as wide as the panels, and takes no room in the page. `--bar` in `app/globals.css` is where it ends; keep anything fixed below that line. A 2px cobalt marker shows the current section: under the word in the bar, beside it in the phone menu. It is drawn over the link, so no link changes size. `LINK` in `components/Nav.tsx` says which link each section belongs to. Its phone menu opens inside the same shape. Under 385px wide the logo shows without its name.

`tile` holds one small result or limit inside a white panel: `page` fill, hairline, 20px padding, 12 to 16px apart. Tiles line up with the text and charts of their panel. The page itself is the same colour, so a tile never sits directly on the page.

## Charts

- Agent 2.75px in blue, baseline in slate. The highlighted strategy is thicker, and the other is thinner and slightly lighter. Its name is ink in the chart keys, and its table column has a line in its colour.
- Dashed means a reference line, or hedging error in the trade-off chart.
- Axes, gridlines, crosshair, key and tooltip are shared pieces in `components/charts/kit.tsx`. Gridlines are 1px, neutral and snapped to whole pixels. Axis numbers are 12px mono, axis names 13px sans, legends and units 14px. A unit under every title, one y axis per chart.
- The simulator's axes stay fixed while the cost slider moves, so a taller line really is a bigger cost.
- Hover, touch and arrow keys all move the crosshair. The axis shows round numbers and the tooltip exact ones, right-aligned in one column. Screen readers hear the value at each day.
- The simulator and trade-off chart have a table view.

## Motion

Lines draw once, sections fade up once, the loop lights in order, and the problem chart follows the scroll. Each shows sequence or change. All of it turns off with reduced motion, and the page is complete without JavaScript, apart from the simulator.

## States

| Component | States |
|---|---|
| Buttons | default, hover, focus, active, disabled (dashed outline with [LINK PENDING]) |
| Slider | default, hover (soft ring), focus, active |
| Header link | default, hover, focus, current section |
| Accordion | closed, open, hover, focus, active |
| Strategy toggle | default, hover, focus, selected |
| Simulator | loading (skeleton), error with retry, loaded |
| Results | filled (figures count up), pending when no agent is loaded |

Icons: Phosphor, regular weight, only where they carry meaning.

## Sharing image

`app/og.png/route.tsx` draws the 1200 x 630 picture at build time from the name in `lib/site.ts` and the loaded agent's data. It repeats the hero: headline, holdings chart, same colours. Numbers are in Geist, because the image renderer cannot read the JetBrains Mono file. If you change the hero headline, change it there too.
