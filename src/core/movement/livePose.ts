import { median } from '../stats.ts';
import { OneEuroFilter } from './oneEuro.ts';
import { fitSimilarity, irisWidth, mmPerUnit, pickPoints, STABLE_POINT_INDICES, type LandmarkFrame, type Point } from './pose.ts';
import { type LivePoseSample, type LivePoseOptions, DEFAULT_LIVE_POSE } from './live.ts';

export class LivePose {
  private reference: Point[] | null = null;
  private scaleMm: number | null = null;
  private gathering: { start: number; sums: Point[]; count: number; irises: number[] } | null = null;
  private readonly fx: OneEuroFilter;
  private readonly fy: OneEuroFilter;
  private readonly fr: OneEuroFilter;
  /** Times (ms) when a new reference was started because the SDK reset its points. */
  readonly resets: number[] = [];

  constructor(private readonly options: LivePoseOptions = DEFAULT_LIVE_POSE) {
    this.fx = new OneEuroFilter(options.filter);
    this.fy = new OneEuroFilter(options.filter);
    this.fr = new OneEuroFilter(options.filter);
  }

  /** True once a reference exists, so samples are being produced. */
  get ready(): boolean {
    return this.reference !== null;
  }

  /** Millimetres per input unit, or null when the iris has not been seen. */
  get mmPerUnit(): number | null {
    return this.scaleMm;
  }

  /** Take a new reference from the next frames (start of each picture). */
  rebase(): void {
    this.reference = null;
    this.gathering = null;
    this.fx.reset();
    this.fy.reset();
    this.fr.reset();
  }

  /** Feed one frame. Returns a pose once the reference is ready, otherwise null. */
  push(frame: LandmarkFrame): LivePoseSample | null {
    if (frame.reset && (this.reference !== null || this.gathering !== null)) {
      this.resets.push(frame.t);
      this.rebase();
    }
    const pts = pickPoints(frame.points, STABLE_POINT_INDICES);
    if (!pts) return null;
    if (this.reference === null) {
      const g = (this.gathering ??= {
        start: frame.t,
        sums: STABLE_POINT_INDICES.map(() => ({ x: 0, y: 0 })),
        count: 0,
        irises: [],
      });
      if (frame.t - g.start < this.options.referenceMs || g.count === 0) {
        pts.forEach((p, i) => { g.sums[i]!.x += p.x; g.sums[i]!.y += p.y; });
        g.count++;
        const iw = irisWidth(frame.points);
        if (iw !== null) g.irises.push(iw);
        return null;
      }
      this.reference = g.sums.map((s) => ({ x: s.x / g.count, y: s.y / g.count }));
      this.scaleMm = g.irises.length > 0 ? mmPerUnit(median(g.irises)) : null;
      this.gathering = null;
    }
    const fit = fitSimilarity(this.reference, pts);
    const k = this.scaleMm ?? 1;
    return {
      t: frame.t,
      // The camera image is not mirrored: a move to your right goes left in the image.
      dxMm: this.fx.filter(-fit.dx * k, frame.t),
      dyMm: this.fy.filter(fit.dy * k, frame.t),
      tiltDeg: this.fr.filter(-fit.rotationDeg, frame.t),
      inMm: this.scaleMm !== null,
    };
  }
}
