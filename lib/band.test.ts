import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { bandAt } from "./band.ts";
import { deltaPositions } from "./engine.ts";
import type { BandData, SimulationData } from "./types.ts";

const read = <T,>(f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), "utf8")) as T;
const sim = read<SimulationData>("simulation.json");
const edges = read<BandData>("band.json");
const path = sim.paths[0];
const held = path.policy[sim.costLevels.indexOf(edges.cost)];

test("the daily edges reproduce the published holdings", () => {
  let h = 0;
  for (let i = 0; i < edges.low.length; i++) {
    h = Math.min(Math.max(h, edges.low[i]), edges.high[i]);
    assert.ok(Math.abs(h - held[i]) < 2e-4, `day ${i}: ${h} against ${held[i]}`);
  }
});

test("between two days the ball only moves when an edge reaches it", () => {
  const d = { low: edges.low, high: edges.high, held, delta: deltaPositions(path.prices, sim.option) };
  for (let t = 0; t <= 62; t += 0.05) {
    const s = bandAt(d, t);
    assert.ok(s.held >= s.low - 2e-4 && s.held <= s.high + 2e-4, `outside the band at ${t}`);
    const day = Math.floor(t);
    if (held[day] === held[Math.min(day + 1, 62)]) assert.ok(Math.abs(s.held - held[day]) < 2e-4, `moved while waiting at ${t}`);
  }
});
