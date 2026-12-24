import { median } from '../stats.ts';
import { type Point, STABLE_POINT_INDICES, fitSimilarity, pickPoints, irisWidth, mmPerUnit } from './pose.ts';

export interface LandmarkFrame {
  /** Milliseconds. */
  t: number;
  points: readonly Point[];
  reset?: boolean;
}

export interface PoseSample {
  t: number;
  /** Shift in mm when the scale is known, otherwise in input units. */
  dx: number;
  dy: number;
  /** Size of the shift, same units as dx and dy. */
  shift: number;
  tiltDeg: number;
  scale: number;
}

export interface PoseTrack {
  samples: PoseSample[];
  /** True when dx/dy are millimetres (iris points were present). */
  inMillimetres: boolean;
  /** Millimetres per input unit used, or null. */
  mmPerUnit: number | null;
  /** Times (ms) where a new reference was taken because the SDK reset the points. */
  resets: number[];
  /** Frames skipped because the stable points were missing. */
  skipped: number;
}

/**
 * Head pose over time against a reference averaged over the first `referenceMs`
 * of frames (spec: one second). A reset frame starts a new reference.
 */
export function computePoseTrack(frames: readonly LandmarkFrame[], referenceMs = 1000): PoseTrack {
  const samples: PoseSample[] = [];
  const resets: number[] = [];
  let skipped = 0;
  const state: {
    reference: Point[] | null;
    scaleMm: number | null;
    allMm: boolean | null;
    gathering: { start: number; sums: Point[]; count: number; irises: number[] } | null;
  } = { reference: null, scaleMm: null, allMm: null, gathering: null };

  for (const frame of frames) {
    if (frame.reset && (state.reference !== null || state.gathering !== null)) {
      resets.push(frame.t);
      state.reference = null;
      state.gathering = null;
    }
    const pts = pickPoints(frame.points, STABLE_POINT_INDICES);
    if (!pts) {
      skipped++;
      continue;
    }
    if (state.reference === null) {
      const g = (state.gathering ??= {
        start: frame.t,
        sums: STABLE_POINT_INDICES.map(() => ({ x: 0, y: 0 })),
        count: 0,
        irises: [],
      });
      if (frame.t - g.start < referenceMs || g.count === 0) {
        pts.forEach((p, i) => { g.sums[i]!.x += p.x; g.sums[i]!.y += p.y; });
        g.count++;
        const iw = irisWidth(frame.points);
        if (iw !== null) g.irises.push(iw);
        continue;
      }
      state.reference = g.sums.map((s) => ({ x: s.x / g.count, y: s.y / g.count }));
      state.scaleMm = g.irises.length > 0 ? mmPerUnit(median(g.irises)) : null;
      state.allMm = (state.allMm ?? true) && state.scaleMm !== null;
      state.gathering = null;
    }
    const scaleMm = state.scaleMm;
    const fit = fitSimilarity(state.reference, pts);
    const k = scaleMm ?? 1;
    const dx = fit.dx * k;
    const dy = fit.dy * k;
    samples.push({ t: frame.t, dx, dy, shift: Math.hypot(dx, dy), tiltDeg: fit.rotationDeg, scale: fit.scale });
  }
  return { samples, inMillimetres: state.allMm === true, mmPerUnit: state.scaleMm, resets, skipped };
}
