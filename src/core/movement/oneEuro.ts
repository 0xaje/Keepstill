// One-euro filter (Casiez, Roussel and Vogel, CHI 2012), written from the published
// description. Light smoothing that lags little when movement is fast.

export interface OneEuroOptions {
  /** Minimum cutoff frequency in Hz. Lower = smoother when still. */
  minCutoff: number;
  /** Speed coefficient. Higher = less lag during fast movement. */
  beta: number;
  /** Cutoff for the derivative, in Hz. */
  derivativeCutoff: number;
}

export const DEFAULT_ONE_EURO: OneEuroOptions = { minCutoff: 1.0, beta: 0.05, derivativeCutoff: 1.0 };

function alpha(cutoffHz: number, dtSeconds: number): number {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtSeconds);
}

export class OneEuroFilter {
  private prevValue: number | null = null;
  private prevDerivative = 0;
  private prevTimeMs: number | null = null;

  constructor(private readonly options: OneEuroOptions = DEFAULT_ONE_EURO) {}

  reset(): void {
    this.prevValue = null;
    this.prevDerivative = 0;
    this.prevTimeMs = null;
  }

  /** Filter one sample. Times must increase; a repeated or older time returns the last value. */
  filter(value: number, timeMs: number): number {
    if (this.prevValue === null || this.prevTimeMs === null) {
      this.prevValue = value;
      this.prevTimeMs = timeMs;
      return value;
    }
    const dt = (timeMs - this.prevTimeMs) / 1000;
    if (!(dt > 0)) return this.prevValue;
    const rawDerivative = (value - this.prevValue) / dt;
    const aD = alpha(this.options.derivativeCutoff, dt);
    const derivative = aD * rawDerivative + (1 - aD) * this.prevDerivative;
    const cutoff = this.options.minCutoff + this.options.beta * Math.abs(derivative);
    const a = alpha(cutoff, dt);
    const filtered = a * value + (1 - a) * this.prevValue;
    this.prevValue = filtered;
    this.prevDerivative = derivative;
    this.prevTimeMs = timeMs;
    return filtered;
  }
}
