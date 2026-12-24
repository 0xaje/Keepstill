import { DEFAULT_ONE_EURO, type OneEuroOptions } from './oneEuro.ts';

export * from './livePose.ts';

export interface LivePoseSample {
  /** Sample time, ms. */
  t: number;
  /**
   * Sideways shift, mm. Mirrored, so moving to your own right is positive, as in a mirror.
   * Input units instead when the iris was not seen (inMm false).
   */
  dxMm: number;
  /** Up-down shift, mm, positive = down. */
  dyMm: number;
  /** Tilt, degrees, positive = clockwise as you see yourself in a mirror. */
  tiltDeg: number;
  inMm: boolean;
}

export interface LivePoseOptions {
  referenceMs: number;
  filter: OneEuroOptions;
}

export const DEFAULT_LIVE_POSE: LivePoseOptions = { referenceMs: 1000, filter: DEFAULT_ONE_EURO };
