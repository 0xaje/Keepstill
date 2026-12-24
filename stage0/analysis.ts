import { type LandmarkFrame, type Point } from '../src/core/movement/pose.ts';
import { type TraceSample } from '../src/core/breathing/breaths.ts';
import { median, percentile } from '../src/core/stats.ts';
import { type CueLine, type Recording } from './recording.ts';

export * from './summary.ts';
export * from './stillAnalysis.ts';
export * from './moveAnalysis.ts';
export * from './holdAnalysis.ts';

// ---------- time ---------------------------------------------------------------

export interface Clock {
  /** True when SDK sample times and wall-clock receive times share a clock. */
  sameClock: boolean;
  /** Median receive time minus sample time, ms. With a shared clock this is the delay. */
  medianDelayMs: number | null;
  p95DelayMs: number | null;
}

export function clockOf(rec: Recording): Clock {
  const d = rec.packets.filter((p) => p.ts > 0).map((p) => (p.rx - p.ts) / 1000);
  if (d.length === 0) return { sameClock: true, medianDelayMs: null, p95DelayMs: null };
  const m = median(d);
  return { sameClock: Math.abs(m) < 5000, medianDelayMs: m, p95DelayMs: percentile(d, 95) };
}

/** Cue time on the SDK's sample clock, ms. */
export function cueMs(rec: Recording, cue: CueLine, clock = clockOf(rec)): number {
  const t = cue.t / 1000;
  return clock.sameClock || clock.medianDelayMs === null ? t : t - clock.medianDelayMs;
}

export interface Window { start: number; end: number; cue: CueLine }

/** Time spans of every cue with this name. A span ends at the next cue. */
export function cueWindows(rec: Recording, name: string): Window[] {
  const clock = clockOf(rec);
  const lastSample = Math.max(
    rec.landmarks.at(-1)?.t ?? 0, rec.chest.at(-1)?.t ?? 0,
  ) / 1000;
  const out: Window[] = [];
  rec.cues.forEach((c, i) => {
    if (c.name !== name) return;
    const next = rec.cues[i + 1];
    out.push({ start: cueMs(rec, c, clock), end: next ? cueMs(rec, next, clock) : lastSample, cue: c });
  });
  return out;
}

// ---------- conversions --------------------------------------------------------

export function landmarkFrames(rec: Recording): LandmarkFrame[] {
  return rec.landmarks.map((l) => {
    const points: Point[] = [];
    for (let i = 0; i + 1 < l.xy.length; i += 2) points.push({ x: l.xy[i]!, y: l.xy[i + 1]! });
    return { t: l.t / 1000, points, reset: l.reset };
  });
}

export type TraceName = 'chest' | 'belly';

/** A breathing trace in ms, with Presage's reliable flag on each sample. */
export function chestTrace(rec: Recording, which: TraceName = 'chest'): TraceSample[] {
  return (which === 'chest' ? rec.chest : rec.abdomen).map((c) => ({ t: c.t / 1000, v: c.v, stable: c.stable }));
}

/** Validation code active at a time (ms), from the last event at or before it. */
export function codeAt(rec: Recording, tMs: number): number | null {
  let code: number | null = null;
  for (const v of rec.validation) {
    if (v.t / 1000 <= tMs) code = v.code;
    else break;
  }
  return code;
}

export function fraction(xs: readonly boolean[]): number | null {
  if (xs.length === 0) return null;
  return xs.filter(Boolean).length / xs.length;
}

export function rateHz(times: readonly number[]): number | null {
  if (times.length < 2) return null;
  const span = (times.at(-1)! - times[0]!) / 1e6;
  return span > 0 ? (times.length - 1) / span : null;
}
