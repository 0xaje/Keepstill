// Movement moments, "undo this moment" and which moments changed the picture most
// (SPEC section 11). Works only on the stored pose of each line.

import { buildPicture, STILL_POSE, type Pose, type SpectrumCache } from './engine.ts';

export interface Moment {
  /** First and last line of the moment, inclusive. */
  startLine: number;
  endLine: number;
  /** True when the person ended up in a new position (a slip that stays). */
  lasting: boolean;
  /** Position change that stays after the moment (zero when not lasting). */
  slip: Pose;
  /** Where the person was settled before the moment. Movement size is measured from here. */
  from?: Pose;
}

export interface MomentOptions {
  /** Shift that counts as movement, mm. SPEC: three times the camera jitter. Starting value. */
  shiftLimitMm: number;
  tiltLimitDeg: number;
  /** Breathing stretch that counts as a breath during a hold. Starting value. */
  stretchLimit: number;
  /** Lines a new position must hold to count as settled. */
  settleLines: number;
  /**
   * Settled means those lines stay within this share of the limits of each other. With the full limit
   * (before 22 Dec), a head still moving counted as settled after one line, and slow drift became many
   * one-line "movements" (found by the stage 5 hand check on a live run).
   */
  steadyFraction: number;
  /** Moments closer than this many lines are one moment (SPEC: grouped within 1 second). */
  mergeGapLines: number;
  /** Moments shorter than this many lines are dropped (SPEC: 150 ms or more). */
  minLines: number;
}

export const DEFAULT_MOMENTS: MomentOptions = {
  shiftLimitMm: 0.5,
  tiltLimitDeg: 0.3,
  stretchLimit: 0.004,
  settleLines: 3,
  steadyFraction: 0.5,
  mergeGapLines: 6,
  minLines: 1,
};

function differs(a: Pose, b: Pose, o: MomentOptions): boolean {
  return (
    Math.hypot(a.dxMm - b.dxMm, a.dyMm - b.dyMm) > o.shiftLimitMm ||
    Math.abs(a.tiltDeg - b.tiltDeg) > o.tiltLimitDeg ||
    Math.abs(a.stretch - b.stretch) > o.stretchLimit
  );
}

function near(a: Pose, b: Pose, o: MomentOptions): boolean {
  const f = o.steadyFraction;
  return (
    Math.hypot(a.dxMm - b.dxMm, a.dyMm - b.dyMm) <= o.shiftLimitMm * f &&
    Math.abs(a.tiltDeg - b.tiltDeg) <= o.tiltLimitDeg * f &&
    Math.abs(a.stretch - b.stretch) <= o.stretchLimit * f
  );
}

function minus(a: Pose, b: Pose): Pose {
  return { dxMm: a.dxMm - b.dxMm, dyMm: a.dyMm - b.dyMm, tiltDeg: a.tiltDeg - b.tiltDeg, stretch: 0 };
}

function beforeOf(poses: readonly Pose[], start: number): Pose {
  return start > 0 ? poses[start - 1]! : STILL_POSE;
}

function finish(poses: readonly Pose[], start: number, end: number, o: MomentOptions, from: Pose): Moment {
  const before = beforeOf(poses, start);
  const after = poses[Math.min(end + 1, poses.length - 1)]!;
  const lasting = end < poses.length - 1 && differs(after, before, o);
  return { startLine: start, endLine: end, lasting, slip: lasting ? minus(after, before) : { ...STILL_POSE }, from: { ...from } };
}

