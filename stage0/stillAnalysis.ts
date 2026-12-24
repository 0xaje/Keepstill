import { computePoseTrack } from '../src/core/movement/pose.ts';
import { OneEuroFilter } from '../src/core/movement/oneEuro.ts';
import { percentile, standardDeviation } from '../src/core/stats.ts';
import { type Recording } from './recording.ts';
import { cueWindows, landmarkFrames } from './analysis.ts';

// ---------- still: camera jitter ----------------------------------------------

export interface StillResult {
  units: 'mm' | 'input units';
  frames: number;
  p95RawShift: number;
  p95SmoothedShift: number;
  jitterSdX: number;
  jitterSdY: number;
  /** Fast wobble: smoothed position minus its own 1 s average, so slow head drift is not counted as camera jitter. */
  p95Jitter: number;
  /** Slow drift of the head itself during the minute (the 1 s average), 95th percentile. */
  p95Drift: number;
  /** Spec: anything below three times the jitter counts as still. */
  stillLimit: number;
  /** Spec goal: camera jitter under about 1 mm for 95% of the time (smoothed, as the product will use). */
  meetsGoal: boolean | null;
}

/** Centred moving average over +-halfMs, for samples sorted by time. */
export function movingAverage(t: number[], v: number[], halfMs: number): number[] {
  const out: number[] = [];
  let lo = 0, hi = 0, sum = 0;
  for (let i = 0; i < t.length; i++) {
    while (hi < t.length && t[hi]! <= t[i]! + halfMs) sum += v[hi++]!;
    while (t[lo]! < t[i]! - halfMs) sum -= v[lo++]!;
    out.push(sum / (hi - lo));
  }
  return out;
}

export function analyseStill(rec: Recording): StillResult | null {
  const w = cueWindows(rec, 'still')[0];
  if (!w) return null;
  const frames = landmarkFrames(rec).filter((f) => f.t >= w.start && f.t <= w.end);
  const track = computePoseTrack(frames);
  if (track.samples.length < 10) return null;
  const fx = new OneEuroFilter();
  const fy = new OneEuroFilter();
  const s = track.samples;
  const t = s.map((p) => p.t);
  const sx = s.map((p) => fx.filter(p.dx, p.t));
  const sy = s.map((p) => fy.filter(p.dy, p.t));
  const smooth = sx.map((x, i) => Math.hypot(x, sy[i]!));
  const slowX = movingAverage(t, s.map((p) => p.dx), 500);
  const slowY = movingAverage(t, s.map((p) => p.dy), 500);
  const sdX = standardDeviation(s.map((p, i) => p.dx - slowX[i]!));
  const sdY = standardDeviation(s.map((p, i) => p.dy - slowY[i]!));
  const p95Jitter = percentile(sx.map((x, i) => Math.hypot(x - slowX[i]!, sy[i]! - slowY[i]!)), 95);
  const p95Smooth = percentile(smooth, 95);
  return {
    p95Jitter,
    p95Drift: percentile(slowX.map((x, i) => Math.hypot(x, slowY[i]!)), 95),
    units: track.inMillimetres ? 'mm' : 'input units',
    frames: track.samples.length,
    p95RawShift: percentile(track.samples.map((s) => s.shift), 95),
    p95SmoothedShift: p95Smooth,
    jitterSdX: sdX,
    jitterSdY: sdY,
    stillLimit: 3 * Math.hypot(sdX, sdY),
    meetsGoal: track.inMillimetres ? p95Jitter < 1 : null,
  };
}
