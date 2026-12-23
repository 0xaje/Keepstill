// Spots face points that Presage keeps repeating after the face has gone (live run, 23 Dec 2026).
// When the person stood up and left, Presage went on sending face points 30 times a second for 35 s with a
// "fine" camera code, but the head position they gave was exactly the same every frame. A real face never does
// that: across 10,402 frames of a still person the position never repeated for more than 5 frames in a row.
// No Electron, React or Presage imports.

export interface FrozenOptions {
  /** Identical frames in a row before the points count as repeated, not live. 15 is about half a second. */
  frames: number;
  /** Two positions closer than this are the same, mm or degrees. Live faces differ by about 0.02 mm a frame. */
  epsilon: number;
}

export const DEFAULT_FROZEN: FrozenOptions = { frames: 15, epsilon: 1e-6 };

export interface PoseLike { dxMm: number; dyMm: number; tiltDeg: number }

export class FrozenDetector {
  private last: PoseLike | null = null;
  private same = 0;

  constructor(private readonly options: FrozenOptions = DEFAULT_FROZEN) {}

  /** Feed one pose. Returns true while the points look repeated (the face is not really being seen). */
  push(p: PoseLike): boolean {
    const e = this.options.epsilon;
    const l = this.last;
    if (l && Math.abs(l.dxMm - p.dxMm) < e && Math.abs(l.dyMm - p.dyMm) < e && Math.abs(l.tiltDeg - p.tiltDeg) < e) {
      this.same++;
    } else {
      this.same = 0;
    }
    this.last = { dxMm: p.dxMm, dyMm: p.dyMm, tiltDeg: p.tiltDeg };
    return this.frozen;
  }

  /** True once the same position has repeated for the set number of frames. */
  get frozen(): boolean {
    return this.same >= this.options.frames;
  }

  reset(): void {
    this.last = null;
    this.same = 0;
  }
}
