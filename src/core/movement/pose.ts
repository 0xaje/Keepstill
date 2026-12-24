export * from './poseTrack.ts';

export interface Point {
  x: number;
  y: number;
}

/** Points that expressions barely move: eye corners, nose bridge, forehead. */
export const STABLE_POINT_INDICES: readonly number[] = [33, 133, 362, 263, 6, 168, 10, 151];

/** Horizontal edges of each iris (only present when the set has 478 points). */
export const IRIS_EDGE_INDICES = { left: [469, 471], right: [474, 476] } as const;

/** Typical adult iris width. Distances built on it are approximate. */
export const TYPICAL_IRIS_WIDTH_MM = 11.7;

export interface Similarity {
  /** Shift of the points' centre, reference to current, in input units. */
  dx: number;
  dy: number;
  /** Rotation from reference to current, degrees, positive = clockwise in image coordinates (y down). */
  rotationDeg: number;
  /** Size change, 1 = same size. */
  scale: number;
}

/**
 * Least-squares similarity fit (2D Procrustes) that maps `ref` onto `cur`.
 * The shift reported is the movement of the point centre, which is the easiest
 * number to read as "how far the head moved".
 */
export function fitSimilarity(ref: readonly Point[], cur: readonly Point[]): Similarity {
  if (ref.length !== cur.length) throw new RangeError('fitSimilarity: point lists differ in length');
  if (ref.length < 2) throw new RangeError('fitSimilarity: need at least two points');
  const n = ref.length;
  let rcx = 0, rcy = 0, ccx = 0, ccy = 0;
  for (let i = 0; i < n; i++) {
    rcx += ref[i]!.x; rcy += ref[i]!.y; ccx += cur[i]!.x; ccy += cur[i]!.y;
  }
  rcx /= n; rcy /= n; ccx /= n; ccy /= n;
  let sDot = 0, sCross = 0, sRef = 0;
  for (let i = 0; i < n; i++) {
    const ax = ref[i]!.x - rcx, ay = ref[i]!.y - rcy;
    const bx = cur[i]!.x - ccx, by = cur[i]!.y - ccy;
    sDot += ax * bx + ay * by;
    sCross += ax * by - ay * bx;
    sRef += ax * ax + ay * ay;
  }
  if (sRef === 0) throw new RangeError('fitSimilarity: reference points are all identical');
  const theta = Math.atan2(sCross, sDot);
  const scale = Math.hypot(sDot, sCross) / sRef;
  return { dx: ccx - rcx, dy: ccy - rcy, rotationDeg: (theta * 180) / Math.PI, scale };
}

export function pickPoints(all: readonly Point[], indices: readonly number[]): Point[] | null {
  const out: Point[] = [];
  for (const i of indices) {
    const p = all[i];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    out.push(p);
  }
  return out;
}

/** Mean horizontal iris width in input units, or null when iris points are missing. */
export function irisWidth(all: readonly Point[]): number | null {
  const widths: number[] = [];
  for (const [a, b] of [IRIS_EDGE_INDICES.left, IRIS_EDGE_INDICES.right]) {
    const pa = all[a];
    const pb = all[b];
    if (pa && pb) widths.push(Math.hypot(pa.x - pb.x, pa.y - pb.y));
  }
  if (widths.length === 0) return null;
  const w = widths.reduce((s, v) => s + v, 0) / widths.length;
  return w > 0 ? w : null;
}

export function mmPerUnit(irisWidthUnits: number): number {
  if (!(irisWidthUnits > 0)) throw new RangeError('mmPerUnit: iris width must be positive');
  return TYPICAL_IRIS_WIDTH_MM / irisWidthUnits;
}
