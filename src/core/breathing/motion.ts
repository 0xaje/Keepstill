// Chest movement for the body picture (decision 22 Dec 2026: no yes-or-no breath-hold verdict).
// The real chest trace moves the SIMULATED picture line by line. There is no verdict here,
// only an amount of movement.
//
// Presage's chest trace has no units, so its size is set by the person's own normal breath:
// one normal breath (peak to trough) moves the picture by `breathMm`. The trace is filtered and
// slides slowly toward zero during a hold, so a slow running average is taken away first.
// Every number here is a starting value, to be tuned on recordings in stage 4.
// No Electron, React or Presage imports.

import { normalBreathHeight, type TraceSample } from './breaths.ts';

export interface ChestMotionOptions {
  /** Up-down picture movement for one normal breath, peak to trough, mm. */
  breathMm: number;
  /** Height change of the picture for one normal breath, as a fraction. */
  breathStretch: number;
  /** Length of the running average taken away from the trace, ms. */
  baselineMs: number;
  /** How much trace to keep for learning the normal breath, ms. */
  learnMs: number;
  /** How often the normal breath is re-learned while it is not known yet, ms. */
  relearnEveryMs: number;
}

export const DEFAULT_CHEST_MOTION: ChestMotionOptions = {
  breathMm: 6,
  breathStretch: 0.01,
  baselineMs: 4000,
  learnMs: 40_000,
  relearnEveryMs: 5000,
};

export interface ChestPose {
  dyMm: number;
  stretch: number;
}

export class ChestMotion {
  private readonly trace: TraceSample[] = [];
  private normal: number | null = null;
  private lastLearn = -Infinity;

  constructor(private readonly options: ChestMotionOptions = DEFAULT_CHEST_MOTION) {}

  /** Normal breath height in trace units, once learned. */
  get normalHeight(): number | null {
    return this.normal;
  }

  /** Fix the normal breath height (for example from the settling period). */
  setNormalHeight(height: number): void {
    if (!(height > 0)) throw new RangeError('ChestMotion: normal height must be positive');
    this.normal = height;
  }

  push(sample: TraceSample): void {
    const last = this.trace.at(-1);
    if (last && sample.t <= last.t) return;
    this.trace.push(sample);
    const keepFrom = sample.t - Math.max(this.options.learnMs, this.options.baselineMs);
    let drop = 0;
    while (drop < this.trace.length && this.trace[drop]!.t < keepFrom) drop++;
    if (drop) this.trace.splice(0, drop);
    if (this.normal === null && sample.t - this.lastLearn >= this.options.relearnEveryMs) {
      this.lastLearn = sample.t;
      const nb = normalBreathHeight(this.trace);
      if (nb) this.normal = nb.height;
    }
  }

  /** Chest pose now, or null until the normal breath is known. */
  current(): ChestPose | null {
    const last = this.trace.at(-1);
    if (!last || this.normal === null) return null;
    let sum = 0, n = 0;
    for (let i = this.trace.length - 1; i >= 0 && this.trace[i]!.t >= last.t - this.options.baselineMs; i--) {
      sum += this.trace[i]!.v;
      n++;
    }
    const c = (last.v - sum / n) / this.normal;
    return { dyMm: c * this.options.breathMm, stretch: c * this.options.breathStretch };
  }
}
