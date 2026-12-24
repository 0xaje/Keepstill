import { median } from '../stats.ts';

export * from './holdOptions.ts';
export * from './evaluateHold.ts';

export interface TraceSample {
  /** Milliseconds. */
  t: number;
  v: number;
  /** Presage's reliable flag for this sample. Missing means not reported (SIMULATED traces). */
  stable?: boolean;
}

export interface BreathHeightOptions {
  /** Moving-average window used only to find breath cycles, ms. */
  detrendMs: number;
  minCycleMs: number;
  maxCycleMs: number;
  minBreaths: number;
}

export const DEFAULT_BREATH_HEIGHT: BreathHeightOptions = {
  detrendMs: 6000,
  minCycleMs: 1500,
  maxCycleMs: 15000,
  minBreaths: 5,
};

export interface BreathHeight {
  /** Median peak-to-trough height of normal breaths, in trace units. */
  height: number;
  breaths: number;
}

/**
 * Normal breath height: median peak-to-trough of whole breath cycles.
 * Cycles are split where the trace crosses its own moving average going up.
 * Returns null when fewer than `minBreaths` clean cycles are found.
 */
export function normalBreathHeight(
  samples: readonly TraceSample[],
  options: BreathHeightOptions = DEFAULT_BREATH_HEIGHT,
): BreathHeight | null {
  if (samples.length < 3) return null;
  const half = options.detrendMs / 2;
  // Moving average with a two-pointer window.
  const centred: number[] = [];
  let lo = 0, hi = 0, sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = samples[i]!.t;
    while (hi < samples.length && samples[hi]!.t <= t + half) sum += samples[hi++]!.v;
    while (samples[lo]!.t < t - half) sum -= samples[lo++]!.v;
    centred.push(samples[i]!.v - sum / (hi - lo));
  }
  const ups: number[] = [];
  for (let i = 1; i < centred.length; i++) {
    if (centred[i - 1]! < 0 && centred[i]! >= 0) ups.push(i);
  }
  const heights: number[] = [];
  for (let k = 1; k < ups.length; k++) {
    const a = ups[k - 1]!, b = ups[k]!;
    const span = samples[b]!.t - samples[a]!.t;
    if (span < options.minCycleMs || span > options.maxCycleMs) continue;
    let min = Infinity, max = -Infinity;
    for (let i = a; i <= b; i++) {
      const v = samples[i]!.v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    heights.push(max - min);
  }
  if (heights.length < options.minBreaths) return null;
  const height = median(heights);
  return height > 0 ? { height, breaths: heights.length } : null;
}
