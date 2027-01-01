import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BandData, HarderTest, MarketTest, RunInfo, SimulationData, TradeoffData } from "./types.ts";

const read = <T,>(file: string) => JSON.parse(readFileSync(join(process.cwd(), "public/data", file), "utf8")) as T;

/** Read at build time, so server-rendered charts use the same file as the simulator. */
export const simulation = read<SimulationData>("simulation.json");
export const tradeoff = read<TradeoffData>("tradeoff.json");
/** Null for the stand-in, and for a model exported without a description of its run. */
export const run = read<RunInfo | null>("run.json");
/** The same agent on real prices. Null unless it is the agent shown on the page. */
export const market = read<MarketTest | null>("market.json");
/** The second agent, trained for changing volatility and jumps. Null when the page shows somebody else's agent. */
export const harder = read<HarderTest | null>("harder.json");

/** The cost level used for every worked example on the page: 0.20% per trade, or the closest available. */
export const exampleLevel = simulation.costLevels.reduce(
  (best, c, i, all) => (Math.abs(c - 0.002) < Math.abs(all[best] - 0.002) ? i : best),
  0,
);

/** The agent's daily range on the example path, for the 3D scenes. */
export const band = read<BandData>("band.json");
