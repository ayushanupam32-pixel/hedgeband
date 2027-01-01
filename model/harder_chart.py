"""
The cost and error chart for the harder market, drawn from the result file.

    python3 model/harder_chart.py [result.json] [chart.svg]
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BLUE, SLATE, INK, GRID, MUTED = "#1e40af", "#64748b", "#0f172a", "#e2e8f0", "#475569"
W, H, LEFT, RIGHT, TOP, BOTTOM = 860, 520, 64, 24, 92, 62


def main(source, target):
    r = json.loads(source.read_text())
    m = r["markets"]["main"]
    delta = {k: v for k, v in m["delta"].items() if k in ("1", "2", "3", "5")}
    marks = list(delta.values()) + m["agent"]
    x0, x1 = 5 * (min(p[0] for p in m["agent"]) // 5), 5 * (max(p[0] for p in marks) // 5 + 1)
    y0 = 5 * (min(p[1] for p in m["best"]) // 5) - 5
    y1 = 5 * (max(p[1] for p in marks) // 5 + 1)
    X = lambda v: LEFT + (v - x0) / (x1 - x0) * (W - LEFT - RIGHT)
    Y = lambda v: H - BOTTOM - (v - y0) / (y1 - y0) * (H - TOP - BOTTOM)
    inside = lambda c: sorted(p for p in c if x0 <= p[0] <= x1 and p[1] <= y1)
    line = lambda c, color, width, dash="": (
        f'<path d="M{" L".join(f"{X(a):.1f} {Y(b):.1f}" for a, b in inside(c))}" fill="none" stroke="{color}" '
        f'stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round"{f" stroke-dasharray={chr(34)}{dash}{chr(34)}" if dash else ""}/>')
    dot = lambda p, color, size: f'<circle cx="{X(p[0]):.1f}" cy="{Y(p[1]):.1f}" r="{size}" fill="{color}" stroke="#fff" stroke-width="1.5"/>'
    text = lambda x, y, t, color=MUTED, size=13, anchor="start", weight=400: (
        f'<text x="{x:.1f}" y="{y:.1f}" fill="{color}" font-size="{size}" text-anchor="{anchor}" font-weight="{weight}">{t}</text>')

    parts = [f'<rect width="{W}" height="{H}" fill="#fff"/>']
    for v in range(int(y0), int(y1) + 1, 10 if y1 - y0 > 40 else 5):
        parts += [f'<path d="M{LEFT} {Y(v):.1f}H{W - RIGHT}" stroke="{GRID}"/>', text(LEFT - 10, Y(v) + 4, f"${v}", anchor="end")]
    for v in range(int(x0), int(x1) + 1, 5):
        parts.append(text(X(v), H - BOTTOM + 20, f"${v}", anchor="middle"))
    parts += [text((LEFT + W - RIGHT) / 2, H - 14, "Trading cost per option", anchor="middle"),
              text(LEFT - 46, TOP - 14, "Hedging error per option (lower is better)")]
    textbook, informed = m["rules"][r["textbookRule"]], m["rules"][r["strongestRule"]]
    parts += [line(textbook, SLATE, 2), line(informed, SLATE, 2, "7 5"), line(m["best"], MUTED, 1.5, "1.5 4"), line(m["agent"], BLUE, 2.5)]
    parts += [dot(p, BLUE, 4.5) for p in m["agent"]] + [dot(p, MUTED, 4.5) for p in delta.values()]
    names = {"1": "Delta hedging every day", "2": "Delta hedging every 2 days", "3": "every 3 days", "5": "every 5 days"}
    for k, p in delta.items():
        last = k == "1"
        parts.append(text(X(p[0]) + (6 if last else 10), Y(p[1]) + (22 if last else 4), names[k], INK, anchor="end" if last else "start"))
    key = [("RL agent", BLUE, 2.5, ""), ("Whalley-Wilmott, textbook", SLATE, 2, ""),
           ("Whalley-Wilmott, fully informed", SLATE, 2, "7 5"), ("Best possible", MUTED, 1.5, "1.5 4")]
    x = LEFT - 46
    for name, color, width, dash in key:
        parts += [f'<path d="M{x} 28h26" stroke="{color}" stroke-width="{width}"{f" stroke-dasharray={chr(34)}{dash}{chr(34)}" if dash else ""}/>',
                  text(x + 34, 32, name, INK)]
        x += 34 + 7.1 * len(name) + 24
    parts.append(text(LEFT - 46, 54, f'Simulated: changing volatility and jumps, {m["paths"]:,} unseen paths, 0.20% per trade, 100 shares. Axes do not start at zero.', size=12))
    label = "Trading cost against hedging error for the RL agent, two Whalley-Wilmott rules, the best possible rule and delta hedging"
    target.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="{label}" '
                      f'font-family="Inter, -apple-system, Segoe UI, Helvetica, Arial, sans-serif">' + "".join(parts) + "</svg>\n")


if __name__ == "__main__":
    given = [Path(a) for a in sys.argv[1:]]
    main(given[0] if given else ROOT / "model/runs/harder/result.json", given[1] if len(given) > 1 else ROOT / "images/harder-market.svg")
