# Design system

Tokens live in `app/globals.css`. One light theme for the whole page.

## Colour

Palette B, Deep Navy. Green and red are kept for gain and loss only, and palettes A and C both use green as the accent. Blue leaves those meanings free.

| Token | Hex | Use | Contrast on page |
|---|---|---|---|
| `page` | #F8FAFC | Background | |
| `surface` | #FFFFFF | Panels, inputs | |
| `sunken` | #F1F5F9 | Toggle track, hover, notes | |
| `ink` | #0F172A | Headlines, values, slider | 17.1:1 |
| `body` | #334155 | Paragraphs | 9.9:1 |
| `muted` | #475569 | Captions, axis text | 7.2:1 |
| `accent` / `agent` | #2563EB | Primary action, the RL agent | 4.9:1 |
| `baseline` | #64748B | Classic delta hedging | 4.6:1 |
| `gain`, `loss` | #059669, #DC2626 | Gain and loss only. Not used yet: no chart shows profit. `gain` is 3.6:1, so never small text | |

Colour follows the strategy, never its rank or whether it is highlighted. Blue and slate also stay apart for colour-blind readers (checked with a CVD simulation), and both are always named in a legend or label.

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

## Space and shape

Tailwind's 4px scale. Sections use `section-y` (72 to 128px). Content is at most 1240px wide. Two radii: 8px for controls, 12px for panels. Hairlines separate; the only shadow is on chart tooltips.

## Charts

- Agent 2.75px in blue, baseline in slate. The highlighted strategy is thicker, and the other fades.
- Dashed means a reference line, or hedging error in the trade-off chart.
- Hairline gridlines, 12px axis text, a unit under every title, one y axis per chart.
- The simulator's axes stay fixed while the cost slider moves, so a taller line really is a bigger cost.
- Hover, touch and arrow keys all move the crosshair. Screen readers hear the value at each day.
- The simulator and trade-off chart have a table view.

## Motion

Lines draw once, sections fade up once, the loop lights in order, and the problem chart follows the scroll. Each shows sequence or change. All of it turns off with reduced motion, and the page is complete without JavaScript, apart from the simulator.

## States

| Component | States |
|---|---|
| Buttons | default, hover, focus, active, disabled (dashed outline with [LINK PENDING]) |
| Slider | default, hover, focus, active |
| Strategy toggle | default, hover, focus, selected |
| Simulator | loading (skeleton), error with retry, loaded |
| Results | filled (figures count up), pending when no agent is loaded |

Icons: Phosphor, regular weight, only where they carry meaning.

## Sharing image

`app/og.png/route.tsx` draws the 1200 x 630 picture at build time from the name in `lib/site.ts` and the loaded agent's data. It repeats the hero: headline, holdings chart, same colours. Numbers are in Geist, because the image renderer cannot read the JetBrains Mono file. If you change the hero headline, change it there too.
