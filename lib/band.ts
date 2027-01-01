/** One moment in the life of the band, in shares per share of option. */
export interface BandMoment { low: number; high: number; held: number; delta: number }
export interface BandSeries { low: number[]; high: number[]; held: number[]; delta: number[] }

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * The band at any time between two closes. The market slides the edges, and the holding moves only when an edge
 * reaches it. At a whole day this is exactly the published holding.
 */
export function bandAt(s: BandSeries, t: number): BandMoment {
  const last = s.low.length - 1;
  const day = Math.min(Math.max(Math.floor(t), 0), last);
  const next = Math.min(day + 1, last);
  const k = Math.min(Math.max(t - day, 0), 1);
  const low = mix(s.low[day], s.low[next], k);
  const high = mix(s.high[day], s.high[next], k);
  return { low, high, held: Math.min(Math.max(s.held[day], low), high), delta: mix(s.delta[day], s.delta[next], k) };
}
