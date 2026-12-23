// Turns a stream of live poses into one pose per picture line (spec section 11).
// Each line lasts scanSeconds / 256. A line's pose is the average of the poses that arrived
// during it. While the signal is not running the clock stops, so the scan pauses instead of
// collecting lines without data. No Electron, React or Presage imports.

import { STILL_POSE, type Pose } from '../picture/engine.ts';
import { GRID } from '../picture/objects.ts';

export class ScanTimer {
  private elapsedMs = 0;
  private done = 0;
  private sum: Pose = { ...STILL_POSE };
  private count = 0;
  private last: Pose = { ...STILL_POSE };

  constructor(readonly lineMs: number, readonly totalLines = GRID) {
    if (!(lineMs > 0)) throw new RangeError('ScanTimer: line time must be positive');
  }

  get linesDone(): number {
    return this.done;
  }

  get complete(): boolean {
    return this.done >= this.totalLines;
  }

  /** Share of the picture collected, 0 to 1. */
  get progress(): number {
    return this.done / this.totalLines;
  }

  /** A pose that arrived during the current line. */
  sample(pose: Pose): void {
    this.sum.dxMm += pose.dxMm;
    this.sum.dyMm += pose.dyMm;
    this.sum.tiltDeg += pose.tiltDeg;
    this.sum.stretch += pose.stretch;
    this.count++;
    this.last = { ...pose };
  }

  /**
   * Move the clock on by dtMs. Returns the poses of the lines that finished, in order.
   * When not running, nothing advances and poses gathered during the pause are dropped.
   */
  advance(dtMs: number, running: boolean): Pose[] {
    if (!running) {
      this.clear();
      return [];
    }
    const out: Pose[] = [];
    this.elapsedMs += dtMs;
    while (!this.complete && this.elapsedMs >= (this.done + 1) * this.lineMs) {
      out.push(this.count > 0
        ? {
            dxMm: this.sum.dxMm / this.count,
            dyMm: this.sum.dyMm / this.count,
            tiltDeg: this.sum.tiltDeg / this.count,
            stretch: this.sum.stretch / this.count,
          }
        : { ...this.last });
      this.done++;
      this.clear();
    }
    return out;
  }

  private clear(): void {
    this.sum = { ...STILL_POSE };
    this.count = 0;
  }
}
