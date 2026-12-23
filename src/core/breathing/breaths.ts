// Breath height and breath-hold judgement from the chest trace (spec section 10).
// No Electron, React or Presage imports. Every number here is a starting value to tune.

import { median } from '../stats.ts';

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

export interface HoldOptions {
  /** How late the chest trace arrives compared with the real chest, ms. Measured on the first real run: about 1 s. */
  delayMs: number;
  /** Time allowed after "hold" (plus the delay) for the end of the breath out to pass, ms. */
  settleMs: number;
  /** Window over which variation is measured, ms. */
  windowMs: number;
  /** Below this fraction of normal height (after removing the slide) the chest counts as held. */
  holdFraction: number;
  /** Above this fraction a breath is marked. The gap between the two stops flickering. */
  breathFraction: number;
  /** A gap in the trace longer than this makes the hold "not seen", ms. */
  maxGapMs: number;
  /**
   * Share of judged samples Presage must mark reliable. Below it the hold is "not seen (unsure)".
   * Real runs on 22 Dec: correct results came with 100% reliable, wrong ones with 0 to 44%.
   */
  minReliable: number;
}

export const DEFAULT_HOLD: HoldOptions = {
  delayMs: 1000,
  settleMs: 2000,
  windowMs: 2000,
  holdFraction: 0.3,
  breathFraction: 0.45,
  maxGapMs: 300,
  minReliable: 0.8,
};

export type HoldResult =
  | { result: 'kept'; heldMs: number }
  | { result: 'breath'; breathAtMs: number }
  | { result: 'not_seen'; reason: 'gap' | 'too_short' | 'unclear' | 'unsure' };

/**
 * Height of what is left in one window after removing its straight-line slide.
 * Presage's chest trace is filtered: a held breath slides smoothly back toward zero instead of staying flat.
 * A real breath bends the line, so it is left over after the straight line is taken out.
 */
export function wobble(samples: readonly TraceSample[], from: number, to: number): number {
  let n = 0, st = 0, sv = 0;
  for (let i = from; i <= to; i++) { n++; st += samples[i]!.t; sv += samples[i]!.v; }
  const mt = st / n, mv = sv / n;
  let num = 0, den = 0;
  for (let i = from; i <= to; i++) {
    const dt = samples[i]!.t - mt;
    num += dt * (samples[i]!.v - mv);
    den += dt * dt;
  }
  const k = den > 0 ? num / den : 0;
  let min = Infinity, max = -Infinity;
  for (let i = from; i <= to; i++) {
    const r = samples[i]!.v - mv - k * (samples[i]!.t - mt);
    if (r < min) min = r;
    if (r > max) max = r;
  }
  return max - min;
}

/**
 * Judge one hold between `startMs` (the "hold" command) and `endMs` (the release), in real time.
 * The trace is read `delayMs` later, because it arrives late. Every window from the end of the settling
 * time to the release must be still for "kept". Any window with a breath-sized wobble marks a breath.
 * Anything in between is "not seen" (unclear), never "kept". When Presage itself marks most of the judged trace
 * unreliable, the hold is "not seen" (unsure) and is not judged at all. A hold the camera could not judge is
 * "not seen", never "missed".
 */
export function evaluateHold(
  samples: readonly TraceSample[],
  normalHeight: number,
  startMs: number,
  endMs: number,
  options: HoldOptions = DEFAULT_HOLD,
): HoldResult {
  if (!(normalHeight > 0)) throw new RangeError('evaluateHold: normal height must be positive');
  const from = startMs + options.delayMs + options.settleMs;
  const to = endMs + options.delayMs;
  if (to - from <= options.windowMs) return { result: 'not_seen', reason: 'too_short' };
  const inside = samples.filter((s) => s.t >= from && s.t <= to);
  if (inside.length < 2) return { result: 'not_seen', reason: 'gap' };
  let prev = from;
  for (const s of inside) {
    if (s.t - prev > options.maxGapMs) return { result: 'not_seen', reason: 'gap' };
    prev = s.t;
  }
  if (to - prev > options.maxGapMs) return { result: 'not_seen', reason: 'gap' };
  const reliable = inside.filter((s) => s.stable !== false).length / inside.length;
  if (reliable < options.minReliable) return { result: 'not_seen', reason: 'unsure' };

  const holdLimit = options.holdFraction * normalHeight;
  const breathLimit = options.breathFraction * normalHeight;
  let allStill = true;
  let judged = 0;
  let lo = 0;
  for (let i = 0; i < inside.length; i++) {
    const t = inside[i]!.t;
    if (t - from < options.windowMs) continue;
    while (inside[lo]!.t < t - options.windowMs) lo++;
    const w = wobble(inside, lo, i);
    judged++;
    if (w > breathLimit) return { result: 'breath', breathAtMs: t - options.delayMs - startMs };
    if (w >= holdLimit) allStill = false;
  }
  // Never "kept" without at least one judged window.
  if (judged === 0) return { result: 'not_seen', reason: 'too_short' };
  if (allStill) return { result: 'kept', heldMs: to - from };
  return { result: 'not_seen', reason: 'unclear' };
}
