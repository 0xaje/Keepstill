import { computePoseTrack } from '../src/core/movement/pose.ts';
import { median } from '../src/core/stats.ts';
import { type Recording } from './recording.ts';
import { type Window, cueWindows, landmarkFrames } from './analysis.ts';

// ---------- move: known movement ----------------------------------------------

export interface MoveTrial { trial: number; expectedMm: number; measured: number | null; note?: string }

export function analyseMove(rec: Recording): { units: 'mm' | 'input units'; trials: MoveTrial[] } {
  const track = computePoseTrack(landmarkFrames(rec));
  const baselines = cueWindows(rec, 'baseline');
  const afters = cueWindows(rec, 'after');
  const settledPart = (w: Window) => {
    const from = Math.max(w.start, w.end - 2000);
    const s = track.samples.filter((p) => p.t >= from && p.t <= w.end);
    return s.length >= 5 ? { x: median(s.map((p) => p.dx)), y: median(s.map((p) => p.dy)) } : null;
  };
  const trials: MoveTrial[] = baselines.map((b) => {
    const trial = b.cue.trial ?? 0;
    const expectedMm = b.cue.stepMm ?? Number.NaN;
    const a = afters.find((x) => x.cue.trial === trial);
    if (!a) return { trial, expectedMm, measured: null, note: 'no after-window' };
    if (track.resets.some((r) => r >= b.start && r <= a.end)) {
      return { trial, expectedMm, measured: null, note: 'face points reset during trial' };
    }
    const p0 = settledPart(b), p1 = settledPart(a);
    if (!p0 || !p1) return { trial, expectedMm, measured: null, note: 'not enough face data' };
    return { trial, expectedMm, measured: Math.hypot(p1.x - p0.x, p1.y - p0.y) };
  });
  return { units: track.inMillimetres ? 'mm' : 'input units', trials };
}

export interface Separation {
  smallMean: number;
  largeMean: number;
  threshold: number;
  /** Share of trials put on the right side of the best threshold. */
  accuracy: number;
  smallSeen: number;
  largeSeen: number;
  total: number;
}

/**
 * Can two step sizes be told apart? Uses the best single threshold.
 * "Seen" means the measured step is at least half the expected step (proposed rule, to review).
 */
export function separateSteps(small: readonly MoveTrial[], large: readonly MoveTrial[]): Separation | null {
  const s = small.map((t) => t.measured).filter((m): m is number => m !== null);
  const l = large.map((t) => t.measured).filter((m): m is number => m !== null);
  if (s.length === 0 || l.length === 0) return null;
  const all = [...s, ...l].sort((a, b) => a - b);
  let best = { threshold: Number.NaN, accuracy: -1 };
  for (let i = 0; i <= all.length; i++) {
    const lo = i === 0 ? all[0]! - 1 : all[i - 1]!;
    const hi = i === all.length ? all.at(-1)! + 1 : all[i]!;
    const th = (lo + hi) / 2;
    const correct = s.filter((v) => v < th).length + l.filter((v) => v >= th).length;
    const acc = correct / all.length;
    if (acc > best.accuracy) best = { threshold: th, accuracy: acc };
  }
  const expS = small[0]?.expectedMm ?? Number.NaN;
  const expL = large[0]?.expectedMm ?? Number.NaN;
  return {
    smallMean: s.reduce((a, b) => a + b, 0) / s.length,
    largeMean: l.reduce((a, b) => a + b, 0) / l.length,
    threshold: best.threshold,
    accuracy: best.accuracy,
    smallSeen: s.filter((v) => v >= expS / 2).length,
    largeSeen: l.filter((v) => v >= expL / 2).length,
    total: s.length + l.length,
  };
}
