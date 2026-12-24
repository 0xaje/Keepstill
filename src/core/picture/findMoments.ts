import { STILL_POSE, type Pose } from './engine.ts';
import { type Moment, type MomentOptions, DEFAULT_MOMENTS } from './undo.ts';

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

export function beforeOf(poses: readonly Pose[], start: number): Pose {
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
