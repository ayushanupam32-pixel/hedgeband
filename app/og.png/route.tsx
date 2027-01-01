/**
 * The picture shown when someone shares the link. Drawn at build time from the
 * site's own name and data, so renaming the project or loading another agent
 * updates it. A route named og.png keeps its file extension in a static export.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { exampleLevel, simulation } from "@/lib/data";
import { deltaPositions, evaluate } from "@/lib/engine";
import { percent } from "@/lib/format";
import { shareImage, site } from "@/lib/site";

export const dynamic = "force-static";

const INK = "#0f172a";
const MUTED = "#475569";
const AGENT = "#2563eb";
const BASELINE = "#64748b";

const { width, height } = shareImage;
const MARGIN = 72;
const TOP = 404;
const FLOOR = 590;

/** Holdings as a stepped line across the full width. */
function steps(held: number[], most: number) {
  const x = (day: number) => ((day / held.length) * width).toFixed(1);
  const y = (h: number) => (FLOOR - (h / most) * (FLOOR - TOP)).toFixed(1);
  return held.map((h, i) => `${i ? "V" : `M0,`}${y(h)}H${x(i + 1)}`).join("");
}

const font = (weight: string) => readFile(join(process.cwd(), `node_modules/geist/dist/fonts/geist-sans/Geist-${weight}.ttf`));

export async function GET() {
  const { option, costLevels, paths, policy } = simulation;
  const cost = costLevels[exampleLevel];
  const classic = deltaPositions(paths[0].prices, option);
  const agent = paths[0].policy[exampleLevel];
  const trades = (held: number[]) => evaluate(paths[0].prices, held, cost, option).trades.length;
  const most = Math.max(...classic, ...agent);
  const [medium, semibold] = await Promise.all([font("Medium"), font("SemiBold")]);

  const key = (color: string, name: string, held: number[]) => (
    <div style={{ display: "flex", alignItems: "center", marginRight: 44 }}>
      <div style={{ width: 36, height: color === AGENT ? 7 : 5, borderRadius: 4, background: color, marginRight: 14 }} />
      <div style={{ color: INK }}>{`${name}: ${trades(held)} trades`}</div>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f8fafc", fontFamily: "Geist", padding: `52px ${MARGIN}px` }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 34, fontWeight: 600, letterSpacing: -1, color: INK }}>
          <svg width="36" height="36" viewBox="0 0 22 22" style={{ marginRight: 15 }}>
            <rect x="1" y="9" width="4" height="12" rx="1" fill={INK} />
            <rect x="6.5" y="9" width="4" height="12" rx="1" fill={INK} />
            <rect x="12" y="2" width="4" height="19" rx="1" fill={AGENT} />
            <rect x="17.5" y="9" width="4" height="12" rx="1" fill={INK} />
          </svg>
          {site.name}
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 36, marginLeft: -4, fontSize: 83, fontWeight: 600, lineHeight: 1.02, letterSpacing: -3.4, whiteSpace: "nowrap", color: INK }}>
          <div>Stay hedged.</div>
          <div>Trade only when it’s worth it.</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 32, fontSize: 27, fontWeight: 500 }}>
          {key(BASELINE, "Classic", classic)}
          {key(AGENT, policy.short, agent)}
          <div style={{ marginLeft: "auto", color: MUTED, fontSize: 21, whiteSpace: "nowrap" }}>{`Shares held, simulated at ${percent(cost)} cost`}</div>
        </div>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <path d={`M0,${FLOOR}H${width}`} stroke="#cbd5e1" strokeWidth="2" />
          <path d={steps(classic, most)} fill="none" stroke={BASELINE} strokeWidth="4" strokeLinejoin="round" />
          <path d={steps(agent, most)} fill="none" stroke={AGENT} strokeWidth="7" strokeLinejoin="round" />
        </svg>
      </div>
    ),
    { width, height, fonts: [{ name: "Geist", data: medium, weight: 500, style: "normal" }, { name: "Geist", data: semibold, weight: 600, style: "normal" }] },
  );
}
