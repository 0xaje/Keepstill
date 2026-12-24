import { type Pose } from '../picture/engine.ts';
import { findMoments, type Moment } from '../picture/undo.ts';
import { type StillLimits } from './rehearsal.ts';

// ---------- results (spec section 14) ---------------------------------------------------

export interface PartRecord {
  /** One pose per line, in order. Never the video. */
  poses: Pose[];
  /** Seconds each line took. */
  lineSeconds: number;
  /** Time the scan waited because the camera could not see, ms. */
  waitingMs: number;
  /** Time the scan was collecting lines, ms. */
  scanningMs: number;
}

export interface MarkedMoment extends Moment {
  /** When it began, seconds into the part. */
  atSeconds: number;
  /** Biggest estimated shift during or after it, mm. */
  sizeMm: number;
  /** Biggest tilt change, degrees. */
  tiltDeg: number;
  /** True when the head never moved past the limit within one second: a slow drift, not a sudden movement. */
  gradual?: boolean;
}

export function markMoments(
  record: PartRecord,
  limits: Pick<StillLimits, 'shiftLimitMm' | 'tiltLimitDeg'> & { stretchLimit?: number },
  /** Shortest moment kept, seconds. Spec: 150 ms. Body scans check this after joining a hold. */
  minSeconds = 0.15,
): MarkedMoment[] {
  const poses = record.poses;
  // Spec section 14: above the limit for 150 ms or more, grouped within 1 second, in real time.
  const ls = record.lineSeconds > 0 ? record.lineSeconds : 0.2;
  const moments = findMoments(poses, {
    mergeGapLines: Math.max(1, Math.round(1 / ls)),
    // Settled: half a second within half the limits.
    settleLines: Math.max(3, Math.round(0.5 / ls)),
    minLines: Math.max(1, Math.ceil(minSeconds / ls - 1e-9)),
    shiftLimitMm: limits.shiftLimitMm,
    tiltLimitDeg: limits.tiltLimitDeg,
    ...(limits.stretchLimit !== undefined ? { stretchLimit: limits.stretchLimit } : {}),
  });
  return moments.map((m) => {
    // Size is measured from where the person was settled, the same position the limit is checked against.
    const before = m.from ?? (m.startLine > 0 ? poses[m.startLine - 1]! : { dxMm: 0, dyMm: 0, tiltDeg: 0, stretch: 0 });
    let sizeMm = 0;
    let tiltDeg = 0;
    const last = Math.min(poses.length - 1, m.endLine + (m.lasting ? 1 : 0));
    for (let i = m.startLine; i <= last; i++) {
      const p = poses[i]!;
      sizeMm = Math.max(sizeMm, Math.hypot(p.dxMm - before.dxMm, p.dyMm - before.dyMm));
      tiltDeg = Math.max(tiltDeg, Math.abs(p.tiltDeg - before.tiltDeg));
    }
    // Slow drift: within any one second around the moment, the head never moved past the limit.
    const w = Math.max(1, Math.round(1 / ls));
    let step = false;
    for (let i = Math.max(0, m.startLine - w); i <= last && !step; i++) {
      for (let k = i + 1; k <= Math.min(poses.length - 1, i + w); k++) {
        const a = poses[i]!, b = poses[k]!;
        if (Math.hypot(b.dxMm - a.dxMm, b.dyMm - a.dyMm) > limits.shiftLimitMm || Math.abs(b.tiltDeg - a.tiltDeg) > limits.tiltLimitDeg) { step = true; break; }
      }
    }
    return { ...m, atSeconds: m.startLine * record.lineSeconds, sizeMm, tiltDeg, gradual: !step };
  });
}