/** Find movement moments in the per-line poses. */
export function findMoments(poses: readonly Pose[], options: Partial<MomentOptions> = {}): Moment[] {
  const o = { ...DEFAULT_MOMENTS, ...options };
  const n = poses.length;
  const raw: [number, number, Pose][] = [];
  let settled: Pose = n > 0 ? poses[0]! : STILL_POSE;
  const steadyFrom = (j: number) => {
    if (j + o.settleLines > n) return false;
    for (let k = j + 1; k < j + o.settleLines; k++) if (!near(poses[k]!, poses[j]!, o)) return false;
    return true;
  };
  let i = 0;
  while (i < n) {
    if (!differs(poses[i]!, settled, o)) { i++; continue; }
    const start = i;
    let j = i;
    for (;;) {
      if (j >= n) { raw.push([start, n - 1, settled]); i = n; break; }
      if (!differs(poses[j]!, settled, o)) { raw.push([start, j - 1, settled]); i = j; break; }
      if (steadyFrom(j)) { raw.push([start, j, settled]); settled = poses[j]!; i = j + 1; break; }
      j++;
    }
  }
  const merged: [number, number, Pose][] = [];
  for (const m of raw) {
    const last = merged.at(-1);
    if (last && m[0] - last[1] - 1 <= o.mergeGapLines) last[1] = m[1];
    else merged.push([m[0], m[1], m[2]]);
  }
  // A moment that ends back where it began does not include the first line after it.
  for (const m of merged) {
    // Compared with where the person was settled, the same place the moment was found from.
    while (m[1] > m[0] && !differs(poses[m[1]]!, m[2], o)) m[1]--;
  }
  // Very short moments are dropped as noise, but never one where the person ended up somewhere new:
  // a sudden shift that stays is real even when it took less than one line.
  return merged.map(([s, e, from]) => finish(poses, s, e, o, from)).filter((m) => m.endLine - m.startLine + 1 >= o.minLines || m.lasting);
}

/**
 * Remove one moment: its lines take the pose just before it, and a lasting slip is
 * also removed from every line after it. Returns new poses; the input is not changed.
 */
export function undoMoment(poses: readonly Pose[], m: Moment): Pose[] {
  const out = poses.map((p) => ({ ...p }));
  const before = beforeOf(poses, m.startLine);
  for (let i = m.startLine; i <= m.endLine && i < out.length; i++) out[i] = { ...before };
  if (m.lasting) {
    for (let i = m.endLine + 1; i < out.length; i++) {
      const p = out[i]!;
      out[i] = { dxMm: p.dxMm - m.slip.dxMm, dyMm: p.dyMm - m.slip.dyMm, tiltDeg: p.tiltDeg - m.slip.tiltDeg, stretch: p.stretch };
    }
  }
  return out;
}

/** Remove several moments (latest first, so earlier slips are removed from everything after them). */
export function undoMoments(poses: readonly Pose[], moments: readonly Moment[]): Pose[] {
  let out = poses.map((p) => ({ ...p }));
  for (const m of [...moments].sort((a, b) => b.startLine - a.startLine)) out = undoMoment(out, m);
  return out;
}

/** Difference between two pictures as normalised RMS: RMS(a - b) / RMS(reference). */
export function pictureDifference(a: Float32Array, b: Float32Array, reference: Float32Array): number {
  if (a.length !== b.length || a.length !== reference.length) throw new RangeError('pictures differ in size');
  let d = 0, r = 0;
  for (let i = 0; i < a.length; i++) {
    d += (a[i]! - b[i]!) ** 2;
    r += reference[i]! ** 2;
  }
  return r > 0 ? Math.sqrt(d / r) : 0;
}

export interface RankedMoment {
  moment: Moment;
  /** Picture difference with and without this moment. Shown as an order only, never a percentage. */
  effect: number;
}

/** Undo each moment in turn and rank them by how much the picture changed. */
export function rankMoments(cache: SpectrumCache, poses: readonly Pose[], moments: readonly Moment[]): RankedMoment[] {
  const actual = buildPicture(cache, poses);
  return moments
    .map((moment) => ({ moment, effect: pictureDifference(actual, buildPicture(cache, undoMoment(poses, moment)), actual) }))
    .sort((a, b) => b.effect - a.effect);
}
